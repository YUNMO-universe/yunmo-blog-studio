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
import { useStaticStore } from '../store/staticStudio';
import { useStaticSyncAction } from '../hooks/useStaticSyncAction';
import { useToast } from '../components/Toast';
import { PageHeader } from '../components/PageHeader';
import { Button } from '../components/Button';
import { StaticConflictCard } from '../components/StaticConflictCard';
import { ConnectionPill, Pill } from '../components/StatusPill';
import { openExternal } from '../lib/native';
import { formatDateTime, relativeTime } from '../lib/dates';
import { staticPendingInfo } from '../lib/staticSync';
import { cn } from '../lib/cn';
import type { StaticPage } from '../types';

export function StaticSyncCenter() {
  const pages = useStaticStore((state) => state.pages);
  const settings = useStaticStore((state) => state.settings);
  const connection = useStaticStore((state) => state.connection);
  const token = useStaticStore((state) => state.token);
  const logs = useStaticStore((state) => state.logs);
  const lastSyncAt = useStaticStore((state) => state.lastSyncAt);
  const syncing = useStaticStore((state) => state.syncing);
  const syncKind = useStaticStore((state) => state.syncKind);
  const checkConnection = useStaticStore((state) => state.checkConnection);
  const restoreDeleted = useStaticStore((state) => state.restoreDeleted);
  const pullRemote = useStaticStore((state) => state.pullRemote);
  const pushLocal = useStaticStore((state) => state.pushLocal);
  const { run: sync } = useStaticSyncAction();
  const toast = useToast();
  const [checking, setChecking] = useState(false);

  const conflicts = useMemo(() => pages.filter((page) => page.conflict), [pages]);
  const pending = useMemo(
    () => pages.filter((page) => (page.dirty || page.deleted) && !page.conflict).sort((a, b) => (a.updated < b.updated ? 1 : -1)),
    [pages],
  );
  const pendingTotal = pages.filter((page) => page.dirty || page.deleted).length;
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
        description="页面在本地优先编辑，GitHub 是唯一的发布源。一次同步会把所有本地修改合并成一次提交，再读取远端最新的 HTML。"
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
                ? '当前令牌只有读取权限。本地页面修改会保留，但无法提交到个人站。'
                : '当前为只读模式：可以读取公开仓库中的 HTML 页面，但本地修改不会提交到 GitHub。'}
            </span>
          </div>
          <Link to="/site/settings?focus=token" className="btn btn--secondary btn--sm">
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
                  <p>下面这些页面在本地和 GitHub 上都有变化。先决定保留哪一边，它们会留在本地，直到你处理。</p>
                </div>
              </div>
              <div className="conflict-list">
                {conflicts.map((page) => (
                  <div className="conflict-item" key={page.id}>
                    <div className="conflict-item__head">
                      <Link to={page.deleted ? '/site/sync' : `/site/pages/${page.id}`} className="conflict-item__title">
                        {page.title || page.path}
                      </Link>
                      <PageStatusLabel page={page} />
                    </div>
                    <StaticConflictCard page={page} />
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
                {pending.map((page) => {
                  const info = staticPendingInfo(page);
                  return (
                    <div className="pending-row" key={page.id}>
                      <span className={cn('pending-row__mark', page.deleted && 'pending-row__mark--delete')}>
                        {page.deleted ? <TriangleAlert size={16} /> : <CloudUpload size={16} />}
                      </span>
                      <div className="pending-row__body">
                        <div className="pending-row__title">
                          <Link to={page.deleted ? '/site/sync' : `/site/pages/${page.id}`}>{page.title || page.path}</Link>
                          {info ? <Pill tone={page.deleted ? 'danger' : 'warning'} dot>{info.label}</Pill> : null}
                        </div>
                        <div className="pending-row__meta">
                          <span>更新于 {relativeTime(page.updated)}</span>
                          {page.remoteSha ? <span className="mono">{page.path}</span> : <span>尚未关联远端文件</span>}
                        </div>
                      </div>
                      {page.deleted ? (
                        <Button
                          variant="ghost"
                          size="sm"
                          icon={<RotateCcw size={14} />}
                          onClick={async () => {
                            await restoreDeleted(page.id);
                            toast.success('已撤销删除', '页面已恢复到列表，下次同步不会删除它。');
                          }}
                        >
                          撤销删除
                        </Button>
                      ) : (
                        <Link to={`/site/pages/${page.id}`} className="text-link text-link--small">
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
                  <p>{conflicts.length ? '处理完上面的冲突后，就可以同步到 GitHub。' : '本地页面与上次同步的位置一致，没有尚未提交的修改。'}</p>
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
                <span>{settings.branch} · {settings.notesDir}/</span>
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
              <Link to="/site/settings" className="btn btn--ghost btn--sm">
                <Settings size={14} /> 连接设置
              </Link>
              <Button
                variant="ghost"
                size="sm"
                onClick={() => openExternal(repoUrl)}
                title="在 GitHub 打开个人站仓库"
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
                  <strong>提交页面修改</strong>
                  <p>把本地的页面编辑和删除合并成一次 Git 提交，所有改动是原子的。</p>
                </div>
              </li>
              <li>
                <span>02</span>
                <div>
                  <strong>读取远端变化</strong>
                  <p>扫描 <code>{settings.branch}</code> 分支中的 HTML 文件，更新本机副本并发现冲突。</p>
                </div>
              </li>
              <li>
                <span>03</span>
                <div>
                  <strong>GitHub Pages 发布</strong>
                  <p>页面路径直接对应仓库文件；提交后会由站点现有部署流程发布。</p>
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

function PageStatusLabel({ page }: { page: StaticPage }) {
  if (page.deleted) return <Pill tone="danger">待删除</Pill>;
  return <Pill tone="success">已发布</Pill>;
}
