import { Link } from 'react-router-dom';
import { ChevronRight, Clock3, TriangleAlert } from 'lucide-react';
import type { Post } from '../types';
import { useStudioStore } from '../store/studio';
import { formatDateCompact, relativeTime } from '../lib/dates';
import { countWords } from '../lib/text';
import { PostStatusPill, PostSyncPill } from './StatusPill';

export function PostListRow({ post, showExcerpt = true }: { post: Post; showExcerpt?: boolean }) {
  const settings = useStudioStore((state) => state.settings);
  const words = countWords(post.content);
  const date = post.date;
  const dateParts = formatDateCompact(date).split('.');
  const excerpt = post.description.trim() || post.content
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/!\[[^\]]*\]\([^)]*\)/g, '')
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
    .replace(/[#>*_`\-]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 140);

  return (
    <Link to={`/posts/${post.id}`} className="post-row">
      <div className="post-row__date" aria-hidden="true">
        <strong>{dateParts[2] ?? '--'}</strong>
        <span>{dateParts[0]}.{dateParts[1]}</span>
      </div>
      <div className="post-row__body">
        <div className="post-row__head">
          <h3>{post.title || '无标题文章'}</h3>
          {post.conflict ? (
            <span className="post-row__conflict">
              <TriangleAlert size={14} aria-hidden="true" /> 冲突
            </span>
          ) : null}
        </div>
        {showExcerpt && excerpt ? <p className="post-row__excerpt">{excerpt}{excerpt.length >= 140 ? '…' : ''}</p> : null}
        <div className="post-row__meta">
          <PostStatusPill post={post} />
          <PostSyncPill post={post} settings={settings} />
          {post.categories.length ? <span className="post-row__category">{post.categories[0]}</span> : null}
          <span className="post-row__dot" aria-hidden="true">·</span>
          <span className="post-row__stat">{words} 字</span>
          <span className="post-row__dot" aria-hidden="true">·</span>
          <span className="post-row__time">
            <Clock3 size={12} aria-hidden="true" /> {relativeTime(post.updated)}
          </span>
        </div>
      </div>
      <ChevronRight size={18} className="post-row__chevron" aria-hidden="true" />
    </Link>
  );
}
