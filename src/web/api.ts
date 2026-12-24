import express, { type Express, type Request, type Response } from 'express';
import crypto from 'node:crypto';
import { config } from '../config.js';
import { run } from '../db.js';
import type { UserRow } from '../types.js';
import { ITEMS } from '../data/items.js';
import { FUR_COLORS, OFFICE_THEMES, OFFICE_TIERS, WEAR_SLOTS, officeTier, officeTheme, furColor } from '../data/offices.js';
import { addItem, addMoney, getInventory, incStat, saveUser } from '../lib/state.js';
import { fmt } from '../lib/theme.js';
import {
  ensureOffice,
  getEquipped,
  getOfficeRow,
  nextOfficeTier,
  officeFurnitureKeys,
  setEquipped,
  setOfficeDesign,
  upgradeOffice,
  type EquippedMap,
} from '../systems/offices.js';
import { getChildren, getSpouse } from '../systems/relations.js';
import { collectionValueOf } from '../systems/collectValue.js';
import { getHoldings } from '../systems/collectibles.js';
import {
  clearOauthState,
  clearSession,
  createSession,
  getOauthState,
  oauthAuthorizeUrl,
  oauthEnabled,
  oauthExchange,
  redeemLinkCode,
  sessionUser,
  setOauthState,
  setSessionCookie,
  setWebName,
} from './auth.js';

const WEAR_KEYS = ['hair', 'hat', 'headphones', 'outfit', 'shoe', 'face', 'accessory', 'back'] as const;

function catalog() {
  const wearables = Object.values(ITEMS)
    .filter((i) => i.type === 'cosmetic' && i.slot && i.slot !== 'office')
    .map((i) => ({ key: i.key, name: i.name, icon: i.icon, price: i.price, slot: i.slot, shape: i.shape, color: i.color, desc: i.desc, rarity: i.rarity }));
  const furniture = Object.values(ITEMS)
    .filter((i) => i.type === 'cosmetic' && i.slot === 'office')
    .map((i) => ({ key: i.key, name: i.name, icon: i.icon, price: i.price, shape: i.shape, desc: i.desc, rarity: i.rarity }));
  return { wearables, furniture, themes: OFFICE_THEMES, tiers: OFFICE_TIERS, furs: FUR_COLORS, slots: WEAR_SLOTS };
}

function mePayload(u: UserRow) {
  const eq = getEquipped(u);
  const office = getOfficeRow(u.user_id);
  const tier = officeTier(office.tier);
  const next = nextOfficeTier(office);
  const inv = getInventory(u);
  const cosmeticInv: Record<string, number> = {};
  for (const [k, n] of Object.entries(inv)) if (ITEMS[k]?.type === 'cosmetic' && n > 0) cosmeticInv[k] = n;
  let name = 'Player';
  try {
    const parsed = JSON.parse(u.stats || '{}') as { web_name?: string };
    if (parsed.web_name) name = parsed.web_name;
  } catch {
    /* ignore */
  }
  return {
    loggedIn: true,
    user: {
      id: u.user_id,
      name,
      wallet: u.wallet,
      bank: u.bank,
      level: u.level,
      title: u.title,
      fur: eq.fur ?? 'white',
      furColor: furColor(eq.fur),
      equipped: Object.fromEntries(WEAR_KEYS.map((s) => [s, eq[s] ?? null])),
      inventory: cosmeticInv,
      office: {
        name: office.name,
        tier: office.tier,
        tierName: tier.name,
        icon: tier.icon,
        wall: office.wall,
        floor: office.floor,
        themeLabel: officeTheme(office.wall).label,
        furniture: officeFurnitureKeys(office),
        slots: tier.slots,
        bonus: tier.companyBonus,
        staffBonus: tier.staffBonus,
        next: next ? { tier: next.tier, name: next.name, cost: next.cost, bonus: next.companyBonus, slots: next.slots, staffBonus: next.staffBonus } : null,
      },
      family: { married: !!getSpouse(u.user_id), children: getChildren(u.user_id).length },
      collectionValue: collectionValueOf(u.user_id),
      collectibles: getHoldings(u.user_id).length,
    },
  };
}

