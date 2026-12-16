import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowDownToLine,
  ArrowUpFromLine,
  CircleCheck,
  CircleX,
  CloudUpload,
  GitBranch,
  History,
  KeyRound,
  RefreshCw,
  RotateCcw,
  Settings,
  TriangleAlert,
} from 'lucide-react';
import { useStudioStore } from '../store/studio';
import { useSyncAction } from '../hooks/useSyncAction';
import { useToast } from '../components/Toast';
import { PageHeader } from '../components/PageHeader';
import { Button } from '../components/Button';
import { ConflictCard } from '../components/ConflictCard';
import { ConnectionPill, Pill } from '../components/StatusPill';
import { openExternal } from '../lib/native';
import { formatDateTime, relativeTime } from '../lib/dates';
import { pendingInfo } from '../lib/sync';
import { cn } from '../lib/cn';

export function SyncCenter() {
  const posts = useStudioStore((state) => state.posts);
  const settings = useStudioStore((state) => state.settings);
  const connection = useStudioStore((state) => state.connection);
  const token = useStudioStore((state) => state.token);
  const logs = useStudioStore((state) => state.logs);
  const lastSyncAt = useStudioStore((state) => state.lastSyncAt);
  const syncing = useStudioStore((state) => state.syncing);
  const syncKind = useStudioStore((state) => state.syncKind);
  const checkConnection = useStudioStore((state) => state.checkConnection);
  const restoreDeleted = useStudioStore((state) => state.restoreDeleted);
  const pullRemote = useStudioStore((state) => state.pullRemote);
  const pushLocal = useStudioStore((state) => state.pushLocal);
  const { run: sync } = useSyncAction();
  const toast = useToast();
  const [checking, setChecking] = useState(false);

  const conflicts = useMemo(() => posts.filter((post) => post.conflict), [posts]);
  const pending = useMemo(
    () =>
      posts
        .filter((post) => (post.dirty || post.deleted) && !post.conflict)
        .sort((a, b) => (a.updated < b.updated ? 1 : -1)),
    [posts],
  );
  const pendingTotal = posts.filter((post) => post.dirty || post.deleted).length;
  const readOnly = !token || connection.mode === 'readonly';

  const runPull = async () => {
    try {
      const result = await pullRemote();
      toast.success('已从 GitHub 拉取', `新增 ${result.added} · 更新 ${result.updated} · 移除 ${result.removed} · 冲突 ${result.conflicts}`);
    } catch (error) {
      toast.error('拉取失败', error instanceof Error ? error.message : '请稍后重试。');
    }
  };

  const runPush = async () => {
    if (!token) return;
    try {
      const result = await pushLocal();
      if (result.conflicts) {
        toast.info('部分内容需要先解决冲突', `已提交其他修改，剩余 ${result.conflicts} 处冲突。`);
      } else if (result.nothingToDo) {
        toast.info('没有需要提交的本地修改');
      } else {
        toast.success('已提交到 GitHub', result.commitSha ? `提交 ${result.commitSha.slice(0, 7)}` : '远端文件已更新。');
      }
    } catch (error) {
      toast.error('提交失败', error instanceof Error ? error.message : '请稍后重试。');
    }
  };

  const handleCheck = async () => {
    setChecking(true);
    try {
      const info = await checkConnection();
      if (info.mode === 'offline' || info.mode === 'error') {
        toast.error('连接检查未通过', info.message);
      } else {
        toast.success('连接正常', info.message);
      }
    } finally {
      setChecking(false);
    }
  };

  const repoUrl = `https://github.com/${settings.repoOwner}/${settings.repoName}/tree/${settings.branch}`;

  return (
    <div className="page">
      <PageHeader
        eyebrow="SYNC CENTRE"
        title="同步中心"
        description="本地优先，GitHub 作为唯一的发布源。一次同步会把本地修改合并成一次提交，再读取远端的最新内容。"
        actions={
          <>
            <Button
              variant="secondary"
              icon={<ArrowDownToLine size={16} />}
              onClick={() => void runPull()}
              disabled={syncing}
            >
              {syncing && syncKind === 'pull' ? '拉取中…' : '仅拉取'}
            </Button>
            <Button
              variant="secondary"
              icon={<ArrowUpFromLine size={16} />}
              onClick={() => void runPush()}
              disabled={syncing || !token}
              title={!token ? '需要先填写 GitHub 访问令牌' : undefined}
            >
              仅推送
            </Button>
            <Button
              variant="primary"
              icon={<RefreshCw size={17} className={syncing ? 'spin' : ''} />}
              onClick={sync}
              disabled={syncing}
            >
              {syncing ? '同步中…' : token ? '立即同步' : '刷新远端'}
            </Button>
          </>
        }
      />

      {readOnly ? (
        <div className="notice-bar notice-bar--action">
          <div>
            <span className="notice-bar__icon"><KeyRound size={17} /></span>
            <span>
              {token
                ? '当前令牌只有读取权限。本地修改会保留，但无法提交到博客。'
                : '当前为只读模式：可以读取公开仓库的文章，但本地修改不会提交到 GitHub。'}
            </span>
          </div>
          <Link to="/settings?focus=token" className="btn btn--secondary btn--sm">
            添加写入令牌
          </Link>
        </div>
      ) : null}

      <div className="sync-layout">
        <div className="sync-main">
          {conflicts.length ? (
            <section className="panel sync-section">
              <div className="panel__head">
                <div>
                  <div className="eyebrow eyebrow--danger">ATTENTION</div>
                  <h2>需要处理 <span className="section-count section-count--danger">{conflicts.length}</span></h2>
                  <p>下面这些文章在本地和 GitHub 上都有变化。先决定保留哪一边，它们会留在本地，直到你处理。</p>
                </div>
              </div>
              <div className="conflict-list">
                {conflicts.map((post) => (
                  <div className="conflict-item" key={post.id}>
                    <div className="conflict-item__head">
                      <Link to={post.deleted ? '/sync' : `/posts/${post.id}`} className="conflict-item__title">
                        {post.title || '无标题文章'}
                      </Link>
                      <PostStatusLabel post={post} />
                    </div>
                    <ConflictCard post={post} />
                  </div>
                ))}
              </div>
            </section>
          ) : null}

          <section className="panel sync-section">
            <div className="panel__head">
              <div>
                <div className="eyebrow">LOCAL CHANGES</div>
                <h2>等待提交 <span className="section-count">{pending.length}</span></h2>
                <p>这些修改目前只存在于这台设备。同步前你仍然可以继续编辑。</p>
              </div>
            </div>
            {pending.length ? (
              <div className="pending-list">
                {pending.map((post) => {
                  const info = pendingInfo(post, settings);
                  return (
                    <div className="pending-row" key={post.id}>
                      <span className={cn('pending-row__mark', post.deleted && 'pending-row__mark--delete')}>
                        {post.deleted ? <TriangleAlert size={16} /> : <CloudUpload size={16} />}
                      </span>
                      <div className="pending-row__body">
                        <div className="pending-row__title">
                          <Link to={post.deleted ? '/sync' : `/posts/${post.id}`}>{post.title || '无标题文章'}</Link>
                          {info ? <Pill tone={post.deleted ? 'danger' : 'warning'} dot>{info.label}</Pill> : null}
                        </div>
                        <div className="pending-row__meta">
                          <span>更新于 {relativeTime(post.updated)}</span>
                          <span>{post.status === 'draft' ? settings.draftsDir : settings.postsDir}</span>
                          {post.remotePath ? <span className="mono">{post.remotePath}</span> : <span>尚未关联远端文件</span>}
                        </div>
                      </div>
                      {post.deleted ? (
                        <Button
                          variant="ghost"
                          size="sm"
                          icon={<RotateCcw size={14} />}
                          onClick={async () => {
                            await restoreDeleted(post.id);
                            toast.success('已撤销删除', '文章已恢复到列表，下次同步不会删除它。');
                          }}
                        >
                          撤销删除
                        </Button>
                      ) : (
                        <Link to={`/posts/${post.id}`} className="text-link text-link--small">
                          继续编辑
                        </Link>
                      )}
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="empty-inline empty-inline--clean">
                <span className="empty-inline__icon"><CircleCheck size={19} /></span>
                <div>
                  <strong>工作区很干净</strong>
                  <p>{conflicts.length ? '处理完上面的冲突后，就可以同步到 GitHub。' : '本地与上次同步的位置一致，没有尚未提交的修改。'}</p>
                </div>
              </div>
            )}
          </section>

          <section className="panel sync-section">
            <div className="panel__head">
              <div>
                <div className="eyebrow">HISTORY</div>
                <h2>同步记录</h2>
                <p>最近 40 次同步与提交记录。</p>
              </div>
            </div>
            {logs.length ? (
              <div className="log-list">
                {logs.map((log) => (
                  <div className={cn('log-row', log.ok ? 'is-ok' : 'is-error')} key={log.id}>
                    <span className="log-row__icon">
                      {log.ok ? <CircleCheck size={17} /> : <CircleX size={17} />}
                    </span>
                    <div className="log-row__body">
                      <div className="log-row__title">
                        <strong>{log.summary}</strong>
                        <span className="log-row__time">{relativeTime(log.at)}</span>
                      </div>
                      {log.detail ? <p>{log.detail}</p> : null}
                      <span className="log-row__kind">{kindLabel(log.kind)} · {formatDateTime(log.at)}</span>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <p className="panel__empty">还没有同步记录。第一次同步后，这里会记录每次提交与拉取。</p>
            )}
          </section>
        </div>

        <aside className="sync-side">
          <section className="panel connection-panel">
            <div className="panel__head panel__head--compact">
              <div>
                <div className="eyebrow">REPOSITORY</div>
                <h2>当前连接</h2>
              </div>
              <ConnectionPill connection={connection} />
            </div>
            <div className="connection-panel__repo">
              <div className="connection-panel__avatar" aria-hidden="true">
                <GitBranch size={19} />
              </div>
              <div>
                <strong>{settings.repoOwner}/{settings.repoName}</strong>
                <span>{settings.branch} · {settings.postsDir}</span>
              </div>
            </div>
            <p className="connection-panel__message">{connection.message ?? '连接正常。'}</p>
            <dl className="connection-facts">
              <div>
                <dt>写入令牌</dt>
                <dd>{token ? '已安全保存' : '未填写'}</dd>
              </div>
              <div>
                <dt>最近检查</dt>
                <dd>{connection.checkedAt ? relativeTime(connection.checkedAt) : '—'}</dd>
              </div>
              <div>
                <dt>待提交</dt>
                <dd>{pendingTotal} 项</dd>
              </div>
              <div>
                <dt>冲突</dt>
                <dd className={conflicts.length ? 'text-danger' : undefined}>{conflicts.length} 项</dd>
              </div>
              <div>
                <dt>上次同步</dt>
                <dd>{lastSyncAt ? formatDateTime(lastSyncAt) : '尚未同步'}</dd>
              </div>
            </dl>
            <div className="connection-panel__actions">
              <Button
                variant="secondary"
                size="sm"
                icon={<RefreshCw size={14} className={checking ? 'spin' : ''} />}
                onClick={() => void handleCheck()}
                disabled={checking || connection.mode === 'checking'}
              >
                {checking || connection.mode === 'checking' ? '检查中…' : '检查连接'}
              </Button>
              <Link to="/settings" className="btn btn--ghost btn--sm">
                <Settings size={14} /> 连接设置
              </Link>
              <Button
                variant="ghost"
                size="sm"
                onClick={() => openExternal(repoUrl)}
                title="在 GitHub 打开写作分支"
              >
                在 GitHub 查看
              </Button>
            </div>
          </section>

          <section className="panel how-panel">
            <div className="eyebrow">HOW IT WORKS</div>
            <h2>一次同步做什么</h2>
            <ol className="how-list">
              <li>
                <span>01</span>
                <div>
                  <strong>提交本地修改</strong>
                  <p>把新建、编辑、移动和删除合并成一次 Git 提交。所有改动是原子的。</p>
                </div>
              </li>
              <li>
                <span>02</span>
                <div>
                  <strong>读取远端变化</strong>
                  <p>读取 <code>{settings.branch}</code> 分支的文章，更新本机副本并发现冲突。</p>
                </div>
              </li>
              <li>
                <span>03</span>
                <div>
                  <strong>GitHub Actions 发布</strong>
                  <p>普通文章写入 <code>{settings.postsDir}</code>，草稿写入 <code>{settings.draftsDir}</code>。</p>
                </div>
              </li>
            </ol>
            <div className="how-panel__foot">
              <History size={14} /> 本地修改不会自动上传，所有提交都由你发起。
            </div>
          </section>
        </aside>
      </div>
    </div>
  );
}

function kindLabel(kind: 'pull' | 'push' | 'sync'): string {
  if (kind === 'pull') return '拉取';
  if (kind === 'push') return '提交';
  return '同步';
}

function PostStatusLabel({ post }: { post: { deleted: boolean; status: string } }) {
  if (post.deleted) return <Pill tone="danger">待删除</Pill>;
  return post.status === 'published' ? <Pill tone="success">已发布</Pill> : <Pill tone="neutral">草稿</Pill>;
}
