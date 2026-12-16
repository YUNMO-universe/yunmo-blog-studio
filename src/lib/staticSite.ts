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
