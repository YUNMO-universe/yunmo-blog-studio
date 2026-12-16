import { create } from 'zustand';
import type {
  BlogSettings,
  ConnectionInfo,
  Post,
  PostConflict,
  PullSummary,
  PushAction,
  PushSummary,
  SyncLog,
} from '../types';
import { GitHubClient, GitHubError, explainGitHubError, isLikelyNetworkError } from '../lib/github';
import {
  DEFAULT_SETTINGS,
  imagePathForFilename,
  imageUrlForFilename,
  isArticleMarkdown,
  normalizeDir,
  normalizeSiteUrl,
  postTargetPath,
  validateRemoteSettings,
} from '../lib/paths';
import {
  createEmptyDraft,
  applyRemoteContent,
  postFromRemote,
  serializePost,
} from '../lib/frontmatter';
import { newId } from '../lib/ids';
import { nowInput, toDateInput } from '../lib/dates';
import { fallbackSlug, slugify, slugFromFilename } from '../lib/slug';
import { countConflicts, countPending, pendingInfo, planPush, type PlanConflict, type TreeMutation } from '../lib/sync';
import { mapLimit } from '../lib/async';
import { secureStore } from '../lib/secureStore';
import { APP_ID, APP_NAME, APP_VERSION } from '../lib/version';
import {
  clearPosts,
  loadState,
  persistMeta,
  persistPost,
  persistPosts,
  removePost,
  removePosts,
  defaultMeta,
  type StoredMeta,
} from './db';

export interface PostPatch {
  title?: string;
  description?: string;
  content?: string;
  date?: string;
  categories?: string[];
  tags?: string[];
  status?: Post['status'];
  extra?: Record<string, unknown>;
  slug?: string;
  slugManual?: boolean;
}

export interface StudioSnapshot {
  app: string;
  version: string;
  exportedAt: string;
  settings: BlogSettings;
  posts: Post[];
  logs: SyncLog[];
  lastSyncAt?: string;
}

export type StudioSyncKind = 'pull' | 'push' | 'sync';

interface RemoteFile {
  path: string;
  sha: string;
  status: Post['status'];
}

interface FetchTask {
  kind: 'update' | 'create' | 'conflict-modified' | 'conflict-delete-modified' | 'conflict-path-exists';
  file: RemoteFile;
  postId?: string;
  capturedRev?: number;
}

interface MissingPlan {
  kind: 'remove' | 'conflict-deleted';
  postId: string;
  remotePath: string;
  capturedRev: number;
}

interface StudioState {
  ready: boolean;
  bootError?: string;
  storageError?: string;
  posts: Post[];
  settings: BlogSettings;
  token: string | null;
  logs: SyncLog[];
  lastSyncAt?: string;
  firstRunDone: boolean;
  syncing: boolean;
  syncKind?: StudioSyncKind;
  connection: ConnectionInfo;
  init: () => Promise<void>;
  checkConnection: () => Promise<ConnectionInfo>;
  saveToken: (value: string) => Promise<ConnectionInfo>;
  forgetToken: () => Promise<ConnectionInfo>;
  saveSettings: (next: BlogSettings) => Promise<{ remoteReset: boolean }>;
  createPost: () => Promise<Post>;
  updatePost: (id: string, patch: PostPatch) => Post | null;
  deletePost: (id: string) => Promise<void>;
  restoreDeleted: (id: string) => Promise<void>;
  resolveConflict: (id: string, resolution: 'local' | 'remote') => Promise<void>;
  pullRemote: () => Promise<PullSummary>;
  pushLocal: () => Promise<PushSummary>;
  syncNow: () => Promise<{ push?: PushSummary; pull?: PullSummary }>;
  flushNow: () => Promise<void>;
  exportSnapshot: () => StudioSnapshot;
  importBackup: (data: unknown) => Promise<{ posts: number }>;
  clearLibrary: () => Promise<void>;
}

const EMPTY_CONNECTION: ConnectionInfo = {
  mode: 'checking',
  label: '检查中',
  hasToken: false,
};

const CONNECTION_LABELS: Record<ConnectionInfo['mode'], string> = {
  checking: '检查中',
  write: '可读写',
  readonly: '只读令牌',
  public: '公开读取',
  offline: '离线',
  error: '连接异常',
};

let pendingPostIds = new Set<string>();
let postSaveTimer: ReturnType<typeof setTimeout> | null = null;

function setStorageError(error: unknown): void {
  const message = error instanceof Error ? error.message : String(error);
  useStudioStore.setState({ storageError: `本地保存失败：${message}` });
}

async function flushPendingPostsNow(): Promise<void> {
  if (postSaveTimer) {
    clearTimeout(postSaveTimer);
    postSaveTimer = null;
  }
  const ids = Array.from(pendingPostIds);
  pendingPostIds = new Set();
  if (!ids.length) return;
  const posts = useStudioStore.getState().posts.filter((post) => ids.includes(post.id));
  if (!posts.length) return;
  try {
    await persistPosts(posts);
    if (useStudioStore.getState().storageError?.startsWith('本地保存失败')) {
      useStudioStore.setState({ storageError: undefined });
    }
  } catch (error) {
    setStorageError(error);
  }
}

