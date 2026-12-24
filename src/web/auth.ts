import crypto from 'node:crypto';
import type { Request, Response } from 'express';
import { config } from '../config.js';
import { get, jparse, run } from '../db.js';
import type { UserRow } from '../types.js';
import { getUser, saveUser } from '../lib/state.js';

const COOKIE = 'clv_sid';
const STATE_COOKIE = 'clv_oauth_state';
const SESSION_DAYS = 30;

export function parseCookies(req: Request): Record<string, string> {
  const out: Record<string, string> = {};
  for (const part of String(req.headers.cookie ?? '').split(';')) {
    const i = part.indexOf('=');
    if (i === -1) continue;
    const raw = part.slice(i + 1).trim();
    try { out[part.slice(0, i).trim()] = decodeURIComponent(raw); } catch { out[part.slice(0, i).trim()] = raw; }
  }
  return out;
}

function secureFlag(): string {
  return config.publicUrl.startsWith('https://') ? '; Secure' : '';
}

export function createSession(userId: string): string {
  const sid = crypto.randomBytes(24).toString('hex');
  const now = Date.now();
  run('INSERT INTO web_sessions (sid, user_id, created_at, expires_at) VALUES (?, ?, ?, ?)', sid, userId, now, now + SESSION_DAYS * 86400_000);
  // housekeeping
  run('DELETE FROM web_sessions WHERE expires_at < ?', now);
  return sid;
}

export function setSessionCookie(res: Response, sid: string): void {
  res.append('Set-Cookie', `${COOKIE}=${sid}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${SESSION_DAYS * 86400}${secureFlag()}`);
}

export function clearSession(req: Request, res: Response): void {
  const sid = parseCookies(req)[COOKIE];
  if (sid) run('DELETE FROM web_sessions WHERE sid = ?', sid);
  res.append('Set-Cookie', `${COOKIE}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0${secureFlag()}`);
}

/** Resolve the logged-in player from the session cookie. */
export function sessionUser(req: Request): UserRow | null {
  const sid = parseCookies(req)[COOKIE];
  if (!sid) return null;
  const row = get<{ user_id: string; expires_at: number }>('SELECT user_id, expires_at FROM web_sessions WHERE sid = ?', sid);
  if (!row || row.expires_at < Date.now()) return null;
  return getUser(row.user_id);
}

/** Redeem a 6-character one-time code from the bot's `link` command. */
export function redeemLinkCode(input: string): { ok: boolean; userId?: string; error?: string } {
  const code = String(input ?? '').trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (code.length !== 6) return { ok: false, error: 'Codes are 6 characters. Run `link` in Discord to get one.' };
  const row = get<{ code: string; user_id: string; expires_at: number; used: number }>('SELECT * FROM link_codes WHERE code = ?', code);
  if (!row) return { ok: false, error: 'That code does not exist. Codes are single-use and last 10 minutes.' };
  if (row.used) return { ok: false, error: 'That code was already used. Run `link` again in Discord.' };
  if (row.expires_at < Date.now()) return { ok: false, error: 'That code expired. Run `link` again in Discord.' };
  run('UPDATE link_codes SET used = 1 WHERE code = ?', code);
  return { ok: true, userId: row.user_id };
}

export function oauthEnabled(): boolean {
  return !!(config.clientId && config.clientSecret);
}

export function oauthAuthorizeUrl(state: string): string {
  const redirect = `${config.publicUrl.replace(/\/+$/, '')}/auth/callback`;
  const params = new URLSearchParams({
    client_id: config.clientId,
    redirect_uri: redirect,
    response_type: 'code',
    scope: 'identify',
    state,
    prompt: 'consent',
  });
  return `https://discord.com/oauth2/authorize?${params.toString()}`;
}

export function setOauthState(res: Response, state: string): void {
  res.append('Set-Cookie', `${STATE_COOKIE}=${state}; Path=/; HttpOnly; SameSite=Lax; Max-Age=600${secureFlag()}`);
}

export function getOauthState(req: Request): string | null {
  return parseCookies(req)[STATE_COOKIE] ?? null;
}

export function clearOauthState(res: Response): void {
  res.append('Set-Cookie', `${STATE_COOKIE}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0${secureFlag()}`);
}

export interface DiscordMe {
  id: string;
  username: string;
  global_name?: string | null;
}

export async function oauthExchange(code: string): Promise<DiscordMe | null> {
  try {
    const body = new URLSearchParams({
      client_id: config.clientId,
      client_secret: config.clientSecret,
      grant_type: 'authorization_code',
      code,
      redirect_uri: `${config.publicUrl.replace(/\/+$/, '')}/auth/callback`,
    });
    const tokRes = await fetch('https://discord.com/api/v10/oauth2/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body,
    });
    if (!tokRes.ok) return null;
    const tok = (await tokRes.json()) as { access_token?: string };
    if (!tok.access_token) return null;
    const meRes = await fetch('https://discord.com/api/v10/users/@me', { headers: { Authorization: `Bearer ${tok.access_token}` } });
    if (!meRes.ok) return null;
    const me = (await meRes.json()) as DiscordMe;
    if (!me.id) return null;
    return me;
  } catch (e) {
    console.error('[oauth]', e instanceof Error ? e.message : e);
    return null;
  }
}

/** Remember the player's display name for the website world. */
export function setWebName(u: UserRow, name: string): void {
  const stats = jparse<Record<string, any>>(u.stats, {});
  stats.web_name = String(name || 'Player').slice(0, 32);
  u.stats = JSON.stringify(stats);
  saveUser(u);
}
