import type { StaticPage, StaticSettings, ThemePreference } from '../types';
import { normalizeDir, normalizeSiteUrl } from './paths';

export const DEFAULT_STATIC_SETTINGS: StaticSettings = {
  siteTitle: '云墨 · Personal Site',
  siteUrl: 'https://yunmo-universe.github.io/yunmo-site',
  repoOwner: 'YUNMO-universe',
  repoName: 'yunmo-site',
  branch: 'master',
  notesDir: 'notes',
  theme: 'system',
};

export function normalizeStaticSettings(input: StaticSettings): StaticSettings {
  const theme: ThemePreference = input.theme === 'light' || input.theme === 'dark' ? input.theme : 'system';
  return {
    siteTitle: input.siteTitle?.trim() || '云墨 · Personal Site',
    siteUrl: normalizeSiteUrl(input.siteUrl ?? ''),
    repoOwner: input.repoOwner?.trim() ?? '',
    repoName: input.repoName?.trim() ?? '',
    branch: input.branch?.trim() ?? '',
    notesDir: normalizeDir(input.notesDir ?? '') || 'notes',
    theme,
  };
}

export function validateStaticSettings(settings: StaticSettings): string | null {
  if (!settings.repoOwner.trim() || !settings.repoName.trim()) return '请填写 GitHub 仓库的 owner 和仓库名。';
  if (!settings.branch.trim()) return '请填写分支名。';
  if (!/^[A-Za-z0-9_.-]+$/.test(settings.repoOwner) || !/^[A-Za-z0-9_.-]+$/.test(settings.repoName)) {
    return 'owner 或仓库名格式不正确。';
  }
  if (!/^[A-Za-z0-9_./-]+$/.test(settings.branch) || settings.branch.includes('..')) {
    return '分支名格式不正确。';
  }
  if (!settings.notesDir.trim()) return '请填写手记目录。';
  if (settings.notesDir.split('/').some((part) => part === '..' || part === '.')) return '路径不能包含相对路径标记（. 或 ..）。';
  return null;
}

export function isStaticHtmlPath(path: string): boolean {
  return /\.html?$/i.test(path);
}

export function isNotePath(path: string, settings: StaticSettings): boolean {
  const dir = normalizeDir(settings.notesDir);
  return Boolean(dir) && path.startsWith(`${dir}/`);
}

export function staticHomeUrl(settings: StaticSettings): string {
  return normalizeSiteUrl(settings.siteUrl) || `https://${settings.repoOwner}.github.io/${settings.repoName}`;
}

export function staticPageUrl(settings: StaticSettings, path: string): string {
  const base = normalizeSiteUrl(settings.siteUrl) || `https://${settings.repoOwner}.github.io/${settings.repoName}`;
  return `${base}/${path.split('/').map((part) => encodeURIComponent(part)).join('/')}`;
}

function decodeEntities(value: string): string {
  const named: Record<string, string> = {
    amp: '&',
    lt: '<',
    gt: '>',
    quot: '"',
    apos: "'",
    nbsp: ' ',
    hellip: '…',
    mdash: '—',
    ndash: '–',
    middot: '·',
  };
  return value.replace(/&(#x[0-9a-f]+|#\d+|[a-z][a-z0-9]+);/gi, (entity, code: string) => {
    if (code[0] === '#') {
      const numeric = code[1]?.toLowerCase() === 'x' ? Number.parseInt(code.slice(2), 16) : Number.parseInt(code.slice(1), 10);
      return Number.isFinite(numeric) ? String.fromCodePoint(numeric) : entity;
    }
    return named[code.toLowerCase()] ?? entity;
  });
}

function cleanText(value: string): string {
  return decodeEntities(value.replace(/<[^>]*>/g, ' ')).replace(/\s+/g, ' ').trim();
}

function readAttributes(tag: string): Record<string, string> {
  const attrs: Record<string, string> = {};
  const pattern = /([A-Za-z_:][-A-Za-z0-9_:.]*)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'>]+))/g;
  let match: RegExpExecArray | null;
  while ((match = pattern.exec(tag))) {
    attrs[match[1].toLowerCase()] = decodeEntities(match[2] ?? match[3] ?? match[4] ?? '');
  }
  return attrs;
}

function visibleText(html: string): string {
  const main = html.match(/<main\b[^>]*>([\s\S]*?)<\/main>/i)?.[1]
    ?? html.match(/<body\b[^>]*>([\s\S]*?)<\/body>/i)?.[1]
    ?? html;
  return cleanText(main.replace(/<(script|style|noscript)\b[^>]*>[\s\S]*?<\/\1>/gi, ' ').replace(/<!--[\s\S]*?-->/g, ' '));
}

