import { useMemo, type MouseEvent } from 'react';
import type { BlogSettings } from '../types';
import { renderMarkdown } from '../lib/markdown';
import { siteHomeUrl } from '../lib/paths';
import { openExternal } from '../lib/native';
import { cn } from '../lib/cn';

interface MarkdownPreviewProps {
  source: string;
  settings: BlogSettings;
  className?: string;
  emptyText?: string;
}

export function MarkdownPreview({ source, settings, className, emptyText = '还没有正文。' }: MarkdownPreviewProps) {
  const html = useMemo(() => renderMarkdown(source, settings), [source, settings]);

  const handleClick = (event: MouseEvent<HTMLDivElement>) => {
    const target = event.target;
    if (!(target instanceof Element)) return;
    const anchor = target.closest('a[href]');
    if (!(anchor instanceof HTMLAnchorElement)) return;
    const href = anchor.getAttribute('href');
    if (!href) return;
    event.preventDefault();
    if (href.startsWith('#')) return;
    if (href.startsWith('/')) {
      openExternal(`${siteHomeUrl(settings)}${href}`);
    } else {
      openExternal(href);
    }
  };

  return (
    <div className={cn('prose', className)} onClick={handleClick}>
      {source.trim() ? (
        <div dangerouslySetInnerHTML={{ __html: html }} />
      ) : (
        <p className="prose__empty">{emptyText}</p>
      )}
    </div>
  );
}
