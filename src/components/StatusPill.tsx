import type { ReactNode } from 'react';
import { CircleDot } from 'lucide-react';
import type { ConnectionInfo, Post } from '../types';
import { pendingInfo } from '../lib/sync';
import type { BlogSettings } from '../types';
import { cn } from '../lib/cn';

export type PillTone = 'success' | 'warning' | 'danger' | 'neutral' | 'accent' | 'info';

export function Pill({
  tone = 'neutral',
  children,
  icon,
  className,
  dot = false,
}: {
  tone?: PillTone;
  children: ReactNode;
  icon?: ReactNode;
  className?: string;
  dot?: boolean;
}) {
  return (
    <span className={cn('pill', `pill--${tone}`, className)}>
      {dot ? <span className="pill__dot" aria-hidden="true" /> : icon}
      {children}
    </span>
  );
}

export function PostStatusPill({ post }: { post: Post }) {
  if (post.deleted) return <Pill tone="danger">已删除</Pill>;
  if (post.conflict) return <Pill tone="danger">有冲突</Pill>;
  if (post.status === 'published') return <Pill tone="success">已发布</Pill>;
  return <Pill tone="neutral">草稿</Pill>;
}

export function PostSyncPill({ post, settings }: { post: Post; settings: BlogSettings }) {
  if (post.deleted) return <Pill tone="danger">待删除</Pill>;
  if (post.conflict) return <Pill tone="danger">需处理</Pill>;
  const pending = pendingInfo(post, settings);
  if (pending) {
    return (
      <Pill tone="warning" dot>
        {pending.label}
      </Pill>
    );
  }
  if (post.remotePath) {
    return (
      <Pill tone="success" icon={<CircleDot size={11} aria-hidden="true" />}>
        已同步
      </Pill>
    );
  }
  return <Pill tone="neutral">仅本地</Pill>;
}

export function connectionTone(connection: ConnectionInfo): PillTone {
  if (connection.mode === 'write' || connection.mode === 'public') return 'success';
  if (connection.mode === 'readonly') return 'info';
  if (connection.mode === 'checking') return 'neutral';
  if (connection.mode === 'offline') return 'warning';
  return 'danger';
}

export function ConnectionPill({ connection }: { connection: ConnectionInfo }) {
  return (
    <span className={cn('connection-status', `connection-status--${connection.mode}`)} title={connection.message}>
      <span className="connection-status__dot" aria-hidden="true" />
      {connection.label}
    </span>
  );
}
