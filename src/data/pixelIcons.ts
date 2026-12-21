/**
 * Clover's pixel icon set. Artwork comes from Pixelarticons (https://pixelarticons.com, MIT).
 * The website renders them as CSS masks (recolour with currentColor); the bot uploads a
 * subset as Discord application emojis so buttons, embeds and reactions share the same look.
 */
export interface PixelIcon {
  alias: string;
  /** Source icon name in the pixelarticons package (24x24 pixel grid). */
  icon: string;
  /** Emoji tint (hex). Chosen to read on Discord's dark theme and on paper. */
  color: string;
  /** Unicode fallback when application emojis are not available. */
  fallback: string;
  label: string;
  /** Upload as a Discord application emoji (clv_<alias>). */
  appEmoji?: boolean;
}

export const PIXEL_ICONS: PixelIcon[] = [
  { alias: 'coin', icon: 'coins', color: '#f2b632', fallback: '🪙', label: 'Clovers', appEmoji: true },
  { alias: 'wallet', icon: 'wallet', color: '#7ee29a', fallback: '👛', label: 'Wallet' },
  { alias: 'work', icon: 'briefcase', color: '#5fd0ad', fallback: '💼', label: 'Work', appEmoji: true },
  { alias: 'business', icon: 'building', color: '#f0a24b', fallback: '🏢', label: 'Business', appEmoji: true },
  { alias: 'market', icon: 'chart', color: '#6db4f5', fallback: '📈', label: 'Market', appEmoji: true },
  { alias: 'play', icon: 'gamepad', color: '#c79bf2', fallback: '🎮', label: 'Games', appEmoji: true },
  { alias: 'pet', icon: 'dog', color: '#f2a65a', fallback: '🐾', label: 'Companions', appEmoji: true },
  { alias: 'fish', icon: 'fish', color: '#62b8e8', fallback: '🎣', label: 'Fishing', appEmoji: true },
  { alias: 'quest', icon: 'compass', color: '#e6c15c', fallback: '🧭', label: 'Quests', appEmoji: true },
  { alias: 'trophy', icon: 'trophy', color: '#f4cf5e', fallback: '🏆', label: 'Leaderboards', appEmoji: true },
  { alias: 'gift', icon: 'gift', color: '#ef7f8f', fallback: '🎁', label: 'Rewards', appEmoji: true },
  { alias: 'calendar', icon: 'calendar', color: '#e98c6a', fallback: '📅', label: 'Daily rewards', appEmoji: true },
  { alias: 'clock', icon: 'clock', color: '#9db3a6', fallback: '⏱️', label: 'Timers', appEmoji: true },
  { alias: 'potion', icon: 'potion', color: '#b98cf0', fallback: '🧪', label: 'Potions', appEmoji: true },
  { alias: 'shield', icon: 'shield', color: '#62c7c1', fallback: '🛡️', label: 'Moderation', appEmoji: true },
  { alias: 'secret', icon: 'lock', color: '#e4b95a', fallback: '🤫', label: 'Secrets', appEmoji: true },
  { alias: 'crown', icon: 'crown', color: '#f2c14e', fallback: '👑', label: 'Vault', appEmoji: true },
  { alias: 'coffee', icon: 'mug', color: '#d4996a', fallback: '☕', label: 'Coffee' },
  { alias: 'store', icon: 'store', color: '#e98f6b', fallback: '🏪', label: 'Store' },
  { alias: 'zap', icon: 'zap', color: '#f5dc5b', fallback: '⚡', label: 'Energy' },
  { alias: 'fire', icon: 'fire', color: '#f0794f', fallback: '🔥', label: 'Streaks' },
  { alias: 'sparkle', icon: 'sparkles', color: '#e8c65e', fallback: '✨', label: 'Magic', appEmoji: true },
  { alias: 'leaf', icon: 'leaf', color: '#5fd685', fallback: '🍀', label: 'Clover', appEmoji: true },
  { alias: 'heart', icon: 'heart', color: '#ef7a8d', fallback: '❤️', label: 'Community' },
  { alias: 'bot', icon: 'robot-face-happy', color: '#6fc7f0', fallback: '🤖', label: 'Clover', appEmoji: true },
  { alias: 'users', icon: 'users', color: '#88c7a8', fallback: '👥', label: 'Players' },
  { alias: 'poll', icon: 'chart-bar-big', color: '#72b6e8', fallback: '📊', label: 'Polls' },
  { alias: 'bank', icon: 'banknote', color: '#7ed492', fallback: '🏦', label: 'Bank' },
  { alias: 'factory', icon: 'factory', color: '#d99b62', fallback: '🏭', label: 'Industries' },
  { alias: 'truck', icon: 'truck', color: '#d0a06a', fallback: '🚚', label: 'Logistics' },
];

export const APP_EMOJI_PREFIX = 'clv_';

export function findPixelIcon(alias: string): PixelIcon | undefined {
  return PIXEL_ICONS.find((i) => i.alias === alias);
}
