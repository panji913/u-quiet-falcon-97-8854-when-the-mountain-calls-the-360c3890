// world.js — builds the seeded pass: nine named regions in a 3x3 climb,
// one quest, one true clue, and gear placed where the clue says it lies.

import { makeRng } from './random.js';

export const W = 66;
export const H = 24;
export const RW = W / 3;
export const RH = H / 3;

export const REGION_NAMES = [
  'Shrine Meadow', 'Pine Steps', 'Scree Fields',
  'Ice Shelf', 'Wind Col', 'Dark Cleft',
  'Chasm Teeth', 'Storm Ridge', 'The Summit',
];

export const GEAR = {
  spear:    { glyph: '/', name: 'long spear',    use: 'strike from 2 tiles; +1 dmg from high ground' },
  crampons: { glyph: 'x', name: 'crampons',      use: 'ice (^) no longer slides or bites you' },
  rope:     { glyph: '&', name: 'climbing rope', use: 'cross cracks (~) safely; snare a beast' },
  lantern:  { glyph: '!', name: 'storm lantern', use: 'see in the Dark Cleft; flare blinds wraiths' },
  cloak:    { glyph: 'C', name: 'wolf cloak',    use: 'storm wind cannot shove you; brace heals' },
  horn:     { glyph: 'Y', name: 'goat horn',     use: 'drive beasts back; the summit beast fears it' },
  salt:     { glyph: 's', name: 'grave salt',    use: 'breaks a curse; wraiths recoil from it' },
  bell:     { glyph: 'b', name: 'relic bell',    use: 'its ring steadies you: +stamina each region' },
};

const QUESTS = [
  { kind: 'relic', title: 'Recover the Relic',
    goal: 'Take the Sun Relic (*) from The Summit, then return to the shrine (S).',
    done: 'Relic in hand. The pass knows — get back to the shrine (S).' },
  { kind: 'curse', title: 'Break the Curse',
    goal: 'Reach the cursed altar (&) on The Summit with grave salt, break it, return to S.',
    done: 'Curse broken. The wind turns — get back to the shrine (S).' },
  { kind: 'beast', title: 'Drive Out the Beast',
    goal: 'Drive the summit beast (B) from The Summit with horn and spear, return to S.',
    done: 'Beast driven off. The pass answers — get back to the shrine (S).' },
];

export const regionAt = (x, y) =>
  Math.min(2, Math.floor(y / RH)) * 3 + Math.min(2, Math.floor(x / RW)) + 1;

const idx = (x, y) => y * W + x;
export const inBounds = (x, y) => x >= 0 && y >= 0 && x < W && y < H;

function carve(tiles, x, y, glyph = '.') {
  if (inBounds(x, y)) tiles[idx(x, y)] = glyph;
}

function corridor(tiles, rng, ax, ay, bx, by) {
  let x = ax, y = ay;
  while (x !== bx) { carve(tiles, x, y); carve(tiles, x, y + 1); x += Math.sign(bx - x); }
  while (y !== by) { carve(tiles, x, y); carve(tiles, x + 1, y); y += Math.sign(by - y); }
  carve(tiles, bx, by);
  // a few honest bends so the route is a pass, not a ruler line
  for (let i = 0; i < 5; i++) {
    const cx = rng.int(Math.min(ax, bx), Math.max(ax, bx));
    const cy = rng.int(Math.min(ay, by), Math.max(ay, by));
    if (tiles[idx(cx, cy)] === '.') carve(tiles, cx + rng.int(-1, 1), cy + rng.int(-1, 1), ',');
  }
}

