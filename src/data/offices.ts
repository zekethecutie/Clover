/**
 * Clover World: low-poly cat, wardrobe, homes/offices and rooms.
 * Everything here is data shared by the Discord bot renderer and the website.
 */

export type WearSlot = 'hair' | 'hat' | 'headphones' | 'outfit' | 'shoe' | 'face' | 'accessory' | 'back';

export const WEAR_SLOTS: { id: WearSlot; label: string }[] = [
  { id: 'hair', label: 'Hair' },
  { id: 'hat', label: 'Hat' },
  { id: 'headphones', label: 'Headphones' },
  { id: 'outfit', label: 'Outfit' },
  { id: 'shoe', label: 'Shoes' },
  { id: 'face', label: 'Face' },
  { id: 'accessory', label: 'Accessory' },
  { id: 'back', label: 'Back / charm' },
];

export const FUR_COLORS: { id: string; label: string; color: string }[] = [
  { id: 'white', label: 'Cloud White', color: '#f5f3ee' },
  { id: 'cream', label: 'Oat Cream', color: '#efe3c8' },
  { id: 'mochi', label: 'Mochi Pink', color: '#f3d9d6' },
  { id: 'ash', label: 'Ash Grey', color: '#c9ccd2' },
  { id: 'sky', label: 'Baby Sky', color: '#cfe4ef' },
  { id: 'mint', label: 'Mint Soda', color: '#d5ead8' },
  { id: 'cocoa', label: 'Cocoa Brown', color: '#b98a6e' },
  { id: 'charcoal', label: 'Charcoal Goth', color: '#4a4a52' },
  { id: 'lavender', label: 'Lavender Haze', color: '#d9cfea' },
  { id: 'butter', label: 'Butter Gold', color: '#f3dfa6' },
];

export function furColor(id: string | undefined): string {
  return FUR_COLORS.find((f) => f.id === id)?.color ?? FUR_COLORS[0]!.color;
}

export interface OfficeTier {
  tier: number;
  name: string;
  icon: string;
  kind: 'room' | 'office' | 'house' | 'mansion';
  /** Cost to upgrade from the previous tier. */
  cost: number;
  /** Company revenue bonus for owning this property, e.g. 0.04 = +4%. */
  companyBonus: number;
  /** Extra employee slots for your company. */
  staffBonus: number;
  /** How many furniture pieces can be placed. */
  slots: number;
  desc: string;
}

export const OFFICE_TIERS: OfficeTier[] = [
  { tier: 0, name: 'Studio Nook', icon: '🏠', kind: 'room', cost: 0, companyBonus: 0, staffBonus: 0, slots: 2, desc: 'A little room with a desk lamp and a dream. Free for everyone, yours from minute one.' },
  { tier: 1, name: 'Clover Loft', icon: '🛋️', kind: 'office', cost: 12000, companyBonus: 0.02, staffBonus: 0, slots: 3, desc: 'Brick walls, big windows, room for a beanbag and a proper shelf.' },
  { tier: 2, name: 'Old Town Office', icon: '🏢', kind: 'office', cost: 45000, companyBonus: 0.04, staffBonus: 1, slots: 4, desc: 'A quiet street-level office above the bakery. Clients can find you.' },
  { tier: 3, name: 'High Street Studio', icon: '🏬', kind: 'office', cost: 120000, companyBonus: 0.06, staffBonus: 1, slots: 5, desc: 'A glass-fronted studio on the busiest corner of Clover City.' },
  { tier: 4, name: 'Clover Tower Floor', icon: '🏙️', kind: 'office', cost: 350000, companyBonus: 0.08, staffBonus: 2, slots: 6, desc: 'The top floor of Clover Tower. The whole city is visible from your desk.' },
  { tier: 5, name: 'Clover Suburb House', icon: '🏡', kind: 'house', cost: 700000, companyBonus: 0.10, staffBonus: 2, slots: 6, desc: 'A real house with a kitchen, a sofa and a garden window. Come home to it.' },
  { tier: 6, name: 'Aero Glass Villa', icon: '💠', kind: 'house', cost: 1500000, companyBonus: 0.12, staffBonus: 2, slots: 7, desc: 'Glossy Frutiger Aero glass, blue-green light everywhere and a view of the bay.' },
  { tier: 7, name: 'Clover Hills Mansion', icon: '🏰', kind: 'mansion', cost: 3500000, companyBonus: 0.15, staffBonus: 3, slots: 8, desc: 'The big house on the hill. Marble floors, warm lamps and room for everyone you love.' },
];

