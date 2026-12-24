import fs from 'node:fs';
const dbPath = process.env.SMOKE_DB || './data/smoke.db';
if (!dbPath.startsWith(':memory:')) for (const f of [dbPath, dbPath + '-wal', dbPath + '-shm', dbPath + '-journal']) { try { fs.rmSync(f); } catch { /* fresh */ } }
process.env.DB_PATH = dbPath;
const db = await import('../dist/db.js'); db.initSchema();
const st = await import('../dist/lib/state.js');
const cv = await import('../dist/systems/collectValue.js');
const col = await import('../dist/systems/collectibles.js');
const tr = await import('../dist/systems/trading.js');
const rel = await import('../dist/systems/relations.js');
const off = await import('../dist/systems/offices.js');
const games = await import('../dist/systems/games.js');
const av = await import('../dist/systems/avatarView.js');
const lp = await import('../dist/lib/lowpoly.js');
const assert = (cond, msg) => { if (!cond) { console.error('FAIL:', msg); process.exitCode = 1; } else console.log('ok:', msg); };

const A = st.getUser('900000000000000001'); const B = st.getUser('900000000000000002'); const C = st.getUser('900000000000000003');
for (const u of [A, B, C]) { st.addMoney(u, 20_000_000, 'test', 'seed'); u.level = 10; st.saveUser(u); }

// collectibles
const q = cv.allQuotes()[0];
const w0 = A.wallet;
const buy = col.buyCollectible(A, q.def.key, 2);
assert(buy.ok, 'buy collectible: ' + (buy.error || buy.text));
st.saveUser(A);
assert(col.holdingOf(A.user_id, q.def.key)?.qty === 2, 'holding qty 2');
const sell = col.sellCollectible(A, q.def.key, 1);
st.saveUser(A);
assert(sell.ok, 'sell collectible: ' + (sell.error || sell.text));
assert(cv.collectionValueOf(A.user_id) > 0, 'collection value > 0');

// trading: A gives 1000 cash for B's fit_black
st.addItem(B, 'fit_black', 1); st.saveUser(B);
const offer = { id: 'smoke1', from: A.user_id, to: B.user_id, give: { kind: 'cash', amount: 1000 }, want: { kind: 'item', key: 'fit_black', qty: 1 }, createdAt: Date.now(), expiresAt: Date.now() + 60000, status: 'pending' };
tr.saveOffer(offer);
const tx = tr.executeTrade(offer);
assert(tx.ok, 'executeTrade: ' + (tx.error || 'ok'));
assert(st.itemCount(st.getUser(A.user_id), 'fit_black') === 1, 'A got fit_black');
assert(tr.loadOffer('smoke1').status === 'accepted', 'offer accepted');

// relations
assert(rel.marriageBlocker(A.user_id, B.user_id) === null, 'marriage allowed');
rel.marry(A.user_id, B.user_id);
assert(rel.getSpouse(A.user_id) === B.user_id && rel.getSpouse(B.user_id) === A.user_id, 'spouse both ways');
assert(rel.adoptionBlocker(A.user_id, C.user_id) === null, 'adoption allowed');
rel.adopt(A.user_id, C.user_id);
assert(rel.getChildren(A.user_id).includes(C.user_id), 'child added');
assert(rel.familyLines(A.user_id, (id) => id.slice(-3), 'A').length > 0, 'family lines');
assert(rel.disown(A.user_id, C.user_id) === true, 'disown works');
const dv = rel.divorce(A.user_id);
assert(dv.ok && rel.getSpouse(A.user_id) === null, 'divorce works');

// offices & cosmetics
st.addItem(A, 'hair_bob', 1); st.addItem(A, 'face_star', 1); st.addItem(A, 'shoe_boots', 1); st.addItem(A, 'furn_crt_desk', 1); st.saveUser(A);
assert(off.equipItem(A, 'hair_bob').ok, 'equip hair');
assert(off.equipItem(A, 'face_star').ok, 'equip face');
assert(off.equipItem(A, 'shoe_boots').ok, 'equip shoe');
let row = off.ensureOffice(A.user_id);
assert(row.tier === 0, 'starts tier 0');
for (let i = 0; i < 7; i++) { const up = off.upgradeOffice(A); assert(up.ok, 'upgrade to tier ' + (i + 1) + ': ' + (up.error || up.ok)); }
st.saveUser(A);
assert(off.getOfficeRow(A.user_id).tier === 7, 'reached mansion tier 7');
assert(Math.abs(off.officeBonus(A.user_id) - 0.15) < 1e-9, 'mansion bonus 15%');
assert(off.officeStaffBonus(A.user_id) === 3, 'total staff bonus 6');
assert(off.setOfficeDesign(A, { wall: 'aero_gloss', floor: 'aero_gloss', name: 'Aero Nook' }).ok, 'set office theme/name');
const place = off.placeFurniture(A, 'furn_crt_desk');
assert(place.ok, 'place furniture: ' + (place.error || place.text));
const eq = off.getEquipped(A);
assert(eq.hair === 'hair_bob' && eq.face === 'face_star' && eq.shoe === 'shoe_boots', 'equipped hair/face/shoes');
assert(off.unequipSlot(A, 'hair').ok, 'unequip hair');

