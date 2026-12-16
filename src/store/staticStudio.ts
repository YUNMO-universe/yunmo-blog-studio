import { create } from 'zustand';
import type {
  ConnectionInfo,
  PostConflict,
  PullSummary,
  RemoteTree,
  StaticPage,
  StaticPushSummary,
  StaticSettings,
  SyncLog,
} from '../types';
import { GitHubClient, explainGitHubError } from '../lib/github';
import { CONNECTION_LABELS, EMPTY_CONNECTION, inspectConnection } from '../lib/connection';
import {
  DEFAULT_STATIC_SETTINGS,
  applyStaticRemoteContent,
  buildNewStaticPageContent,
  isStaticHtmlPath,
  normalizeStaticSettings,
  parseHtmlPage,
  staticPageFromRemote,
  normalizeStaticPath,
  validateNewStaticPath,
  validateStaticSettings,
} from '../lib/staticSite';
import {
  planStaticPush,
  staticPendingInfo,
  staticSummaryFromPlan,
  type StaticPlanConflict,
} from '../lib/staticSync';
import { mapLimit } from '../lib/async';
import { newId } from '../lib/ids';
import { nowInput } from '../lib/dates';
import { readStoredTheme, writeStoredTheme } from '../lib/appearance';
import { secureStore } from '../lib/secureStore';
import {
  clearStaticPages,
  loadStaticState,
  persistStaticMeta,
  persistStaticPage,
  persistStaticPages,
  removeStaticPage,
  removeStaticPages,
  type StaticStoredMeta,
} from './staticDb';

export type StaticSyncKind = 'pull' | 'push' | 'sync';

interface StaticRemoteFile {
  path: string;
  sha: string;
}

interface StaticFetchTask {
  kind: 'update' | 'create' | 'conflict-modified' | 'conflict-delete-modified' | 'conflict-path-exists';
  file: StaticRemoteFile;
  pageId?: string;
  capturedRev?: number;
}

interface StaticMissingPlan {
  kind: 'remove' | 'conflict-deleted';
  pageId: string;
  path: string;
  capturedRev: number;
}

interface StaticState {
  ready: boolean;
  bootError?: string;
  storageError?: string;
  pages: StaticPage[];
  settings: StaticSettings;
  token: string | null;
  logs: SyncLog[];
  lastSyncAt?: string;
  firstRunDone: boolean;
  syncing: boolean;
  syncKind?: StaticSyncKind;
  connection: ConnectionInfo;
  init: () => Promise<void>;
  checkConnection: () => Promise<ConnectionInfo>;
  saveToken: (value: string) => Promise<ConnectionInfo>;
  forgetToken: () => Promise<ConnectionInfo>;
  saveSettings: (next: StaticSettings) => Promise<{ remoteReset: boolean }>;
  createPage: (input: { path: string; title: string; description: string; bodyHtml?: string }) => Promise<StaticPage>;
  updatePage: (id: string, content: string) => StaticPage | null;
  deletePage: (id: string) => Promise<void>;
  restoreDeleted: (id: string) => Promise<void>;
  resolveConflict: (id: string, resolution: 'local' | 'remote') => Promise<void>;
  pullRemote: () => Promise<PullSummary>;
  pushLocal: () => Promise<StaticPushSummary>;
  syncNow: () => Promise<{ push?: StaticPushSummary; pull?: PullSummary }>;
  flushNow: () => Promise<void>;
  clearLibrary: () => Promise<void>;
}

let pendingPageIds = new Set<string>();
let pageSaveTimer: ReturnType<typeof setTimeout> | null = null;
let initPromise: Promise<void> | null = null;

function setStorageError(error: unknown): void {
  const message = error instanceof Error ? error.message : String(error);
  useStaticStore.setState({ storageError: `本地保存失败：${message}` });
}

async function flushPendingPagesNow(): Promise<void> {
  if (pageSaveTimer) {
    clearTimeout(pageSaveTimer);
    pageSaveTimer = null;
  }
  const ids = Array.from(pendingPageIds);
  pendingPageIds = new Set();
  if (!ids.length) return;
  const pages = useStaticStore.getState().pages.filter((page) => ids.includes(page.id));
  if (!pages.length) return;
  try {
    await persistStaticPages(pages);
    if (useStaticStore.getState().storageError?.startsWith('本地保存失败')) {
      useStaticStore.setState({ storageError: undefined });
    }
  } catch (error) {
    setStorageError(error);
  }
}