function schedulePostSave(id: string): void {
  pendingPostIds.add(id);
  if (postSaveTimer) clearTimeout(postSaveTimer);
  postSaveTimer = setTimeout(() => {
    void flushPendingPostsNow();
  }, 350);
}

function prependLog(logs: SyncLog[], log: SyncLog): SyncLog[] {
  return [log, ...logs].slice(0, 40);
}

function makeLog(kind: SyncLog['kind'], ok: boolean, summary: string, detail?: string): SyncLog {
  return { id: newId('log'), at: new Date().toISOString(), kind, ok, summary, detail };
}

function metaFromState(state: Pick<StudioState, 'settings' | 'logs' | 'lastSyncAt' | 'firstRunDone'>): StoredMeta {
  return {
    settings: state.settings,
    logs: state.logs,
    lastSyncAt: state.lastSyncAt,
    firstRunDone: state.firstRunDone,
    schemaVersion: 1,
  };
}

async function saveCurrentMeta(): Promise<void> {
  const state = useStudioStore.getState();
  try {
    await persistMeta(metaFromState(state));
  } catch (error) {
    setStorageError(error);
  }
}

function normalizeLoadedPost(post: Post): Post {
  return {
    ...post,
    description: post.description ?? '',
    categories: Array.isArray(post.categories) ? post.categories : [],
    tags: Array.isArray(post.tags) ? post.tags : [],
    extra: post.extra && typeof post.extra === 'object' ? post.extra : {},
    localRev: Number.isFinite(post.localRev) ? post.localRev : 0,
    deleted: Boolean(post.deleted),
    dirty: Boolean(post.dirty),
    slugManual: post.slugManual ?? true,
  };
}

function buildSnapshot(): StudioSnapshot {
  const state = useStudioStore.getState();
  return {
    app: APP_ID,
    version: APP_VERSION,
    exportedAt: new Date().toISOString(),
    settings: state.settings,
    posts: state.posts,
    logs: state.logs,
    lastSyncAt: state.lastSyncAt,
  };
}

function normalizeSettings(input: BlogSettings): BlogSettings {
  return {
    ...DEFAULT_SETTINGS,
    ...input,
    siteTitle: input.siteTitle?.trim() || '云墨宇宙',
    siteUrl: normalizeSiteUrl(input.siteUrl ?? ''),
    repoOwner: input.repoOwner?.trim() ?? '',
    repoName: input.repoName?.trim() ?? '',
    branch: input.branch?.trim() ?? '',
    postsDir: normalizeDir(input.postsDir ?? ''),
    draftsDir: normalizeDir(input.draftsDir ?? ''),
    imagesDir: normalizeDir(input.imagesDir ?? ''),
    theme: input.theme === 'light' || input.theme === 'dark' || input.theme === 'system' ? input.theme : 'system',
  };
}

async function checkConnectionInternal(): Promise<ConnectionInfo> {
  const state = useStudioStore.getState();
  const validation = validateRemoteSettings(state.settings);
  const hasToken = Boolean(state.token);
  if (validation) {
    const info: ConnectionInfo = {
      mode: 'error',
      label: CONNECTION_LABELS.error,
      message: validation,
      checkedAt: new Date().toISOString(),
      hasToken,
    };
    useStudioStore.setState({ connection: info });
    return info;
  }

  useStudioStore.setState({
    connection: { ...state.connection, mode: 'checking', label: CONNECTION_LABELS.checking, hasToken },
  });

  try {
    const client = new GitHubClient(state.settings, state.token);
    const repo = await client.getRepoInfo();
    let info: ConnectionInfo;
    if (state.token && repo.canPush) {
      info = { mode: 'write', label: CONNECTION_LABELS.write, hasToken: true, checkedAt: new Date().toISOString() };
    } else if (state.token) {
      info = {
        mode: 'readonly',
        label: CONNECTION_LABELS.readonly,
        hasToken: true,
        checkedAt: new Date().toISOString(),
        message: '当前令牌可以读取，但没有写入 Contents 的权限。',
      };
    } else {
      info = {
        mode: 'public',
        label: CONNECTION_LABELS.public,
        hasToken: false,
        checkedAt: new Date().toISOString(),
        message: '公开仓库可不登录读取；写入需要 GitHub 访问令牌。',
      };
    }
    useStudioStore.setState({ connection: info });
    return info;
  } catch (error) {
    const offline =
      isLikelyNetworkError(error) ||
      (error instanceof GitHubError && error.code === 'UNKNOWN' && (typeof navigator === 'undefined' || !navigator.onLine));
    const info: ConnectionInfo = {
      mode: offline ? 'offline' : 'error',
      label: offline ? CONNECTION_LABELS.offline : CONNECTION_LABELS.error,
      message: explainGitHubError(error),
      checkedAt: new Date().toISOString(),
      hasToken,
    };
    useStudioStore.setState({ connection: info });
    return info;
  }
}

