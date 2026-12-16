import { useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { FileSearch, HardDriveDownload, Plus, RefreshCw, Search, X } from 'lucide-react';
import { useStudioStore } from '../store/studio';
import { useAddDialogStore } from '../store/addDialog';
import { useImportDialogStore } from '../store/importDialog';
import { useSyncAction } from '../hooks/useSyncAction';
import { PageHeader } from '../components/PageHeader';
import { Button } from '../components/Button';
import { PostListRow } from '../components/PostListRow';
import { cn } from '../lib/cn';
import type { Post } from '../types';

type StatusFilter = 'all' | 'published' | 'draft' | 'pending';
type SortKey = 'updated' | 'date' | 'title';

const STATUS_LABELS: Record<StatusFilter, string> = {
  all: '全部',
  published: '已发布',
  draft: '草稿',
  pending: '待同步',
};

export function Posts() {
  const [searchParams, setSearchParams] = useSearchParams();
  const posts = useStudioStore((state) => state.posts);
  const syncing = useStudioStore((state) => state.syncing);
  const openAdd = useAddDialogStore((state) => state.openAdd);
  const openImport = useImportDialogStore((state) => state.openImport);
  const { run: sync } = useSyncAction();
  const [query, setQuery] = useState('');
  const [sort, setSort] = useState<SortKey>('updated');

  const statusParam = searchParams.get('status');
  const status: StatusFilter =
    statusParam === 'published' || statusParam === 'draft' || statusParam === 'pending' ? statusParam : 'all';
  const tag = searchParams.get('tag');
  const category = searchParams.get('category');

  const visible = useMemo(() => posts.filter((post) => !post.deleted), [posts]);
  const counts = useMemo(
    () => ({
      all: visible.length,
      published: visible.filter((post) => post.status === 'published').length,
      draft: visible.filter((post) => post.status === 'draft').length,
      pending: visible.filter((post) => post.dirty || post.conflict).length,
    }),
    [visible],
  );

  const filtered = useMemo(() => {
    const needle = query.trim().toLocaleLowerCase();
    const result = visible.filter((post) => {
      if (status === 'published' && post.status !== 'published') return false;
      if (status === 'draft' && post.status !== 'draft') return false;
      if (status === 'pending' && !post.dirty && !post.conflict) return false;
      if (tag && !post.tags.includes(tag)) return false;
      if (category && !post.categories.includes(category)) return false;
      if (!needle) return true;
      const haystack = [
        post.title,
        post.description,
        post.content,
        post.tags.join(' '),
        post.categories.join(' '),
      ]
        .join('\n')
        .toLocaleLowerCase();
      return haystack.includes(needle);
    });
    return result.sort((a, b) => comparePosts(a, b, sort));
  }, [visible, query, status, tag, category, sort]);

  const updateStatus = (next: StatusFilter) => {
    const params = new URLSearchParams(searchParams);
    if (next === 'all') params.delete('status');
    else params.set('status', next);
    setSearchParams(params, { replace: true });
  };

  const clearContextFilter = () => {
    const params = new URLSearchParams(searchParams);
    params.delete('tag');
    params.delete('category');
    setSearchParams(params, { replace: true });
  };

  const clearAll = () => {
    setQuery('');
    const params = new URLSearchParams();
    if (status !== 'all') params.set('status', status);
    setSearchParams(params, { replace: true });
  };

  const handleNew = () => openAdd('blog');

  const hasFilter = Boolean(query.trim() || tag || category);
  const contextLabel = tag ? `标签「${tag}」` : category ? `分类「${category}」` : '';

  return (
    <div className="page">
      <PageHeader
        eyebrow="LIBRARY"
        title="文章"
        description="写作、整理与发布。所有修改先保存在本机，再由你决定何时同步到博客。"
        actions={
          <>
            <Button
              variant="ghost"
              icon={<RefreshCw size={16} className={syncing ? 'spin' : ''} />}
              onClick={sync}
              disabled={syncing}
            >
              {syncing ? '同步中…' : '刷新'}
            </Button>
            <Button variant="secondary" icon={<HardDriveDownload size={16} />} onClick={() => openImport('blog')}>
              本地生成
            </Button>
            <Button variant="primary" icon={<Plus size={17} />} onClick={handleNew}>
              新建文章
            </Button>
          </>
        }
      />

      <div className="library-toolbar">
        <div className="search-box">
          <Search size={17} aria-hidden="true" />
          <input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="搜索标题、正文、标签…"
            aria-label="搜索文章"
          />
          {query ? (
            <button type="button" aria-label="清空搜索" onClick={() => setQuery('')}>
              <X size={14} />
            </button>
          ) : null}
        </div>
        <div className="segmented" role="tablist" aria-label="文章状态筛选">
          {(Object.keys(STATUS_LABELS) as StatusFilter[]).map((key) => (
            <button
              key={key}
              type="button"
              role="tab"
              aria-selected={status === key}
              className={cn(status === key && 'is-active')}
              onClick={() => updateStatus(key)}
            >
              {STATUS_LABELS[key]}
              <span className="segmented__count">{counts[key]}</span>
            </button>
          ))}
        </div>
        <label className="sort-select">
          <span>排序</span>
          <select value={sort} onChange={(event) => setSort(event.target.value as SortKey)} aria-label="排序方式">
            <option value="updated">最近修改</option>
            <option value="date">发布日期</option>
            <option value="title">标题</option>
          </select>
        </label>
      </div>

      {(tag || category) && (
        <div className="filter-banner">
          <span>正在查看 {contextLabel}</span>
          <button type="button" className="text-link text-link--button" onClick={clearContextFilter}>
            清除筛选
          </button>
        </div>
      )}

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
        <div className="panel post-list-panel">
          <div className="post-list">
            {filtered.map((post) => (
              <PostListRow key={post.id} post={post} />
            ))}
          </div>
          <div className="post-list-panel__foot">
            <span>共 {filtered.length} 篇{hasFilter || status !== 'all' ? `（全部 ${visible.length} 篇）` : ''}</span>
            {hasFilter || status !== 'all' ? (
              <button type="button" className="text-link text-link--button" onClick={clearAll}>
                清除全部筛选
              </button>
            ) : null}
          </div>
        </div>
      ) : (
        <div className="empty-state panel">
          <span className="empty-state__icon">
            {visible.length ? <FileSearch size={28} /> : <Plus size={28} />}
          </span>
          <h2>{visible.length ? '没有找到符合条件的文章' : '博客还没有文章'}</h2>
          <p>
            {visible.length
              ? '换一个关键词，或清除筛选条件后再试试。'
              : '写下第一篇，或者从 GitHub 读取已经发布的内容。'}
          </p>
          <div className="empty-state__actions">
            {visible.length ? (
              <Button variant="secondary" onClick={clearAll}>
                清除筛选
              </Button>
            ) : (
              <>
                <Button variant="primary" icon={<Plus size={16} />} onClick={handleNew}>
                  新建文章
                </Button>
                <Button
                  variant="secondary"
                  icon={<RefreshCw size={16} className={syncing ? 'spin' : ''} />}
                  onClick={sync}
                  disabled={syncing}
                >
                  从博客同步
                </Button>
              </>
            )}
          </div>
          {visible.length === 0 && syncing ? <p className="empty-state__hint">正在读取远端文章…</p> : null}
        </div>
      )}
    </div>
  );
}

function comparePosts(a: Post, b: Post, sort: SortKey): number {
  if (sort === 'title') return a.title.localeCompare(b.title, 'zh-CN');
  if (sort === 'date') return parseTime(b.date) - parseTime(a.date);
  return Math.max(parseTime(b.updated), parseTime(b.date)) - Math.max(parseTime(a.updated), parseTime(a.date));
}

function parseTime(value: string): number {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? 0 : date.getTime();
}
