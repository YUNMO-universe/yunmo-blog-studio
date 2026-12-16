import type { ConnectionInfo, RepoConnection } from '../types';
import { GitHubClient, GitHubError, explainGitHubError, isLikelyNetworkError } from './github';

export const EMPTY_CONNECTION: ConnectionInfo = {
  mode: 'checking',
  label: '检查中',
  hasToken: false,
};

export const CONNECTION_LABELS: Record<ConnectionInfo['mode'], string> = {
  checking: '检查中',
  write: '可读写',
  readonly: '只读令牌',
  public: '公开读取',
  offline: '离线',
  error: '连接异常',
};

export async function inspectConnection(
  settings: RepoConnection,
  token: string | null,
  validation: string | null,
): Promise<ConnectionInfo> {
  const hasToken = Boolean(token);
  if (validation) {
    return {
      mode: 'error',
      label: CONNECTION_LABELS.error,
      message: validation,
      checkedAt: new Date().toISOString(),
      hasToken,
    };
  }
  try {
    const client = new GitHubClient(settings, token);
    const repo = await client.getRepoInfo();
    if (token && repo.canPush) {
      return { mode: 'write', label: CONNECTION_LABELS.write, hasToken: true, checkedAt: new Date().toISOString() };
    }
    if (token) {
      return {
        mode: 'readonly',
        label: CONNECTION_LABELS.readonly,
        hasToken: true,
        checkedAt: new Date().toISOString(),
        message: '当前令牌可以读取，但没有写入 Contents 的权限。',
      };
    }
    return {
      mode: 'public',
      label: CONNECTION_LABELS.public,
      hasToken: false,
      checkedAt: new Date().toISOString(),
      message: '公开仓库可不登录读取；写入需要 GitHub 访问令牌。',
    };
  } catch (error) {
    const offline =
      isLikelyNetworkError(error) ||
      (error instanceof GitHubError && error.code === 'UNKNOWN' && (typeof navigator === 'undefined' || !navigator.onLine));
    return {
      mode: offline ? 'offline' : 'error',
      label: offline ? CONNECTION_LABELS.offline : CONNECTION_LABELS.error,
      message: explainGitHubError(error),
      checkedAt: new Date().toISOString(),
      hasToken,
    };
  }
}