async function performPull(): Promise<PullSummary> {
  const start = useStudioStore.getState();
  const settings = start.settings;
  const client = new GitHubClient(settings, start.token);
  const tree = await client.getTree();
  const postsDir = normalizeDir(settings.postsDir);
  const draftsDir = normalizeDir(settings.draftsDir);

  const remoteFiles: RemoteFile[] = [];
  const seenPaths = new Set<string>();
  for (const entry of tree.entries) {
    if (entry.type !== 'blob') continue;
    let status: Post['status'] | null = null;
    if (isArticleMarkdown(entry.path, postsDir)) status = 'published';
    else if (isArticleMarkdown(entry.path, draftsDir)) status = 'draft';
    if (!status || seenPaths.has(entry.path)) continue;
    seenPaths.add(entry.path);
    remoteFiles.push({ path: entry.path, sha: entry.sha, status });
  }

  const remoteByPath = new Map(remoteFiles.map((file) => [file.path, file]));
  const localByRemotePath = new Map<string, Post>();
  for (const post of start.posts) {
    if (post.remotePath && !localByRemotePath.has(post.remotePath)) localByRemotePath.set(post.remotePath, post);
  }

  const tasks: FetchTask[] = [];
  let unchanged = 0;
  for (const file of remoteFiles) {
    const existing = localByRemotePath.get(file.path);
    if (existing) {
      if (existing.remoteSha === file.sha) {
        unchanged += 1;
        continue;
      }
      if (existing.deleted) {
        tasks.push({ kind: 'conflict-delete-modified', file, postId: existing.id, capturedRev: existing.localRev });
      } else if (existing.dirty || existing.conflict) {
        tasks.push({ kind: 'conflict-modified', file, postId: existing.id, capturedRev: existing.localRev });
      } else {
        tasks.push({ kind: 'update', file, postId: existing.id, capturedRev: existing.localRev });
      }
      continue;
    }

    const collision = start.posts.find(
      (post) => !post.deleted && post.remotePath !== file.path && postTargetPath(post, settings) === file.path,
    );
    if (collision) {
      tasks.push({ kind: 'conflict-path-exists', file, postId: collision.id, capturedRev: collision.localRev });
    } else {
      tasks.push({ kind: 'create', file });
    }
  }

  const missingPlans: MissingPlan[] = [];
  for (const post of start.posts) {
    if (!post.remotePath || remoteByPath.has(post.remotePath)) continue;
    if (post.deleted) {
      missingPlans.push({ kind: 'remove', postId: post.id, remotePath: post.remotePath, capturedRev: post.localRev });
    } else if (post.conflict?.kind === 'deleted' && post.conflict.remotePath === post.remotePath) {
      // already known to be missing remotely; preserve the conflict without another network call
    } else if (post.dirty) {
      missingPlans.push({ kind: 'conflict-deleted', postId: post.id, remotePath: post.remotePath, capturedRev: post.localRev });
    } else {
      missingPlans.push({ kind: 'remove', postId: post.id, remotePath: post.remotePath, capturedRev: post.localRev });
    }
  }

  const fetched = await mapLimit(tasks, 4, async (task) => ({
    task,
    content: await client.getBlobText(task.file.sha),
  }));

  const nowIso = new Date().toISOString();
  const current = useStudioStore.getState().posts;
  const byId = new Map(current.map((post) => [post.id, post]));
  const changed = new Map<string, Post>();
  const removedIds = new Set<string>();
  let added = 0;
  let updated = 0;
  let removed = 0;

  const upsert = (post: Post) => {
    byId.set(post.id, post);
    changed.set(post.id, post);
  };

  const attachConflict = (post: Post, conflict: PostConflict) => {
    upsert({ ...post, conflict });
  };

  const conflictForFile = (
    post: Post,
    kind: PostConflict['kind'],
    file: RemoteFile,
    content: string,
  ): PostConflict => ({
    kind,
    message:
      kind === 'delete-modified'
        ? '准备删除的文章在 GitHub 上有了新的修改。'
        : kind === 'path-exists'
          ? 'GitHub 上已经存在同名文件。'
          : '这篇文章在 GitHub 上也有新的修改。',
    detectedAt: nowIso,
    remotePath: file.path,
    remoteSha: file.sha,
    remoteContent: content,
  });

  for (const { task, content } of fetched) {
    const file = task.file;
    if (task.kind === 'create') {
      const collision = Array.from(byId.values()).find(
        (post) => !post.deleted && post.remotePath !== file.path && postTargetPath(post, settings) === file.path,
      );
      if (collision) {
        attachConflict(collision, {
          kind: 'path-exists',
          message: 'GitHub 上已经存在同名文件。',
          detectedAt: nowIso,
          remotePath: file.path,
          remoteSha: file.sha,
          remoteContent: content,
        });
        continue;
      }
      if (Array.from(byId.values()).some((post) => post.remotePath === file.path)) continue;
      const post = postFromRemote({ path: file.path, status: file.status, content, sha: file.sha });
      post.lastSyncedAt = nowIso;
      post.localRev = 0;
      upsert(post);
      added += 1;
      continue;
    }

    if (!task.postId) continue;
    const post = byId.get(task.postId);
    if (!post) continue;

    if (task.kind === 'update') {
      const editedDuringPull =
        post.deleted || post.dirty || post.localRev !== task.capturedRev || post.remotePath !== file.path;
      if (editedDuringPull) {
        attachConflict(post, conflictForFile(post, 'modified', file, content));
        continue;
      }
      const next = applyRemoteContent(post, content, file.path, file.sha, file.status);
      next.lastSyncedAt = nowIso;
      next.localRev = 0;
      upsert(next);
      updated += 1;
      continue;
    }

    if (task.kind === 'conflict-delete-modified' || task.kind === 'conflict-modified' || task.kind === 'conflict-path-exists') {
      if (!post.deleted && !post.dirty) continue;
      const kind: PostConflict['kind'] =
        task.kind === 'conflict-delete-modified' && post.deleted
          ? 'delete-modified'
          : task.kind === 'conflict-path-exists'
            ? 'path-exists'
            : 'modified';
      attachConflict(post, conflictForFile(post, kind, file, content));
    }
  }

  for (const plan of missingPlans) {
    const post = byId.get(plan.postId);
    if (!post) continue;
    if (plan.kind === 'remove') {
      if (post.deleted) {
        removedIds.add(post.id);
        byId.delete(post.id);
        removed += 1;
        continue;
      }
      if (post.dirty || post.localRev !== plan.capturedRev) {
        attachConflict(post, {
          kind: 'deleted',
          message: 'GitHub 上找不到这个文件，它可能已在别处被删除或移动。',
          detectedAt: nowIso,
          remotePath: plan.remotePath,
        });
        continue;
      }
      removedIds.add(post.id);
      byId.delete(post.id);
      removed += 1;
      continue;
    }

    if (post.deleted) {
      removedIds.add(post.id);
      byId.delete(post.id);
      continue;
    }
    if (!post.dirty && post.localRev === plan.capturedRev) {
      removedIds.add(post.id);
      byId.delete(post.id);
      removed += 1;
      continue;
    }
    attachConflict(post, {
      kind: 'deleted',
      message: 'GitHub 上找不到这个文件，它可能已在别处被删除或移动。',
      detectedAt: nowIso,
      remotePath: plan.remotePath,
    });
  }

  const finalPosts = Array.from(byId.values());
  if (changed.size) {
    try {
      await persistPosts(Array.from(changed.values()));
      if (removedIds.size) await removePosts(Array.from(removedIds));
      const state = useStudioStore.getState();
      if (state.storageError?.startsWith('本地保存失败')) useStudioStore.setState({ storageError: undefined });
    } catch (error) {
      setStorageError(error);
    }
  } else if (removedIds.size) {
    try {
      await removePosts(Array.from(removedIds));
    } catch (error) {
      setStorageError(error);
    }
  }

  useStudioStore.setState({ posts: finalPosts });
  return {
    added,
    updated,
    removed,
    conflicts: countConflicts(finalPosts),
    unchanged,
    total: remoteFiles.length,
  };
}

