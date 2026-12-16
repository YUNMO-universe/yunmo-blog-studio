import { JSON_SCHEMA, dump, load } from 'js-yaml';
import type { Post, PostStatus } from '../types';
import { nowInput, toDateInput, toFrontMatterDate } from './dates';
import { newId } from './ids';
import { slugFromFilename } from './slug';
import { uniqueStrings } from './text';

const KNOWN_KEYS = ['title', 'date', 'updated', 'description', 'categories', 'tags'] as const;

export interface ParsedFrontMatter {
  data: Record<string, unknown>;
  content: string;
  hadFrontMatter: boolean;
}

export class FrontMatterError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'FrontMatterError';
  }
}

function normalizeContent(value: string): string {
  return value.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n');
}

export function parseFrontMatter(raw: string): ParsedFrontMatter {
  const source = normalizeContent(raw);
  const match = source.match(/^---[ \t]*\n([\s\S]*?)\n(?:---|\.\.\.)[ \t]*(?:\n|$)/);
  if (!match) return { data: {}, content: source, hadFrontMatter: false };

  let loaded: unknown;
  try {
    loaded = load(match[1], { schema: JSON_SCHEMA });
  } catch (error) {
    throw new FrontMatterError(`文章头部的 YAML 无法解析：${(error as Error).message}`);
  }
  if (loaded !== null && loaded !== undefined && (typeof loaded !== 'object' || Array.isArray(loaded))) {
    throw new FrontMatterError('文章头部的 YAML 必须是一个键值对象。');
  }
  return {
    data: (loaded as Record<string, unknown> | null) ?? {},
    content: source.slice(match[0].length),
    hadFrontMatter: true,
  };
}

export function stringifyFrontMatter(data: Record<string, unknown>, content: string): string {
  const body = content.replace(/\r\n?/g, '\n').replace(/\s+$/g, '');
  let header: string;
  try {
    header = dump(data, {
      schema: JSON_SCHEMA,
      lineWidth: -1,
      noRefs: true,
      sortKeys: false,
    });
  } catch (error) {
    throw new FrontMatterError(`无法写入文章头部：${(error as Error).message}`);
  }
  return `---\n${header.replace(/\n$/, '')}\n---\n\n${body}${body ? '\n' : ''}`;
}

function asStringArray(value: unknown): string[] {
  if (value === null || value === undefined) return [];
  if (Array.isArray(value)) {
    return uniqueStrings(
      value.flatMap((item) => asStringArray(item)),
    );
  }
  if (typeof value === 'string' || typeof value === 'number') {
    const string = String(value).trim();
    return string ? [string] : [];
  }
  return [];
}

export function postToFrontMatter(post: Post): Record<string, unknown> {
  const frontMatter: Record<string, unknown> = {
    title: post.title.trim() || '无标题文章',
    date: toFrontMatterDate(post.date),
    updated: toFrontMatterDate(post.updated),
  };
  const description = post.description.trim();
  if (description) frontMatter.description = description;
  if (post.categories.length) frontMatter.categories = post.categories;
  if (post.tags.length) frontMatter.tags = post.tags;

  const extras = sanitizeExtras(post.extra);
  for (const key of Object.keys(extras)) {
    if (!(key in frontMatter)) frontMatter[key] = extras[key];
  }
  return frontMatter;
}

export function serializePost(post: Post): string {
  return stringifyFrontMatter(postToFrontMatter(post), post.content);
}

export function sanitizeExtras(extra: Record<string, unknown> | undefined): Record<string, unknown> {
  if (!extra) return {};
  const result: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(extra)) {
    if (value === undefined) continue;
    if ((KNOWN_KEYS as readonly string[]).includes(key)) continue;
    result[key] = value;
  }
  return result;
}

interface RemotePostInput {
  path: string;
  status: PostStatus;
  content: string;
  sha: string;
}

export function postFromRemote({ path, status, content, sha }: RemotePostInput): Post {
  const parsed = parseFrontMatter(content);
  const slug = slugFromFilename(path);
  const data = parsed.data;
  const date = toDateInput(data.date, new Date());
  const updated = data.updated ? toDateInput(data.updated, new Date(date)) : date;
  const titleValue = typeof data.title === 'string' ? data.title.trim() : '';
  const descriptionValue = typeof data.description === 'string' ? data.description.trim() : '';
  const extras: Record<string, unknown> = { ...data };
  for (const key of KNOWN_KEYS) delete extras[key];

  return {
    id: newId('post'),
    slug,
    title: titleValue || slug || '无标题文章',
    description: descriptionValue,
    content: parsed.content.replace(/^\n+/, ''),
    date,
    updated,
    categories: asStringArray(data.categories),
    tags: asStringArray(data.tags),
    status,
    extra: extras,
    slugManual: true,
    deleted: false,
    dirty: false,
    remotePath: path,
    remoteSha: sha,
    createdAt: nowInput(),
    localRev: 0,
    source: 'github',
  };
}

export function createEmptyDraft(seed?: Partial<Post>): Post {
  const date = nowInput();
  const fallback = seed?.slug ?? `draft-${date.replace(/[-:T]/g, '').slice(0, 12)}`;
  return {
    id: newId('post'),
    slug: fallback,
    title: '未命名草稿',
    description: '',
    content: '',
    date,
    updated: date,
    categories: [],
    tags: [],
    status: 'draft',
    extra: {},
    slugManual: false,
    deleted: false,
    dirty: true,
    createdAt: date,
    localRev: 0,
    source: 'local',
    ...seed,
  };
}

export function applyRemoteContent(
  post: Post,
  remoteContent: string,
  remotePath: string,
  remoteSha: string,
  status: PostStatus,
): Post {
  const parsed = parseFrontMatter(remoteContent);
  const data = parsed.data;
  const date = toDateInput(data.date, new Date(post.date));
  const updated = data.updated ? toDateInput(data.updated, new Date(date)) : date;
  const titleValue = typeof data.title === 'string' ? data.title.trim() : '';
  const descriptionValue = typeof data.description === 'string' ? data.description.trim() : '';
  const extras: Record<string, unknown> = { ...data };
  for (const key of KNOWN_KEYS) delete extras[key];
  return {
    ...post,
    slug: slugFromFilename(remotePath),
    title: titleValue || post.title || slugFromFilename(remotePath) || '无标题文章',
    description: descriptionValue,
    content: parsed.content.replace(/^\n+/, ''),
    date,
    updated,
    categories: asStringArray(data.categories),
    tags: asStringArray(data.tags),
    status,
    extra: extras,
    remotePath,
    remoteSha,
    deleted: false,
    dirty: false,
    conflict: undefined,
    localRev: 0,
    source: 'github',
  };
}
