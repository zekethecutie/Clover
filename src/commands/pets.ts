import { PET_MAX_LEVEL, PET_SPECIES, findSpecies, petFeedCost, petXpNeeded } from '../data/pets.js';
import { ITEMS } from '../data/items.js';
import { opt } from '../lib/slash.js';
import { register, type CommandDef } from '../lib/registry.js';
import { makeBanner } from '../lib/banner.js';
import { C, bar, clv, embed, err, fmt, info } from '../lib/theme.js';
import { fmtDur, rel } from '../lib/time.js';
import { pickLine, NARRATOR } from '../lib/narrator.js';
import {
  PET_FEED_COOLDOWN_MS,
  PET_PLAY_COOLDOWN_MS,
} from '../data/pets.js';
import {
  adoptPet,
  currentHunger,
  feedPet,
  getPet,
  petLuck,
  petMood,
  petSpecies,
  playPet,
  releasePet,
  renamePet,
} from '../systems/pets.js';

function speciesListEmbed(ctxPrefix: string) {
  const lines = PET_SPECIES.map(
    (s) => `${s.icon} **${s.name}** — ${clv(s.cost)}\n   *${s.desc}*`,
  );
  return embed({
    title: '🐾 Valley Companions',
    desc: `Adopt a companion with \`${ctxPrefix}pet adopt <species> <name>\`. One companion per player.\n\n${lines.join('\n\n')}`,
    color: C.green,
    footer: 'Pets give passive Luck and bring back finds when you play with them.',
  });
}

