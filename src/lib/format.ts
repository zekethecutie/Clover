import { fmtDur } from './time.js';

export function formatDuration(ms: number): string {
  return fmtDur(ms);
}
