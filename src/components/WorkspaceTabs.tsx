import { BookOpen, UserRound } from 'lucide-react';
import type { SiteWorkspaceId } from '../types';
import { cn } from '../lib/cn';

export function WorkspaceTabs({
  active,
  onSwitch,
  disabled = false,
}: {
  active: SiteWorkspaceId;
  onSwitch: (target: SiteWorkspaceId) => void;
  disabled?: boolean;
}) {
  return (
    <div className="workspace-tabs" role="tablist" aria-label="切换管理站点">
      <button
        type="button"
        role="tab"
        aria-selected={active === 'blog'}
        className={cn('workspace-tab', active === 'blog' && 'is-active')}
        onClick={() => onSwitch('blog')}
        disabled={disabled}
        title="切换到云墨宇宙博客"
      >
        <BookOpen size={13} aria-hidden="true" />
        <span>博客</span>
      </button>
      <button
        type="button"
        role="tab"
        aria-selected={active === 'site'}
        className={cn('workspace-tab', active === 'site' && 'is-active')}
        onClick={() => onSwitch('site')}
        disabled={disabled}
        title="切换到云墨个人站"
      >
        <UserRound size={13} aria-hidden="true" />
        <span>个人站</span>
      </button>
    </div>
  );
}
