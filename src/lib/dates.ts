const pad = (value: number) => String(value).padStart(2, '0');

/** Format a Date as a local datetime string with minute precision. */
export function nowInput(date: Date = new Date()): string {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

/** Parse Hexo-style front matter dates as local time unless an explicit offset is present. */
export function parseLocalDate(value: unknown): Date | null {
  if (value instanceof Date) return Number.isNaN(value.getTime()) ? null : value;
  if (typeof value !== 'string') return null;
  const input = value.trim();
  if (!input) return null;

  const match = input.match(
    /^(\d{4})-(\d{1,2})-(\d{1,2})(?:[T ](\d{1,2}):(\d{2})(?::(\d{2}))?)?\s*(Z|[+-]\d{2}:?\d{2})?$/i,
  );
  if (match) {
    const [, year, month, day, hour = '0', minute = '0', second = '0', zone] = match;
    if (zone) {
      const parsed = new Date(input.replace(' ', 'T'));
      return Number.isNaN(parsed.getTime()) ? null : parsed;
    }
    const date = new Date(
      Number(year),
      Number(month) - 1,
      Number(day),
      Number(hour),
      Number(minute),
      Number(second),
    );
    return Number.isNaN(date.getTime()) ? null : date;
  }

  const parsed = new Date(input);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

/** Convert any accepted date representation to our local editor value. */
export function toDateInput(value: unknown, fallback: Date = new Date()): string {
  return nowInput(parseLocalDate(value) ?? fallback);
}

/** The format Hexo expects in YAML front matter. */
export function toFrontMatterDate(value: unknown): string {
  const date = parseLocalDate(value) ?? new Date();
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}`;
}

export function formatDateCN(value: unknown, withYear = true): string {
  const date = parseLocalDate(value);
  if (!date) return '日期未知';
  return withYear
    ? `${date.getFullYear()}年${date.getMonth() + 1}月${date.getDate()}日`
    : `${date.getMonth() + 1}月${date.getDate()}日`;
}

export function formatDateCompact(value: unknown): string {
  const date = parseLocalDate(value);
  if (!date) return '—';
  return `${date.getFullYear()}.${pad(date.getMonth() + 1)}.${pad(date.getDate())}`;
}

export function formatDateTime(value: unknown): string {
  const date = parseLocalDate(value);
  if (!date) return '—';
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

export function formatClock(value: unknown): string {
  const date = parseLocalDate(value);
  if (!date) return '—';
  return `${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

export function relativeTime(value: unknown, now: Date = new Date()): string {
  const date = parseLocalDate(value);
  if (!date) return '—';
  const diff = now.getTime() - date.getTime();
  const future = diff < 0;
  const seconds = Math.abs(diff) / 1000;
  if (seconds < 45) return future ? '片刻后' : '刚刚';
  const units: Array<[number, string]> = [
    [60, '分钟'],
    [3600, '小时'],
    [86400, '天'],
    [86400 * 30, '个月'],
    [86400 * 365, '年'],
  ];
  let label = '刚刚';
  for (let i = 0; i < units.length; i += 1) {
    const [divisor, name] = units[i];
    if (seconds >= divisor) {
      const next = units[i + 1];
      const amount = Math.floor(seconds / divisor);
      if (!next || seconds < next[0]) {
        label = `${amount}${name}`;
        break;
      }
    }
  }
  return future ? `${label}后` : `${label}前`;
}

export function monthLabel(date: Date): string {
  return `${date.getFullYear()}.${pad(date.getMonth() + 1)}`;
}

export function monthKey(value: unknown): string {
  const date = parseLocalDate(value) ?? new Date(0);
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}`;
}

export function fileStamp(date: Date = new Date()): string {
  return `${date.getFullYear()}${pad(date.getMonth() + 1)}${pad(date.getDate())}-${pad(date.getHours())}${pad(date.getMinutes())}`;
}

export function daysBetween(a: Date, b: Date): number {
  const start = new Date(a.getFullYear(), a.getMonth(), a.getDate()).getTime();
  const end = new Date(b.getFullYear(), b.getMonth(), b.getDate()).getTime();
  return Math.round((end - start) / 86400000);
}
