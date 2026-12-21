import crypto from 'node:crypto';
import { ActionRowBuilder, AttachmentBuilder, ButtonBuilder, ButtonStyle } from 'discord.js';
import { config } from '../config.js';
import { run } from '../db.js';
import { opt } from '../lib/slash.js';
import { register, type CommandDef } from '../lib/registry.js';
import { C, embed, err, fmt, info, ok } from '../lib/theme.js';
import { getStats, saveUser } from '../lib/state.js';
import { ce, ceBtn } from '../lib/emojis.js';
import { renderCatPng, renderOfficePng } from '../lib/lowpoly.js';
import { ITEMS } from '../data/items.js';
import { MAX_OFFICE_TIER, OFFICE_THEMES, WEAR_SLOTS, furColor, officeTier, officeTheme } from '../data/offices.js';
import { buildLookPayload } from '../systems/avatarView.js';
import {
  equipItem,
  getEquipped,
  getOfficeRow,
  nextOfficeTier,
  officeFurnitureKeys,
  placeFurniture,
  setOfficeDesign,
  setEquipped,
  unequipSlot,
  upgradeOffice,
  ensureOffice,
} from '../systems/offices.js';

function siteUrl(path = ''): string {
  return `${config.publicUrl.replace(/\/+$/, '')}${path}`;
}

function wearableLine(eq: ReturnType<typeof getEquipped>): string {
  const parts: string[] = [];
  for (const slot of WEAR_SLOTS) {
    const key = eq[slot.id];
    const item = key ? ITEMS[key] : undefined;
    parts.push(`${slot.label}: ${item ? `${item.icon} ${item.name}` : '—'}`);
  }
  return parts.join('\n');
}

// ---------------------------------------------------------------- look
const look: CommandDef = {
  name: 'look',
  aliases: ['cat', 'character', 'customize', 'wardrobe'],
  category: 'Fun',
  description: 'Render your low-poly Clover cat and open the live wardrobe: fur, mood, outfits and more.',
  slash: {},
  async execute(ctx) {
    const u = ctx.u;
    saveUser(u);
    const name = (ctx.invoker.displayName ?? ctx.invoker.username).slice(0, 16);
    const payload = buildLookPayload(u, name);
    await ctx.reply(payload as any);
  },
};

// ---------------------------------------------------------------- equip / unequip
const equip: CommandDef = {
  name: 'equip',
  aliases: ['wear', 'dress'],
  category: 'Fun',
  description: 'Equip a cosmetic item from your inventory (hair, hat, headphones, outfit, shoes, face, accessory, back).',
  usage: 'equip <item name or key>',
  slash: { options: [opt.str('item', 'Cosmetic to equip', true)] },
  async execute(ctx) {
    const query = ctx.args.join(' ').trim();
    if (!query) return ctx.error('Usage: `equip <item>` — see `shop cosmetics` for what is available.');
    const res = equipItem(ctx.u, query);
    if (!res.ok) return ctx.error(res.error ?? 'Could not equip that.');
    const eq = getEquipped(ctx.u);
    const e = embed({
      title: `${ce('sparkle', '✨')} ${res.text}`,
      desc: `Current look:\n${wearableLine(eq)}\n\nRun \`look\` to render your cat, or design it in **[Clover World](${siteUrl('/world')})**.`,
      color: C.pink,
    });
    await ctx.reply({ embeds: [e] });
  },
};

const unequip: CommandDef = {
  name: 'unequip',
  aliases: ['takeoff'],
  category: 'Fun',
  description: 'Take off a cosmetic item from a slot: hair, hat, headphones, outfit, shoe, face, accessory or back.',
  usage: 'unequip <hair|hat|headphones|outfit|shoe|face|accessory|back>',
  slash: { options: [opt.choices('slot', 'Which slot to clear', ['hair', 'hat', 'headphones', 'outfit', 'shoe', 'face', 'accessory', 'back'], true)] },
  async execute(ctx) {
    const slot = ctx.args[0] ?? '';
    if (!slot) return ctx.error('Usage: `unequip <hair|hat|headphones|outfit|shoe|face|accessory|back>`');
    const res = unequipSlot(ctx.u, slot);
    if (!res.ok) return ctx.error(res.error ?? 'Could not unequip that.');
    await ctx.reply({ embeds: [ok('Wardrobe updated', `${res.text}\nRun \`look\` to see your cat.`)] });
  },
};

