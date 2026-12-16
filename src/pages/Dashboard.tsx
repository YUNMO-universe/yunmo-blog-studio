import { useMemo } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  BookMarked,
  ChartColumn,
  CloudUpload,
  FilePenLine,
  FileText,
  HardDriveDownload,
  Plus,
  RefreshCw,
  Sparkles,
  Tags,
  TriangleAlert,
} from 'lucide-react';
import { useStudioStore } from '../store/studio';
import { useAddDialogStore } from '../store/addDialog';
import { useImportDialogStore } from '../store/importDialog';
import { useSyncAction } from '../hooks/useSyncAction';
import { Button } from '../components/Button';
import { PostListRow } from '../components/PostListRow';
import { ConnectionPill, Pill } from '../components/StatusPill';
import { openExternal } from '../lib/native';
import { siteHomeUrl } from '../lib/paths';
import { formatDateTime, relativeTime, monthKey } from '../lib/dates';
import { readingMinutes, countWords } from '../lib/text';

function greeting(hour: number): string {
  if (hour < 5) return '夜深了';
  if (hour < 11) return '早上好';
  if (hour < 13) return '中午好';
  if (hour < 18) return '下午好';
  return '晚上好';
}

function dateLine(now: Date): string {
  const weekdays = ['星期日', '星期一', '星期二', '星期三', '星期四', '星期五', '星期六'];
  return `${now.getFullYear()}年${now.getMonth() + 1}月${now.getDate()}日 · ${weekdays[now.getDay()]}`;
}

function monthSeries(posts: { status: string; date: string }[]) {
  const now = new Date();
  const result: Array<{ key: string; label: string; count: number }> = [];
  for (let i = 5; i >= 0; i -= 1) {
    const date = new Date(now.getFullYear(), now.getMonth() - i, 1);
    const key = monthKey(date);
    result.push({
      key,
      label: `${date.getMonth() + 1}月`,
      count: posts.filter((post) => post.status === 'published' && monthKey(post.date) === key).length,
    });
  }
  return result;
}

