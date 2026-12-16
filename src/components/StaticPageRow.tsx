import { Link } from 'react-router-dom';
import { ChevronRight, FileCode2, GitCommitHorizontal } from 'lucide-react';
import type { StaticPage } from '../types';
import { useStaticStore } from '../store/staticStudio';
import { isNotePath } from '../lib/staticSite';
import { staticPendingInfo } from '../lib/staticSync';
import { relativeTime } from '../lib/dates';
import { Pill } from './StatusPill';

export function StaticPageRow({ page }: { page: StaticPage }) {
  const settings = useStaticStore((state) => state.settings);
  const note = isNotePath(page.path, settings);
  const pending = staticPendingInfo(page);
  const excerpt = page.description;

  return (
    <Link to={`/site/pages/${page.id}`} className="static-page-row">
      <span className={`static-page-row__icon ${note ? 'is-note' : ''}`} aria-hidden="true">
        <FileCode2 size={19} />
      </span>
      <div className="static-page-row__body">
        <div className="static-page-row__head">
          <h3>{page.title || page.path}</h3>
          <span className="static-page-row__kind">{note ? '手记' : '页面'}</span>
        </div>
        {excerpt ? <p>{excerpt}{excerpt.length >= 150 ? '…' : ''}</p> : null}
        <div className="static-page-row__meta">
          <code>{page.path}</code>
          <span className="static-page-row__dot" aria-hidden="true">·</span>
          <span><GitCommitHorizontal size={12} aria-hidden="true" /> {relativeTime(page.updated)}</span>
        </div>
      </div>
      <div className="static-page-row__status">
        {page.conflict ? <Pill tone="danger">有冲突</Pill> : pending ? <Pill tone="warning" dot>{pending.label}</Pill> : page.remoteSha ? <Pill tone="success">已同步</Pill> : <Pill tone="neutral">仅本地</Pill>}
        <ChevronRight size={18} aria-hidden="true" />
      </div>
    </Link>
  );
}
