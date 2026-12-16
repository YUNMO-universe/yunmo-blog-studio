import type { RemoteTree, RemoteTreeEntry, RepoConnection, RepoInfo } from '../types';
import { normalizeDir, repoPath } from './paths';

const API_BASE = 'https://api.github.com';
const API_VERSION = '2022-11-28';

export type GitHubErrorCode =
  | 'NETWORK'
  | 'TIMEOUT'
  | 'BAD_TOKEN'
  | 'RATE_LIMIT'
  | 'FORBIDDEN'
  | 'NOT_FOUND'
  | 'CONFLICT'
  | 'VALIDATION'
  | 'TRUNCATED'
  | 'UNKNOWN';

export class GitHubError extends Error {
  code: GitHubErrorCode;
  status?: number;
  detail?: string;

  constructor(code: GitHubErrorCode, message: string, options: { status?: number; detail?: string } = {}) {
    super(message);
    this.name = 'GitHubError';
    this.code = code;
    this.status = options.status;
    this.detail = options.detail;
  }
}

export function explainGitHubError(error: unknown): string {
  if (error instanceof GitHubError) {
    if (error.code === 'BAD_TOKEN') return 'GitHub 令牌无效或已过期，请到「设置 → GitHub 连接」更新令牌。';
    if (error.code === 'RATE_LIMIT') {
      return 'GitHub API 请求次数已达上限。请稍后再试，或填写个人访问令牌以获得更高的限额。';
    }
    if (error.code === 'FORBIDDEN') return '当前令牌没有执行此操作的权限。请确认它拥有该仓库 Contents 的读写权限。';
    if (error.code === 'NOT_FOUND') return '没有找到仓库或分支。请检查连接设置；私有仓库还需要令牌。';
    if (error.code === 'CONFLICT') return '远端内容已经变化。本次操作未提交，请重新同步后再处理。';
    return error.message;
  }
  if (error instanceof Error) return error.message;
  return '发生了未知错误。';
}

export interface GitHubClientOptions {
  fetchImpl?: typeof fetch;
}

interface RequestOptions {
  method?: 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE';
  body?: unknown;
  timeoutMs?: number;
}

interface GitHubResponse<T> {
  data: T;
  response: Response;
}

function encodeSegment(value: string): string {
  return encodeURIComponent(value);
}

function getBaseHeaders(token: string | null): Record<string, string> {
  return {
    Accept: 'application/vnd.github+json',
    'X-GitHub-Api-Version': API_VERSION,
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
  };
}

export class GitHubClient {
  readonly settings: RepoConnection;
  readonly token: string | null;
  private readonly fetchImpl: typeof fetch;

  constructor(settings: RepoConnection, token: string | null, options: GitHubClientOptions = {}) {
    this.settings = settings;
    this.token = token || null;
    this.fetchImpl = options.fetchImpl ?? fetch.bind(globalThis);
  }

  private get repoBase(): string {
    return `/repos/${encodeSegment(this.settings.repoOwner)}/${encodeSegment(this.settings.repoName)}`;
  }

