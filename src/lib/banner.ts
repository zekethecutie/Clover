import path from 'node:path';
import fs from 'node:fs';
import { AttachmentBuilder } from 'discord.js';
import { createCanvas, GlobalFonts, type SKRSContext2D } from '@napi-rs/canvas';

let fontsReady = false;

function ensureFonts(): void {
  if (fontsReady) return;
  fontsReady = true;
  const dir = path.join(process.cwd(), 'assets', 'fonts');
  const reg: [string, string][] = [
    ['Poppins-Bold.ttf', 'CloverDisplay'],
    ['Poppins-SemiBold.ttf', 'CloverSemi'],
    ['Poppins-Regular.ttf', 'CloverBody'],
  ];
  for (const [file, family] of reg) {
    const p = path.join(dir, file);
    try {
      if (fs.existsSync(p)) GlobalFonts.registerFromPath(p, family);
    } catch {
      /* fall back to system fonts */
    }
  }
}

function clean(text: string): string {
  return text.replace(/[^\x20-\x7E\u00A0-\u024F]/g, '').replace(/\s+/g, ' ').trim();
}

export type BannerTheme = 'green' | 'gold' | 'blue' | 'purple' | 'red' | 'teal' | 'orange' | 'slate';

const THEMES: Record<BannerTheme, { from: string; to: string; glow: string }> = {
  green: { from: '#052e16', to: '#15803d', glow: '#4ade80' },
  gold: { from: '#3b2a05', to: '#b45309', glow: '#fde047' },
  blue: { from: '#0c1a3a', to: '#1d4ed8', glow: '#60a5fa' },
  purple: { from: '#220d3b', to: '#7e22ce', glow: '#d8b4fe' },
  red: { from: '#3b0a0a', to: '#b91c1c', glow: '#fca5a5' },
  teal: { from: '#042f2e', to: '#0f766e', glow: '#5eead4' },
  orange: { from: '#3b1505', to: '#c2410c', glow: '#fdba74' },
  slate: { from: '#111827', to: '#334155', glow: '#94a3b8' },
};

/** Rounded rectangle path. */
function rr(ctx: SKRSContext2D, x: number, y: number, w: number, h: number, r: number): void {
  const rad = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.arcTo(x + w, y, x + w, y + h, rad);
  ctx.arcTo(x + w, y + h, x, y + h, rad);
  ctx.arcTo(x, y + h, x, y, rad);
  ctx.arcTo(x, y, x + w, y, rad);
  ctx.closePath();
}

