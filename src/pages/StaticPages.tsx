import { useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { ExternalLink, FileSearch, HardDriveDownload, KeyRound, Plus, RefreshCw, Search, X } from 'lucide-react';
import { useStaticStore } from '../store/staticStudio';
import { useAddDialogStore } from '../store/addDialog';
import { useImportDialogStore } from '../store/importDialog';
import { useStaticSyncAction } from '../hooks/useStaticSyncAction';
import { useToast } from '../components/Toast';
import { PageHeader } from '../components/PageHeader';
import { Button } from '../components/Button';
import { StaticPageRow } from '../components/StaticPageRow';
import { openExternal } from '../lib/native';
import { isNotePath, staticHomeUrl } from '../lib/staticSite';
import { cn } from '../lib/cn';
import type { StaticPage } from '../types';

type View = 'all' | 'pages' | 'notes' | 'pending';

const VIEW_LABELS: Record<View, string> = {
  all: '全部',
  pages: '页面',
  notes: '手记',
  pending: '待同步',
};

function sortPages(a: StaticPage, b: StaticPage, settings: ReturnType<typeof useStaticStore.getState>['settings']): number {
  const noteA = isNotePath(a.path, settings) ? 1 : 0;
  const noteB = isNotePath(b.path, settings) ? 1 : 0;
  if (noteA !== noteB) return noteA - noteB;
  return a.path.localeCompare(b.path, 'en');
}

export function StaticPages() {
  const [searchParams, setSearchParams] = useSearchParams();
  const pages = useStaticStore((state) => state.pages);
  const settings = useStaticStore((state) => state.settings);
  const connection = useStaticStore((state) => state.connection);
  const token = useStaticStore((state) => state.token);
  const syncing = useStaticStore((state) => state.syncing);
  const pullRemote = useStaticStore((state) => state.pullRemote);
  const openAdd = useAddDialogStore((state) => state.openAdd);
  const openImport = useImportDialogStore((state) => state.openImport);
  const { run: sync } = useStaticSyncAction();
  const toast = useToast();
  const [query, setQuery] = useState('');

  const viewParam = searchParams.get('view');
  const view: View = viewParam === 'pages' || viewParam === 'notes' || viewParam === 'pending' ? viewParam : 'all';

  const visible = useMemo(() => pages.filter((page) => !page.deleted), [pages]);
  const counts = useMemo(
    () => ({
      all: visible.length,
      pages: visible.filter((page) => !isNotePath(page.path, settings)).length,
      notes: visible.filter((page) => isNotePath(page.path, settings)).length,
      pending: pages.filter((page) => page.dirty || page.conflict).length,
    }),
    [visible, pages, settings],
  );

  const filtered = useMemo(() => {
    const needle = query.trim().toLocaleLowerCase();
    return visible
      .filter((page) => {
        const note = isNotePath(page.path, settings);
        if (view === 'pages' && note) return false;
        if (view === 'notes' && !note) return false;
        if (view === 'pending' && !page.dirty && !page.conflict) return false;
        if (!needle) return true;
        return [page.title, page.path, page.description, page.content].join('\n').toLocaleLowerCase().includes(needle);
      })
      .sort((a, b) => sortPages(a, b, settings));
  }, [visible, settings, view, query]);

  const updateView = (next: View) => {
    const params = new URLSearchParams(searchParams);
    if (next === 'all') params.delete('view');
    else params.set('view', next);
    setSearchParams(params, { replace: true });
  };

  const clearFilters = () => {
    setQuery('');
    setSearchParams(new URLSearchParams(), { replace: true });
  };

  const refresh = async () => {
    if (syncing) return;
    try {
      const summary = await pullRemote();
      toast.success('已读取个人站页面', `新增 ${summary.added} · 更新 ${summary.updated} · 移除 ${summary.removed} · 冲突 ${summary.conflicts}`);
    } catch (error) {
      toast.error('读取失败', error instanceof Error ? error.message : '请稍后重试。');
    }
  };

  const readOnly = !token || connection.mode === 'readonly';
  const hasFilter = Boolean(query.trim()) || view !== 'all';

  return (
    <div className="page">
      <PageHeader
        eyebrow="PERSONAL SITE"
        title="个人站页面"
        description="这些 HTML 文件直接来自个人站仓库。修改先保存在本机，再由一次原子提交发布。"
        actions={
          <>
            <Button
              variant="ghost"
              icon={<ExternalLink size={16} />}
              onClick={() => openExternal(staticHomeUrl(settings))}
            >
              打开站点
            </Button>
            <Button
              variant="secondary"
              icon={<RefreshCw size={16} className={syncing ? 'spin' : ''} />}
              onClick={refresh}
              disabled={syncing}
            >
              {syncing ? '读取中…' : '刷新页面'}
            </Button>
            <Button variant="secondary" icon={<HardDriveDownload size={16} />} onClick={() => openImport('site')}>
              本地生成
            </Button>
            <Button variant="primary" icon={<Plus size={17} />} onClick={() => openAdd('site')}>
              添加文件
            </Button>
            <Button
              variant="secondary"
              icon={<RefreshCw size={16} className={syncing ? 'spin' : ''} />}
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
                ? '当前令牌只有读取权限。本地的页面修改会保留，但不能提交到个人站。'
                : '当前为只读模式：可以读取公开的个人站页面，但本地修改不会提交到 GitHub。'}
            </span>
          </div>
          <Link to="/site/settings?focus=token" className="btn btn--secondary btn--sm">
            添加写入令牌
          </Link>
        </div>
      ) : null}

      <div className="library-toolbar">
        <div className="search-box">
          <Search size={17} aria-hidden="true" />
          <input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="搜索页面标题、路径或正文…"
            aria-label="搜索个人站页面"
          />
          {query ? (
            <button type="button" aria-label="清空搜索" onClick={() => setQuery('')}>
              <X size={14} />
            </button>
          ) : null}
        </div>
        <div className="segmented" role="tablist" aria-label="个人站页面筛选">
          {(Object.keys(VIEW_LABELS) as View[]).map((key) => (
            <button
              key={key}
              type="button"
              role="tab"
              aria-selected={view === key}
              className={cn(view === key && 'is-active')}
              onClick={() => updateView(key)}
            >
              {VIEW_LABELS[key]}
              <span className="segmented__count">{counts[key]}</span>
            </button>
          ))}
        </div>
      </div>

      {syncing && visible.length === 0 ? (
        <div className="panel post-list-panel">
          <div className="skeleton-list">
            {[0, 1, 2, 3].map((item) => (
              <div className="skeleton-row" key={item}>
                <span className="skeleton skeleton--date" />
                <div>
                  <span className="skeleton skeleton--title" />
                  <span className="skeleton skeleton--line" />
                </div>
              </div>
            ))}
          </div>
        </div>
      ) : filtered.length ? (
        <div className="panel static-page-panel">
          <div className="static-page-list">
            {filtered.map((page) => (
              <StaticPageRow key={page.id} page={page} />
            ))}
          </div>
          <div className="post-list-panel__foot">
            <span>
              共 {filtered.length} 个页面{hasFilter ? `（全部 ${visible.length} 个）` : ''}
              {visible.length ? `，其中 ${counts.notes} 篇手记` : ''}
            </span>
            {hasFilter ? (
              <button type="button" className="text-link text-link--button" onClick={clearFilters}>
                清除全部筛选
              </button>
            ) : null}
          </div>
        </div>
      ) : (
        <div className="empty-state panel">
          <span className="empty-state__icon">
            {visible.length ? <FileSearch size={28} /> : <FileSearch size={28} />}
          </span>
          <h2>{visible.length ? '没有找到符合条件的页面' : '还没有读取个人站页面'}</h2>
          <p>
            {visible.length
              ? '换一个关键词，或清除筛选条件后再试试。'
              : '从公开仓库读取 yunmo-site 的 HTML 页面，之后可以在这里直接编辑并同步。'}
          </p>
          <div className="empty-state__actions">
            {visible.length ? (
              <Button variant="secondary" onClick={clearFilters}>
                清除筛选
              </Button>
            ) : (
              <Button
                variant="primary"
                icon={<RefreshCw size={16} className={syncing ? 'spin' : ''} />}
                onClick={refresh}
                disabled={syncing}
              >
                从 GitHub 读取页面
              </Button>
            )}
          </div>
          {visible.length === 0 && syncing ? <p className="empty-state__hint">正在读取远端页面…</p> : null}
        </div>
      )}
    </div>
  );
}