function fallbackTitle(path: string): string {
  const filename = path.split('/').pop() ?? path;
  return filename.replace(/\.html?$/i, '').replace(/[-_]+/g, ' ').trim() || '未命名页面';
}

/** Extract the values the page list and editor can show without parsing the whole DOM. */
export function parseHtmlPage(content: string, path: string): { title: string; description: string } {
  const titleMatch = content.match(/<title\b[^>]*>([\s\S]*?)<\/title>/i);
  const h1Match = content.match(/<h1\b[^>]*>([\s\S]*?)<\/h1>/i);
  let ogTitle = '';
  let description = '';
  for (const tag of content.match(/<meta\b[^>]*>/gi) ?? []) {
    const attrs = readAttributes(tag);
    const name = (attrs.name ?? attrs.property ?? '').toLowerCase();
    if (name === 'og:title' && !ogTitle) ogTitle = cleanText(attrs.content ?? '');
    if ((name === 'description' || name === 'og:description') && !description) description = cleanText(attrs.content ?? '');
  }
  let title = cleanText(titleMatch?.[1] ?? '') || ogTitle || cleanText(h1Match?.[1] ?? '') || fallbackTitle(path);
  title = title.replace(/\s*[—–-]\s*云墨\s*$/, '').replace(/\s*·\s*云墨\s*$/, '').trim() || title;
  if (!description) {
    const text = visibleText(content);
    description = text.length > 180 ? `${text.slice(0, 180).trim()}…` : text;
  }
  return { title, description };
}

export function staticPageFromRemote(
  path: string,
  content: string,
  sha: string,
  nowIso: string,
  id: string,
): StaticPage {
  const meta = parseHtmlPage(content, path);
  return {
    id,
    path,
    title: meta.title,
    description: meta.description,
    content,
    updated: nowIso,
    dirty: false,
    deleted: false,
    remoteSha: sha,
    lastSyncedAt: nowIso,
    createdAt: nowIso,
    localRev: 0,
    source: 'github',
  };
}

export function applyStaticRemoteContent(
  page: StaticPage,
  content: string,
  sha: string,
  nowIso: string,
): StaticPage {
  const meta = parseHtmlPage(content, page.path);
  return {
    ...page,
    title: meta.title,
    description: meta.description,
    content,
    remoteSha: sha,
    lastSyncedAt: nowIso,
    dirty: false,
    deleted: false,
    conflict: undefined,
    localRev: 0,
    source: 'github',
  };
}

/** Normalize a repository path without resolving or silently dropping unsafe segments. */
export function normalizeStaticPath(path: string): string {
  return path.trim().replace(/\\/g, '/').replace(/^\/+|\/+$/g, '').replace(/\/{2,}/g, '/');
}

export function validateNewStaticPath(path: string, pages: StaticPage[]): string | null {
  const clean = normalizeStaticPath(path);
  if (!clean) return '请填写文件名。';
  if (!isStaticHtmlPath(clean)) return '文件必须是 .html 或 .htm。';
  const parts = clean.split('/');
  if (parts.some((part) => !part || part === '.' || part === '..' || part.startsWith('.'))) {
    return '路径不能包含空目录、.、.. 或隐藏目录。';
  }
  if (!parts.every((part) => /^[A-Za-z0-9][A-Za-z0-9._-]*$/.test(part))) {
    return '路径只能使用字母、数字、点、下划线和连字符。';
  }
  if (parts.some((part) => part.toLowerCase() === 'node_modules')) return '不能在 node_modules 中添加文件。';
  if (pages.some((page) => page.path.toLowerCase() === clean.toLowerCase())) return '这个路径已经存在。';
  return null;
}

function escapeStaticHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function relativeSegments(fromDir: string, toSegments: string[]): string {
  const from = fromDir ? fromDir.split('/').filter(Boolean) : [];
  let common = 0;
  while (common < from.length && common < toSegments.length && from[common] === toSegments[common]) common += 1;
  return [...Array(from.length - common).fill('..'), ...toSegments.slice(common)].join('/');
}

function staticDirectory(path: string): string {
  return normalizeStaticPath(path).split('/').slice(0, -1).join('/');
}

function updateStaticMeta(html: string, attr: 'name' | 'property', key: string, value: string): string {
  const pattern = new RegExp(`<meta\\b[^>]*\\b${attr}\\s*=\\s*["']${key}["'][^>]*>`, 'i');
  const tag = `<meta ${attr}="${key}" content="${escapeStaticHtml(value)}">`;
  if (pattern.test(html)) return html.replace(pattern, () => tag);
  return html.replace(/<\/head>/i, () => `  ${tag}\n</head>`);
}

