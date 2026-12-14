// rules.js — the tactical heart: every ordinary encounter telegraphs an
// intent, and terrain + gear change which answer is the right one.

export const ENEMIES = {
  wolf:   { glyph: 'w', name: 'pass wolf',   hp: 5, dmg: 3, speed: 1,
            intent: 'lunges in a straight line next turn' },
  goat:   { glyph: 'g', name: 'ridge goat',  hp: 4, dmg: 2, speed: 1,
            intent: 'charges downhill; scree (,) stops it cold' },
  wraith: { glyph: 'W', name: 'cleft wraith', hp: 4, dmg: 3, speed: 1,
            intent: 'drifts through rock; lantern flare or salt repels it' },
  marmot: { glyph: 'm', name: 'thief marmot', hp: 3, dmg: 1, speed: 2,
            intent: 'steals a ration, then flees for the rocks' },
  beast:  { glyph: 'B', name: 'summit beast', hp: 12, dmg: 4, speed: 1,
            intent: 'guards the summit; horn + spear drive it out' },
};

export const TERRAIN = {
  '#': 'rock — impassable; wraiths drift through it',
  '.': 'snow path',
  ',': 'scree — high ground: +1 spear dmg, goats cannot charge across',
  '^': 'ice — slides you one extra tile and bites 1 HP without crampons',
  '~': 'crack — 3 HP fall without a rope',
  'T': 'pine — cover: enemies beside pines deal −1 dmg',
  'o': 'cairn — brace beside it to halve the next hit',
};

export const dist = (a, b) => Math.abs(a.x - b.x) + Math.abs(a.y - b.y);

/** Damage the player deals, after terrain and gear have had their say. */
export function playerDamage(state, target, ranged) {
  let dmg = ranged ? 2 : 3;
  const here = state.tile(state.player.x, state.player.y);
  if (!ranged && here === ',') dmg += 1;               // high ground
  if (!ranged && state.gear.has('spear')) dmg += 1;    // a real weapon
  if (target.kind === 'wraith' && state.gear.has('salt')) dmg += 2;
  if (target.kind === 'beast' && state.gear.has('horn')) dmg += 2;
  return dmg;
}

/** Damage an enemy deals, after cover, brace and cloak. */
export function enemyDamage(state, enemy) {
  let dmg = ENEMIES[enemy.kind].dmg;
  const nearCover = [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => {
    const t = state.tile(state.player.x + dx, state.player.y + dy);
    return t === 'T' || t === 'o';
  });
  if (nearCover) dmg -= 1;
  if (state.bracing) dmg = Math.floor(dmg / 2);
  if (state.gear.has('cloak') && state.region >= 8) dmg -= 1;
  return Math.max(0, dmg);
}

/** The four answers an ordinary encounter offers — each priced honestly. */
export function encounterChoices(state, enemy) {
  const d = dist(state.player, enemy);
  const spearReach = state.gear.has('spear') ? 2 : 1;
  return [
    { key: '1', label: `Strike with ${state.gear.has('spear') ? 'spear' : 'knife'}`,
      note: d <= spearReach ? `${playerDamage(state, enemy, false)} dmg now, you stay in its intent line`
                            : `out of reach (dist ${d}, reach ${spearReach}) — move first` },
    { key: '2', label: `Throw a stone (${state.stones} left)`,
      note: state.wind !== 0 ? `wind ${state.wind > 0 ? '→ east' : '← west'} bends it: 2 dmg, may miss`
                             : '2 dmg from safety, costs a stone' },
    { key: '3', label: 'Brace behind cover',
      note: 'halve its next hit, regain 2 stamina' + (state.gear.has('cloak') ? ', cloak heals 1' : '') },
    { key: '4', label: state.gear.has('lantern') ? 'Lantern flare / gear trick'
               : state.gear.has('rope') ? 'Rope snare / gear trick' : 'Gear trick (find gear first)',
      note: enemy.kind === 'wraith' ? 'blinds wraiths: it flees 3 tiles'
          : enemy.kind === 'beast' ? 'horn blast: beast recoils, +2 next strike'
          : 'snare/blast: enemy loses its next turn' },
  ];
}
