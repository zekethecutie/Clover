import { ApplicationCommandOptionType, PermissionFlagsBits } from 'discord.js';

export const opt = {
  str: (name: string, description: string, required = false, extra: Record<string, unknown> = {}) => ({
    type: ApplicationCommandOptionType.String,
    name,
    description,
    required,
    ...extra,
  }),
  int: (name: string, description: string, required = false, extra: Record<string, unknown> = {}) => ({
    type: ApplicationCommandOptionType.Integer,
    name,
    description,
    required,
    ...extra,
  }),
  user: (name: string, description: string, required = false) => ({
    type: ApplicationCommandOptionType.User,
    name,
    description,
    required,
  }),
  channel: (name: string, description: string, required = false) => ({
    type: ApplicationCommandOptionType.Channel,
    name,
    description,
    required,
  }),
  role: (name: string, description: string, required = false) => ({
    type: ApplicationCommandOptionType.Role,
    name,
    description,
    required,
  }),
  bool: (name: string, description: string, required = false) => ({
    type: ApplicationCommandOptionType.Boolean,
    name,
    description,
    required,
  }),
  choices: (name: string, description: string, values: string[], required = false) => ({
    type: ApplicationCommandOptionType.String,
    name,
    description,
    required,
    choices: values.map((v) => ({ name: v, value: v })),
  }),
  sub: (name: string, description: string, options: unknown[] = []) => ({
    type: ApplicationCommandOptionType.Subcommand,
    name,
    description,
    options,
  }),
};

export const PERMS = PermissionFlagsBits;