export function officeTier(tier: number): OfficeTier {
  return OFFICE_TIERS[Math.max(0, Math.min(OFFICE_TIERS.length - 1, tier))] ?? OFFICE_TIERS[0]!;
}

export const MAX_OFFICE_TIER = OFFICE_TIERS.length - 1;

export interface OfficeTheme {
  id: string;
  label: string;
  wall: string;
  wallShade: string;
  floor: string;
  floorShade: string;
  accent: string;
}

export const OFFICE_THEMES: OfficeTheme[] = [
  { id: 'mint_tile', label: 'Mint Tile (Y2K bath)', wall: '#e9e6dd', wallShade: '#d6d3c8', floor: '#8fb5a0', floorShade: '#79a08b', accent: '#b9dcc8' },
  { id: 'cream_paper', label: 'Cream & Paper', wall: '#f1ebdc', wallShade: '#e1d9c6', floor: '#c9a989', floorShade: '#b08f70', accent: '#e8d9b8' },
  { id: 'digicam_green', label: 'Digicam Green', wall: '#9fbfae', wallShade: '#89a998', floor: '#4e5f58', floorShade: '#3c4b45', accent: '#c7e0cf' },
  { id: 'butter_evening', label: 'Butter Evening', wall: '#f2dcae', wallShade: '#e0c68f', floor: '#9a7a5c', floorShade: '#816349', accent: '#f6e7c4' },
  { id: 'lavender_dusk', label: 'Lavender Dusk', wall: '#d5cbe6', wallShade: '#bfb2d5', floor: '#8b7fa5', floorShade: '#74688e', accent: '#e8e0f4' },
  { id: 'midnight_blue', label: 'Midnight Blue', wall: '#34495e', wallShade: '#2a3b4d', floor: '#5d6d7e', floorShade: '#4a5866', accent: '#8fa9c2' },
  { id: 'aero_gloss', label: 'Aero Gloss (Frutiger Aero)', wall: '#cfe8f2', wallShade: '#a9d3e3', floor: '#8ec9c0', floorShade: '#6fb0a8', accent: '#e8f7f4' },
  { id: 'y2k_chrome', label: 'Y2K Chrome', wall: '#d8dde4', wallShade: '#b3bec9', floor: '#8ea1b5', floorShade: '#6f8298', accent: '#c3e36f' },
  { id: 'goth_noir', label: 'Goth Noir', wall: '#2a2630', wallShade: '#1f1c25', floor: '#3f3a4a', floorShade: '#2f2b38', accent: '#9b7bb8' },
  { id: 'punk_concrete', label: 'Punk Concrete', wall: '#b9b8b2', wallShade: '#9c9b94', floor: '#6c6b68', floorShade: '#565553', accent: '#e0554f' },
  { id: 'sakura_soft', label: 'Sakura Soft', wall: '#f6e3e8', wallShade: '#e9c9d2', floor: '#d9b7a7', floorShade: '#c39d8d', accent: '#fbeff2' },
];

export function officeTheme(id: string | undefined): OfficeTheme {
  return OFFICE_THEMES.find((t) => t.id === id) ?? OFFICE_THEMES[0]!;
}

/** Furniture items are stored in the inventory like cosmetics, but placed in a room. */
export interface FurnitureDef {
  key: string;
  name: string;
  icon: string;
  price: number;
  desc: string;
  /** Where the renderer draws it. */
  spot:
    | 'desk'
    | 'shelf'
    | 'plant'
    | 'bed'
    | 'arcade'
    | 'tv'
    | 'cat_tree'
    | 'beanbag'
    | 'fridge'
    | 'tank'
    | 'lamp'
    | 'rug'
    | 'sofa'
    | 'kitchen'
    | 'plush'
    | 'pc'
    | 'jukebox'
    | 'vanity';
}