function schedulePageSave(id: string): void {
  pendingPageIds.add(id);
  if (pageSaveTimer) clearTimeout(pageSaveTimer);
  pageSaveTimer = setTimeout(() => {
    void flushPendingPagesNow();
  }, 350);
}

function prependLog(logs: SyncLog[], log: SyncLog): SyncLog[] {
  return [log, ...logs].slice(0, 40);
}

function makeLog(kind: SyncLog['kind'], ok: boolean, summary: string, detail?: string): SyncLog {
  return { id: newId('log'), at: new Date().toISOString(), kind, ok, summary, detail };
}

function metaFromState(state: Pick<StaticState, 'settings' | 'logs' | 'lastSyncAt' | 'firstRunDone'>): StaticStoredMeta {
  return {
    settings: state.settings,
    logs: state.logs,
    lastSyncAt: state.lastSyncAt,
    firstRunDone: state.firstRunDone,
    schemaVersion: 1,
  };
}

async function saveCurrentMeta(): Promise<void> {
  try {
    await persistStaticMeta(metaFromState(useStaticStore.getState()));
  } catch (error) {
    setStorageError(error);
  }
}

function normalizeLoadedPage(page: StaticPage): StaticPage {
  const meta = parseHtmlPage(page.content ?? '', page.path);
  return {
    ...page,
    title: meta.title,
    description: meta.description,
    deleted: Boolean(page.deleted),
    dirty: Boolean(page.dirty),
    localRev: Number.isFinite(page.localRev) ? page.localRev : 0,
  };
}

function conflictForFile(
  page: StaticPage,
  kind: PostConflict['kind'],
  file: StaticRemoteFile,
  content: string,
): PostConflict {
  return {
    kind,
    message:
      kind === 'delete-modified'
        ? '准备删除的页面在 GitHub 上有了新的修改。'
        : kind === 'path-exists'
          ? 'GitHub 上已经存在同名文件。'
          : '这个页面在 GitHub 上也有新的修改。',
    detectedAt: new Date().toISOString(),
    remotePath: file.path,
    remoteSha: file.sha,
    remoteContent: content,
  };
}

function staticConflictFor(
  page: StaticPage,
  kind: PostConflict['kind'],
  path: string,
  remoteSha: string | undefined,
  remoteContent?: string,
): PostConflict {
  const messages: Record<PostConflict['kind'], string> = {
    modified: '这个页面在 GitHub 上也有新的修改。',
    deleted: 'GitHub 上找不到这个文件，它可能已在别处被删除或移动。',
    'path-exists': 'GitHub 上已经存在同名文件。',
    'delete-modified': '准备删除的页面在 GitHub 上有了新的修改。',
  };
  return {
    kind,
    message: messages[kind],
    detectedAt: new Date().toISOString(),
    remotePath: path,
    remoteSha: remoteSha,
    remoteContent,
  };
}