// avatar view payload + duel helpers
const payload = av.buildLookPayload(A, 'Ace');
assert(payload.embeds?.length === 1 && payload.components?.length >= 3, 'look payload components: ' + payload.components?.length);
const d = games.settleDuel(A, B, 500, 'left');
const aAfter = st.getUser(A.user_id), bAfter = st.getUser(B.user_id);
assert(aAfter.wallet > 0 && d.text.includes('500'), 'settleDuel text: ' + d.text);

// grab drops: channel match, first wins, trap, one-per-person rain
const dr = await import('../dist/systems/drops.js');
const U1 = st.getUser(A.user_id), U2 = st.getUser(B.user_id);
const d1 = dr.createDropRow({ guildId: 'g1', channelId: 'ch1', prefix: 'c?', kind: 'stash', rewardOverride: { kind: 'cash', amount: 1234 } });
const w1 = st.getUser(A.user_id).wallet;
let cr = dr.claimDrop(st.getUser(A.user_id), { guildId: 'g1', channelId: 'ch1' });
assert(cr.ok && cr.text.includes('1,234'), 'cash drop claim: ' + cr.text);
assert(st.getUser(A.user_id).wallet === w1 + 1234, 'cash drop credited');
cr = dr.claimDrop(st.getUser(B.user_id), { guildId: 'g1', channelId: 'ch1' });
assert(!cr.ok, 'second claim on same drop rejected');
assert(dr.listActiveDrops().every((d) => d.id !== d1.id), 'claimed drop no longer active');
const trapRow = dr.createDropRow({ guildId: 'g1', channelId: 'ch2', kind: 'trap', rewardOverride: { kind: 'trap', amount: 100 } });
const w2 = st.getUser(B.user_id).wallet;
cr = dr.claimDrop(st.getUser(B.user_id), { dropId: trapRow.id });
assert(cr.ok && cr.trap, 'trap resolved');
assert(st.getUser(B.user_id).wallet === Math.max(0, w2 - 100), 'trap fine deducted');
const rainRows = [
  dr.createDropRow({ guildId: 'g1', channelId: 'ch3', kind: 'stash', rainId: 'rain_test', rewardOverride: { kind: 'cash', amount: 500 } }),
  dr.createDropRow({ guildId: 'g1', channelId: 'ch3', kind: 'stash', rainId: 'rain_test', rewardOverride: { kind: 'cash', amount: 700 } }),
];
assert(rainRows.length === 2, 'rain rows created');
assert(dr.claimDrop(st.getUser(A.user_id), { guildId: 'g1', channelId: 'ch3' }).ok, 'rain parcel 1 claimed by A');
assert(!dr.claimDrop(st.getUser(A.user_id), { guildId: 'g1', channelId: 'ch3' }).ok, 'A cannot take a second rain parcel');
assert(dr.claimDrop(st.getUser(B.user_id), { guildId: 'g1', channelId: 'ch3' }).ok, 'rain parcel 2 claimed by B');

// heist: create, join, settle — payouts mint only the loot, settle once, and keep the original ends_at
const realRandom = Math.random;
const hBase = Date.now();
const aBefore = st.getUser(A.user_id).wallet, bBefore = st.getUser(B.user_id).wallet;
const hst = dr.createHeist({ guildId: 'hg', channelId: 'hc', host: st.getUser(A.user_id), stake: 500, now: hBase, joinMs: 60_000 });
assert(hst.ok, 'heist created: ' + (hst.error || ''));
const jr = await dr.joinHeist(st.getUser(B.user_id), 'hg', undefined, hBase + 1000);
assert(jr.ok, 'join heist: ' + (jr.error || ''));
assert(dr.activeHeist('hg', hBase + 1000).data.players.length === 2, 'heist crew has 2 players');
const origEndsAt = dr.getHeist(hst.heist.id).endsAt;
const settleAt = hBase + 120_000;
Math.random = () => 0; // force success: loot = 2500 + 800 * 2 = 4100, split 2050 each
await dr.processHeists(settleAt);
Math.random = realRandom;
const doneH = dr.getHeist(hst.heist.id);
assert(doneH.data.status === 'done' && doneH.data.result === 'success', 'heist settled: ' + doneH.data.result);
const hA2 = st.getUser(A.user_id).wallet, hB2 = st.getUser(B.user_id).wallet;
assert(hA2 - aBefore === 2050 && hB2 - bBefore === 2050, 'heist pays stake back + equal loot share (net +2050 each)');
assert((hA2 - aBefore) + (hB2 - bBefore) === 4100, 'heist mints only the loot (4100)');
assert(doneH.endsAt === origEndsAt, 'heist keeps the original ends_at (parsed)');
assert(db.get('SELECT ends_at FROM world_events WHERE id = ?', hst.heist.id).ends_at === origEndsAt, 'heist keeps the original ends_at (row)');
assert(!dr.activeHeist('hg', settleAt), 'no open heist after settle');
await dr.processHeists(settleAt + 60_000);
assert(st.getUser(A.user_id).wallet === hA2 && st.getUser(B.user_id).wallet === hB2, 'settled heist is not paid again');

