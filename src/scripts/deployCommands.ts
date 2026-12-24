import 'dotenv/config';
import { REST, Routes } from 'discord.js';
import { config } from '../config.js';
import { initSchema } from '../db.js';
import { slashCommandData } from '../lib/registry.js';
import '../commands/index.js';

async function main(): Promise<void> {
  initSchema();
  if (!config.token || !config.clientId) {
    console.error('DISCORD_TOKEN and DISCORD_CLIENT_ID must be set.');
    process.exit(1);
  }
  const data = slashCommandData();
  const rest = new REST({ version: '10' }).setToken(config.token);
  if (config.devGuildId) {
    await rest.put(Routes.applicationGuildCommands(config.clientId, config.devGuildId), { body: data });
    console.log(`Registered ${data.length} commands in guild ${config.devGuildId}`);
  } else {
    await rest.put(Routes.applicationCommands(config.clientId), { body: data });
    console.log(`Registered ${data.length} global commands`);
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
