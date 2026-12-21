export const SECOND = 1000;
export const MINUTE = 60 * SECOND;
export const HOUR = 60 * MINUTE;
export const DAY = 24 * HOUR;

/** Short human duration: "2d 4h", "13m 5s", "42s". */
export function fmtDur(ms: number): string {
  if (ms <= 0) return '0s';
  const s = Math.floor(ms / 1000);
  const d = Math.floor(s / 86400);
  const h = Math.floor((s % 86400) / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  const parts: string[] = [];
  if (d) parts.push(`${d}d`);
  if (h) parts.push(`${h}h`);
  if (m) parts.push(`${m}m`);
  if (sec && !d && !h) parts.push(`${sec}s`);
  return parts.slice(0, 2).join(' ') || '0s';
}

/** Discord relative timestamp for a future time. */
export function rel(ms: number): string {
  const ts = Math.floor(ms / 1000);
  return `<t:${ts}:R>`;
}

/** Parse "10m", "2h30m", "1d", "45s", or plain seconds. Returns ms or null. */
export function parseDur(input: string): number | null {
  const str = input.trim().toLowerCase();
  if (/^\d+$/.test(str)) return Number(str) * 1000;
  const re = /(\d+(?:\.\d+)?)\s*(d|h|m|s)/g;
  let total = 0;
  let matched = false;
  let m: RegExpExecArray | null;
  while ((m = re.exec(str))) {
    matched = true;
    const n = Number(m[1]);
    const unit = m[2];
    total += n * (unit === 'd' ? 86400e3 : unit === 'h' ? 3600e3 : unit === 'm' ? 60e3 : 1000);
  }
  return matched ? total : null;
}