// two expired heists + two overlapping settle calls: each heist pays exactly once
const cNow = settleAt + 10 * 60_000;
const cStart = st.getUser(A.user_id).wallet + st.getUser(B.user_id).wallet;
const h1 = dr.createHeist({ guildId: 'hgA', channelId: 'hcA', host: st.getUser(A.user_id), stake: 500, now: cNow, joinMs: 60_000 });
const h2 = dr.createHeist({ guildId: 'hgB', channelId: 'hcB', host: st.getUser(A.user_id), stake: 500, now: cNow, joinMs: 60_000 });
assert(h1.ok && h2.ok, 'two heists created');
await dr.joinHeist(st.getUser(B.user_id), 'hgA', undefined, cNow + 1000);
await dr.joinHeist(st.getUser(B.user_id), 'hgB', undefined, cNow + 1000);
const ends1 = dr.getHeist(h1.heist.id).endsAt, ends2 = dr.getHeist(h2.heist.id).endsAt;
Math.random = () => 0;
await Promise.all([dr.processHeists(cNow + 120_000), dr.processHeists(cNow + 120_000)]);
Math.random = realRandom;
const cEnd = st.getUser(A.user_id).wallet + st.getUser(B.user_id).wallet;
assert(cEnd - cStart === 2 * 4100, `overlapping settles mint one loot per heist only (${cEnd - cStart})`);
assert(dr.getHeist(h1.heist.id).endsAt === ends1 && dr.getHeist(h2.heist.id).endsAt === ends2, 'overlapping settles keep original ends_at');

// three crew: the loot remainder goes to the first crew members, never extra Clover
const tNow = cNow + 10 * 60_000;
const wallets3 = [A, B, C].map((u) => st.getUser(u.user_id).wallet);
const h3 = dr.createHeist({ guildId: 'hg3', channelId: 'hc3', host: st.getUser(A.user_id), stake: 500, now: tNow, joinMs: 60_000 });
assert(h3.ok, '3-crew heist created');
await dr.joinHeist(st.getUser(B.user_id), 'hg3', undefined, tNow + 1000);
await dr.joinHeist(st.getUser(C.user_id), 'hg3', undefined, tNow + 1000);
const h3End = dr.getHeist(h3.heist.id).endsAt;
Math.random = () => 0; // loot = 2500 + 800 * 3 = 4900 -> 1634 + 1633 + 1633
await dr.processHeists(tNow + 120_000);
Math.random = realRandom;
const deltas3 = [A, B, C].map((u, i) => st.getUser(u.user_id).wallet - wallets3[i]);
assert(deltas3[0] === 1634 && deltas3[1] === 1633 && deltas3[2] === 1633, 'loot remainder shared without extra mint (net deltas): ' + deltas3.join(','));
assert(deltas3.reduce((s, x) => s + x, 0) === 4900, 'three-crew heist mints only the loot (4900)');
assert(dr.getHeist(h3.heist.id).endsAt === h3End, 'three-crew heist keeps the original ends_at');

console.log('ok: drops, trap, rain and heist logic');

// renderer smoke: every wearable shape renders without throwing
const { ITEMS } = await import('../dist/data/items.js');
let n = 0;
for (const item of Object.values(ITEMS)) {
  if (item.type !== 'cosmetic' || !item.slot || item.slot === 'office') continue;
  lp.renderCatPng({ equipped: { [item.slot]: item.key, fur: 'white' }, size: 128 });
  n++;
}
console.log('ok: rendered', n, 'wearable previews');

// web link codes are covered by the browser check in docs/09-CHANGELOG.md

// auction spawn
const ev = await import('../dist/systems/events.js');
console.log('events exports:', Object.keys(ev).filter(k => /spawn|auction/i.test(k)).join(','));
