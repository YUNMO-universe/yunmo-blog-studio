import type {
  PostConflict,
  RemoteTree,
  StaticPage,
  StaticPushAction,
  StaticPushSummary,
} from '../types';
import type { TreeMutation } from './sync';

export interface StaticPlanConflict {
  pageId: string;
  conflict: PostConflict;
  fetchRemotePath?: string;
  fetchRemoteSha?: string;
}

export interface StaticPushPlan {
  entries: TreeMutation[];
  actions: StaticPushAction[];
  conflicts: StaticPlanConflict[];
  commitMessage?: string;
}

function conflictFor(
  page: StaticPage,
  kind: PostConflict['kind'],
  remoteSha: string | undefined,
  fetchRemoteSha: string | undefined,
): StaticPlanConflict {
  const messages: Record<PostConflict['kind'], string> = {
    modified: '这个页面在 GitHub 上也有新的修改。',
    deleted: 'GitHub 上找不到这个文件，它可能已在别处被删除或移动。',
    'path-exists': 'GitHub 上已经存在同名文件。',
    'delete-modified': '准备删除的页面在 GitHub 上有了新的修改。',
  };
  return {
    pageId: page.id,
    conflict: {
      kind,
      message: messages[kind],
      detectedAt: new Date().toISOString(),
      remotePath: page.path,
      remoteSha,
    },
    fetchRemotePath: fetchRemoteSha ? page.path : undefined,
    fetchRemoteSha,
  };
}

function commitMessageFor(actions: StaticPushAction[]): string {
  if (actions.length === 1) {
    const action = actions[0];
    if (action.kind === 'delete') return `content: 删除页面 ${action.path}`;
    if (action.kind === 'create') return `content: 新增页面 ${action.path}`;
    return `content: 更新页面 ${action.path}`;
  }
  return `content: 同步 ${actions.length} 个个人站页面`;
}

/**
 * Build one atomic tree mutation for HTML pages. Every page owns its repository
 * path, so edits never move files; deletes and creates share the same commit.
 */
export function planStaticPush(pages: StaticPage[], tree: RemoteTree): StaticPushPlan {
  const treeMap = new Map<string, string>();
  for (const entry of tree.entries) if (entry.type === 'blob') treeMap.set(entry.path, entry.sha);

  const entries: TreeMutation[] = [];
  const actions: StaticPushAction[] = [];
  const conflicts: StaticPlanConflict[] = [];

  for (const page of pages) {
    if (!page.dirty && !page.deleted) continue;

    if (page.deleted) {
      const oldSha = treeMap.get(page.path);
      if (!oldSha) {
        actions.push({ pageId: page.id, kind: 'delete', title: page.title, path: page.path });
        continue;
      }
      if (oldSha !== page.remoteSha) {
        conflicts.push(conflictFor(page, 'delete-modified', oldSha, oldSha));
        continue;
      }
      entries.push({ path: page.path, mode: '100644', type: 'blob', sha: null });
      actions.push({ pageId: page.id, kind: 'delete', title: page.title, path: page.path });
      continue;
    }

    const targetSha = treeMap.get(page.path);
    if (page.remoteSha) {
      if (!targetSha) {
        conflicts.push(conflictFor(page, 'deleted', undefined, undefined));
        continue;
      }
      if (targetSha !== page.remoteSha) {
        conflicts.push(conflictFor(page, 'modified', targetSha, targetSha));
        continue;
      }
      entries.push({ path: page.path, mode: '100644', type: 'blob', content: page.content });
      actions.push({ pageId: page.id, kind: 'update', title: page.title, path: page.path });
      continue;
    }

    if (targetSha) {
      conflicts.push(conflictFor(page, 'path-exists', targetSha, targetSha));
      continue;
    }
    entries.push({ path: page.path, mode: '100644', type: 'blob', content: page.content });
    actions.push({ pageId: page.id, kind: 'create', title: page.title, path: page.path });
  }

  return {
    entries,
    actions,
    conflicts,
    commitMessage: actions.length ? commitMessageFor(actions) : undefined,
  };
}

export function staticPendingInfo(page: StaticPage): { kind: 'new' | 'modified' | 'delete'; label: string } | null {
  if (!page.dirty && !page.deleted) return null;
  if (page.deleted) return { kind: 'delete', label: '待删除' };
  if (!page.remoteSha) return { kind: 'new', label: '新建页面' };
  return { kind: 'modified', label: '待更新' };
}

export function staticSummaryFromPlan(plan: StaticPushPlan): Omit<StaticPushSummary, 'commitSha'> {
  return {
    committed: plan.actions.filter((action) => action.kind !== 'delete').length,
    deleted: plan.actions.filter((action) => action.kind === 'delete').length,
    conflicts: plan.conflicts.length,
    actions: plan.actions,
    nothingToDo: plan.actions.length === 0 && plan.conflicts.length === 0,
  };
}