async function performPull(): Promise<PullSummary> {
  const start = useStaticStore.getState();
  const settings = start.settings;
  const client = new GitHubClient(settings, start.token);
  const tree = await client.getTree();
  const nowIso = new Date().toISOString();

  const remoteFiles: StaticRemoteFile[] = [];
  const seenPaths = new Set<string>();
  for (const entry of tree.entries) {
    if (entry.type !== 'blob') continue;
    if (!isStaticHtmlPath(entry.path)) continue;
    if (entry.path.startsWith('node_modules/')) continue;
    if (seenPaths.has(entry.path)) continue;
    seenPaths.add(entry.path);
    remoteFiles.push({ path: entry.path, sha: entry.sha });
  }

  const remoteByPath = new Map(remoteFiles.map((file) => [file.path, file]));
  const localByPath = new Map<string, StaticPage>();
  for (const page of start.pages) {
    if (!localByPath.has(page.path)) localByPath.set(page.path, page);
  }

  const tasks: StaticFetchTask[] = [];
  let unchanged = 0;
  for (const file of remoteFiles) {
    const existing = localByPath.get(file.path);
    if (existing) {
      if (existing.remoteSha === file.sha) {
        unchanged += 1;
        continue;
      }
      if (existing.deleted) {
        tasks.push({ kind: 'conflict-delete-modified', file, pageId: existing.id, capturedRev: existing.localRev });
      } else if (existing.remoteSha === undefined) {
        tasks.push({ kind: 'conflict-path-exists', file, pageId: existing.id, capturedRev: existing.localRev });
      } else if (existing.dirty || existing.conflict) {
        tasks.push({ kind: 'conflict-modified', file, pageId: existing.id, capturedRev: existing.localRev });
      } else {
        tasks.push({ kind: 'update', file, pageId: existing.id, capturedRev: existing.localRev });
      }
      continue;
    }
    tasks.push({ kind: 'create', file });
  }

  const missingPlans: StaticMissingPlan[] = [];
  for (const page of start.pages) {
    if (remoteByPath.has(page.path)) continue;
    if (page.deleted) {
      missingPlans.push({ kind: 'remove', pageId: page.id, path: page.path, capturedRev: page.localRev });
      continue;
    }
    if (page.remoteSha === undefined) continue;
    if (page.conflict?.kind === 'deleted' && page.conflict.remotePath === page.path) continue;
    if (page.dirty) {
      missingPlans.push({ kind: 'conflict-deleted', pageId: page.id, path: page.path, capturedRev: page.localRev });
    } else {
      missingPlans.push({ kind: 'remove', pageId: page.id, path: page.path, capturedRev: page.localRev });
    }
  }

  const fetched = await mapLimit(tasks, 4, async (task) => ({
    task,
    content: await client.getBlobText(task.file.sha),
  }));

  const current = useStaticStore.getState().pages;
  const byId = new Map(current.map((page) => [page.id, page]));
  const changed = new Map<string, StaticPage>();
  const removedIds = new Set<string>();
  let added = 0;
  let updated = 0;
  let removed = 0;

  const upsert = (page: StaticPage) => {
    byId.set(page.id, page);
    changed.set(page.id, page);
  };
  const attachConflict = (page: StaticPage, conflict: PostConflict) => {
    upsert({ ...page, conflict });
  };

  for (const { task, content } of fetched) {
    const file = task.file;
    if (task.kind === 'create') {
      if (Array.from(byId.values()).some((page) => page.path === file.path)) continue;
      const page = staticPageFromRemote(file.path, content, file.sha, nowIso, newId('page'));
      upsert(page);
      added += 1;
      continue;
    }
    if (!task.pageId) continue;
    const page = byId.get(task.pageId);
    if (!page) continue;

    if (task.kind === 'update') {
      const editedDuringPull =
        page.deleted || page.dirty || page.localRev !== task.capturedRev || page.path !== file.path;
      if (editedDuringPull) {
        attachConflict(page, conflictForFile(page, 'modified', file, content));
        continue;
      }
      const next = applyStaticRemoteContent(page, content, file.sha, nowIso);
      upsert(next);
      updated += 1;
      continue;
    }

    if (task.kind === 'conflict-delete-modified' && page.deleted) {
      attachConflict(page, conflictForFile(page, 'delete-modified', file, content));
      continue;
    }
    if (task.kind === 'conflict-path-exists' && !page.deleted) {
      attachConflict(page, conflictForFile(page, 'path-exists', file, content));
      continue;
    }
    if (task.kind === 'conflict-modified' && (page.dirty || page.conflict)) {
      attachConflict(page, conflictForFile(page, 'modified', file, content));
    }
  }

  for (const plan of missingPlans) {
    const page = byId.get(plan.pageId);
    if (!page) continue;
    if (plan.kind === 'remove') {
      if (page.deleted) {
        removedIds.add(page.id);
        byId.delete(page.id);
        removed += 1;
        continue;
      }
      if (page.dirty || page.localRev !== plan.capturedRev) {
        attachConflict(page, staticConflictFor(page, 'deleted', plan.path, undefined));
        continue;
      }
      removedIds.add(page.id);
      byId.delete(page.id);
      removed += 1;
      continue;
    }
    if (page.deleted) {
      removedIds.add(page.id);
      byId.delete(page.id);
      continue;
    }
    if (!page.dirty && page.localRev === plan.capturedRev) {
      removedIds.add(page.id);
      byId.delete(page.id);
      removed += 1;
      continue;
    }
    attachConflict(page, staticConflictFor(page, 'deleted', plan.path, undefined));
  }

  const finalPages = Array.from(byId.values());
  if (changed.size) {
    try {
      await persistStaticPages(Array.from(changed.values()));
      if (removedIds.size) await removeStaticPages(Array.from(removedIds));
      if (useStaticStore.getState().storageError?.startsWith('本地保存失败')) {
        useStaticStore.setState({ storageError: undefined });
      }
    } catch (error) {
      setStorageError(error);
    }
  } else if (removedIds.size) {
    try {
      await removeStaticPages(Array.from(removedIds));
    } catch (error) {
      setStorageError(error);
    }
  }

  useStaticStore.setState({ pages: finalPages });
  return {
    added,
    updated,
    removed,
    conflicts: finalPages.filter((page) => page.conflict).length,
    unchanged,
    total: remoteFiles.length,
  };
}