export function Dashboard() {
  const posts = useStudioStore((state) => state.posts);
  const settings = useStudioStore((state) => state.settings);
  const connection = useStudioStore((state) => state.connection);
  const lastSyncAt = useStudioStore((state) => state.lastSyncAt);
  const syncing = useStudioStore((state) => state.syncing);
  const syncKind = useStudioStore((state) => state.syncKind);
  const openAdd = useAddDialogStore((state) => state.openAdd);
  const openImport = useImportDialogStore((state) => state.openImport);
  const { run: sync } = useSyncAction();

  const visible = useMemo(() => posts.filter((post) => !post.deleted), [posts]);
  const sorted = useMemo(
    () => [...visible].sort((a, b) => new Date(b.updated).getTime() - new Date(a.updated).getTime()),
    [visible],
  );
  const counts = useMemo(() => {
    const tags = new Set(visible.flatMap((post) => post.tags));
    const categories = new Set(visible.flatMap((post) => post.categories));
    const pending = posts.filter((post) => post.dirty || post.deleted).length;
    const conflicts = posts.filter((post) => post.conflict).length;
    return {
      published: visible.filter((post) => post.status === 'published').length,
      drafts: visible.filter((post) => post.status === 'draft').length,
      tags: tags.size,
      categories: categories.size,
      pending,
      conflicts,
    };
  }, [visible, posts]);

  const rhythm = useMemo(() => monthSeries(visible), [visible]);
  const maxRhythm = Math.max(1, ...rhythm.map((item) => item.count));

  const categories = useMemo(() => {
    const map = new Map<string, number>();
    for (const post of visible) {
      for (const name of post.categories) map.set(name, (map.get(name) ?? 0) + 1);
    }
    return Array.from(map.entries())
      .map(([name, count]) => ({ name, count }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 5);
  }, [visible]);
  const maxCategory = Math.max(1, ...categories.map((item) => item.count));

  const words = useMemo(() => visible.reduce((total, post) => total + countWords(post.content), 0), [visible]);
  const now = new Date();
  const empty = visible.length === 0;

  const handleNew = () => openAdd('blog');

  return (
    <div className="page page--dashboard">
      <section className="hero">
        <div className="hero__content">
          <div className="hero__eyebrow">
            <span>{dateLine(now)}</span>
            <span className="hero__eyebrow-dot" aria-hidden="true" />
            <span>{greeting(now.getHours())}，云墨</span>
          </div>
          <h1>{empty ? '从第一篇文章，开始记录。' : '把今天，写成一页。'}</h1>
          <p>
            {empty
              ? '把想法写下来，剩下的交给时间。你可以先连接 GitHub 读取已有文章，或直接在这里写下第一篇。'
              : `在「${settings.siteTitle}」留下新的文字。草稿保存在本机，同步后由 GitHub Actions 生成站点。`}
          </p>
          <div className="hero__actions">
            <Button variant="primary" size="lg" icon={<Plus size={18} />} onClick={handleNew}>
              写一篇新文章
            </Button>
            <Button
              variant="on-dark"
              size="lg"
              icon={<HardDriveDownload size={17} />}
              onClick={() => openImport('blog')}
            >
              从本地文件生成
            </Button>
            <Button
              variant="on-dark"
              size="lg"
              icon={<RefreshCw size={17} className={syncing ? 'spin' : ''} />}
              onClick={sync}
              disabled={syncing}
            >
              {syncing ? '正在同步…' : connection.hasToken ? '同步博客' : '刷新博客'}
            </Button>
          </div>
          <div className="hero__foot">
            <span><FileText size={14} /> {visible.length} 篇文章</span>
            <span><FilePenLine size={14} /> {words.toLocaleString('zh-CN')} 字</span>
            <span><CloudUpload size={14} /> {lastSyncAt ? `上次同步 ${relativeTime(lastSyncAt)}` : '尚未同步'}</span>
          </div>
        </div>
        <div className="hero__art" aria-hidden="true">
          <span className="hero__circle" />
          <span className="hero__glyph">墨</span>
          <span className="hero__stamp">云墨<br />宇宙</span>
        </div>
      </section>

      <section className="stats-grid" aria-label="博客数据">
        <StatCard
          label="已发布"
          value={counts.published}
          suffix="篇"
          icon={<BookMarked size={19} />}
          tone="green"
          hint={`共 ${visible.length} 篇文章`}
          to="/posts?status=published"
        />
        <StatCard
          label="草稿"
          value={counts.drafts}
          suffix="篇"
          icon={<FilePenLine size={19} />}
          tone="ink"
          hint="只保存在本机"
          to="/posts?status=draft"
        />
        <StatCard
          label="标签"
          value={counts.tags}
          suffix="个"
          icon={<Tags size={19} />}
          tone="accent"
          hint={`${counts.categories} 个分类`}
          to="/taxonomy"
        />
        <StatCard
          label="待同步"
          value={counts.pending}
          suffix="项"
          icon={counts.conflicts ? <TriangleAlert size={19} /> : <CloudUpload size={19} />}
          tone={counts.conflicts ? 'danger' : 'amber'}
          hint={counts.conflicts ? `${counts.conflicts} 处冲突` : connection.label}
          to="/sync"
        />
      </section>

        <section className="panel recent-panel">
          <div className="panel__head">
            <div>
              <div className="eyebrow">RECENTLY</div>
              <h2>最近文章</h2>
            </div>
            <Link className="text-link" to="/posts">
              全部文章 <ArrowRight size={15} />
            </Link>
          </div>
          {syncing && visible.length === 0 ? (
            <div className="skeleton-list" aria-label="正在读取博客文章">
              {[0, 1, 2].map((item) => (
                <div className="skeleton-row" key={item}>
                  <span className="skeleton skeleton--date" />
                  <div>
                    <span className="skeleton skeleton--title" />
                    <span className="skeleton skeleton--line" />
                  </div>
                </div>
              ))}
            </div>
          ) : sorted.length ? (
            <div className="post-list">
              {sorted.slice(0, 5).map((post) => (
                <PostListRow key={post.id} post={post} showExcerpt={true} />
              ))}
            </div>
          ) : (
            <div className="empty-inline">
              <span className="empty-inline__icon"><Sparkles size={19} /></span>
              <div>
                <strong>还没有文章</strong>
                <p>写下第一篇，或者连接 GitHub 把已有博客读进来。</p>
              </div>
              <Button variant="soft" size="sm" onClick={handleNew} icon={<Plus size={15} />}>
                新建
              </Button>
            </div>
          )}
        </section>


      <div className="dashboard-bottom">
          <section className="panel sync-panel">
            <div className="panel__head panel__head--compact">
              <div>
                <div className="eyebrow">CONNECTION</div>
                <h2>同步状态</h2>
              </div>
              <ConnectionPill connection={connection} />
            </div>
            <p className="sync-panel__message">{connection.message ?? (connection.hasToken ? '本地修改可以提交到 GitHub。' : '公开仓库以只读方式读取。')}</p>
            <div className="sync-meta">
              <div>
                <span>仓库</span>
                <strong>{settings.repoOwner}/{settings.repoName}</strong>
              </div>
              <div>
                <span>写作分支</span>
                <strong>{settings.branch}</strong>
              </div>
              <div>
                <span>上次同步</span>
                <strong>{lastSyncAt ? formatDateTime(lastSyncAt) : '尚未同步'}</strong>
              </div>
            </div>
            <Button
              variant="secondary"
              icon={<RefreshCw size={16} className={syncing ? 'spin' : ''} />}
              onClick={sync}
              disabled={syncing}
              className="sync-panel__action"
            >
              {syncing ? (syncKind === 'push' ? '正在提交…' : '正在同步…') : connection.hasToken ? '立即同步' : '刷新远端'}
            </Button>
            <div className="sync-panel__links">
              <button type="button" className="text-link text-link--button" onClick={() => openExternal(siteHomeUrl(settings))}>
                打开博客
              </button>
              <Link className="text-link" to="/sync">
                同步中心 <ArrowRight size={14} />
              </Link>
            </div>
          </section>
        <section className="panel rhythm-panel">
          <div className="panel__head panel__head--compact">
            <div>
              <div className="eyebrow">RHYTHM</div>
              <h2>发布节奏</h2>
            </div>
            <span className="panel__note">近 6 个月</span>
          </div>
          <div className="rhythm-chart" role="img" aria-label="最近六个月已发布文章数量">
            {rhythm.map((item) => (
              <div className="rhythm-chart__col" key={item.key} title={`${item.label}：${item.count} 篇`}>
                <span className="rhythm-chart__count">{item.count || ''}</span>
                <span className="rhythm-chart__bar-wrap">
                  <span
                    className="rhythm-chart__bar"
                    style={{ height: item.count ? `${Math.max(10, (item.count / maxRhythm) * 100)}%` : '3px' }}
                  />
                </span>
                <span className="rhythm-chart__label">{item.label}</span>
              </div>
            ))}
          </div>
        </section>

        <section className="panel category-panel">
          <div className="panel__head panel__head--compact">
            <div>
              <div className="eyebrow">TOPICS</div>
              <h2>内容构成</h2>
            </div>
            <Link className="text-link" to="/taxonomy">
              管理 <ArrowRight size={14} />
            </Link>
          </div>
          {categories.length ? (
            <div className="category-bars">
              {categories.map((category) => (
                <div className="category-bar" key={category.name}>
                  <div className="category-bar__label">
                    <span>{category.name}</span>
                    <strong>{category.count}</strong>
                  </div>
                  <div className="category-bar__track">
                    <span style={{ width: `${Math.max(6, (category.count / maxCategory) * 100)}%` }} />
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <p className="panel__empty">给文章加上分类，这里会显示你的内容构成。</p>
          )}
        </section>
      </div>
    </div>
  );
}

function StatCard({
  label,
  value,
  suffix,
  icon,
  tone,
  hint,
  to,
}: {
  label: string;
  value: number;
  suffix: string;
  icon: React.ReactNode;
  tone: 'green' | 'ink' | 'accent' | 'amber' | 'danger';
  hint: string;
  to: string;
}) {
  return (
    <Link to={to} className={`stat-card stat-card--${tone}`}>
      <div className="stat-card__top">
        <span className="stat-card__label">{label}</span>
        <span className="stat-card__icon">{icon}</span>
      </div>
      <div className="stat-card__value">
        {value}
        <small>{suffix}</small>
      </div>
      <div className="stat-card__hint">{hint}</div>
    </Link>
  );
}