export const FURNITURE: FurnitureDef[] = [
  { key: 'furn_crt_desk', name: 'CRT Computer Desk', icon: '🖥️', price: 2400, desc: 'A beige desk with a chunky monitor and a green-screen terminal.', spot: 'desk' },
  { key: 'furn_vinyl_shelf', name: 'Vinyl Shelf', icon: '🗄️', price: 2000, desc: 'A low wooden shelf packed with records and a tiny speaker.', spot: 'shelf' },
  { key: 'furn_monstera', name: 'Monstera Plant', icon: '🪴', price: 900, desc: 'Big flat green leaves in a terracotta pot.', spot: 'plant' },
  { key: 'furn_futon', name: 'Futon & Blanket', icon: '🛏️', price: 1800, desc: 'A low bed with a warm patchwork blanket. For the 3am grind.', spot: 'bed' },
  { key: 'furn_arcade', name: 'Clover Fighter Arcade', icon: '🕹️', price: 5200, desc: 'A miniature arcade cabinet that hums with old CRT light.', spot: 'arcade' },
  { key: 'furn_crt_tv', name: 'CRT Television', icon: '📺', price: 2600, desc: 'A silver CRT on a wheeled stand, playing soft static.', spot: 'tv' },
  { key: 'furn_cat_tree', name: 'Cat Tree', icon: '🐈', price: 1600, desc: 'A carpet tower with three platforms and a dangling star toy.', spot: 'cat_tree' },
  { key: 'furn_beanbag', name: 'Beanbag Chair', icon: '🫧', price: 1100, desc: 'A soft squishy chair in faded lime corduroy.', spot: 'beanbag' },
  { key: 'furn_mini_fridge', name: 'Mini Fridge', icon: '🧊', price: 1500, desc: 'A tiny fridge with a magnet collection and cold drinks inside.', spot: 'fridge' },
  { key: 'furn_fish_tank', name: 'Fish Tank', icon: '🐠', price: 3000, desc: 'A glowing tank with two orange fish and a little clover castle.', spot: 'tank' },
  { key: 'furn_floor_lamp', name: 'Paper Floor Lamp', icon: '💡', price: 800, desc: 'A warm paper-shade lamp that makes every evening feel softer.', spot: 'lamp' },
  { key: 'furn_clover_rug', name: 'Clover Rug', icon: '🟩', price: 500, desc: 'A soft green rug with one big cream clover in the middle.', spot: 'rug' },
  { key: 'furn_cloud_sofa', name: 'Cloud Sofa', icon: '🛋️', price: 3400, desc: 'A puffy white three-seat sofa that looks like it could float.', spot: 'sofa' },
  { key: 'furn_kitchenette', name: 'Kitchenette', icon: '🍳', price: 4200, desc: 'A little mint-green kitchen counter with a kettle and a fruit bowl.', spot: 'kitchen' },
  { key: 'furn_plush_pile', name: 'Plushie Pile', icon: '🧸', price: 1900, desc: 'A heap of soft white cat plushies in every size.', spot: 'plush' },
  { key: 'furn_aero_pc', name: 'Aero RGB PC Setup', icon: '🎛️', price: 5600, desc: 'A glossy translucent tower, a curved monitor and soft cyan light.', spot: 'pc' },
  { key: 'furn_jukebox', name: 'Y2K Jukebox', icon: '📀', price: 3800, desc: 'A rounded jukebox that plays lo-fi and bubblegum pop in turns.', spot: 'jukebox' },
  { key: 'furn_vanity', name: 'Glow Vanity Mirror', icon: '🪞', price: 2500, desc: 'A round mirror with soft bulbs, for checking your outfit twice.', spot: 'vanity' },
];

export function findFurniture(key: string | undefined): FurnitureDef | undefined {
  return FURNITURE.find((f) => f.key === key);
}
