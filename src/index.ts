import { ActivityType, Client, Events, GatewayIntentBits, Partials, PermissionFlagsBits, TextChannel } from 'discord.js';
import { config } from './config.js';
import { initSchema } from './db.js';
import { getGuild, getUser } from './lib/state.js';
import { runPrefix, runSlash } from './lib/command.js';
import { handleComponent } from './lib/interactions.js';
import { slashCommandData } from './lib/registry.js';
import { ensureMarketInit, tickMarket } from './systems/market.js';
import { eventsTick, setEventsClient } from './systems/events.js';
import { checkAutomod } from './systems/automod.js';
import { startWebServer, setWebClient } from './web/server.js';
import { makeBanner } from './lib/banner.js';
import { C, embed } from './lib/theme.js';
import './commands/index.js';

process.on('unhandledRejection', (e) => console.error('[unhandledRejection]', e));
process.on('uncaughtException', (e) => console.error('[uncaughtException]', e));

initSchema();
ensureMarketInit();

let client: Client | null = null;
let scheduler: NodeJS.Timeout | null = null;

async function startBot(): Promise<void> {
  if (!config.token) {
    console.warn('⚠️ DISCORD_TOKEN is not set. The bot will not connect. The dashboard will still run.');
    if (!scheduler) {
      scheduler = setInterval(() => void eventsTick(), config.tickSeconds * 1000);
    }
    return;
  }

  client = new Client({
    intents: [
      GatewayIntentBits.Guilds,
      GatewayIntentBits.GuildMessages,
      GatewayIntentBits.MessageContent,
      GatewayIntentBits.GuildMembers,
    ],
    partials: [Partials.Channel, Partials.GuildMember],
  });

  setEventsClient(client);
  setWebClient(client);

  client.once(Events.ClientReady, async (c) => {
    console.log(`✅ Logged in as ${c.user.tag} (${c.user.id})`);
    c.user.setPresence({
      activities: [{ name: '/help • c?help', type: ActivityType.Playing }],
      status: 'online',
    });

    // Slash command registration
    try {
      if (!c.application) return;
      const data = slashCommandData();
      if (config.devGuildId) {
        const guild = await c.guilds.fetch(config.devGuildId);
        await guild.commands.set(data as any);
        console.log(`✅ Registered ${data.length} slash commands in dev guild ${config.devGuildId}`);
      } else {
        await c.application.commands.set(data as any);
        console.log(`✅ Registered ${data.length} global slash commands`);
      }
    } catch (e) {
      console.error('❌ Slash command registration failed:', e);
    }

    // Start the world scheduler
    if (!scheduler) {
      scheduler = setInterval(() => void eventsTick(), config.tickSeconds * 1000);
      setTimeout(() => void eventsTick(), 8_000);
    }
  });

  client.on(Events.InteractionCreate, async (interaction) => {
    if (interaction.isChatInputCommand()) {
      await runSlash(interaction.client, interaction);
      return;
    }
    if (interaction.isButton() || interaction.isAnySelectMenu()) {
      await handleComponent(interaction);
    }
  });

  client.on(Events.MessageCreate, async (message) => {
    if (message.author.bot || !message.guild) return;
    try {
      const blocked = await checkAutomod(message);
      if (blocked) return;
    } catch (e) {
      console.error('[automod]', e);
    }
    await runPrefix(message.client, message);
  });

  client.on(Events.GuildMemberAdd, async (member) => {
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
          await (ch as TextChannel)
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

  await client.login(config.token);
}

// Start the dashboard and the bot in the same process
startWebServer();
startBot().catch((e) => {
  console.error('❌ Bot failed to start:', e);
  if (!scheduler) scheduler = setInterval(() => void eventsTick(), config.tickSeconds * 1000);
});

// refresh tick on boot to warm the market
setTimeout(() => tickMarket(false), 3000);
