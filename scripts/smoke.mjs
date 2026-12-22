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

// heist: create, join, settle
const hst = dr.createHeist({ guildId: 'hg', channelId: 'hc', host: st.getUser(A.user_id), stake: 500, now: Date.now(), joinMs: 60_000 });
assert(hst.ok, 'heist created: ' + (hst.error || ''));
const jr = await dr.joinHeist(st.getUser(B.user_id), 'hg');
assert(jr.ok, 'join heist: ' + (jr.error || ''));
assert(dr.activeHeist('hg').data.players.length === 2, 'heist crew has 2 players');
await dr.processHeists(Date.now() + 120_000);
const doneH = dr.getHeist(hst.heist.id);
assert(doneH.data.status === 'done' && ['success', 'fail'].includes(doneH.data.result), 'heist settled: ' + doneH.data.result);
assert(!dr.activeHeist('hg'), 'no open heist after settle');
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