function wantUser(req: Request, res: Response): UserRow | null {
  const u = sessionUser(req);
  if (!u) {
    res.status(401).json({ ok: false, error: 'Log in first: run `link` in Discord for a code, or use Discord login.' });
    return null;
  }
  return u;
}

function body(req: Request): Record<string, any> {
  return req.body && typeof req.body === 'object' ? (req.body as Record<string, any>) : {};
}

export function registerApi(app: Express): void {
  app.use(express.json({ limit: '24kb' }));

  // in-memory rate limit for city clover pickups: one every 2.5s, up to 150 per hour per user
  const pickupLog = new Map<string, { last: number; windowStart: number; count: number }>();

  app.get('/api/world/catalog', (_req, res) => {
    res.json(catalog());
  });

  app.get('/api/me', (req, res) => {
    const u = sessionUser(req);
    if (!u) {
      res.json({ loggedIn: false, oauth: oauthEnabled() });
      return;
    }
    res.json({ ...mePayload(u), oauth: oauthEnabled() });
  });

  app.post('/api/link', (req, res) => {
    const b = body(req);
    const result = redeemLinkCode(String(b.code ?? ''));
    if (!result.ok || !result.userId) {
      res.status(400).json({ ok: false, error: result.error ?? 'That code did not work.' });
      return;
    }
    const sid = createSession(result.userId);
    setSessionCookie(res, sid);
    const u = sessionUser({ headers: { cookie: `clv_sid=${sid}` } } as Request)!;
    res.json({ ok: true, ...mePayload(u) });
  });

  app.post('/api/logout', (req, res) => {
    clearSession(req, res);
    res.json({ ok: true });
  });

  app.get('/auth/login', (req, res) => {
    if (!oauthEnabled()) {
      res.redirect('/world?login=link');
      return;
    }
    const state = crypto.randomBytes(12).toString('hex');
    setOauthState(res, state);
    res.redirect(oauthAuthorizeUrl(state));
  });

  app.get('/auth/callback', async (req, res) => {
    const code = typeof req.query.code === 'string' ? req.query.code : '';
    const state = typeof req.query.state === 'string' ? req.query.state : '';
    if (!oauthEnabled() || !code || !state || state !== getOauthState(req)) {
      res.redirect('/world?login=error');
      return;
    }
    const me = await oauthExchange(code);
    if (!me) {
      res.redirect('/world?login=error');
      return;
    }
    // create or fetch the player row
    const { getUser } = await import('../lib/state.js');
    const user = getUser(me.id);
    setWebName(user, me.global_name || me.username);
    const sid = createSession(user.user_id);
    clearOauthState(res);
    setSessionCookie(res, sid);
    res.redirect('/world?welcome=1');
  });

  // ---- avatar / wardrobe
  app.post('/api/avatar', (req, res) => {
    const u = wantUser(req, res);
    if (!u) return;
    const b = body(req);
    const eq: EquippedMap = { ...getEquipped(u) };
    if (typeof b.fur === 'string') {
      if (!FUR_COLORS.some((f) => f.id === b.fur)) {
        res.status(400).json({ ok: false, error: 'Unknown fur colour.' });
        return;
      }
      eq.fur = b.fur;
    }
    const inv = getInventory(u);
    const incoming = b.equipped && typeof b.equipped === 'object' ? (b.equipped as Record<string, unknown>) : {};
    for (const slot of WEAR_KEYS) {
      if (!(slot in incoming)) continue;
      const key = incoming[slot];
      if (key === null || key === '') {
        delete eq[slot];
        continue;
      }
      const item = typeof key === 'string' ? ITEMS[key] : undefined;
      if (!item || item.slot !== slot) {
        res.status(400).json({ ok: false, error: `That item does not fit the ${slot} slot.` });
        return;
      }
      if ((inv[item.key] ?? 0) < 1) {
        res.status(400).json({ ok: false, error: `You do not own ${item.name} yet.` });
        return;
      }
      eq[slot] = item.key;
    }
    setEquipped(u, eq);
    saveUser(u);
    res.json({ ok: true, ...mePayload(u) });
  });

  // ---- office
  app.post('/api/office', (req, res) => {
    const u = wantUser(req, res);
    if (!u) return;
    const b = body(req);
    ensureOffice(u.user_id);
    const input: { wall?: string; floor?: string; furniture?: string[]; name?: string } = {};
    if (typeof b.wall === 'string') input.wall = b.wall;
    if (typeof b.floor === 'string') input.floor = b.floor;
    if (typeof b.name === 'string') input.name = b.name;
    if (Array.isArray(b.furniture)) input.furniture = b.furniture.filter((x): x is string => typeof x === 'string');
    const result = setOfficeDesign(u, input);
    if (!result.ok) {
      res.status(400).json({ ok: false, error: result.error ?? 'Could not save the office.' });
      return;
    }
    res.json({ ok: true, ...mePayload(u) });
  });

  app.post('/api/office/upgrade', (req, res) => {
    const u = wantUser(req, res);
    if (!u) return;
    ensureOffice(u.user_id);
    const result = upgradeOffice(u);
    if (!result.ok) {
      res.status(400).json({ ok: false, error: result.error ?? 'Could not upgrade.' });
      return;
    }
    res.json({ ok: true, text: result.text, ...mePayload(u) });
  });

  // ---- shop (cosmetics and furniture only; other purchases stay in Discord so the game logic stays in one place)
  app.post('/api/shop/buy', (req, res) => {
    const u = wantUser(req, res);
    if (!u) return;
    const b = body(req);
    const item = typeof b.key === 'string' ? ITEMS[b.key] : undefined;
    if (!item || item.type !== 'cosmetic') {
      res.status(400).json({ ok: false, error: 'Only outfits, accessories and furniture can be bought on the website. Buy other items with `buy` in Discord.' });
      return;
    }
    const qty = Math.max(1, Math.min(10, Math.floor(Number(b.qty ?? 1)) || 1));
    const total = item.price * qty;
    if (u.wallet < total) {
      res.status(400).json({ ok: false, error: `That costs ${fmt(total)} 🍀. You have ${fmt(u.wallet)} 🍀 in your wallet.` });
      return;
    }
    addMoney(u, -total, 'shop', `Bought ${qty}x ${item.name} (web)`);
    addItem(u, item.key, qty);
    incStat(u, 'items_bought', qty);
    saveUser(u);
    res.json({ ok: true, bought: item.key, ...mePayload(u) });
  });

  // ---- city clover pickup: 5 Clovers per clover, rate limited per user
  app.post('/api/world/pickup', (req, res) => {
    const u = wantUser(req, res);
    if (!u) return;
    const now = Date.now();
    const rec = pickupLog.get(u.user_id) ?? { last: 0, windowStart: now, count: 0 };
    if (now - rec.windowStart > 3_600_000) { rec.windowStart = now; rec.count = 0; }
    if (now - rec.last < 2500) {
      res.status(429).json({ ok: false, error: 'That clover is still growing. Wait a moment.' });
      return;
    }
    if (rec.count >= 150) {
      res.status(429).json({ ok: false, error: 'You picked a lot of clovers this hour. Take a walk and come back soon.' });
      return;
    }
    rec.last = now;
    rec.count += 1;
    pickupLog.set(u.user_id, rec);
    const reward = 5;
    addMoney(u, reward, 'city_pickup', 'Collected a clover in Clover World');
    incStat(u, 'city_pickups', 1);
    saveUser(u);
    res.json({ ok: true, reward, ...mePayload(u) });
  });
}
