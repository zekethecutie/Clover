import { all, run } from '../db.js';
import type { RelationshipRow, UserRow } from '../types.js';
import { addMoney, getStats, incStat } from '../lib/state.js';
import { fmt } from '../lib/theme.js';

export const MARRIAGE_COST = 5000;
export const MAX_CHILDREN = 3;

export function getSpouse(userId: string): string | null {
  const row = all<RelationshipRow>("SELECT * FROM relationships WHERE user_id = ? AND kind = 'spouse' AND status = 'active' LIMIT 1", userId)[0];
  return row?.other_id ?? null;
}

export function getParents(userId: string): string[] {
  return all<RelationshipRow>("SELECT * FROM relationships WHERE other_id = ? AND kind = 'parent' AND status = 'active'", userId).map((r) => r.user_id);
}

export function getChildren(userId: string): string[] {
  return all<RelationshipRow>("SELECT * FROM relationships WHERE user_id = ? AND kind = 'parent' AND status = 'active' ORDER BY since ASC", userId).map((r) => r.other_id);
}

export function getSiblings(userId: string): string[] {
  const parents = getParents(userId);
  if (!parents.length) return [];
  const out = new Set<string>();
  for (const p of parents) {
    for (const c of getChildren(p)) if (c !== userId) out.add(c);
  }
  return [...out];
}

export interface FamilyTree {
  spouse: string | null;
  parents: string[];
  children: string[];
  siblings: string[];
}

export function familyOf(userId: string): FamilyTree {
  return { spouse: getSpouse(userId), parents: getParents(userId), children: getChildren(userId), siblings: getSiblings(userId) };
}

/** Can `a` marry `b`? Returns null when allowed, otherwise the reason. */
export function marriageBlocker(a: string, b: string): string | null {
  if (a === b) return 'You cannot marry yourself. The narrator checked.';
  if (getSpouse(a)) return 'You are already married. Use `divorce` first (it is quick, but it costs a little).';
  if (getSpouse(b)) return 'That player is already married.';
  if (getParents(a).includes(b) || getParents(b).includes(a)) return 'Family is family. Pick someone outside the family tree.';
  if (getChildren(a).includes(b) || getChildren(b).includes(a)) return 'Family is family. Pick someone outside the family tree.';
  return null;
}

export function marry(a: string, b: string, now = Date.now()): void {
  run(
    "INSERT INTO relationships (user_id, other_id, kind, status, since) VALUES (?, ?, 'spouse', 'active', ?) ON CONFLICT(user_id, other_id, kind) DO UPDATE SET status = 'active', since = excluded.since",
    a,
    b,
    now,
  );
  run(
    "INSERT INTO relationships (user_id, other_id, kind, status, since) VALUES (?, ?, 'spouse', 'active', ?) ON CONFLICT(user_id, other_id, kind) DO UPDATE SET status = 'active', since = excluded.since",
    b,
    a,
    now,
  );
}

export const DIVORCE_COST = 2500;

export function divorce(userId: string): { ok: boolean; ex?: string; error?: string } {
  const spouse = getSpouse(userId);
  if (!spouse) return { ok: false, error: 'You are not married.' };
  run("UPDATE relationships SET status = 'ended' WHERE kind = 'spouse' AND status = 'active' AND ((user_id = ? AND other_id = ?) OR (user_id = ? AND other_id = ?))", userId, spouse, spouse, userId);
  incStatBy(userId, 'divorces');
  return { ok: true, ex: spouse };
}

function incStatBy(userId: string, key: string): void {
  // tiny local wrapper: stat updates need the user row for saveUser
  const row = all<{ stats: string }>('SELECT stats FROM users WHERE user_id = ?', userId)[0];
  if (!row) return;
  let parsed: Record<string, number> = {};
  try {
    parsed = JSON.parse(row.stats || '{}');
  } catch {
    parsed = {};
  }
  parsed[key] = (parsed[key] ?? 0) + 1;
  run('UPDATE users SET stats = ? WHERE user_id = ?', JSON.stringify(parsed), userId);
}

export function adoptionBlocker(parentId: string, childId: string): string | null {
  if (parentId === childId) return 'You cannot adopt yourself.';
  if (getSpouse(parentId) === childId) return 'Your spouse is not your child. Pick someone else.';
  if (getParents(childId).includes(parentId)) return 'You already adopted that player.';
  if (getParents(childId).length >= 2) return 'That player already has two parents.';
  if (getChildren(parentId).length >= MAX_CHILDREN) return `You already have ${MAX_CHILDREN} children. One happy family is enough.`;
  if (getParents(parentId).includes(childId)) return 'That player is your parent. Family trees must stay trees.';
  if (getChildren(childId).includes(parentId)) return 'That player is your child. Family trees must stay trees.';
  if (getSiblings(parentId).includes(childId)) return 'That is your sibling, not your child.';
  return null;
}

export function adopt(parentId: string, childId: string, now = Date.now()): void {
  run(
    "INSERT INTO relationships (user_id, other_id, kind, status, since) VALUES (?, ?, 'parent', 'active', ?) ON CONFLICT(user_id, other_id, kind) DO UPDATE SET status = 'active', since = excluded.since",
    parentId,
    childId,
    now,
  );
  // A couple adopts together: if the parent is married, the spouse becomes a parent too.
  const spouse = getSpouse(parentId);
  if (spouse && spouse !== childId && getParents(childId).length < 2) {
    run(
      "INSERT INTO relationships (user_id, other_id, kind, status, since) VALUES (?, ?, 'parent', 'active', ?) ON CONFLICT(user_id, other_id, kind) DO UPDATE SET status = 'active', since = excluded.since",
      spouse,
      childId,
      now,
    );
  }
  incStatBy(childId, 'adopted');
  incStatBy(parentId, 'adoptions');
}

export function disown(parentId: string, childId: string): boolean {
  const changed = run("UPDATE relationships SET status = 'ended' WHERE kind = 'parent' AND status = 'active' AND user_id = ? AND other_id = ?", parentId, childId).changes;
  return changed > 0;
}

/** Text lines describing a family tree for embeds. */
export function familyLines(userId: string, nameOf: (id: string) => string, selfName: string): string[] {
  const t = familyOf(userId);
  const lines: string[] = [];
  lines.push(`**${selfName}**`);
  if (t.spouse) lines.push(`  💍 Married to **${nameOf(t.spouse)}**`);
  if (t.parents.length) lines.push(`  👪 Parents: ${t.parents.map((p) => `**${nameOf(p)}**`).join(', ')}`);
  if (t.siblings.length) lines.push(`  🧑‍🤝‍🧑 Siblings: ${t.siblings.map((p) => `**${nameOf(p)}**`).join(', ')}`);
  if (t.children.length) {
    for (const c of t.children) {
      lines.push(`  🐣 Child: **${nameOf(c)}**`);
      // grandchildren if any
      const grand = getChildren(c);
      if (grand.length) lines.push(`      └ Grandchildren: ${grand.map((g) => nameOf(g)).join(', ')}`);
    }
  } else lines.push('  🐣 No children yet. Try `adopt @user`.');
  return lines;
}

export { fmt, getStats };