// ---------------------------------------------------------------- office
async function showOffice(ctx: Parameters<CommandDef['execute']>[0], note?: string): Promise<void> {
  const u = ctx.u;
  const office = getOfficeRow(u.user_id);
  const tier = officeTier(office.tier);
  const keys = officeFurnitureKeys(office);
  const eq = getEquipped(u);
  const png = renderOfficePng({
    equipped: eq,
    office: { tier: office.tier, wall: office.wall, floor: office.floor, furniture: keys, name: office.name },
    ownerName: (ctx.invoker.displayName ?? ctx.invoker.username).slice(0, 20),
    happy: (getStats(u).hugs ?? 0) > 0,
  });
  const banner = new AttachmentBuilder(png, { name: 'banner.png' });
  const next = nextOfficeTier(office);
  const placed = keys.length
    ? keys.map((k) => `${ITEMS[k]?.icon ?? '🪑'} ${ITEMS[k]?.name ?? k}`).join(', ')
    : '*Nothing placed yet. Buy a furniture item in `shop cosmetics` and use `office place <item>`.*';
  const e = embed({
    title: `${ce('business', '🏢')} ${office.name} — ${tier.name}`,
    desc: (note ? `${note}\n\n` : '') + `Your room in Clover World. Your cat lives here too. Upgrade the office for a company revenue bonus, more furniture slots and extra employee slots; design it here or on the website.`,
    color: C.teal,
    banner,
    fields: [
      { name: 'Tier', value: `${tier.icon} **${tier.name}** (${office.tier + 1}/${MAX_OFFICE_TIER + 1})\nRevenue bonus **+${Math.round(tier.companyBonus * 100)}%**${tier.staffBonus ? ` · employee slots +${tier.staffBonus}` : ''}`, inline: true },
      { name: 'Room', value: `Furniture **${keys.length}/${tier.slots}**\nWall: ${officeTheme(office.wall).label}\nFloor: ${officeTheme(office.floor).label}`, inline: true },
      { name: 'Placed furniture', value: placed, inline: false },
      { name: 'Next upgrade', value: next ? `**${next.name}** (${next.kind}) — ${fmt(next.cost)} 🍀 (+${Math.round(next.companyBonus * 100)}% revenue, ${next.slots} furniture slots)\nUpgrade with \`office upgrade\`.` : 'You already own the Clover Hills Mansion, the best home in the city.', inline: false },
      { name: 'Decorate', value: `\`office place <furniture>\` · \`office remove <furniture>\`\n\`office theme <theme>\` · \`office name <name>\`\nThemes: ${OFFICE_THEMES.map((t) => `\`${t.id}\``).join(', ')}\n**Website designer:** ${siteUrl('/world')} (type \`link\` for a login code)`, inline: false },
    ],
    footer: 'office upgrade · office place furn_crt_desk · office theme digicam_green',
  });
  const row = new ActionRowBuilder<ButtonBuilder>().addComponents(
    new ButtonBuilder().setLabel('Design your office').setStyle(ButtonStyle.Link).setURL(siteUrl('/world')),
  );
  await ctx.reply({ embeds: [e], files: [banner], components: [row] });
}

