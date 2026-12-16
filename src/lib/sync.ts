import type {
  BlogSettings,
  Post,
  PostConflict,
  PushAction,
  RemoteTree,
} from '../types';
import { serializePost } from './frontmatter';
import { normalizeDir, postTargetPath, repoPath } from './paths';

export interface TreeMutation {
  path: string;
  mode: '100644';
  type: 'blob';
  content?: string;
  sha?: string | null;
}

export interface PlanConflict {
  postId: string;
  conflict: PostConflict;
  /** A blob path whose content should be fetched so the user can inspect it. */
  fetchRemotePath?: string;
  fetchRemoteSha?: string;
}

export interface PushPlan {
  entries: TreeMutation[];
  actions: PushAction[];
  conflicts: PlanConflict[];
  commitMessage?: string;
}

function conflictFor(
  post: Post,
  kind: PostConflict['kind'],
  remotePath: string,
  remoteSha: string | undefined,
  fetchRemoteSha: string | undefined,
): PlanConflict {
  const messages: Record<PostConflict['kind'], string> = {
    modified: '这篇文章在 GitHub 上也有新的修改。',
    deleted: 'GitHub 上找不到这个文件，它可能已在别处被删除或移动。',
    'path-exists': 'GitHub 上已经存在同名文件。',
    'delete-modified': '准备删除的文章在 GitHub 上有了新的修改。',
  };
  return {
    postId: post.id,
    conflict: {
      kind,
      message: messages[kind],
      detectedAt: new Date().toISOString(),
      remotePath,
      remoteSha,
    },
    fetchRemotePath: fetchRemoteSha ? remotePath : undefined,
    fetchRemoteSha,
  };
}

export function commitMessageFor(actions: PushAction[]): string {
  if (actions.length === 1) {
    const action = actions[0];
    if (action.kind === 'delete') return `content: 删除文章《${action.title}》`;
    if (action.kind === 'create') return `content: 新增文章《${action.title}》`;
    if (action.kind === 'move') return `content: 移动文章《${action.title}》`;
    return `content: 更新文章《${action.title}》`;
  }
  return `content: 同步 ${actions.length} 篇来自云墨博客工作台的文章`;
}

/**
 * Diff local intent against the current branch tree and produce one atomic tree
 * mutation. This is deliberately pure so conflict behaviour is unit-testable.
 */
export function planPush(posts: Post[], tree: RemoteTree, settings: BlogSettings): PushPlan {
  const treeMap = new Map<string, string>();
  for (const entry of tree.entries) {
    if (entry.type === 'blob') treeMap.set(entry.path, entry.sha);
  }

  const entries: TreeMutation[] = [];
  const actions: PushAction[] = [];
  const conflicts: PlanConflict[] = [];

  for (const post of posts) {
    if (!post.deleted && !post.dirty) continue;

    if (post.deleted) {
      if (!post.remotePath) continue;
      const oldSha = treeMap.get(post.remotePath);
      if (!oldSha) {
        // The remote file is already gone; drop the local tombstone.
        actions.push({
          postId: post.id,
          kind: 'delete',
          title: post.title,
          oldPath: post.remotePath,
        });
        continue;
      }
      if (oldSha !== post.remoteSha) {
        conflicts.push(conflictFor(post, 'delete-modified', post.remotePath, oldSha, oldSha));
        continue;
      }
      entries.push({ path: post.remotePath, mode: '100644', type: 'blob', sha: null });
      actions.push({
        postId: post.id,
        kind: 'delete',
        title: post.title,
        oldPath: post.remotePath,
      });
      continue;
    }

    const targetPath = postTargetPath(post, settings);
    const targetSha = treeMap.get(targetPath);
    const oldPath = post.remotePath;

    if (oldPath && oldPath !== targetPath) {
      const oldSha = treeMap.get(oldPath);
      if (!oldSha) {
        conflicts.push(conflictFor(post, 'deleted', oldPath, undefined, undefined));
        continue;
      }
      if (oldSha !== post.remoteSha) {
        conflicts.push(conflictFor(post, 'modified', oldPath, oldSha, oldSha));
        continue;
      }
      if (targetSha) {
        conflicts.push(conflictFor(post, 'path-exists', targetPath, targetSha, targetSha));
        continue;
      }
      entries.push({ path: oldPath, mode: '100644', type: 'blob', sha: null });
      entries.push({
        path: targetPath,
        mode: '100644',
        type: 'blob',
        content: serializePost(post),
      });
      actions.push({
        postId: post.id,
        kind: 'move',
        title: post.title,
        targetPath,
        oldPath,
      });
      continue;
    }

    if (oldPath) {
      if (!targetSha) {
        conflicts.push(conflictFor(post, 'deleted', targetPath, undefined, undefined));
        continue;
      }
      if (targetSha !== post.remoteSha) {
        conflicts.push(conflictFor(post, 'modified', targetPath, targetSha, targetSha));
        continue;
      }
      entries.push({
        path: targetPath,
        mode: '100644',
        type: 'blob',
        content: serializePost(post),
      });
      actions.push({
        postId: post.id,
        kind: 'update',
        title: post.title,
        targetPath,
      });
      continue;
    }

    if (targetSha) {
      conflicts.push(conflictFor(post, 'path-exists', targetPath, targetSha, targetSha));
      continue;
    }
    entries.push({
      path: targetPath,
      mode: '100644',
      type: 'blob',
      content: serializePost(post),
    });
    actions.push({
      postId: post.id,
      kind: 'create',
      title: post.title,
      targetPath,
    });
  }

  return {
    entries,
    actions,
    conflicts,
    commitMessage: actions.length ? commitMessageFor(actions) : undefined,
  };
}

export interface PendingInfo {
  kind: 'new' | 'modified' | 'moved' | 'delete';
  label: string;
}

/** Describe what the next push will do, for list rows and the sync centre. */
export function pendingInfo(post: Post, settings: BlogSettings): PendingInfo | null {
  if (!post.dirty && !post.deleted) return null;
  if (post.deleted) return { kind: 'delete', label: '待删除' };
  if (!post.remotePath) return { kind: 'new', label: '本地新建' };
  const target = postTargetPath(post, settings);
  if (target !== post.remotePath) return { kind: 'moved', label: '待移动' };
  return { kind: 'modified', label: '待更新' };
}

export function countPending(posts: Post[]): number {
  return posts.filter((post) => post.dirty || post.deleted).length;
}

export function countConflicts(posts: Post[]): number {
  return posts.filter((post) => Boolean(post.conflict)).length;
}

export function isRemoteLocationSettings(settings: BlogSettings): string {
  return repoPath(normalizeDir(settings.postsDir), normalizeDir(settings.draftsDir));
}

export interface RemoteSnapshot {
  tree: RemoteTree;
  map: Map<string, string>;
}