async function performPush(): Promise<PushSummary> {
  const start = useStudioStore.getState();
  if (!start.token) throw new Error('需要先填写 GitHub 访问令牌，才能把本地修改提交到博客。');
  const settings = start.settings;
  const client = new GitHubClient(settings, start.token);

  const unsyncedTombstones = start.posts.filter((post) => post.deleted && !post.remotePath);
  if (unsyncedTombstones.length) {
    try {
      await removePosts(unsyncedTombstones.map((post) => post.id));
    } catch (error) {
      setStorageError(error);
    }
    const removedIds = new Set(unsyncedTombstones.map((post) => post.id));
    useStudioStore.setState({ posts: start.posts.filter((post) => !removedIds.has(post.id)) });
  }

  const tree = await client.getTree();
  const plan = planPush(useStudioStore.getState().posts, tree, settings);
  const snapshotRev = new Map<string, number>();
  for (const action of plan.actions) {
    if (action.kind === 'delete') continue;
    const post = start.posts.find((item) => item.id === action.postId);
    if (post) snapshotRev.set(action.postId, post.localRev);
  }

  const conflictContents = new Map<string, string>();
  const conflictsForInitialPost = new Map<string, PostConflict>();
  if (plan.conflicts.length) {
    const fetchedConflicts = await mapLimit(plan.conflicts, 4, async (conflict: PlanConflict) => {
      if (!conflict.fetchRemoteSha || !conflict.fetchRemotePath) {
        return { conflict, content: undefined };
      }
      try {
        const content = await client.getBlobText(conflict.fetchRemoteSha);
        return { conflict, content };
      } catch {
        return { conflict, content: undefined };
      }
    });
    for (const item of fetchedConflicts) {
      const conflict: PostConflict = {
        ...item.conflict.conflict,
        remoteSha: item.conflict.conflict.remoteSha ?? item.conflict.fetchRemoteSha,
        remoteContent: item.content,
      };
      if (item.content !== undefined) conflictContents.set(conflict.remotePath, item.content);
      conflictsForInitialPost.set(item.conflict.postId, conflict);
    }
  }

  let commitSha: string | undefined;
  let newTreeSha: string | undefined;
  let newTreeShas = new Map<string, string>();

  if (plan.entries.length) {
    const newTree = await client.createTree(tree.sha, plan.entries);
    const commit = await client.createCommit(plan.commitMessage ?? 'content: update from Yunmo Blog Studio', newTree.sha, [tree.headSha]);
    await client.updateBranchRef(commit.sha);
    commitSha = commit.sha;
    newTreeSha = newTree.sha;
    for (const entry of newTree.tree) {
      if (entry.sha) newTreeShas.set(entry.path, entry.sha);
    }

    const missingPaths = plan.actions
      .filter((action) => action.kind !== 'delete' && action.targetPath && !newTreeShas.has(action.targetPath))
      .map((action) => action.targetPath as string);
    if (missingPaths.length) {
      const freshTree = await client.getTree();
      newTreeShas = new Map(freshTree.entries.filter((entry) => entry.type === 'blob').map((entry) => [entry.path, entry.sha]));
    }
  }

  const nowIso = new Date().toISOString();
  const current = useStudioStore.getState().posts;
  const byId = new Map(current.map((post) => [post.id, post]));
  const changed = new Map<string, Post>();
  const toRemove = new Set<string>();

  for (const action of plan.actions) {
    const post = byId.get(action.postId);
    if (action.kind === 'delete') {
      if (!post) continue;
      if (post.deleted && post.remotePath === action.oldPath) {
        toRemove.add(post.id);
        byId.delete(post.id);
      } else if (!post.deleted) {
        // The post was restored while the push was in flight; the remote copy is gone.
        const next: Post = { ...post, remotePath: undefined, remoteSha: undefined, dirty: true };
        byId.set(next.id, next);
        changed.set(next.id, next);
      }
      continue;
    }
    if (!post) continue;
    const sha = action.targetPath ? newTreeShas.get(action.targetPath) : undefined;
    if (!sha) continue;
    const captured = snapshotRev.get(action.postId);
    const untouched = post.localRev === captured && !post.deleted;
    const next: Post = {
      ...post,
      remotePath: action.targetPath,
      remoteSha: sha,
      lastSyncedAt: nowIso,
      conflict: undefined,
      // If the user edited while the commit was in flight, keep the new edit pending.
      dirty: untouched ? false : true,
      deleted: post.deleted,
    };
    byId.set(next.id, next);
    changed.set(next.id, next);
  }

  for (const [postId, conflict] of conflictsForInitialPost) {
    const post = byId.get(postId);
    if (!post) continue;
    if (!post.deleted && !post.dirty) continue;
    const next = { ...post, conflict };
    byId.set(next.id, next);
    changed.set(next.id, next);
  }

  try {
    if (changed.size) await persistPosts(Array.from(changed.values()));
    if (toRemove.size) await removePosts(Array.from(toRemove));
  } catch (error) {
    setStorageError(error);
  }

  useStudioStore.setState({ posts: Array.from(byId.values()) });

  const committed = plan.actions.filter((action) => action.kind !== 'delete').length;
  const deleted = plan.actions.filter((action) => action.kind === 'delete').length;
  return {
    committed,
    deleted,
    conflicts: plan.conflicts.length,
    commitSha,
    actions: plan.actions,
    nothingToDo: plan.actions.length === 0 && plan.conflicts.length === 0,
  };
}