async function performPush(): Promise<StaticPushSummary> {
  const start = useStaticStore.getState();
  if (!start.token) throw new Error('需要先填写 GitHub 访问令牌，才能把本地修改提交到个人站。');
  const client = new GitHubClient(start.settings, start.token);

  const unsyncedTombstones = start.pages.filter((page) => page.deleted && !page.remoteSha);
  if (unsyncedTombstones.length) {
    try {
      await removeStaticPages(unsyncedTombstones.map((page) => page.id));
    } catch (error) {
      setStorageError(error);
    }
    const ids = new Set(unsyncedTombstones.map((page) => page.id));
    useStaticStore.setState({ pages: start.pages.filter((page) => !ids.has(page.id)) });
  }

  const tree = await client.getTree();
  const plan = planStaticPush(useStaticStore.getState().pages, tree);
  const snapshotRev = new Map<string, number>();
  for (const action of plan.actions) {
    if (action.kind === 'delete') continue;
    const page = start.pages.find((item) => item.id === action.pageId);
    if (page) snapshotRev.set(action.pageId, page.localRev);
  }

  const conflictsForInitialPage = new Map<string, PostConflict>();
  if (plan.conflicts.length) {
    const fetched = await mapLimit(plan.conflicts, 4, async (conflict: StaticPlanConflict) => {
      if (!conflict.fetchRemoteSha || !conflict.fetchRemotePath) return { conflict, content: undefined };
      try {
        return { conflict, content: await client.getBlobText(conflict.fetchRemoteSha) };
      } catch {
        return { conflict, content: undefined };
      }
    });
    for (const item of fetched) {
      conflictsForInitialPage.set(item.conflict.pageId, {
        ...item.conflict.conflict,
        remoteSha: item.conflict.conflict.remoteSha ?? item.conflict.fetchRemoteSha,
        remoteContent: item.content,
      });
    }
  }

  let commitSha: string | undefined;
  let newTreeShas = new Map<string, string>();
  if (plan.entries.length) {
    const newTree = await client.createTree(tree.sha, plan.entries);
    const commit = await client.createCommit(
      plan.commitMessage ?? 'content: 更新个人站页面',
      newTree.sha,
      [tree.headSha],
    );
    await client.updateBranchRef(commit.sha);
    commitSha = commit.sha;
    for (const entry of newTree.tree) if (entry.sha) newTreeShas.set(entry.path, entry.sha);
    const missingPaths = plan.actions
      .filter((action) => action.kind !== 'delete' && !newTreeShas.has(action.path))
      .map((action) => action.path);
    if (missingPaths.length) {
      const freshTree = await client.getTree();
      newTreeShas = new Map(freshTree.entries.filter((entry) => entry.type === 'blob').map((entry) => [entry.path, entry.sha]));
    }
  }

  const nowIso = new Date().toISOString();
  const current = useStaticStore.getState().pages;
  const byId = new Map(current.map((page) => [page.id, page]));
  const changed = new Map<string, StaticPage>();
  const toRemove = new Set<string>();

  for (const action of plan.actions) {
    const page = byId.get(action.pageId);
    if (!page) continue;
    if (action.kind === 'delete') {
      if (page.deleted) {
        toRemove.add(page.id);
        byId.delete(page.id);
      } else {
        const next: StaticPage = { ...page, remoteSha: undefined, dirty: true };
        byId.set(next.id, next);
        changed.set(next.id, next);
      }
      continue;
    }
    const sha = newTreeShas.get(action.path);
    if (!sha) continue;
    const captured = snapshotRev.get(action.pageId);
    const untouched = page.localRev === captured && !page.deleted;
    const next: StaticPage = {
      ...page,
      remoteSha: sha,
      lastSyncedAt: nowIso,
      conflict: undefined,
      dirty: untouched ? false : true,
    };
    byId.set(next.id, next);
    changed.set(next.id, next);
  }

  for (const [pageId, conflict] of conflictsForInitialPage) {
    const page = byId.get(pageId);
    if (!page) continue;
    if (!page.deleted && !page.dirty) continue;
    const next = { ...page, conflict };
    byId.set(next.id, next);
    changed.set(next.id, next);
  }

  try {
    if (changed.size) await persistStaticPages(Array.from(changed.values()));
    if (toRemove.size) await removeStaticPages(Array.from(toRemove));
  } catch (error) {
    setStorageError(error);
  }

  useStaticStore.setState({ pages: Array.from(byId.values()) });
  return {
    ...staticSummaryFromPlan(plan),
    commitSha,
  };
}

