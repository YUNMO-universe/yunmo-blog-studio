import { pinyin } from 'pinyin-pro';
import { nowInput } from './dates';

/**
 * Turn a (mostly Chinese or English) title into a URL-friendly slug.
 * Chinese characters are transliterated to pinyin.
 */
export function slugify(title: string): string {
  const source = title.trim();
  if (!source) return '';
  let tokens: string[];
  try {
    tokens = pinyin(source, {
      toneType: 'none',
      type: 'array',
      nonZh: 'consecutive',
      v: true,
    }) as string[];
  } catch {
    tokens = [source];
  }
  const latin = tokens.join(' ').normalize('NFKD');
  return latin
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .replace(/-{2,}/g, '-')
    .slice(0, 72)
    .replace(/-+$/g, '');
}

export function fallbackSlug(date: string = nowInput()): string {
  const stamp = date.replace(/[-:T]/g, '').slice(0, 12);
  return `draft-${stamp}`;
}

export function slugFromFilename(path: string): string {
  const name = path.split('/').pop() ?? path;
  return name.replace(/\.md$/i, '');
}

export interface SlugValidation {
  ok: boolean;
  message?: string;
}

/** Literal filenames, not YAML values. Keep it portable across GitHub and Hexo. */
export function validateSlug(value: string): SlugValidation {
  const slug = value.trim();
  if (!slug) return { ok: false, message: '请填写文章文件名。' };
  if (slug !== value) return { ok: false, message: '文件名首尾不能有空格。' };
  if (slug.length > 120) return { ok: false, message: '文件名不能超过 120 个字符。' };
  if (slug === '.' || slug === '..' || slug.startsWith('.')) {
    return { ok: false, message: '文件名不能以点号开头。' };
  }
  if (/[\\/:*?"<>|\u0000-\u001f]/.test(slug)) {
    return { ok: false, message: '文件名不能包含 / \\ : * ? " < > | 等字符。' };
  }
  if (/\s/.test(slug)) return { ok: false, message: '文件名不能包含空格，推荐使用小写英文和连字符。' };
  return { ok: true };
}