  private async request<T>(path: string, options: RequestOptions = {}): Promise<GitHubResponse<T>> {
    const method = options.method ?? 'GET';
    const headers = getBaseHeaders(this.token);
    if (options.body !== undefined) headers['Content-Type'] = 'application/json';
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), options.timeoutMs ?? 25000);

    let response: Response;
    try {
      response = await this.fetchImpl(`${API_BASE}${path}`, {
        method,
        headers,
        body: options.body === undefined ? undefined : JSON.stringify(options.body),
        signal: controller.signal,
      });
    } catch (error) {
      clearTimeout(timeout);
      if ((error as Error)?.name === 'AbortError') {
        throw new GitHubError('TIMEOUT', '连接 GitHub 超时，请检查网络后重试。');
      }
      throw new GitHubError('NETWORK', '无法连接 GitHub，请检查网络后重试。');
    }
    clearTimeout(timeout);

    const text = await response.text();
    let data: unknown = undefined;
    if (text) {
      try {
        data = JSON.parse(text);
      } catch {
        data = text;
      }
    }
    if (!response.ok) {
      const payload = data as { message?: string; documentation_url?: string } | undefined;
      const message = payload?.message || `GitHub 返回了 ${response.status}`;
      const detail = payload?.documentation_url;
      if (response.status === 401) {
        throw new GitHubError('BAD_TOKEN', 'GitHub 令牌无效或已过期。', { status: response.status, detail });
      }
      if (
        (response.status === 403 || response.status === 429) &&
        (response.headers.get('x-ratelimit-remaining') === '0' || /rate limit/i.test(message))
      ) {
        throw new GitHubError('RATE_LIMIT', 'GitHub API 请求次数已达上限。', { status: response.status, detail });
      }
      if (response.status === 403) {
        throw new GitHubError('FORBIDDEN', '没有权限访问该资源。', { status: response.status, detail });
      }
      if (response.status === 404) {
        throw new GitHubError('NOT_FOUND', '没有找到该资源。', { status: response.status, detail });
      }
      if (response.status === 409) {
        throw new GitHubError('CONFLICT', '远端内容已更新，请重新同步。', { status: response.status, detail });
      }
      if (response.status === 422) {
        throw new GitHubError('VALIDATION', 'GitHub 拒绝了本次更新：远端可能已经变化。', {
          status: response.status,
          detail,
        });
      }
      throw new GitHubError('UNKNOWN', message, { status: response.status, detail });
    }
    return { data: data as T, response };
  }

  async getRepoInfo(): Promise<RepoInfo> {
    const { data } = await this.request<{
      full_name: string;
      private: boolean;
      default_branch: string;
      permissions?: { push?: boolean; admin?: boolean; maintain?: boolean };
    }>(`/repos/${encodeSegment(this.settings.repoOwner)}/${encodeSegment(this.settings.repoName)}`);
    return {
      owner: this.settings.repoOwner,
      name: this.settings.repoName,
      fullName: data.full_name,
      private: data.private,
      defaultBranch: data.default_branch,
      canPush: Boolean(data.permissions?.push),
    };
  }

  async getBranch(): Promise<{ headSha: string; treeSha: string }> {
    try {
      const { data } = await this.request<{
        commit: { sha: string; commit: { tree: { sha: string } } };
      }>(`${this.repoBase}/branches/${encodeSegment(this.settings.branch)}`);
      return { headSha: data.commit.sha, treeSha: data.commit.commit.tree.sha };
    } catch (error) {
      if (error instanceof GitHubError && error.code === 'NOT_FOUND') {
        throw new GitHubError('NOT_FOUND', `分支「${this.settings.branch}」不存在，或当前令牌无法访问。`, {
          status: 404,
        });
      }
      throw error;
    }
  }

  async getTree(): Promise<RemoteTree> {
    const { headSha, treeSha } = await this.getBranch();
    const { data } = await this.request<{
      sha: string;
      truncated: boolean;
      tree: Array<{ path: string; sha: string; type: RemoteTreeEntry['type']; size?: number }>;
    }>(`${this.repoBase}/git/trees/${treeSha}?recursive=1`, { timeoutMs: 40000 });
    if (data.truncated) {
      throw new GitHubError('TRUNCATED', '仓库文件过多，GitHub 无法一次返回完整目录树。', { detail: 'tree truncated' });
    }
    return {
      sha: data.sha || treeSha,
      headSha,
      truncated: Boolean(data.truncated),
      entries: data.tree.map((entry) => ({
        path: entry.path,
        sha: entry.sha,
        type: entry.type,
        size: entry.size,
      })),
    };
  }

  async getBlobText(sha: string): Promise<string> {
    const { data } = await this.request<{ content: string; encoding: string }>(
      `${this.repoBase}/git/blobs/${encodeURIComponent(sha)}`,
      { timeoutMs: 40000 },
    );
    if (data.encoding === 'utf-8') return data.content;
    if (data.encoding !== 'base64') {
      throw new GitHubError('UNKNOWN', `不支持的 GitHub 文件编码：${data.encoding}`);
    }
    return decodeBase64(data.content);
  }

  async putFile(path: string, base64Content: string, message: string): Promise<{ path: string; sha?: string }> {
    const { data } = await this.request<{ content: { path: string; sha: string } }>(
      `${this.repoBase}/contents/${encodeSegmentPath(repoPath(path))}`,
      {
        method: 'PUT',
        body: {
          message,
          content: base64Content,
          branch: this.settings.branch,
        },
        timeoutMs: 45000,
      },
    );
    return { path: data.content.path, sha: data.content.sha };
  }

  async createTree(
    baseTree: string,
    entries: Array<{
      path: string;
      mode: '100644';
      type: 'blob';
      content?: string;
      sha?: string | null;
    }>,
  ): Promise<{ sha: string; tree: Array<{ path: string; sha?: string }> }> {
    const { data } = await this.request<{
      sha: string;
      tree: Array<{ path: string; sha?: string; type?: string }>;
    }>(`${this.repoBase}/git/trees`, {
      method: 'POST',
      body: { base_tree: baseTree, tree: entries },
      timeoutMs: 45000,
    });
    return { sha: data.sha, tree: data.tree };
  }

  async createCommit(message: string, tree: string, parents: string[]): Promise<{ sha: string }> {
    const { data } = await this.request<{ sha: string }>(`${this.repoBase}/git/commits`, {
      method: 'POST',
      body: { message, tree, parents },
    });
    return { sha: data.sha };
  }

  async updateBranchRef(sha: string): Promise<void> {
    await this.request<{ object: { sha: string } }>(
      `${this.repoBase}/git/refs/heads/${encodeSegment(this.settings.branch)}`,
      {
        method: 'PATCH',
        body: { sha, force: false },
      },
    );
  }
}

function encodeSegmentPath(path: string): string {
  return path
    .split('/')
    .map((part) => encodeURIComponent(part))
    .join('/');
}

export function decodeBase64(value: string): string {
  const binary = atob(value.replace(/\n/g, ''));
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
  return new TextDecoder().decode(bytes);
}

export function encodeBase64Text(value: string): string {
  const bytes = new TextEncoder().encode(value);
  return bytesToBase64(bytes);
}

export function bytesToBase64(bytes: Uint8Array): string {
  let binary = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(binary);
}

export function isLikelyNetworkError(error: unknown): boolean {
  if (error instanceof GitHubError) return error.code === 'NETWORK' || error.code === 'TIMEOUT';
  if (error instanceof TypeError) return true;
  if (error instanceof DOMException && error.name === 'AbortError') return true;
  return false;
}
