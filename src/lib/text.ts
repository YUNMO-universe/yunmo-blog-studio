/** Count CJK characters plus Latin/number words. */
export function countWords(value: string): number {
  if (!value) return 0;
  const cjk = value.match(/\p{Script=Han}/gu)?.length ?? 0;
  const rest = value.replace(/\p{Script=Han}/gu, ' ');
  const latin = rest.match(/[A-Za-z0-9]+(?:['’\-][A-Za-z0-9]+)*/g)?.length ?? 0;
  return cjk + latin;
}

export function readingMinutes(words: number): number {
  if (words <= 0) return 0;
  return Math.max(1, Math.ceil(words / 300));
}

export function stripMarkdown(value: string): string {
  return value
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/`([^`]*)`/g, '$1')
    .replace(/!\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
    .replace(/<[^>]+>/g, ' ')
    .replace(/^\s{0,3}#{1,6}\s+/gm, '')
    .replace(/^\s{0,3}>\s?/gm, '')
    .replace(/^\s*[-*+]\s+/gm, '')
    .replace(/^\s*\d+\.\s+/gm, '')
    .replace(/[*_~]{1,3}/g, '')
    .replace(/\|/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function excerptFromMarkdown(value: string, maxLength = 130): string {
  const plain = stripMarkdown(value);
  const chars = Array.from(plain);
  if (chars.length <= maxLength) return plain;
  return `${chars.slice(0, maxLength).join('').trimEnd()}…`;
}

export function truncate(value: string, maxLength: number): string {
  const chars = Array.from(value);
  return chars.length <= maxLength ? value : `${chars.slice(0, maxLength - 1).join('')}…`;
}

export function uniqueStrings(values: string[]): string[] {
  const seen = new Set<string>();
  const result: string[] = [];
  for (const value of values) {
    const trimmed = value.trim();
    if (!trimmed) continue;
    const key = trimmed.toLocaleLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    result.push(trimmed);
  }
  return result;
}

export function splitList(value: string): string[] {
  return uniqueStrings(value.split(/[,，、\n]/));
}

export function titleCaseDate(date: Date): string {
  return `${date.getMonth() + 1} 月 ${date.getDate()} 日`;
}
