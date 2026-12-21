/**
 * Builds the low-poly art used by the Clover World website.
 * Run with: npm run art   (tsx src/scripts/buildArt.ts)
 * Output: public/art/*.png
 */
import fs from 'node:fs';
import path from 'node:path';
import { renderBattlePng, renderCatPng, renderFamilyPng, renderOfficePng, type EquippedLook } from '../lib/lowpoly.js';

const OUT = path.join(process.cwd(), 'public', 'art');

const looks: Record<string, { name: string; title: string; equipped: EquippedLook; happy?: boolean; bg?: 'bath' | 'street' | 'studio' }> = {
  'hero-cat': {
    name: 'Clover',
    title: 'aero gloss · clover city',
    happy: true,
    equipped: { fur: 'white', hair: 'hair_twin', face: 'face_smile', outfit: 'fit_aero', headphones: 'hp_aero', shoe: 'shoe_sneakers', back: 'back_wings' },
  },
  'cat-bamboo': {
    name: 'Momo',
    title: 'festival evening',
    equipped: { fur: 'cream', hair: 'hair_curtains', face: 'face_smile', hat: 'hat_bamboo_hat', outfit: 'fit_happi', shoe: 'shoe_clog' },
  },
  'cat-goth': {
    name: 'Noir',
    title: 'midnight shift',
    equipped: { fur: 'charcoal', hair: 'hair_bob', face: 'face_smug', hat: 'hat_beret', outfit: 'fit_dress', shoe: 'shoe_boots', accessory: 'acc_choker' },
  },
  'cat-punk': {
    name: 'Riot',
    title: 'lime spikes · 2003',
    happy: true,
    equipped: { fur: 'ash', hair: 'hair_spiky', face: 'face_wink', outfit: 'fit_plaid', shoe: 'shoe_boots', accessory: 'acc_earrings', back: 'back_skate' },
  },
  'cat-y2k': {
    name: 'Bubble',
    title: 'y2k dream',
    happy: true,
    equipped: { fur: 'mochi', hair: 'hair_buns', face: 'face_star', hat: 'hat_cap', headphones: 'hp_pink', outfit: 'fit_zip', shoe: 'shoe_sneakers', accessory: 'acc_chain', back: 'back_bag' },
  },
  'cat-kawaii': {
    name: 'Hana',
    title: 'soft hanbok day',
    happy: true,
    equipped: { fur: 'white', hair: 'hair_long', face: 'face_shy', hat: 'hat_bunny', outfit: 'fit_hanbok', shoe: 'shoe_mary', accessory: 'acc_scarf' },
  },
  'cat-street': {
    name: 'Sora',
    title: 'clover sport jersey',
    equipped: { fur: 'cocoa', hair: 'hair_messy', face: 'face_smile', outfit: 'fit_jersey', shoe: 'shoe_aero', accessory: 'acc_chain', back: 'back_guitar' },
  },
};

async function main(): Promise<void> {
  fs.mkdirSync(OUT, { recursive: true });
  for (const [file, look] of Object.entries(looks)) {
    const png = renderCatPng({ equipped: look.equipped, name: look.name, title: look.title, happy: look.happy, bg: look.bg ?? 'bath' });
    fs.writeFileSync(path.join(OUT, `${file}.png`), png);
  }
  const offices: Record<string, Parameters<typeof renderOfficePng>[0]> = {
    office: {
      ownerName: 'Clover',
      office: { tier: 3, wall: 'aero_gloss', floor: 'aero_gloss', name: 'High Street Studio', furniture: ['furn_crt_desk', 'furn_plant', 'furn_vanity', 'furn_cat_tree', 'furn_sofa'] },
      equipped: looks['hero-cat']!.equipped,
      happy: true,
    },
    house: {
      ownerName: 'Bubble',
      office: { tier: 5, wall: 'butter_evening', floor: 'butter_evening', name: 'Clover Suburb House', furniture: ['furn_crt_desk', 'furn_plant', 'furn_bed', 'furn_lamp', 'furn_plush', 'furn_tv'] },
      equipped: looks['cat-y2k']!.equipped,
      happy: true,
    },
    mansion: {
      ownerName: 'Noir',
      office: { tier: 7, wall: 'y2k_chrome', floor: 'y2k_chrome', name: 'Clover Hills Mansion', furniture: ['furn_crt_desk', 'furn_shelf', 'furn_tank', 'furn_arcade', 'furn_aero_pc', 'furn_cat_tree', 'furn_lamp', 'furn_plush'] },
      equipped: looks['cat-goth']!.equipped,
    },
  };
  for (const [file, opts] of Object.entries(offices)) {
    fs.writeFileSync(path.join(OUT, `${file}.png`), renderOfficePng(opts));
  }
  const battle = await renderBattlePng({
    title: 'CAT DUEL',
    subtitle: 'a friendly fight under the clover tree',
    left: { name: 'Bubble', equipped: looks['cat-y2k']!.equipped, score: 18 },
    right: { name: 'Noir', equipped: looks['cat-goth']!.equipped, score: 15 },
    winner: 'left',
  });
  fs.writeFileSync(path.join(OUT, 'battle.png'), battle);

  const family = await renderFamilyPng({
    title: 'Bubble’s family portrait',
    members: [
      { name: 'Bubble', role: 'you', equipped: looks['cat-y2k']!.equipped },
      { name: 'Sora', role: 'spouse', equipped: looks['cat-street']!.equipped },
      { name: 'Hana', role: 'child', equipped: looks['cat-kawaii']!.equipped },
    ],
  });
  fs.writeFileSync(path.join(OUT, 'family.png'), family);

  console.log(`Wrote ${fs.readdirSync(OUT).length} art files to public/art`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
