import { ActivityType, Client, Events, GatewayIntentBits, Partials, type ClientPresenceStatus } from 'discord.js';
import { config } from './config.js';
import { initSchema } from './db.js';
import { getGuild } from './lib/state.js';
import { runPrefix, runSlash } from './lib/command.js';
import { handleComponent } from './lib/interactions.js';
import { slashCommandData } from './lib/registry.js';
import { ensureMarketInit, tickMarket } from './systems/market.js';
import { eventsTick, setEventsClient } from './systems/events.js';
import { checkAutomod } from './systems/automod.js';
import { startWebServer, setWebClient } from './web/server.js';
import { makeBanner } from './lib/banner.js';
import { C, embed } from './lib/theme.js';
import { BOT_STATUSES, pickLine } from './lib/narrator.js';
import { trackSecretCodes } from './systems/cheats.js';
import { noteMessageForDrops } from './systems/drops.js';
import { ensureAppEmojis } from './lib/emojis.js';
import { lotteryTick } from './systems/lottery.js';
import { initCloud, startCloudSync, flushCloudOnExit, cloudStatus } from './systems/cloudSync.js';
import './commands/index.js';

process.on('unhandledRejection', (e) => console.error('[unhandledRejection]', e));
process.on('uncaughtException', (e) => console.error('[uncaughtException]', e));

let client: Client | null = null;
let scheduler: NodeJS.Timeout | null = null;
let lotteryTimer: NodeJS.Timeout | null = null;
let presenceTimer: NodeJS.Timeout | null = null;

const ACTIVITY_TYPES: Record<string, ActivityType> = {
  Playing: ActivityType.Playing,
  Watching: ActivityType.Watching,
  Listening: ActivityType.Listening,
  'Competing in': ActivityType.Competing,
};

function startScheduler(): void {
  if (!scheduler) {
    scheduler = setInterval(() => void eventsTick(), config.tickSeconds * 1000);
  }
  if (!lotteryTimer) {
    lotteryTimer = setInterval(() => {
      void lotteryTick().catch((e) => console.error('[lottery]', e));
    }, config.tickSeconds * 1000);
  }
}

function rotatePresence(c: Client): void {
  const set = () => {
    if (!c.user) return;
    const s = BOT_STATUSES[Math.floor(Math.random() * BOT_STATUSES.length)]!;
    const type = ACTIVITY_TYPES[s.type] ?? ActivityType.Playing;
    const statuses: ClientPresenceStatus[] = ['online', 'idle', 'dnd'];
    try {
      c.user.setPresence({
        activities: [{ name: s.name.slice(0, 128), type }],
        status: pickLine([statuses[0]!, statuses[0]!, statuses[0]!, statuses[1]!]) as ClientPresenceStatus,
      });
    } catch {
      /* presence is cosmetic */
    }
  };
  set();
  if (!presenceTimer) presenceTimer = setInterval(set, 50_000);
}

