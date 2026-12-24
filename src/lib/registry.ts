import type { APIApplicationCommandOption, APIApplicationCommandSubcommandOption } from 'discord-api-types/v10';

export interface SlashSub {
  name: string;
  description: string;
  options?: any[];
}

export interface SlashSpec {
  options?: any[];
  subcommands?: SlashSub[];
}

export interface CommandDef {
  name: string;
  aliases?: string[];
  category: string;
  description: string;
  usage?: string;
  examples?: string[];
  /** Hide from the generated help list. */
  hidden?: boolean;
  slash?: SlashSpec;
  execute: (ctx: import('./command.js').CommandCtx) => Promise<unknown>;
}

const registry = new Map<string, CommandDef>();
const aliases = new Map<string, string>();

export function register(...cmds: CommandDef[]): void {
  for (const cmd of cmds) {
    registry.set(cmd.name, cmd);
    for (const a of cmd.aliases ?? []) aliases.set(a, cmd.name);
  }
}

export function getCommand(name: string): CommandDef | undefined {
  const key = name.toLowerCase();
  return registry.get(key) ?? registry.get(aliases.get(key) ?? '');
}

export function allCommands(): CommandDef[] {
  return [...registry.values()];
}

export function commandNames(): string[] {
  return [...registry.keys()];
}

/** Build the payload used by the REST API to register slash commands. */
export function slashCommandData(): any[] {
  const out: any[] = [];
  for (const cmd of registry.values()) {
    if (!cmd.slash) continue;
    const base: any = { name: cmd.name, description: cmd.description.slice(0, 100) };
    if (cmd.slash.subcommands?.length) {
      base.options = cmd.slash.subcommands.map((s) => ({
        type: 1,
        name: s.name,
        description: s.description.slice(0, 100),
        options: s.options ?? [],
      }));
    } else if (cmd.slash.options?.length) {
      base.options = cmd.slash.options;
    }
    out.push(base);
  }
  return out;
}

/** Convert a slash interaction into the same token array that prefix commands use. */
export function interactionArgs(interaction: any, cmd: CommandDef): string[] {
  const args: string[] = [];
  const sub = interaction.options.getSubcommand(false);
  if (sub) args.push(sub);
  let opts: any[] = cmd.slash?.options ?? [];
  if (sub) {
    const subDef = cmd.slash?.subcommands?.find((s) => s.name === sub);
    opts = subDef?.options ?? [];
  }
  for (const opt of opts as { name: string; type: number }[]) {
    const name = opt.name;
    let value: string | null = null;
    if (opt.type === 3) value = interaction.options.getString(name, false);
    else if (opt.type === 4) {
      const v = interaction.options.getInteger(name, false);
      value = v === null ? null : String(v);
    } else if (opt.type === 10) {
      const v = interaction.options.getNumber(name, false);
      value = v === null ? null : String(v);
    } else if (opt.type === 5) {
      const v = interaction.options.getBoolean(name, false);
      value = v === null ? null : v ? 'true' : 'false';
    } else if (opt.type === 6) {
      const v = interaction.options.getUser(name, false);
      value = v ? `<@${v.id}>` : null;
    } else if (opt.type === 7) {
      const v = interaction.options.getChannel(name, false);
      value = v ? `<#${v.id}>` : null;
    } else if (opt.type === 8) {
      const v = interaction.options.getRole(name, false);
      value = v ? `<@&${v.id}>` : null;
    }
    if (value !== null) args.push(value);
  }
  return args;
}