export function generateWorld(seed) {
  const rng = makeRng(`mountain:${seed}`);
  const tiles = new Array(W * H).fill('.');
  const centers = [];
  for (let r = 0; r < 9; r++) {
    const ox = (r % 3) * RW, oy = Math.floor(r / 3) * RH;
    centers.push({ x: ox + Math.floor(RW / 2), y: oy + Math.floor(RH / 2) });
  }
  // One open pass, not nine boxes: rock rims the outside, broken rock
  // seams hint at region borders, and sparse crags break up each bowl.
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const rim = x === 0 || y === 0 || x === W - 1 || y === H - 1;
    const seam = x % RW === 0 || y % RH === 0;
    if (rim) tiles[idx(x, y)] = '#';
    else if (seam && rng.chance(0.42)) tiles[idx(x, y)] = '#';
    else if (rng.chance(0.055)) tiles[idx(x, y)] = '#';
  }
  // connect the nine bowls: across each row, then down each column
  for (let row = 0; row < 3; row++) {
    corridor(tiles, rng, centers[row * 3].x, centers[row * 3].y, centers[row * 3 + 1].x, centers[row * 3 + 1].y);
    corridor(tiles, rng, centers[row * 3 + 1].x, centers[row * 3 + 1].y, centers[row * 3 + 2].x, centers[row * 3 + 2].y);
  }
  for (let col = 0; col < 3; col++) {
    corridor(tiles, rng, centers[col].x, centers[col].y, centers[col + 3].x, centers[col + 3].y);
    corridor(tiles, rng, centers[col + 3].x, centers[col + 3].y, centers[col + 6].x, centers[col + 6].y);
  }
  // biome dressing per region — terrain is information, not wallpaper
  const dress = [
    ['T', 0.05], ['T', 0.10], [',', 0.16],
    ['^', 0.30], [',', 0.12], ['#', 0.10],
    ['~', 0.14], ['^', 0.16], ['^', 0.10],
  ];
  for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) {
    if (tiles[idx(x, y)] !== '.') continue;
    const [glyph, p] = dress[regionAt(x, y) - 1];
    if (rng.chance(p)) tiles[idx(x, y)] = glyph;
    else if (rng.chance(0.018)) tiles[idx(x, y)] = 'o'; // cairn: cover to brace behind
    else if (rng.chance(0.03)) tiles[idx(x, y)] = ',';  // scree: loud, high ground
  }
  // Seal any pocket the rock cut off, so every open tile is reachable
  // from region 1 and nothing the clue promises sits behind a wall.
  {
    const seen = new Set([idx(centers[0].x, centers[0].y)]);
    const queue = [centers[0]];
    while (queue.length) {
      const { x, y } = queue.pop();
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nx = x + dx, ny = y + dy;
        if (!inBounds(nx, ny) || seen.has(idx(nx, ny)) || tiles[idx(nx, ny)] === '#') continue;
        seen.add(idx(nx, ny)); queue.push({ x: nx, y: ny });
      }
    }
    for (let i = 0; i < tiles.length; i++) if (!seen.has(i)) tiles[i] = '#';
  }
  const openNear = (region, spread = 6) => {
    const c = centers[region - 1];
    for (let tries = 0; tries < 200; tries++) {
      const x = c.x + rng.int(-spread, spread), y = c.y + rng.int(-2, 2);
      if (inBounds(x, y) && tiles[idx(x, y)] === '.' && regionAt(x, y) === region) return { x, y };
    }
    return { ...c };
  };
  const quest = { ...QUESTS[Number(seed) % 3 < 0 ? 0 : Math.abs(Math.trunc(Number(seed) || 0)) % 3] };
  const shrine = { x: centers[0].x - 6, y: centers[0].y };
  const start = { x: shrine.x + 2, y: shrine.y };
  carve(tiles, shrine.x, shrine.y); carve(tiles, start.x, start.y);
  const summit = openNear(9, 5);
  // gear gates the danger ahead of it: each piece sits one region early
  const questGear = quest.kind === 'curse' ? 'salt' : quest.kind === 'beast' ? 'horn' : 'bell';
  const placements = [
    ['spear', 2], ['crampons', 3], ['rope', 5], ['lantern', 5],
    ['cloak', 6], [questGear, 5],
  ];
  const items = placements.map(([kind, region]) => ({ kind, region, ...openNear(region) }));
  const clueGear = items.find((i) => i.kind === questGear);
  const clue = `True clue: ${GEAR[questGear].name} lies in region ${clueGear.region} ` +
    `(${REGION_NAMES[clueGear.region - 1]}) — The Summit needs it.`;
  const kinds = ['wolf', 'goat', 'wraith', 'marmot', 'wolf', 'goat', 'wraith', 'wolf'];
  const enemies = kinds.map((kind, i) => {
    const region = 2 + (i % 7);
    return { kind, region, ...openNear(region) };
  });
  return { seed, tiles, centers, quest, shrine, start, summit, items, enemies, clue, rngState: rng };
}

export const tileAt = (world, x, y) => (inBounds(x, y) ? world.tiles[idx(x, y)] : '#');
export function setTile(world, x, y, glyph) { if (inBounds(x, y)) world.tiles[idx(x, y)] = glyph; }
