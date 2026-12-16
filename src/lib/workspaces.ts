import type { SiteWorkspaceId } from '../types';

export const BLOG_HOME = '/';
export const SITE_HOME = '/site';
export const SITE_PAGES = '/site/pages';
export const SITE_SYNC = '/site/sync';
export const SITE_SETTINGS = '/site/settings';

export const WORKSPACES: Array<{
  id: SiteWorkspaceId;
  label: string;
  title: string;
  home: string;
}> = [
  { id: 'blog', label: '博客', title: '云墨宇宙', home: BLOG_HOME },
  { id: 'site', label: '个人站', title: '云墨个人站', home: SITE_HOME },
];

export function isStaticWorkspace(pathname: string): boolean {
  return pathname === SITE_HOME || pathname.startsWith(`${SITE_HOME}/`);
}