function drawClover(ctx: SKRSContext2D, cx: number, cy: number, size: number, color: string, alpha = 1): void {
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.fillStyle = color;
  const r = size * 0.36;
  const off = size * 0.33;
  for (const [dx, dy] of [
    [0, -off],
    [off, 0],
    [0, off],
    [-off, 0],
  ]) {
    ctx.beginPath();
    ctx.arc(cx + dx, cy + dy, r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.beginPath();
  ctx.arc(cx, cy, r * 0.55, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = color;
  ctx.lineWidth = Math.max(2, size * 0.09);
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(cx, cy + r * 0.5);
  ctx.quadraticCurveTo(cx + size * 0.18, cy + size * 0.62, cx + size * 0.1, cy + size * 0.9);
  ctx.stroke();
  ctx.restore();
}

function baseCanvas(w: number, h: number, theme: BannerTheme): { canvas: any; ctx: SKRSContext2D; t: (typeof THEMES)[BannerTheme] } {
  ensureFonts();
  const canvas = createCanvas(w, h);
  const ctx = canvas.getContext('2d');
  const t = THEMES[theme] ?? THEMES.green;
  const g = ctx.createLinearGradient(0, 0, w, h);
  g.addColorStop(0, t.from);
  g.addColorStop(1, t.to);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);

  // soft glow blobs
  const glow = ctx.createRadialGradient(w * 0.86, h * 0.15, 10, w * 0.86, h * 0.15, w * 0.42);
  glow.addColorStop(0, `${t.glow}55`);
  glow.addColorStop(1, `${t.glow}00`);
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, w, h);

  // subtle clover pattern
  for (let i = 0; i < 9; i++) {
    const px = (i * 173 + 61) % w;
    const py = (i * 97 + 37) % h;
    drawClover(ctx, px, py, 34 + (i % 3) * 16, '#ffffff', 0.045);
  }

  // bottom accent line
  ctx.fillStyle = `${t.glow}cc`;
  ctx.fillRect(0, h - 5, w, 5);
  return { canvas, ctx, t };
}

/** Wide embed banner (1000x220). Attach to an embed with setImage('attachment://banner.png'). */
export function makeBanner(title: string, subtitle: string, theme: BannerTheme = 'green', badge?: string): AttachmentBuilder {
  const W = 1000;
  const H = 220;
  const { canvas, ctx, t } = baseCanvas(W, H, theme);

  // left accent bar
  ctx.fillStyle = t.glow;
  rr(ctx, 0, 0, 12, H, 0);
  ctx.fill();

  // big clover emblem
  ctx.save();
  ctx.shadowColor = t.glow;
  ctx.shadowBlur = 28;
  drawClover(ctx, 92, 104, 78, '#f8fafc', 0.96);
  ctx.restore();

  // title + subtitle
  ctx.fillStyle = '#ffffff';
  ctx.font = '700 46px CloverDisplay, sans-serif';
  ctx.textBaseline = 'alphabetic';
  const cleanTitle = clean(title);
  const safeTitle = cleanTitle.length > 30 ? `${cleanTitle.slice(0, 29)}…` : cleanTitle;
  ctx.fillText(safeTitle, 166, 106);

  ctx.fillStyle = `${t.glow}`;
  ctx.font = '600 22px CloverSemi, sans-serif';
  const cleanSub = clean(subtitle);
  const safeSub = cleanSub.length > 62 ? `${cleanSub.slice(0, 61)}…` : cleanSub;
  ctx.fillText(safeSub, 168, 144);

  // small brand tag
  ctx.fillStyle = '#ffffffaa';
  ctx.font = '400 16px CloverBody, sans-serif';
  ctx.fillText('CLOVER  •  CLOVER VALLEY', 168, 188);

  if (badge) {
    const cleanBadge = clean(badge);
    ctx.font = '600 22px CloverSemi, sans-serif';
    const bw = Math.max(110, ctx.measureText(cleanBadge).width + 48);
    const bx = W - bw - 36;
    const by = H - 82;
    ctx.fillStyle = '#00000055';
    rr(ctx, bx, by, bw, 48, 24);
    ctx.fill();
    ctx.strokeStyle = `${t.glow}aa`;
    ctx.lineWidth = 2;
    rr(ctx, bx, by, bw, 48, 24);
    ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(cleanBadge, bx + bw / 2, by + 25);
    ctx.textAlign = 'left';
  }

  return new AttachmentBuilder(canvas.toBuffer('image/png'), { name: 'banner.png' });
}

export interface ProfileCardData {
  name: string;
  title: string;
  level: number;
  xp: number;
  xpNeeded: number;
  wallet: number;
  bank: number;
  luck: number;
  charisma: number;
  intellect: number;
  stamina: number;
  energy: number;
  maxEnergy: number;
  job: string;
  company: string;
  netWorth: number;
  streak: number;
}

/** Rich profile card (1000x480) with attribute bars. */
export function makeProfileCard(d: ProfileCardData, theme: BannerTheme = 'green'): AttachmentBuilder {
  const W = 1000;
  const H = 480;
  const { canvas, ctx, t } = baseCanvas(W, H, theme);

  // avatar placeholder / emblem
  ctx.save();
  ctx.shadowColor = t.glow;
  ctx.shadowBlur = 24;
  drawClover(ctx, 104, 96, 84, '#f8fafc', 0.95);
  ctx.restore();

  ctx.fillStyle = '#ffffff';
  ctx.font = '700 40px CloverDisplay, sans-serif';
  const cardName = clean(d.name);
  ctx.fillText(cardName.length > 24 ? `${cardName.slice(0, 23)}…` : cardName, 176, 88);
  ctx.fillStyle = t.glow;
  ctx.font = '600 20px CloverSemi, sans-serif';
  ctx.fillText(clean(d.title), 178, 122);

  // level pill
  const pill = `LEVEL ${d.level}`;
  ctx.font = '700 24px CloverDisplay, sans-serif';
  const pw = ctx.measureText(pill).width + 44;
  ctx.fillStyle = '#00000055';
  rr(ctx, W - pw - 40, 40, pw, 46, 23);
  ctx.fill();
  ctx.strokeStyle = `${t.glow}aa`;
  ctx.lineWidth = 2;
  rr(ctx, W - pw - 40, 40, pw, 46, 23);
  ctx.stroke();
  ctx.fillStyle = '#ffffff';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(pill, W - pw / 2 - 40, 64);
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';

  // stat cards row
  const cards: { label: string; value: string }[] = [
    { label: 'WALLET (CLOVERS)', value: Math.round(d.wallet).toLocaleString('en-US') },
    { label: 'BANK (CLOVERS)', value: Math.round(d.bank).toLocaleString('en-US') },
    { label: 'NET WORTH (CLOVERS)', value: Math.round(d.netWorth).toLocaleString('en-US') },
  ];
  const cardW = 286;
  cards.forEach((c, i) => {
    const x = 40 + i * (cardW + 11);
    ctx.fillStyle = '#00000055';
    rr(ctx, x, 184, cardW, 84, 18);
    ctx.fill();
    ctx.strokeStyle = '#ffffff22';
    ctx.lineWidth = 1.5;
    rr(ctx, x, 184, cardW, 84, 18);
    ctx.stroke();
    ctx.fillStyle = '#ffffff99';
    ctx.font = '600 15px CloverSemi, sans-serif';
    ctx.fillText(c.label, x + 20, 214);
    ctx.fillStyle = '#ffffff';
    ctx.font = '700 27px CloverDisplay, sans-serif';
    ctx.fillText(c.value, x + 20, 250);
  });

  // attribute bars
  const bars: { label: string; value: number; max: number; color: string }[] = [
    { label: 'LUCK', value: d.luck, max: 100, color: '#4ade80' },
    { label: 'CHARISMA', value: d.charisma, max: 100, color: '#60a5fa' },
    { label: 'INTELLECT', value: d.intellect, max: 100, color: '#d8b4fe' },
    { label: 'STAMINA', value: d.stamina, max: 100, color: '#fdba74' },
  ];
  bars.forEach((b, i) => {
    const col = i % 2;
    const row = Math.floor(i / 2);
    const x = 40 + col * 470;
    const y = 300 + row * 58;
    ctx.fillStyle = '#ffffffcc';
    ctx.font = '600 16px CloverSemi, sans-serif';
    ctx.fillText(`${b.label}  ${b.value}`, x, y);
    ctx.fillStyle = '#ffffff26';
    rr(ctx, x, y + 12, 420, 14, 7);
    ctx.fill();
    const ratio = Math.max(0, Math.min(1, b.value / b.max));
    if (ratio > 0) {
      ctx.fillStyle = b.color;
      rr(ctx, x, y + 12, Math.max(14, 420 * ratio), 14, 7);
      ctx.fill();
    }
  });

  // footer info line
  ctx.fillStyle = '#ffffffaa';
  ctx.font = '400 18px CloverBody, sans-serif';
  const info = `Job: ${clean(d.job)}   |   Company: ${clean(d.company)}   |   ${d.streak}-day streak`;
  ctx.fillText(info.length > 88 ? `${info.slice(0, 87)}…` : info, 40, 446);

  return new AttachmentBuilder(canvas.toBuffer('image/png'), { name: 'card.png' });
}