const pet: CommandDef = {
  name: 'pet',
  aliases: ['pets', 'companion'],
  category: 'Fun',
  description: 'Adopt, feed, play with and show off your valley companion.',
  usage: 'pet [adopt <species> <name> | feed | play | rename <name> | release confirm | species]',
  slash: {
    subcommands: [
      { name: 'view', description: 'Show your companion' },
      { name: 'species', description: 'List the companion species you can adopt' },
      {
        name: 'adopt',
        description: 'Adopt a new companion',
        options: [opt.str('species', 'cat, dog, fox or dragon', true), opt.str('name', 'Name for your companion', true)],
      },
      { name: 'feed', description: 'Feed your companion' },
      { name: 'play', description: 'Play with your companion and see what they find' },
      { name: 'rename', description: 'Rename your companion', options: [opt.str('name', 'New name (2–20 characters)', true)] },
      { name: 'release', description: 'Release your companion back into the valley', options: [opt.bool('confirm', 'Yes, release my companion', true)] },
    ],
  },
  async execute(ctx) {
    const prefix = ctx.guildRow?.prefix ?? 'c?';
    const sub = (ctx.args[0] ?? 'view').toLowerCase();
    const rest = ctx.args.slice(1);
    const u = ctx.u;

    if (sub === 'species' || sub === 'list' || sub === 'shop') {
      await ctx.reply({ embeds: [speciesListEmbed(prefix)] });
      return;
    }

    if (sub === 'adopt') {
      const speciesToken = rest[0];
      const name = rest.slice(1).join(' ').trim();
      if (!speciesToken || !name) {
        return ctx.error(`Usage: \`${prefix}pet adopt <species> <name>\`\nSpecies: ${PET_SPECIES.map((s) => s.id).join(', ')}. See \`${prefix}pet species\`.`);
      }
      const res = adoptPet(u, speciesToken, name);
      if (!res.ok || !res.pet) return ctx.error(res.error ?? 'Could not adopt right now.');
      const sp = petSpecies(res.pet);
      const banner = makeBanner('NEW COMPANION', `${res.pet.name} the ${sp.name}`, 'green', 'ADOPTED');
      const e = embed({
        title: `${sp.icon} Welcome home, ${res.pet.name}!`,
        desc: `${pickLine(NARRATOR.petAdopt)}\n\n**${res.pet.name}** the **${sp.name}** is now your companion.\n*${sp.desc}*\n\nFeed them and play with them to raise their level. Each level gives a little more **Luck** and better finds.`,
        color: C.green,
        fields: [
          { name: 'Adoption fee', value: clv(sp.cost), inline: true },
          { name: 'Next step', value: `\`${prefix}pet feed\``, inline: true },
          { name: 'Luck bonus at Lv 1', value: `+${petLuck(res.pet)}`, inline: true },
        ],
        banner,
      });
      await ctx.reply({ embeds: [e], files: [banner] });
      return;
    }

    const existing = getPet(u.user_id);
    if (sub === 'feed') {
      const res = feedPet(u);
      if (!res.ok || !res.pet) return ctx.error(res.error ?? 'Could not feed right now.');
      const petInfo = res.pet;
      const sp = petSpecies(petInfo);
      const hunger = currentHunger(petInfo);
      const lines = [
        `*${pickLine(NARRATOR.petFeed)}*`,
        '',
        res.text ?? '',
        `**XP:** +${res.xp} (${fmt(petInfo.xp)}/${fmt(petXpNeeded(petInfo.level))})`,
        `**Hunger:** ${bar(hunger, 100)} ${hunger}%`,
        `**Level:** ${petInfo.level}${res.levelUp ? ` ⬆️ **LEVEL UP!** ${petInfo.name} is now level ${petInfo.level}. Luck bonus is now +${petLuck(petInfo)}.` : ''}`,
      ];
      const e = embed({
        title: `${sp.icon} ${petInfo.name} is well fed`,
        desc: lines.join('\n'),
        color: C.green,
        footer: `Next meal in ${fmtDur(PET_FEED_COOLDOWN_MS)} • Cost ${fmt(petFeedCost(petInfo.level))} 🍀`,
      });
      await ctx.reply({ embeds: [e] });
      return;
    }

    if (sub === 'play') {
      const res = playPet(u);
      if (!res.ok || !res.pet) return ctx.error(res.error ?? 'Could not play right now.');
      const petInfo = res.pet;
      const sp = petSpecies(petInfo);
      const prize = res.cash
        ? `**${fmt(res.cash)} 🍀**`
        : res.itemKey
          ? `${ITEMS[res.itemKey]?.icon ?? '🎁'} **${ITEMS[res.itemKey]?.name ?? res.itemKey}**`
          : 'nothing but good company';
      const banner = makeBanner('PLAYTIME', `${petInfo.name} found a little something`, 'teal', prize.replace(/\*\*/g, '').slice(0, 16));
      const e = embed({
        title: `${sp.icon} Playtime with ${petInfo.name}`,
        desc: `*${pickLine(NARRATOR.petPlay)}*\n\n${res.text ?? ''}\n\n**Found:** ${prize}\n**XP:** +${res.xp}${res.levelUp ? ` • ⬆️ **Level ${petInfo.level}!** Luck bonus is now +${petLuck(petInfo)}.` : ''}`,
        color: C.teal,
        footer: `Play again in ${fmtDur(PET_PLAY_COOLDOWN_MS)} • Hunger drops a little with each game`,
        banner,
      });
      await ctx.reply({ embeds: [e], files: [banner] });
      return;
    }

    if (sub === 'rename') {
      const name = rest.join(' ').trim();
      if (!name) return ctx.error(`Usage: \`${prefix}pet rename <new name>\``);
      const res = renamePet(u, name);
      if (!res.ok || !res.pet) return ctx.error(res.error ?? 'Could not rename right now.');
      await ctx.reply({ embeds: [info(`${petSpecies(res.pet).icon} Renamed`, `Your companion now answers to **${res.pet.name}**. They seem to like it.`)] });
      return;
    }

    if (sub === 'release') {
      if (!existing) return ctx.error('You do not have a companion to release.');
      const confirm = (rest[0] ?? '').toLowerCase();
      if (!['confirm', 'yes', 'true', 'y'].includes(confirm)) {
        return ctx.error(`This lets **${existing.name}** go back to the valley for good. Run \`${prefix}pet release confirm\` if you are sure.`);
      }
      const name = existing.name;
      releasePet(u);
      const e = embed({
        title: '🐾 A fond farewell',
        desc: `${petSpecies(existing).icon} **${name}** heads back into the valley, tail high and pockets full of snacks.\n\n*Somewhere, a small shape waves from the treeline. You will see them around.*`,
        color: C.gray,
        footer: 'You can adopt a new companion any time.',
      });
      await ctx.reply({ embeds: [e] });
      return;
    }

    // view
    if (!existing) {
      const banner = makeBanner('NO COMPANION YET', 'The valley has a few critters looking for a home', 'slate', 'PET');
      const e = embed({
        title: '🐾 No companion yet',
        desc: `${pickLine(NARRATOR.petAdopt)}\n\nAdopt one with \`${prefix}pet adopt <species> <name>\`. Species: ${PET_SPECIES.map((s) => `${s.icon} ${s.id}`).join(', ')}.\n\n*${pickLine(NARRATOR.error)}* — no, wait, that was not an error. Go and look at \`${prefix}pet species\`.`,
        color: C.slate,
        banner,
      });
      await ctx.reply({ embeds: [e], files: [banner] });
      return;
    }
    const sp = petSpecies(existing);
    const hunger = currentHunger(existing);
    const xpNeed = petXpNeeded(existing.level);
    const feedReady = !existing.last_fed || Date.now() - existing.last_fed >= PET_FEED_COOLDOWN_MS;
    const playReady = !existing.last_play || Date.now() - existing.last_play >= PET_PLAY_COOLDOWN_MS;
    const banner = makeBanner('YOUR COMPANION', `${existing.name} the ${sp.name}`, 'green', `LV ${existing.level}`);
    const e = embed({
      title: `${sp.icon} ${existing.name} the ${sp.name}`,
      desc: `*${sp.desc}*\n\n**Mood:** ${petMood(existing)}`,
      color: C.green,
      fields: [
        { name: '⭐ Level', value: `**${existing.level}** / ${PET_MAX_LEVEL}\n\`${bar(existing.xp, xpNeed)}\` ${fmt(existing.xp)}/${fmt(xpNeed)} XP`, inline: true },
        { name: '🍖 Hunger', value: `\`${bar(hunger, 100)}\` ${hunger}%`, inline: true },
        { name: '🍀 Luck bonus', value: `**+${petLuck(existing)}** passive Luck`, inline: true },
        { name: 'Actions', value: `🍖 **Feed** — \`${prefix}pet feed\` ${feedReady ? '*(ready now)*' : `*(in ${fmtDur(PET_FEED_COOLDOWN_MS - (Date.now() - existing.last_fed))})*`}\n🎾 **Play** — \`${prefix}pet play\` ${playReady ? '*(ready now)*' : `*(in ${fmtDur(PET_PLAY_COOLDOWN_MS - (Date.now() - existing.last_play))})*`}\n✏️ **Rename** — \`${prefix}pet rename <name>\`\n🏡 **Release** — \`${prefix}pet release confirm\``, inline: false },
      ],
      footer: `Adopted ${rel(existing.adopted_at)} • Next meal costs ${fmt(petFeedCost(existing.level))} 🍀`,
      banner,
    });
    await ctx.reply({ embeds: [e], files: [banner] });
  },
};

void findSpecies;
void err;
register(pet);