async function startBot(): Promise<void> {
  if (!config.token) {
    console.warn('⚠️ DISCORD_TOKEN is not set. The bot will not connect. The dashboard will still run.');
    startScheduler();
    return;
  }

  const buildClient = (privileged: boolean) =>
    new Client({
      intents: privileged
        ? [
            GatewayIntentBits.Guilds,
            GatewayIntentBits.GuildMessages,
            GatewayIntentBits.MessageContent,
            GatewayIntentBits.GuildMembers,
          ]
        : [GatewayIntentBits.Guilds, GatewayIntentBits.GuildMessages],
      partials: [Partials.Channel, Partials.GuildMember],
    });

  const wireEvents = (c: Client, privileged: boolean) => {
    setEventsClient(c);
    setWebClient(c);

    c.once(Events.ClientReady, async (cc) => {
      console.log(`✅ Logged in as ${cc.user.tag} (${cc.user.id})`);
      rotatePresence(cc);

      // Upload the pixel icon set as Discord application emojis (clv_*), if not done already
      try {
        const emojis = await ensureAppEmojis(cc);
        if (emojis) console.log(`🎨 Pixel emojis ready: ${emojis} clv_* application emojis`);
      } catch (e) {
        console.warn('[emojis]', e);
      }

      // Slash command registration
      try {
        if (!cc.application) return;
        const data = slashCommandData();
        if (config.devGuildId) {
          const guild = await cc.guilds.fetch(config.devGuildId);
          await guild.commands.set(data as any);
          console.log(`✅ Registered ${data.length} slash commands in dev guild ${config.devGuildId}`);
        } else {
          await cc.application.commands.set(data as any);
          console.log(`✅ Registered ${data.length} global slash commands`);
        }
      } catch (e) {
        console.error('❌ Slash command registration failed:', e);
      }

      // Start the world scheduler
      startScheduler();
      setTimeout(() => void eventsTick(), 8_000);
    });

    c.on(Events.InteractionCreate, async (interaction) => {
      if (interaction.isChatInputCommand()) {
        await runSlash(interaction.client, interaction);
        return;
      }
      if (interaction.isButton() || interaction.isAnySelectMenu()) {
        await handleComponent(interaction);
      }
    });

    c.on(Events.MessageCreate, async (message) => {
      if (message.author.bot || !message.guild) return;
      // Without the Message Content intent the content is empty, so skip message-based features.
      if (!privileged || !message.content) return;
      try {
        const blocked = await checkAutomod(message);
        if (blocked) return;
      } catch (e) {
        console.error('[automod]', e);
      }
      // Grab drops: cash stashes and crates can fall in any active chat channel
      try {
        await noteMessageForDrops(message);
      } catch (e) {
        console.error('[drops]', e);
      }
      // Secret words: say any of them 3 times anywhere in chat to unlock a prize
      try {
        await trackSecretCodes(message);
      } catch (e) {
        console.error('[secret codes]', e);
      }
      await runPrefix(message.client, message);
    });

    if (privileged) {
      c.on(Events.GuildMemberAdd, async (member) => {
        try {
          const g = getGuild(member.guild.id);
          if (g.autorole) {
            const me = member.guild.members.me;
            const role = await member.guild.roles.fetch(g.autorole).catch(() => null);
            if (role && me && role.position < me.roles.highest.position) {
              await member.roles.add(role, 'Clover autorole').catch(() => null);
            }
          }
          if (g.welcome_channel) {
            const ch = await member.guild.channels.fetch(g.welcome_channel).catch(() => null);
            if (ch && ch.isTextBased() && 'send' in ch) {
              const text = (g.welcome_text ?? 'Welcome {user} to **{server}**! You are member **#{count}**.')
                .replaceAll('{user}', `<@${member.id}>`)
                .replaceAll('{server}', member.guild.name)
                .replaceAll('{count}', String(member.guild.memberCount));
              const banner = makeBanner('WELCOME', `Member #${member.guild.memberCount} in ${member.guild.name}`.slice(0, 60), 'green', '🍀');
              await (ch as any)
                .send({
                  content: text,
                  embeds: [embed({ desc: `Start your story with \`${g.prefix}help\` — work, trade, build a company and play.`, color: C.green, banner })],
                  files: [banner],
                })
                .catch(() => null);
            }
          }
        } catch (e) {
          console.error('[guildMemberAdd]', e);
        }
      });
    }
  };

  let c = buildClient(true);
  wireEvents(c, true);
  try {
    await c.login(config.token);
  } catch (e) {
    const msg = String((e as any)?.message ?? e ?? '');
    if (!/disallowed intents/i.test(msg) && (e as any)?.code !== 4014) throw e;
    console.warn('⚠️ Discord rejected privileged intents (Message Content / Server Members). Retrying without them so the bot can still come online.');
    console.warn('   Full features (prefix commands, automod, drops, secret codes, autorole, welcome) need the privileged intents.');
    console.warn('   Enable them in the Discord Developer Portal: Bot → Privileged Gateway Intents → MESSAGE CONTENT INTENT and SERVER MEMBERS INTENT, then redeploy.');
    try { c.destroy(); } catch { /* ignore */ }
    c = buildClient(false);
    wireEvents(c, false);
    await c.login(config.token);
  }
  client = c;
}

async function main(): Promise<void> {
  initSchema();
  ensureMarketInit();

  // Connect to Neon (if DATABASE_URL is set) before anything starts using the database.
  const cloud = await initCloud();
  console.log(
    cloud.enabled
      ? `☁️  Neon cloud sync: ${cloud.ready ? 'connected' : 'unavailable (local only)'} — ${cloud.message}`
      : '☁️  Neon cloud sync: off (set DATABASE_URL to enable)',
  );
  startCloudSync();

  // Start the dashboard and the bot in the same process
  startWebServer();
  try {
    await startBot();
  } catch (e) {
    console.error('❌ Bot failed to start:', e);
    startScheduler();
  }
}

let exitHooked = false;
function hookShutdown(): void {
  if (exitHooked) return;
  exitHooked = true;
  const shutdown = async (signal: string) => {
    console.log(`\n👋 ${signal} received — flushing data to Neon and closing.`);
    try {
      if (scheduler) clearInterval(scheduler);
      if (lotteryTimer) clearInterval(lotteryTimer);
      if (presenceTimer) clearInterval(presenceTimer);
      await flushCloudOnExit();
      client?.destroy();
    } catch {
      /* ignore */
    }
    process.exit(0);
  };
  process.on('SIGTERM', () => void shutdown('SIGTERM'));
  process.on('SIGINT', () => void shutdown('SIGINT'));
  process.on('beforeExit', () => void flushCloudOnExit());
}

hookShutdown();
void main();
setTimeout(() => tickMarket(false), 3000);
setTimeout(() => void cloudStatus(), 100);
