import { useMemo, useState, type ReactNode } from 'react';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import {
  BookOpen,
  ExternalLink,
  FileText,
  HardDriveDownload,
  LayoutDashboard,
  Plus,
  RefreshCw,
  Settings,
  Tags,
  TriangleAlert,
  UserRound,
  X,
} from 'lucide-react';
import { useStudioStore } from '../store/studio';
import { pendingInfo } from '../lib/sync';
import { siteHomeUrl } from '../lib/paths';
import { openExternal } from '../lib/native';
import { cn } from '../lib/cn';
import { APP_VERSION } from '../lib/version';
import { Brand, LogoMark } from './Brand';
import { useSyncAction } from '../hooks/useSyncAction';
import { IconButton } from './Button';
import { WorkspaceTabs } from './WorkspaceTabs';
import { SITE_HOME } from '../lib/workspaces';
import { useAddDialogStore } from '../store/addDialog';
import { useImportDialogStore } from '../store/importDialog';

export function AppShell() {
  const location = useLocation();
  const focusMode = /^\/posts\/[^/]+$/.test(location.pathname);
  const storageError = useStudioStore((state) => state.storageError);

  return (
    <div className={cn('app-shell', focusMode && 'app-shell--focus')}>
      {!focusMode ? <Sidebar /> : null}
      <div className="app-frame">
        {!focusMode ? <MobileTopbar /> : null}
        {storageError ? (
          <div className="storage-banner" role="alert">
            <TriangleAlert size={16} aria-hidden="true" />
            <span>{storageError}</span>
            <button
              type="button"
              aria-label="关闭本地存储警告"
              onClick={() => useStudioStore.setState({ storageError: undefined })}
            >
              <X size={14} />
            </button>
          </div>
        ) : null}
        <main className="app-main" id="main-content">
          <Outlet />
        </main>
      </div>
      {!focusMode ? <MobileNav /> : null}
    </div>
  );
}

function useCounts() {
  const posts = useStudioStore((state) => state.posts);
  return useMemo(() => {
    const visible = posts.filter((post) => !post.deleted);
    const pending = posts.filter((post) => post.dirty || post.deleted).length;
    const conflicts = posts.filter((post) => post.conflict).length;
    const attention = posts.filter((post) => post.dirty || post.deleted || post.conflict).length;
    return {
      published: visible.filter((post) => post.status === 'published').length,
      drafts: visible.filter((post) => post.status === 'draft').length,
      pending,
      conflicts,
      attention,
    };
  }, [posts]);
}

function NewPostButton() {
  const openAdd = useAddDialogStore((state) => state.openAdd);
  const openImport = useImportDialogStore((state) => state.openImport);
  return (
    <div className="sidebar-create">
      <button type="button" className="sidebar-new" onClick={() => openAdd('blog')}>
        <Plus size={17} />
        添加文件
      </button>
      <button type="button" className="sidebar-import" onClick={() => openImport('blog')}>
        <HardDriveDownload size={15} />
        本地文件生成
      </button>
    </div>
  );
}

function Sidebar() {
  const settings = useStudioStore((state) => state.settings);
  const connection = useStudioStore((state) => state.connection);
  const hasToken = useStudioStore((state) => Boolean(state.token));
  const counts = useCounts();
  const navigate = useNavigate();
  const { run: sync, syncing } = useSyncAction();
  const [switchingSite, setSwitchingSite] = useState(false);

  const switchWorkspace = async (target: 'blog' | 'site') => {
    if (target !== 'site' || syncing || switchingSite) return;
    setSwitchingSite(true);
    await useStudioStore.getState().flushNow();
    setSwitchingSite(false);
    navigate(SITE_HOME);
  };

  return (
    <aside className="sidebar">
      <div className="sidebar__top">
        <Brand subtitle="BLOG STUDIO" />
        <WorkspaceTabs active="blog" onSwitch={(target) => void switchWorkspace(target)} disabled={syncing || switchingSite} />
        <button
          type="button"
          className="sidebar__site"
          onClick={() => openExternal(siteHomeUrl(settings))}
          title="打开博客"
        >
          <BookOpen size={14} aria-hidden="true" />
          <span>{settings.siteTitle}</span>
          <ExternalLink size={12} aria-hidden="true" />
        </button>
        <NewPostButton />
      </div>

      <nav className="sidebar__nav" aria-label="主导航">
        <div className="sidebar__label">工作台</div>
        <SidebarItem to="/" end icon={<LayoutDashboard size={18} />} label="概览" />
        <SidebarItem to="/posts" icon={<FileText size={18} />} label="文章" badge={counts.published + counts.drafts} />
        <SidebarItem to="/taxonomy" icon={<Tags size={18} />} label="分类与标签" />

        <div className="sidebar__label sidebar__label--spaced">发布</div>
        <SidebarItem
          to="/sync"
          icon={<RefreshCw size={18} />}
          label="同步中心"
          badge={counts.attention || undefined}
          badgeTone={counts.conflicts ? 'danger' : 'accent'}
        />
        <SidebarItem to="/settings" icon={<Settings size={18} />} label="设置" />
      </nav>

      <div className="sidebar__bottom">
        <div className="sidebar-connection">
          <button
            type="button"
            className="sidebar-connection__info"
            onClick={() => navigate('/sync')}
            title="查看同步中心"
          >
            <span className={cn('connection-status', `connection-status--${connection.mode}`)}>
              <span className="connection-status__dot" aria-hidden="true" />
              {connection.label}
            </span>
            <span className="sidebar-connection__repo">
              {settings.repoOwner}/{settings.repoName}
            </span>
          </button>
          <IconButton
            label={syncing ? '正在同步' : hasToken ? '同步博客' : '刷新博客'}
            size="sm"
            variant="outline"
            onClick={sync}
            disabled={syncing}
            className="sidebar-connection__sync"
          >
            <RefreshCw size={14} className={syncing ? 'spin' : ''} />
          </IconButton>
        </div>
        <div className="sidebar__foot">
          <span>v{APP_VERSION}</span>
          <span>本地优先 · GitHub 驱动</span>
        </div>
      </div>
    </aside>
  );
}

