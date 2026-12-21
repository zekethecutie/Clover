import { register, type CommandDef } from '../lib/registry.js';
import { opt } from '../lib/slash.js';
import { markOnboarded, onboardingView } from '../systems/onboarding.js';

const start: CommandDef = {
  name: 'start',
  aliases: ['begin', 'onboard', 'onboarding', 'tour', 'tutorial'],
  category: 'Utility',
  description: 'Take the 4-card tour of Clover Valley and claim your free starter kit.',
  usage: 'start',
  slash: { options: [opt.str('page', 'Tour card number (1-5)')] },
  async execute(ctx) {
    if ((ctx.args[0] ?? '').toLowerCase() === 'skip') {
      markOnboarded(ctx.u);
      await ctx.reply({ content: 'Tour skipped. Run `start` any time if you want it back.' });
      return;
    }
    const raw = Number(ctx.args[0]);
    const page = Number.isFinite(raw) && raw >= 1 && raw <= 5 ? raw - 1 : 0;
    const view = onboardingView(page, ctx.u);
    await ctx.reply({ embeds: [view.embed], components: view.components });
  },
};

register(start);