function staticTemplatePage(pages: StaticPage[], path: string, settings: StaticSettings): StaticPage | null {
  const available = pages.filter((page) => !page.deleted);
  if (isNotePath(path, settings)) {
    return (
      available.find((page) => isNotePath(page.path, settings) && page.path === `${settings.notesDir}/hello-yunmo.html`) ??
      available.find((page) => isNotePath(page.path, settings)) ??
      null
    );
  }
  return (
    available.find((page) => !isNotePath(page.path, settings) && page.path === 'about.html') ??
    available.find(
      (page) =>
        !isNotePath(page.path, settings) &&
        !['index.html', 'index.htm', '404.html', '404.htm'].includes(page.path.toLowerCase()),
    ) ??
    available.find((page) => !isNotePath(page.path, settings)) ??
    null
  );
}

function fallbackStaticTemplate(): string {
  return `<!doctype html>
<html lang="zh-CN">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>新页面 — 云墨</title>
  <meta name="description" content="">
  <link rel="stylesheet" href="assets/css/style.css">
</head>
<body id="top">
  <main id="main"></main>
</body>
</html>`;
}

/**
 * Build a page in the personal site's own HTML shell.
 * The original header/footer/navigation are kept; only the main content is replaced.
 */
export function buildNewStaticPageContent({
  pages,
  settings,
  path,
  title,
  description,
  now,
  bodyHtml,
}: {
  pages: StaticPage[];
  settings: StaticSettings;
  path: string;
  title: string;
  description: string;
  now: string;
  /** Optional pre-rendered inner HTML for the article/page body (e.g. AI generated). */
  bodyHtml?: string;
}): string {
  const cleanPath = normalizeStaticPath(path);
  const note = isNotePath(cleanPath, settings);
  const template = staticTemplatePage(pages, cleanPath, settings);
  const templatePath = template?.path ?? '';
  const templateDir = staticDirectory(templatePath);
  const newDir = staticDirectory(cleanPath);
  const basePath = relativeSegments(newDir, templateDir ? templateDir.split('/') : []);
  const baseHref = basePath ? `${basePath}/` : './';
  const date = now.slice(0, 10);
  const displayDate = date.replace(/-/g, '.');
  const safeTitle = escapeStaticHtml(title);
  const safeDescription = escapeStaticHtml(description);
  const bodyCopy = description ? safeDescription : '从这里开始写下这个页面的内容。';
  const customBody = bodyHtml?.trim();
  const noteBody = customBody || `<p>${description ? safeDescription : '从这里开始写下这篇手记。'}</p>`;
  const pageBody = customBody || `<p>${bodyCopy}</p>`;

  const main = note
    ? `<main id="main">
    <article class="article-page">
      <div class="container">
        <header class="article-head">
          <div class="article-head__meta">
            <time datetime="${escapeStaticHtml(date)}">${escapeStaticHtml(displayDate)}</time>
            <span>手记</span>
            <span>1 min read</span>
          </div>
          <h1 class="article-head__title">${safeTitle}</h1>
          ${description ? `<p class="article-head__dek">${safeDescription}</p>` : ''}
        </header>
        <div class="article-layout">
          <div class="article-body">
            ${noteBody}
            <div class="article-end">
              <a class="article-back" href="${escapeStaticHtml(relativeSegments(templateDir, ['notes.html']))}">← 回到手记</a>
            </div>
          </div>
        </div>
      </div>
    </article>
  </main>`
    : `<main id="main">
    <header class="page-hero">
      <div class="container">
        <p class="page-hero__index">YunMo / Page</p>
        <h1 class="page-hero__title">${safeTitle}</h1>
        <p class="page-hero__lede">${bodyCopy}</p>
      </div>
    </header>
    <section class="section">
      <div class="container">
        ${pageBody}
      </div>
    </section>
  </main>`;

  let html = template?.content ?? fallbackStaticTemplate();
  html = html.replace(/\s+aria-current=("[^"]*"|'[^']*')/gi, '');
  html = html.replace(/<main\b[^>]*>[\s\S]*?<\/main>/i, () => main);
  if (!/<main\b/i.test(html)) html = html.replace(/<body\b[^>]*>/i, (body) => `${body}\n${main}`);
  html = html.replace(/<base\b[^>]*>/gi, '');
  html = html.replace(/<head\b[^>]*>/i, (head) => `${head}\n  <base href="${escapeStaticHtml(baseHref)}">`);
  html = html.replace(/<title\b[^>]*>[\s\S]*?<\/title>/i, () => `<title>${safeTitle} — 云墨</title>`);
  html = updateStaticMeta(html, 'name', 'description', description || title);
  html = updateStaticMeta(html, 'property', 'og:title', title);
  html = updateStaticMeta(html, 'property', 'og:description', description || title);
  html = updateStaticMeta(html, 'property', 'og:type', note ? 'article' : 'website');
  return html;
}