export function SidebarItem({
  to,
  icon,
  label,
  end,
  badge,
  badgeTone = 'neutral',
}: {
  to: string;
  icon: ReactNode;
  label: string;
  end?: boolean;
  badge?: number;
  badgeTone?: 'neutral' | 'accent' | 'danger';
}) {
  return (
    <NavLink
      to={to}
      end={end}
      className={({ isActive }) => cn('sidebar-link', isActive && 'is-active')}
    >
      {icon}
      <span>{label}</span>
      {typeof badge === 'number' && badge > 0 ? (
        <span className={cn('sidebar-badge', `sidebar-badge--${badgeTone}`)}>{badge}</span>
      ) : null}
    </NavLink>
  );
}

function MobileTopbar() {
  const settings = useStudioStore((state) => state.settings);
  const connection = useStudioStore((state) => state.connection);
  const counts = useCounts();
  const { run: sync, syncing, token } = useSyncAction();
  const navigate = useNavigate();
  const [switchingSite, setSwitchingSite] = useState(false);

  const switchWorkspace = async () => {
    if (syncing || switchingSite) return;
    setSwitchingSite(true);
    await useStudioStore.getState().flushNow();
    setSwitchingSite(false);
    navigate(SITE_HOME);
  };

  return (
    <header className="mobile-topbar">
      <button type="button" className="mobile-brand" onClick={() => navigate('/')} aria-label="回到概览">
        <LogoMark size={32} />
        <span>
          <strong>{settings.siteTitle}</strong>
          <small>{counts.attention ? `${counts.attention} 项待同步` : connection.label}</small>
        </span>
      </button>
      <div className="mobile-topbar__actions">
        <IconButton
          label="添加文件"
          variant="soft"
          onClick={() => useAddDialogStore.getState().openAdd('blog')}
        >
          <Plus size={18} />
        </IconButton>
        <IconButton
          label="从本地文件生成"
          variant="soft"
          onClick={() => useImportDialogStore.getState().openImport('blog')}
        >
          <HardDriveDownload size={18} />
        </IconButton>
        <IconButton
          label="切换到个人站"
          variant="soft"
          onClick={() => void switchWorkspace()}
          disabled={syncing || switchingSite}
        >
          <UserRound size={18} />
        </IconButton>
        <IconButton
          label={syncing ? '正在同步' : token ? '同步博客' : '刷新博客'}
          variant="soft"
          onClick={sync}
          disabled={syncing}
        >
          <RefreshCw size={18} className={syncing ? 'spin' : ''} />
        </IconButton>
      </div>
    </header>
  );
}

function MobileNav() {
  const counts = useCounts();
  const items = [
    { to: '/', label: '概览', icon: <LayoutDashboard size={20} />, end: true },
    { to: '/posts', label: '文章', icon: <FileText size={20} /> },
    { to: '/taxonomy', label: '分类', icon: <Tags size={20} /> },
    {
      to: '/sync',
      label: '同步',
      icon: <RefreshCw size={20} />,
      badge: counts.attention,
    },
    { to: '/settings', label: '设置', icon: <Settings size={20} /> },
  ];
  return (
    <nav className="mobile-nav" aria-label="底部导航">
      {items.map((item) => (
        <NavLink
          key={item.to}
          to={item.to}
          end={item.end}
          className={({ isActive }) => cn('mobile-nav__item', isActive && 'is-active')}
        >
          <span className="mobile-nav__icon">
            {item.icon}
            {item.badge ? <span className="mobile-nav__badge">{item.badge > 99 ? '99+' : item.badge}</span> : null}
          </span>
          <span>{item.label}</span>
        </NavLink>
      ))}
    </nav>
  );
}