async function finalizeSuccess(
  kind: SyncLog['kind'],
  summary: string,
  detail?: string,
  lastSyncAt: string = new Date().toISOString(),
): Promise<void> {
  const state = useStudioStore.getState();
  const log = makeLog(kind, true, summary, detail);
  useStudioStore.setState({
    logs: prependLog(state.logs, log),
    lastSyncAt,
    firstRunDone: true,
  });
  await saveCurrentMeta();
}

async function finalizeFailure(kind: SyncLog['kind'], error: unknown): Promise<string> {
  const message = explainGitHubError(error);
  const state = useStudioStore.getState();
  const log = makeLog(kind, false, '同步失败', message);
  useStudioStore.setState({ logs: prependLog(state.logs, log) });
  await saveCurrentMeta();
  return message;
}

export const useStudioStore = create<StudioState>((set, get) => ({
  ready: false,
  storageError: undefined,
  posts: [],
  settings: { ...DEFAULT_SETTINGS },
  token: null,
  logs: [],
  lastSyncAt: undefined,
  firstRunDone: false,
  syncing: false,
  syncKind: undefined,
  connection: { ...EMPTY_CONNECTION },

  init: async () => {
    try {
      const loaded = await loadState();
      let token: string | null = null;
      try {
        token = await secureStore.read();
      } catch (error) {
        set({ storageError: `无法读取安全存储中的 GitHub 令牌：${(error as Error).message}` });
      }
      const settings = normalizeSettings({ ...DEFAULT_SETTINGS, ...loaded.meta.settings });
      set({
        ready: true,
        bootError: undefined,
        posts: loaded.posts.map(normalizeLoadedPost),
        settings,
        token,
        logs: loaded.meta.logs ?? [],
        lastSyncAt: loaded.meta.lastSyncAt,
        firstRunDone: loaded.meta.firstRunDone,
        connection: { ...EMPTY_CONNECTION, hasToken: Boolean(token) },
      });

      if (!loaded.meta.firstRunDone && loaded.posts.length === 0) {
        void (async () => {
          try {
            await get().pullRemote();
          } catch {
            // The failed attempt is already recorded in the sync log.
          }
          const state = get();
          if (!state.firstRunDone) {
            set({ firstRunDone: true });
          }
          await saveCurrentMeta();
          await get().checkConnection();
        })();
      } else {
        await get().checkConnection();
      }
    } catch (error) {
      set({ ready: false, bootError: `无法读取本地数据：${(error as Error).message}` });
    }
  },

  checkConnection: checkConnectionInternal,

  saveToken: async (value: string) => {
    const trimmed = value.trim();
    if (!trimmed) {
      return get().forgetToken();
    }
    await secureStore.write(trimmed);
    set({ token: trimmed, connection: { ...get().connection, mode: 'checking', label: CONNECTION_LABELS.checking, hasToken: true } });
    return get().checkConnection();
  },

  forgetToken: async () => {
    await secureStore.remove();
    set({ token: null });
    return get().checkConnection();
  },

  saveSettings: async (input: BlogSettings) => {
    const current = get().settings;
    const next = normalizeSettings(input);
    const validation = validateRemoteSettings(next);
    if (validation) throw new Error(validation);

    const remoteKeys: Array<keyof BlogSettings> = ['repoOwner', 'repoName', 'branch', 'postsDir', 'draftsDir'];
    const remoteReset = remoteKeys.some((key) => current[key] !== next[key]);
    let posts = get().posts;
    let lastSyncAt = get().lastSyncAt;

    if (remoteReset) {
      const removed: Post[] = [];
      const changed: Post[] = [];
      posts = posts
        .map((post) => {
          if (post.deleted) {
            removed.push(post);
            return null;
          }
          if (!post.remotePath && !post.remoteSha && !post.conflict) return post;
          const resetPost: Post = {
            ...post,
            remotePath: undefined,
            remoteSha: undefined,
            dirty: true,
            conflict: undefined,
            lastSyncedAt: undefined,
            localRev: post.localRev + 1,
          };
          changed.push(resetPost);
          return resetPost;
        })
        .filter((post): post is Post => Boolean(post));

      if (changed.length) {
        try {
          await persistPosts(changed);
        } catch (error) {
          setStorageError(error);
        }
      }
      if (removed.length) {
        try {
          await removePosts(removed.map((post) => post.id));
        } catch (error) {
          setStorageError(error);
        }
      }
      lastSyncAt = undefined;
    }

    set({ settings: next, posts, lastSyncAt });
    await saveCurrentMeta();
    await get().checkConnection();
    return { remoteReset };
  },

  createPost: async () => {
    let slug = fallbackSlug(nowInput());
    const existing = new Set(get().posts.map((post) => post.slug));
    if (existing.has(slug)) {
      let suffix = 2;
      while (existing.has(`${slug}-${suffix}`)) suffix += 1;
      slug = `${slug}-${suffix}`;
    }
    const post = createEmptyDraft({ slug });
    set({ posts: [post, ...get().posts] });
    try {
      await persistPost(post);
    } catch (error) {
      setStorageError(error);
    }
    return post;
  },

  updatePost: (id, patch) => {
    const existing = get().posts.find((post) => post.id === id);
    if (!existing) return null;
    const next: Post = {
      ...existing,
      ...patch,
      extra: patch.extra ?? existing.extra,
      categories: patch.categories ?? existing.categories,
      tags: patch.tags ?? existing.tags,
      updated: nowInput(),
      dirty: true,
      localRev: existing.localRev + 1,
    };

    if (patch.date !== undefined) next.date = toDateInput(patch.date, new Date(next.date));
    if (patch.slug !== undefined) {
      if (patch.slug !== existing.slug) next.slugManual = patch.slugManual ?? true;
      if (patch.slugManual !== undefined) next.slugManual = patch.slugManual;
    } else if (patch.title !== undefined && !existing.remotePath && !existing.slugManual) {
      const candidate = slugify(patch.title);
      if (candidate) next.slug = candidate;
    }

    set({ posts: get().posts.map((post) => (post.id === id ? next : post)) });
    schedulePostSave(id);
    return next;
  },

  deletePost: async (id) => {
    const post = get().posts.find((item) => item.id === id);
    if (!post) return;
    if (!post.remotePath) {
      set({ posts: get().posts.filter((item) => item.id !== id) });
      try {
        await removePost(id);
      } catch (error) {
        setStorageError(error);
      }
      return;
    }
    const next: Post = {
      ...post,
      deleted: true,
      dirty: true,
      updated: nowInput(),
      localRev: post.localRev + 1,
    };
    set({ posts: get().posts.map((item) => (item.id === id ? next : item)) });
    try {
      await persistPost(next);
    } catch (error) {
      setStorageError(error);
    }
  },

  restoreDeleted: async (id) => {
    const post = get().posts.find((item) => item.id === id);
    if (!post?.deleted) return;
    const next: Post = {
      ...post,
      deleted: false,
      dirty: true,
      updated: nowInput(),
      localRev: post.localRev + 1,
    };
    set({ posts: get().posts.map((item) => (item.id === id ? next : item)) });
    try {
      await persistPost(next);
    } catch (error) {
      setStorageError(error);
    }
  },

  resolveConflict: async (id, resolution) => {
    const state = get();
    const post = state.posts.find((item) => item.id === id);
    if (!post?.conflict) return;
    const conflict = post.conflict;
    const settings = state.settings;

    const removeLocal = async () => {
      try {
        await removePost(id);
      } catch (error) {
        setStorageError(error);
      }
      set({ posts: get().posts.filter((item) => item.id !== id) });
    };

    if (resolution === 'remote') {
      if (conflict.remoteContent === undefined) {
        await removeLocal();
        return;
      }
      if (!conflict.remoteSha) return;
      const remoteStatus: Post['status'] = isArticleMarkdown(conflict.remotePath, normalizeDir(settings.draftsDir))
        ? 'draft'
        : 'published';
      const next = applyRemoteContent(post, conflict.remoteContent, conflict.remotePath, conflict.remoteSha, remoteStatus);
      next.conflict = undefined;
      next.dirty = false;
      next.lastSyncedAt = new Date().toISOString();
      next.localRev = post.localRev + 1;
      set({ posts: get().posts.map((item) => (item.id === id ? next : item)) });
      try {
        await persistPost(next);
      } catch (error) {
        setStorageError(error);
      }
      return;
    }

    let next: Post = { ...post, conflict: undefined, dirty: true, localRev: post.localRev + 1 };
    if (post.deleted) {
      if (conflict.remoteContent === undefined) {
        await removeLocal();
        return;
      }
      next = { ...next, remoteSha: conflict.remoteSha ?? post.remoteSha, deleted: true };
    } else if (conflict.kind === 'deleted') {
      next = { ...next, remotePath: undefined, remoteSha: undefined, deleted: false };
    } else if (conflict.kind === 'path-exists') {
      next = { ...next, remotePath: conflict.remotePath, remoteSha: conflict.remoteSha, deleted: false };
    } else {
      next = { ...next, remotePath: post.remotePath ?? conflict.remotePath, remoteSha: conflict.remoteSha ?? post.remoteSha };
    }
    set({ posts: get().posts.map((item) => (item.id === id ? next : item)) });
    try {
      await persistPost(next);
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
    if (!get().token) throw new Error('需要先填写 GitHub 访问令牌，才能把本地修改提交到博客。');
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
    let push: PushSummary | undefined;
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

  flushNow: flushPendingPostsNow,

  exportSnapshot: buildSnapshot,

  importBackup: async (data: unknown) => {
    const snapshot = validateSnapshot(data);
    await clearPosts();
    if (snapshot.posts.length) await persistPosts(snapshot.posts);
    const meta: StoredMeta = {
      settings: normalizeSettings(snapshot.settings),
      logs: snapshot.logs ?? [],
      lastSyncAt: snapshot.lastSyncAt,
      firstRunDone: true,
      schemaVersion: 1,
    };
    await persistMeta(meta);
    set({
      posts: snapshot.posts,
      settings: meta.settings,
      logs: meta.logs,
      lastSyncAt: meta.lastSyncAt,
      firstRunDone: true,
    });
    await get().checkConnection();
    return { posts: snapshot.posts.length };
  },

  clearLibrary: async () => {
    await clearPosts();
    set({ posts: [], logs: [], lastSyncAt: undefined, firstRunDone: true });
    await saveCurrentMeta();
  },
}));

function validateSnapshot(data: unknown): StudioSnapshot {
  if (!data || typeof data !== 'object') throw new Error('备份文件不是有效的 JSON 对象。');
  const candidate = data as Partial<StudioSnapshot>;
  if (!Array.isArray(candidate.posts)) throw new Error('备份文件中缺少文章列表。');
  if (!candidate.settings || typeof candidate.settings !== 'object') throw new Error('备份文件中缺少设置。');
  const settings = normalizeSettings({ ...DEFAULT_SETTINGS, ...candidate.settings });
  const validation = validateRemoteSettings(settings);
  if (validation) throw new Error(`备份文件中的连接设置无效：${validation}`);

  const posts = candidate.posts.map(rawPostFromBackup);
  return {
    app: candidate.app ?? APP_ID,
    version: candidate.version ?? APP_VERSION,
    exportedAt: candidate.exportedAt ?? new Date().toISOString(),
    settings,
    posts,
    logs: Array.isArray(candidate.logs) ? (candidate.logs as SyncLog[]) : [],
    lastSyncAt: candidate.lastSyncAt,
  };
}

function rawPostFromBackup(value: unknown): Post {
  if (!value || typeof value !== 'object') throw new Error('备份中包含无法识别的文章记录。');
  const raw = value as Partial<Post>;
  if (typeof raw.id !== 'string' || typeof raw.slug !== 'string') {
    throw new Error('备份中的文章缺少 id 或 slug。');
  }
  const base = createEmptyDraft();
  const status = raw.status === 'published' ? 'published' : 'draft';
  return {
    ...base,
    id: raw.id,
    slug: raw.slug,
    title: typeof raw.title === 'string' ? raw.title : '无标题文章',
    description: typeof raw.description === 'string' ? raw.description : '',
    content: typeof raw.content === 'string' ? raw.content : '',
    date: toDateInput(raw.date, new Date()),
    updated: toDateInput(raw.updated, new Date(raw.date ?? Date.now())),
    categories: Array.isArray(raw.categories) ? raw.categories.filter((item): item is string => typeof item === 'string') : [],
    tags: Array.isArray(raw.tags) ? raw.tags.filter((item): item is string => typeof item === 'string') : [],
    status,
    extra: raw.extra && typeof raw.extra === 'object' ? raw.extra : {},
    slugManual: raw.slugManual ?? true,
    deleted: Boolean(raw.deleted),
    dirty: Boolean(raw.dirty),
    remotePath: typeof raw.remotePath === 'string' ? raw.remotePath : undefined,
    remoteSha: typeof raw.remoteSha === 'string' ? raw.remoteSha : undefined,
    lastSyncedAt: typeof raw.lastSyncedAt === 'string' ? raw.lastSyncedAt : undefined,
    conflict: sanitizeConflict(raw.conflict),
    createdAt: typeof raw.createdAt === 'string' ? raw.createdAt : nowInput(),
    localRev: Number.isFinite(raw.localRev) ? Number(raw.localRev) : 0,
    source: 'backup',
  };
}

function sanitizeConflict(value: unknown): PostConflict | undefined {
  if (!value || typeof value !== 'object') return undefined;
  const raw = value as Partial<PostConflict>;
  if (
    raw.kind !== 'modified' &&
    raw.kind !== 'deleted' &&
    raw.kind !== 'path-exists' &&
    raw.kind !== 'delete-modified'
  ) {
    return undefined;
  }
  if (typeof raw.remotePath !== 'string') return undefined;
  return {
    kind: raw.kind,
    message: typeof raw.message === 'string' ? raw.message : '远端内容发生了变化。',
    detectedAt: typeof raw.detectedAt === 'string' ? raw.detectedAt : new Date().toISOString(),
    remotePath: raw.remotePath,
    remoteSha: typeof raw.remoteSha === 'string' ? raw.remoteSha : undefined,
    remoteContent: typeof raw.remoteContent === 'string' ? raw.remoteContent : undefined,
  };
}

export function selectPendingPosts(state: Pick<StudioState, 'posts'>): Post[] {
  return state.posts.filter((post) => post.dirty || post.deleted);
}

export function selectConflictPosts(state: Pick<StudioState, 'posts'>): Post[] {
  return state.posts.filter((post) => Boolean(post.conflict));
}

export function selectCounts(state: Pick<StudioState, 'posts'>): {
  published: number;
  drafts: number;
  pending: number;
  conflicts: number;
  tags: number;
  categories: number;
} {
  const visible = state.posts.filter((post) => !post.deleted);
  const tags = new Set(visible.flatMap((post) => post.tags));
  const categories = new Set(visible.flatMap((post) => post.categories));
  return {
    published: visible.filter((post) => post.status === 'published').length,
    drafts: visible.filter((post) => post.status === 'draft').length,
    pending: countPending(state.posts),
    conflicts: countConflicts(state.posts),
    tags: tags.size,
    categories: categories.size,
  };
}

export { pendingInfo, planPush, postTargetPath, imagePathForFilename, imageUrlForFilename, nowInput };
export type { TreeMutation };
