import { useMemo, useState, type ReactNode } from 'react';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import {
  BookOpen,
  ExternalLink,
  FileCode2,
  HardDriveDownload,
  Plus,
  RefreshCw,
  Settings,
  TriangleAlert,
  X,
} from 'lucide-react';
import { useStaticStore } from '../store/staticStudio';
import { useStaticSyncAction } from '../hooks/useStaticSyncAction';
import { Brand, LogoMark } from './Brand';
import { IconButton } from './Button';
import { SidebarItem } from './Layout';
import { WorkspaceTabs } from './WorkspaceTabs';
import { openExternal } from '../lib/native';
import { normalizeSiteUrl } from '../lib/paths';
import { isNotePath } from '../lib/staticSite';
import { cn } from '../lib/cn';
import type { StaticSettings } from '../types';
import { APP_VERSION } from '../lib/version';
import { BLOG_HOME, SITE_PAGES, SITE_SETTINGS, SITE_SYNC } from '../lib/workspaces';
import { useAddDialogStore } from '../store/addDialog';
import { useImportDialogStore } from '../store/importDialog';

export function StaticShell() {
  const location = useLocation();
  const focusMode = /^\/site\/pages\/[^/]+$/.test(location.pathname);
  const storageError = useStaticStore((state) => state.storageError);

  return (
    <div className={cn('app-shell', focusMode && 'app-shell--focus')}>
      {!focusMode ? <StaticSidebar /> : null}
      <div className="app-frame">
        {!focusMode ? <StaticMobileTopbar /> : null}
        {storageError ? (
          <div className="storage-banner" role="alert">
            <TriangleAlert size={16} aria-hidden="true" />
            <span>{storageError}</span>
            <button
              type="button"
              aria-label="关闭本地存储警告"
              onClick={() => useStaticStore.setState({ storageError: undefined })}
            >
              <X size={14} />
            </button>
          </div>
        ) : null}
        <main className="app-main" id="main-content">
          <Outlet />
        </main>
      </div>
      {!focusMode ? <StaticMobileNav /> : null}
    </div>
  );
}

function useCounts() {
  const pages = useStaticStore((state) => state.pages);
  const settings = useStaticStore((state) => state.settings);
  return useMemo(() => {
    const visible = pages.filter((page) => !page.deleted);
    return {
      pages: visible.length,
      notes: visible.filter((page) => isNotePath(page.path, settings)).length,
      pending: pages.filter((page) => page.dirty || page.deleted).length,
      conflicts: pages.filter((page) => page.conflict).length,
      attention: pages.filter((page) => page.dirty || page.deleted || page.conflict).length,
    };
  }, [pages, settings]);
}

function siteHomeUrl(settings: StaticSettings): string {
  return normalizeSiteUrl(settings.siteUrl) || `https://${settings.repoOwner}.github.io/${settings.repoName}`;
}

function StaticSidebar() {
  const settings = useStaticStore((state) => state.settings);
  const connection = useStaticStore((state) => state.connection);
  const hasToken = useStaticStore((state) => Boolean(state.token));
  const counts = useCounts();
  const navigate = useNavigate();
  const openAdd = useAddDialogStore((state) => state.openAdd);
  const openImport = useImportDialogStore((state) => state.openImport);
  const { run: sync, syncing } = useStaticSyncAction();

  const switchWorkspace = async (target: 'blog' | 'site') => {
    if (target !== 'blog' || syncing) return;
    await useStaticStore.getState().flushNow();
    navigate(BLOG_HOME);
  };

  return (
    <aside className="sidebar">
      <div className="sidebar__top">
        <Brand subtitle="SITE STUDIO" />
        <WorkspaceTabs active="site" onSwitch={(target) => void switchWorkspace(target)} disabled={syncing} />
        <button
          type="button"
          className="sidebar__site"
          onClick={() => openExternal(siteHomeUrl(settings))}
          title="打开个人站"
        >
          <FileCode2 size={14} aria-hidden="true" />
          <span>{settings.siteTitle}</span>
          <ExternalLink size={12} aria-hidden="true" />
        </button>
        <div className="sidebar-create">
          <button type="button" className="sidebar-new" onClick={() => openAdd('site')}>
            <Plus size={17} />
            添加文件
          </button>
          <button type="button" className="sidebar-import" onClick={() => openImport('site')}>
            <HardDriveDownload size={15} />
            本地文件生成
          </button>
        </div>
      </div>

      <nav className="sidebar__nav" aria-label="个人站导航">
        <div className="sidebar__label">个人站</div>
        <SidebarItem
          to={SITE_PAGES}
          icon={<FileCode2 size={18} />}
          label="页面"
          badge={counts.pages}
        />
        <SidebarItem
          to={SITE_SYNC}
          icon={<RefreshCw size={18} />}
          label="同步中心"
          badge={counts.attention || undefined}
          badgeTone={counts.conflicts ? 'danger' : 'accent'}
        />
        <div className="sidebar__label sidebar__label--spaced">管理</div>
        <SidebarItem to={SITE_SETTINGS} icon={<Settings size={18} />} label="设置" />
      </nav>

      <div className="sidebar__bottom">
        <div className="sidebar-connection">
          <button
            type="button"
            className="sidebar-connection__info"
            onClick={() => navigate(SITE_SYNC)}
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
            label={syncing ? '正在同步' : hasToken ? '同步个人站' : '刷新个人站'}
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

function StaticMobileTopbar() {
  const settings = useStaticStore((state) => state.settings);
  const connection = useStaticStore((state) => state.connection);
  const counts = useCounts();
  const navigate = useNavigate();
  const { run: sync, syncing, token } = useStaticSyncAction();
  const [switching, setSwitching] = useState(false);

  const switchWorkspace = async () => {
    if (switching || syncing) return;
    setSwitching(true);
    await useStaticStore.getState().flushNow();
    setSwitching(false);
    navigate(BLOG_HOME);
  };

  return (
    <header className="mobile-topbar">
      <button type="button" className="mobile-brand" onClick={() => navigate(SITE_PAGES)} aria-label="回到页面列表">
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
          onClick={() => useAddDialogStore.getState().openAdd('site')}
        >
          <Plus size={18} />
        </IconButton>
        <IconButton
          label="从本地文件生成"
          variant="soft"
          onClick={() => useImportDialogStore.getState().openImport('site')}
        >
          <HardDriveDownload size={18} />
        </IconButton>
        <IconButton label="切换到博客" variant="soft" onClick={() => void switchWorkspace()} disabled={syncing || switching}>
          <BookOpen size={18} />
        </IconButton>
        <IconButton
          label={syncing ? '正在同步' : token ? '同步个人站' : '刷新个人站'}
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

function StaticMobileNav() {
  const counts = useCounts();
  const items: Array<{ to: string; label: string; icon: ReactNode; badge?: number }> = [
    { to: SITE_PAGES, label: '页面', icon: <FileCode2 size={20} /> },
    { to: SITE_SYNC, label: '同步', icon: <RefreshCw size={20} />, badge: counts.attention },
    { to: SITE_SETTINGS, label: '设置', icon: <Settings size={20} /> },
  ];
  return (
    <nav className="mobile-nav" aria-label="个人站底部导航">
      {items.map((item) => (
        <NavLink
          key={item.to}
          to={item.to}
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