async function finalizeSuccess(
  kind: SyncLog['kind'],
  summary: string,
  detail?: string,
  lastSyncAt: string = new Date().toISOString(),
): Promise<void> {
  const state = useStaticStore.getState();
  useStaticStore.setState({
    logs: prependLog(state.logs, makeLog(kind, true, summary, detail)),
    lastSyncAt,
    firstRunDone: true,
  });
  await saveCurrentMeta();
}

async function finalizeFailure(kind: SyncLog['kind'], error: unknown): Promise<string> {
  const message = explainGitHubError(error);
  const state = useStaticStore.getState();
  useStaticStore.setState({ logs: prependLog(state.logs, makeLog(kind, false, '同步失败', message)) });
  await saveCurrentMeta();
  return message;
}

async function checkConnectionInternal(): Promise<ConnectionInfo> {
  const state = useStaticStore.getState();
  const hasToken = Boolean(state.token);
  useStaticStore.setState({
    connection: { ...state.connection, mode: 'checking', label: CONNECTION_LABELS.checking, hasToken },
  });
  const info = await inspectConnection(state.settings, state.token, validateStaticSettings(state.settings));
  useStaticStore.setState({ connection: info });
  return info;
}

export const useStaticStore = create<StaticState>((set, get) => ({
  ready: false,
  storageError: undefined,
  pages: [],
  settings: { ...DEFAULT_STATIC_SETTINGS },
  token: null,
  logs: [],
  lastSyncAt: undefined,
  firstRunDone: false,
  syncing: false,
  syncKind: undefined,
  connection: { ...EMPTY_CONNECTION },

  init: async () => {
    if (initPromise) return initPromise;
    initPromise = (async () => {
    try {
      const loaded = await loadStaticState();
      let token: string | null = null;
      try {
        token = await secureStore.read();
      } catch (error) {
        set({ storageError: `无法读取安全存储中的 GitHub 令牌：${(error as Error).message}` });
      }
      const loadedSettings = normalizeStaticSettings({ ...DEFAULT_STATIC_SETTINGS, ...loaded.meta.settings });
      const globalTheme = readStoredTheme();
      const settings = { ...loadedSettings, theme: globalTheme ?? loadedSettings.theme };
      if (!globalTheme) writeStoredTheme(settings.theme);
      set({
        ready: true,
        bootError: undefined,
        pages: loaded.pages.map(normalizeLoadedPage),
        settings,
        token,
        logs: loaded.meta.logs ?? [],
        lastSyncAt: loaded.meta.lastSyncAt,
        firstRunDone: loaded.meta.firstRunDone,
        connection: { ...EMPTY_CONNECTION, hasToken: Boolean(token) },
      });

      if (!loaded.meta.firstRunDone && loaded.pages.length === 0) {
        void (async () => {
          try {
            await get().pullRemote();
          } catch {
            // The failed attempt is already recorded in the sync log.
          }
          const state = get();
          if (!state.firstRunDone) set({ firstRunDone: true });
          await saveCurrentMeta();
          await get().checkConnection();
        })();
      } else {
        await get().checkConnection();
      }
    } catch (error) {
      set({ ready: false, bootError: `无法读取个人站本地数据：${(error as Error).message}` });
    }
  })().finally(() => {
    initPromise = null;
  });
    return initPromise;
  },

  checkConnection: checkConnectionInternal,

  saveToken: async (value) => {
    const trimmed = value.trim();
    if (!trimmed) return get().forgetToken();
    await secureStore.write(trimmed);
    set({
      token: trimmed,
      connection: { ...get().connection, mode: 'checking', label: CONNECTION_LABELS.checking, hasToken: true },
    });
    return get().checkConnection();
  },

  forgetToken: async () => {
    await secureStore.remove();
    set({ token: null });
    return get().checkConnection();
  },

  saveSettings: async (input) => {
    const current = get().settings;
    const next = normalizeStaticSettings(input);
    const validation = validateStaticSettings(next);
    if (validation) throw new Error(validation);
    writeStoredTheme(next.theme);

    const remoteKeys: Array<keyof StaticSettings> = ['repoOwner', 'repoName', 'branch'];
    const remoteReset = remoteKeys.some((key) => current[key] !== next[key]);
    let pages = get().pages;
    let lastSyncAt = get().lastSyncAt;

    if (remoteReset) {
      const kept: StaticPage[] = [];
      const changed: StaticPage[] = [];
      for (const page of pages) {
        if (page.deleted) continue;
        const nextPage: StaticPage = {
          ...page,
          remoteSha: undefined,
          lastSyncedAt: undefined,
          dirty: true,
          conflict: undefined,
          localRev: page.localRev + 1,
        };
        kept.push(nextPage);
        changed.push(nextPage);
      }
      const removed = pages.filter((page) => page.deleted).map((page) => page.id);
      pages = kept;
      lastSyncAt = undefined;
      try {
        if (changed.length) await persistStaticPages(changed);
        if (removed.length) await removeStaticPages(removed);
      } catch (error) {
        setStorageError(error);
      }
    }

    set({ settings: next, pages, lastSyncAt });
    await saveCurrentMeta();
    await get().checkConnection();
    return { remoteReset };
  },

  createPage: async ({ path, title, description, bodyHtml }) => {
    const cleanTitle = title.trim();
    if (!cleanTitle) throw new Error('请填写页面标题。');
    const cleanPath = normalizeStaticPath(path);
    const invalid = validateNewStaticPath(cleanPath, get().pages);
    if (invalid) throw new Error(invalid);
    const now = nowInput();
    const content = buildNewStaticPageContent({
      pages: get().pages,
      settings: get().settings,
      path: cleanPath,
      title: cleanTitle,
      description: description.trim(),
      now,
      bodyHtml,
    });
    const meta = parseHtmlPage(content, cleanPath);
    const page: StaticPage = {
      id: newId('page'),
      path: cleanPath,
      title: meta.title,
      description: meta.description,
      content,
      updated: now,
      createdAt: now,
      dirty: true,
      deleted: false,
      localRev: 1,
      source: 'local',
    };
    set({ pages: [page, ...get().pages] });
    try {
      await persistStaticPage(page);
    } catch (error) {
      setStorageError(error);
    }
    return page;
  },

  updatePage: (id, content) => {
    const existing = get().pages.find((page) => page.id === id);
    if (!existing) return null;
    const meta = parseHtmlPage(content, existing.path);
    const next: StaticPage = {
      ...existing,
      content,
      title: meta.title,
      description: meta.description,
      updated: nowInput(),
      dirty: true,
      localRev: existing.localRev + 1,
    };
    set({ pages: get().pages.map((page) => (page.id === id ? next : page)) });
    schedulePageSave(id);
    return next;
  },

  deletePage: async (id) => {
    const page = get().pages.find((item) => item.id === id);
    if (!page) return;
    if (!page.remoteSha) {
      set({ pages: get().pages.filter((item) => item.id !== id) });
      try {
        await removeStaticPage(id);
      } catch (error) {
        setStorageError(error);
      }
      return;
    }
    const next: StaticPage = {
      ...page,
      deleted: true,
      dirty: true,
      updated: nowInput(),
      localRev: page.localRev + 1,
    };
    set({ pages: get().pages.map((item) => (item.id === id ? next : item)) });
    try {
      await persistStaticPage(next);
    } catch (error) {
      setStorageError(error);
    }
  },

  restoreDeleted: async (id) => {
    const page = get().pages.find((item) => item.id === id);
    if (!page?.deleted) return;
    const next: StaticPage = {
      ...page,
      deleted: false,
      dirty: true,
      updated: nowInput(),
      localRev: page.localRev + 1,
    };
    set({ pages: get().pages.map((item) => (item.id === id ? next : item)) });
    try {
      await persistStaticPage(next);
    } catch (error) {
      setStorageError(error);
    }
  },

  resolveConflict: async (id, resolution) => {
    const page = get().pages.find((item) => item.id === id);
    if (!page?.conflict) return;
    const conflict = page.conflict;

    const removeLocal = async () => {
      try {
        await removeStaticPage(id);
      } catch (error) {
        setStorageError(error);
      }
      set({ pages: get().pages.filter((item) => item.id !== id) });
    };

    if (resolution === 'remote') {
      if (conflict.remoteContent === undefined) {
        await removeLocal();
        return;
      }
      if (!conflict.remoteSha) return;
      const next = applyStaticRemoteContent(page, conflict.remoteContent, conflict.remoteSha, new Date().toISOString());
      next.localRev = page.localRev + 1;
      set({ pages: get().pages.map((item) => (item.id === id ? next : item)) });
      try {
        await persistStaticPage(next);
      } catch (error) {
        setStorageError(error);
      }
      return;
    }

    const next: StaticPage = {
      ...page,
      conflict: undefined,
      dirty: true,
      remoteSha: conflict.kind === 'deleted' ? undefined : conflict.remoteSha ?? page.remoteSha,
      deleted: page.deleted,
      localRev: page.localRev + 1,
    };
    set({ pages: get().pages.map((item) => (item.id === id ? next : item)) });
    try {
      await persistStaticPage(next);
    } catch (error) {
      setStorageError(error);
    }
  },

  pullRemote: async () => {
    if (get().syncing) throw new Error('正在同步中，请稍候再试。');
    set({ syncing: true, syncKind: 'pull' });
    try {
      const summary = await performPull();
      const summaryText = `拉取完成：新增 ${summary.added} · 更新 ${summary.updated} · 移除 ${summary.removed} · 冲突 ${summary.conflicts}`;
      await finalizeSuccess('pull', summaryText);
      return summary;
    } catch (error) {
      const message = await finalizeFailure('pull', error);
      throw new Error(message);
    } finally {
      set({ syncing: false, syncKind: undefined });
    }
  },

  pushLocal: async () => {
    if (get().syncing) throw new Error('正在同步中，请稍候再试。');
    if (!get().token) throw new Error('需要先填写 GitHub 访问令牌，才能把本地修改提交到个人站。');
    set({ syncing: true, syncKind: 'push' });
    try {
      const summary = await performPush();
      const sha = summary.commitSha ? ` · ${summary.commitSha.slice(0, 7)}` : '';
      const summaryText = summary.conflicts
        ? `提交完成${sha}：更新 ${summary.committed} · 删除 ${summary.deleted} · 需处理冲突 ${summary.conflicts}`
        : summary.nothingToDo
          ? '没有需要提交的本地修改'
          : `提交完成${sha}：更新 ${summary.committed} · 删除 ${summary.deleted}`;
      await finalizeSuccess('push', summaryText);
      return summary;
    } catch (error) {
      const message = await finalizeFailure('push', error);
      throw new Error(message);
    } finally {
      set({ syncing: false, syncKind: undefined });
    }
  },

  syncNow: async () => {
    if (get().syncing) throw new Error('正在同步中，请稍候再试。');
    if (!get().token) {
      const pull = await get().pullRemote();
      return { pull };
    }
    set({ syncing: true, syncKind: 'sync' });
    let push: StaticPushSummary | undefined;
    let pull: PullSummary | undefined;
    try {
      push = await performPush();
      try {
        pull = await performPull();
      } catch (error) {
        await finalizeFailure('sync', error);
        throw new Error(`本地修改已提交，但读取远端时失败：${explainGitHubError(error)}`);
      }
      const sha = push.commitSha ? ` · ${push.commitSha.slice(0, 7)}` : '';
      const summaryText = `同步完成${sha}：推送 ${push.committed + push.deleted} · 拉取新增 ${pull.added} / 更新 ${pull.updated} · 冲突 ${pull.conflicts}`;
      await finalizeSuccess('sync', summaryText);
      return { push, pull };
    } catch (error) {
      if (error instanceof Error && /本地修改已提交/.test(error.message)) throw error;
      const message = await finalizeFailure('sync', error);
      throw new Error(message);
    } finally {
      set({ syncing: false, syncKind: undefined });
    }
  },

  flushNow: flushPendingPagesNow,

  clearLibrary: async () => {
    await clearStaticPages();
    set({ pages: [], logs: [], lastSyncAt: undefined, firstRunDone: true });
    await saveCurrentMeta();
  },
}));

export { staticPendingInfo, planStaticPush };
