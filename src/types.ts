export type PostStatus = 'draft' | 'published';
export type ThemePreference = 'system' | 'light' | 'dark';
export type SiteWorkspaceId = 'blog' | 'site';

export type ConflictKind = 'modified' | 'deleted' | 'path-exists' | 'delete-modified';

export interface PostConflict {
  kind: ConflictKind;
  message: string;
  detectedAt: string;
  /** The remote path that conflicted (target path, or old path for deleted/moved posts). */
  remotePath: string;
  remoteSha?: string;
  remoteContent?: string;
}

export interface Post {
  id: string;
  slug: string;
  title: string;
  description: string;
  content: string;
  /** Local datetime without timezone, shaped as YYYY-MM-DDTHH:mm. */
  date: string;
  updated: string;
  categories: string[];
  tags: string[];
  status: PostStatus;
  /** Unknown front matter fields preserved across round trips. */
  extra: Record<string, unknown>;
  slugManual: boolean;
  deleted: boolean;
  /** True when local content has not been committed to GitHub yet. */
  dirty: boolean;
  remotePath?: string;
  remoteSha?: string;
  lastSyncedAt?: string;
  conflict?: PostConflict;
  createdAt: string;
  /** Bumped on each user edit so an in-flight sync never clears fresh local changes. */
  localRev: number;
  source: 'local' | 'github' | 'backup';
}

export interface RepoConnection {
  repoOwner: string;
  repoName: string;
  branch: string;
}

export interface BlogSettings extends RepoConnection {
  siteTitle: string;
  siteUrl: string;
  postsDir: string;
  draftsDir: string;
  imagesDir: string;
  theme: ThemePreference;
}

/** Settings for a hand-written HTML site such as yunmo-site. */
export interface StaticSettings extends RepoConnection {
  siteTitle: string;
  siteUrl: string;
  notesDir: string;
  theme: ThemePreference;
}

/** A single editable HTML document in a static site repository. */
export interface StaticPage {
  id: string;
  /** Repository-relative path, e.g. index.html or notes/hello-yunmo.html. */
  path: string;
  title: string;
  description: string;
  content: string;
  /** Local datetime without timezone, shaped as YYYY-MM-DDTHH:mm. */
  updated: string;
  dirty: boolean;
  deleted: boolean;
  remoteSha?: string;
  lastSyncedAt?: string;
  conflict?: PostConflict;
  createdAt: string;
  /** Bumped on each user edit so an in-flight sync never clears fresh local changes. */
  localRev: number;
  source: 'local' | 'github' | 'backup';
}

export interface SyncLog {
  id: string;
  at: string;
  kind: 'pull' | 'push' | 'sync';
  ok: boolean;
  summary: string;
  detail?: string;
}

export type ConnectionMode = 'checking' | 'write' | 'readonly' | 'public' | 'offline' | 'error';

export interface ConnectionInfo {
  mode: ConnectionMode;
  label: string;
  message?: string;
  checkedAt?: string;
  hasToken: boolean;
}

export interface RepoInfo {
  owner: string;
  name: string;
  fullName: string;
  private: boolean;
  defaultBranch: string;
  canPush: boolean;
}

export interface RemoteTreeEntry {
  path: string;
  sha: string;
  type: 'blob' | 'tree' | 'commit';
  size?: number;
}

export interface RemoteTree {
  sha: string;
  entries: RemoteTreeEntry[];
  truncated: boolean;
  headSha: string;
}

export interface PushAction {
  postId: string;
  kind: 'create' | 'update' | 'move' | 'delete';
  title: string;
  targetPath?: string;
  oldPath?: string;
}

export interface StaticPushAction {
  pageId: string;
  kind: 'create' | 'update' | 'delete';
  title: string;
  path: string;
}

export interface StaticPushSummary {
  committed: number;
  deleted: number;
  conflicts: number;
  commitSha?: string;
  actions: StaticPushAction[];
  nothingToDo: boolean;
}

export interface PullSummary {
  added: number;
  updated: number;
  removed: number;
  conflicts: number;
  unchanged: number;
  total: number;
}

export interface PushSummary {
  committed: number;
  deleted: number;
  conflicts: number;
  commitSha?: string;
  actions: PushAction[];
  nothingToDo: boolean;
}