const office: CommandDef = {
  name: 'office',
  aliases: ['room', 'desk', 'home', 'house', 'mansion', 'property'],
  category: 'Business',
  description: 'See your custom low-poly room, house or office with your cat. Upgrade it, place furniture, change themes.',
  usage: 'office [view|upgrade|place <item>|remove <item>|theme <theme>|name <name>]',
  slash: {
    subcommands: [
      { name: 'view', description: 'Render your office and show its bonuses' },
      { name: 'upgrade', description: 'Upgrade to the next office tier (higher revenue bonus, more furniture)' },
      { name: 'place', description: 'Place an owned furniture item in your room', options: [opt.str('item', 'Furniture name or key', true)] },
      { name: 'remove', description: 'Remove a furniture item from your room', options: [opt.str('item', 'Furniture name or key', true)] },
      { name: 'theme', description: 'Change wall and floor theme', options: [opt.str('theme', 'Theme id, or "list"', false)] },
      { name: 'name', description: 'Rename your office or room', options: [opt.str('name', 'New room name', true)] },
    ],
  },
  async execute(ctx) {
    const u = ctx.u;
    const sub = (ctx.args[0] ?? 'view').toLowerCase();
    if (sub === 'view' || sub === 'show') {
      ensureOffice(u.user_id);
      await showOffice(ctx);
      return;
    }
    if (sub === 'upgrade' || sub === 'buy') {
      ensureOffice(u.user_id);
      const res = upgradeOffice(u);
      if (!res.ok) return ctx.error(res.error ?? 'Could not upgrade.');
      await showOffice(ctx, `✅ ${res.text}`);
      return;
    }
    if (sub === 'place' || sub === 'add' || sub === 'remove' || sub === 'take') {
      const query = ctx.args.slice(1).join(' ').trim();
      if (!query) return ctx.error(`Usage: \`office ${sub === 'remove' || sub === 'take' ? 'remove' : 'place'} <furniture>\``);
      const res = placeFurniture(u, query, sub === 'remove' || sub === 'take');
      if (!res.ok) return ctx.error(res.error ?? 'Could not update the room.');
      await showOffice(ctx, `✅ ${res.text}`);
      return;
    }
    if (sub === 'name' || sub === 'rename') {
      const name = ctx.args.slice(1).join(' ').trim();
      if (!name) return ctx.error('Usage: `office name <new name>`');
      ensureOffice(u.user_id);
      const res = setOfficeDesign(u, { name });
      if (!res.ok) return ctx.error(res.error ?? 'Could not rename the office.');
      await showOffice(ctx, `✅ Renamed to **${name.slice(0, 32)}**.`);
      return;
    }
    if (sub === 'theme') {
      const id = (ctx.args[1] ?? '').toLowerCase();
      if (!id || id === 'list') {
        const list = OFFICE_THEMES.map((t) => `\`${t.id}\` — ${t.label}`).join('\n');
        await ctx.reply({ embeds: [info('🎨 Office themes', `${list}\n\nSet one with \`office theme digicam_green\` (sets both wall and floor).`)] });
        return;
      }
      if (!OFFICE_THEMES.some((t) => t.id === id)) return ctx.error(`Unknown theme. Use \`office theme list\` to see all themes.`);
      ensureOffice(u.user_id);
      const res = setOfficeDesign(u, { wall: id, floor: id });
      if (!res.ok) return ctx.error(res.error ?? 'Could not change the theme.');
      await showOffice(ctx, `✅ Theme set to **${officeTheme(id).label}**.`);
      return;
    }
    return ctx.error('Usage: `office [view|upgrade|place <item>|remove <item>|theme <theme>|name <name>]`');
  },
};

// ---------------------------------------------------------------- link (website login code)
const link: CommandDef = {
  name: 'link',
  category: 'Utility',
  description: 'Get a one-time code to log in to Clover World on the website and design your cat and office.',
  slash: {},
  async execute(ctx) {
    const now = Date.now();
    const alphabet = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
    let code = '';
    for (let i = 0; i < 6; i++) code += alphabet[crypto.randomInt(alphabet.length)];
    run('DELETE FROM link_codes WHERE expires_at < ?', now);
    run('INSERT OR REPLACE INTO link_codes (code, user_id, expires_at, used) VALUES (?, ?, ?, 0)', code, ctx.invoker.id, now + 10 * 60_000);
    // Make sure the player row exists for the website
    saveUser(ctx.u);
    const row = new ActionRowBuilder<ButtonBuilder>().addComponents(
      new ButtonBuilder().setLabel('Open Clover World').setStyle(ButtonStyle.Link).setURL(siteUrl('/world')),
    );
    if (config.clientId && config.clientSecret) {
      row.addComponents(new ButtonBuilder().setLabel('Log in with Discord').setStyle(ButtonStyle.Link).setURL(siteUrl('/auth/login')));
    }
    const e = embed({
      title: `${ce('bot', '🔗')} Link Clover World`,
      desc: `Open **${siteUrl('/world')}** and enter this one-time code:\n\n# \`${code}\`\n\nExpires in **10 minutes**. The code only works for your Discord account. From there you can dress your cat, buy cosmetics and design your office in 3D.`,
      color: C.green,
      footer: 'Never share this code. Run `link` again for a new one.',
    });
    await ctx.reply({ embeds: [e], components: [row], ephemeral: true });
  },
};

register(look, equip, unequip, office, link);
export { setEquipped, ceBtn, err };
