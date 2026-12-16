import type { BlogSettings, Post } from '../types';

export const DEFAULT_SETTINGS: BlogSettings = {
  siteTitle: '云墨宇宙',
  siteUrl: 'https://yunmo-universe.github.io',
  repoOwner: 'YUNMO-universe',
  repoName: 'yunmo-universe.github.io',
  branch: 'source',
  postsDir: 'source/_posts',
  draftsDir: 'source/_drafts',
  imagesDir: 'source/images/studio',
  theme: 'system',
};

export function normalizeDir(value: string): string {
  return value.trim().replace(/^\/+|\/+$/g, '').replace(/\/{2,}/g, '/');
}

export function normalizeSiteUrl(value: string): string {
  const trimmed = value.trim().replace(/\/+$/g, '');
  if (!trimmed) return '';
  return /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
}

export function repoPath(...parts: string[]): string {
  return parts.map((part) => normalizeDir(part)).filter(Boolean).join('/');
}

export function postTargetPath(post: Pick<Post, 'status' | 'slug'>, settings: BlogSettings): string {
  const dir = post.status === 'draft' ? settings.draftsDir : settings.postsDir;
  return repoPath(dir, `${post.slug}.md`);
}

export function postDirForStatus(status: Post['status'], settings: BlogSettings): string {
  return normalizeDir(status === 'draft' ? settings.draftsDir : settings.postsDir);
}

export function imagesPublicBase(settings: BlogSettings): string {
  const dir = normalizeDir(settings.imagesDir);
  const relative = dir.startsWith('source/') ? dir.slice('source/'.length) : dir;
  return `/${relative.replace(/^\/+|\/+$/g, '')}/`;
}

export function imagePathForFilename(filename: string, settings: BlogSettings): string {
  return repoPath(settings.imagesDir, filename);
}

export function imageUrlForFilename(filename: string, settings: BlogSettings): string {
  return `${imagesPublicBase(settings)}${filename}`;
}

export function encodeRepoPath(path: string): string {
  return path.split('/').map((part) => encodeURIComponent(part)).join('/');
}

export function rawGitHubUrl(settings: BlogSettings, path: string): string {
  const base = `https://raw.githubusercontent.com/${encodeURIComponent(settings.repoOwner)}/${encodeURIComponent(settings.repoName)}`;
  return `${base}/${encodeRepoPath(settings.branch)}/${encodeRepoPath(path)}`;
}

/**
 * Resolve an image reference in Markdown to something the local preview can load.
 * Root-relative images inside the configured image directory use the source branch
 * so previews work before GitHub Pages rebuilds.
 */
export function resolvePreviewImage(src: string, settings: BlogSettings): string {
  if (!src) return src;
  if (/^(https?:|data:|blob:)/i.test(src)) return src;
  try {
    const publicBase = imagesPublicBase(settings);
    if (src.startsWith(publicBase)) {
      const rest = src.slice(publicBase.length).split(/[?#]/)[0];
      return rawGitHubUrl(settings, repoPath(settings.imagesDir, rest));
    }
    if (src.startsWith('/')) {
      const site = normalizeSiteUrl(settings.siteUrl);
      return site ? `${site}${src}` : src;
    }
    const site = normalizeSiteUrl(settings.siteUrl);
    return site ? `${site}/${src.replace(/^\.\//, '')}` : src;
  } catch {
    return src;
  }
}

export function siteHomeUrl(settings: BlogSettings): string {
  return normalizeSiteUrl(settings.siteUrl) || `https://${settings.repoOwner}.github.io`;
}

export function isDirectMarkdownChild(path: string, dir: string): boolean {
  const prefix = `${normalizeDir(dir)}/`;
  if (!path.startsWith(prefix) || !path.toLowerCase().endsWith('.md')) return false;
  const rest = path.slice(prefix.length);
  return Boolean(rest) && !rest.includes('/');
}

/** Repository README files inside drafts/posts are documentation, not articles. */
export function isReadmeScaffold(path: string): boolean {
  return /(^|\/)readme\.md$/i.test(path);
}

export function isArticleMarkdown(path: string, dir: string): boolean {
  return isDirectMarkdownChild(path, dir) && !isReadmeScaffold(path);
}

export function validateRemoteSettings(settings: BlogSettings): string | null {
  if (!settings.repoOwner.trim() || !settings.repoName.trim()) return '请填写 GitHub 仓库的 owner 和仓库名。';
  if (!settings.branch.trim()) return '请填写分支名。';
  if (!normalizeDir(settings.postsDir) || !normalizeDir(settings.draftsDir) || !normalizeDir(settings.imagesDir)) {
    return '请填写已发布文章目录、草稿目录和图片上传目录。';
  }
  for (const value of [settings.postsDir, settings.draftsDir, settings.imagesDir, settings.branch]) {
    if (value.split('/').some((part) => part === '..' || part === '.')) return '路径不能包含相对路径标记（. 或 ..）。';
  }
  if (!/^[A-Za-z0-9_.-]+$/.test(settings.repoOwner) || !/^[A-Za-z0-9_.-]+$/.test(settings.repoName)) {
    return 'owner 或仓库名格式不正确。';
  }
  return null;
}
