// render.js — draws the pass as coloured ASCII and keeps the quest, the
// clue, the gear and the current tactical choice readable at a glance.

import { W, H, RW, RH, REGION_NAMES, GEAR, regionAt, tileAt } from './world.js';
import { ENEMIES, encounterChoices, dist } from './rules.js';

const esc = (s) => String(s).replace(/[&<>"]/g, (c) =>
  ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const span = (cls, ch) => `<span class="${cls}">${esc(ch)}</span>`;

function tileSpan(state, x, y) {
  const t = tileAt(state.world, x, y);
  // region numbers sit in each region's top-left rock, like a carved marker
  if (x % RW === 1 && y % RH === 0) return span('regionnum', String(regionAt(x, y)));
  if (state.changedTiles.has(`${x},${y}`)) return span('changed', t);
  const cls = { '#': 'wall', '^': 'ice', ',': 'scree', '.': 'path', 'T': 'tree',
                '~': 'hazard', 'o': 'scree' }[t] || 'path';
  return span(cls, t);
}

export function render(state) {
  const { world, player } = state;
  const enemyAt = new Map(state.enemies.filter((e) => e.hp > 0).map((e) => [`${e.x},${e.y}`, e]));
  const itemAt = new Map(world.items.filter((i) => !i.taken).map((i) => [`${i.x},${i.y}`, i]));
  const rows = [];
  for (let y = 0; y < H; y++) {
    let row = '';
    for (let x = 0; x < W; x++) {
      if (x === player.x && y === player.y) row += span('player', '@');
      else if (enemyAt.has(`${x},${y}`)) row += span('enemy', ENEMIES[enemyAt.get(`${x},${y}`).kind].glyph);
      else if (itemAt.has(`${x},${y}`)) row += span('gear', GEAR[itemAt.get(`${x},${y}`).kind].glyph);
      else if (x === world.shrine.x && y === world.shrine.y) row += span('shrine', 'S');
      else if (!state.questDone && x === world.summit.x && y === world.summit.y) {
        row += span('quest', world.quest.kind === 'relic' ? '*' : world.quest.kind === 'curse' ? '&' : 'B');
      } else row += tileSpan(state, x, y);
    }
    rows.push(row);
  }
  document.getElementById('map').innerHTML = rows.join('\n');
  document.getElementById('seedline').innerHTML =
    `seed <b>${esc(state.seed)}</b> · turn <b>${state.turn}</b> · ` +
    `region <b>${state.region}/9 ${REGION_NAMES[state.region - 1]}</b> · ` +
    `wind <b>${state.wind > 0 ? '→ east' : state.wind < 0 ? '← west' : 'calm'}</b>`;

  const phase = state.questDone ? world.quest.done : world.quest.goal;
  document.getElementById('quest').innerHTML =
    `<h2>QUEST — ${esc(world.quest.title.toUpperCase())}${state.questDone ? ' · RETURN' : ''}</h2>` +
    `<p>${esc(phase)}</p><p class="ok">${esc(world.clue)}</p>`;

  const hpPips = '♥'.repeat(Math.max(0, state.hp)) + '·'.repeat(Math.max(0, state.maxHp - state.hp));
  const gearList = [...state.gear].map((g) => `${GEAR[g].glyph} ${GEAR[g].name}`).join(' · ') || 'none yet — gear gates the danger ahead';
  document.getElementById('status').innerHTML =
    `<h2>ADVENTURER @</h2>` +
    `<p>HP <span class="hpbar">${hpPips}</span> ${state.hp}/${state.maxHp} · stamina ${state.stamina}/6 · ` +
    `rations ${state.rations} (<kbd>F</kbd> eat +4) · stones ${state.stones}</p>` +
    `<p>Gear: <span class="ok">${esc(gearList)}</span></p>` +
    `<p>Kills ${state.kills} · regions visited ${state.visited.size}/9${state.bracing ? ' · <span class="warn">BRACING</span>' : ''}</p>`;

  const near = state.enemies.filter((e) => e.hp > 0 && dist(e, player) <= 5)
    .sort((a, b) => dist(a, player) - dist(b, player))[0];
  const choicesEl = document.getElementById('choices');
  if (near) {
    const def = ENEMIES[near.kind];
    choicesEl.innerHTML =
      `<h2>ENCOUNTER — ${esc(def.name.toUpperCase())} ${def.glyph} · HP ${near.hp} · DIST ${dist(near, player)}</h2>` +
      `<p class="warn">Intent: ${esc(def.intent)}.</p>` +
      encounterChoices(state, near).map((c) =>
        `<p><kbd>${c.key}</kbd> <b>${esc(c.label)}</b> — ${esc(c.note)}</p>`).join('') +
      `<p>…or move: terrain is a fifth answer.</p>`;
  } else {
    choicesEl.innerHTML =
      `<h2>READ THE PASS</h2>` +
      `<p><span class="ice">^</span> ice slides/bites without crampons · <span class="hazard">~</span> crack needs rope · ` +
      `<span class="scree">,</span> scree = high ground · <span class="tree">T</span> pine / <span class="scree">o</span> cairn = cover</p>` +
      `<p>Numbers 1–9 mark the nine regions. S = shrine (start &amp; return). ` +
      `Gear glyphs glow green; the quest mark glows violet on The Summit.</p>` +
      `<p>Every enemy telegraphs its intent — answer with spear, stone, brace, gear, or ground.</p>`;
  }
  document.getElementById('log').innerHTML =
    `<h2>THE MOUNTAIN SAYS</h2>` + state.log.slice(-3).map((l) => `<p>${esc(l)}</p>`).join('');
}

export function renderEnd(state) {
  const won = state.outcome === 'won';
  document.getElementById('overlay').style.display = 'grid';
  document.getElementById('overlay').innerHTML =
    `<div class="card"><pre>      /\\        /\\
     /  \\  /\\  /  \\
    / /\\ \\/  \\/ /\\ \\
   /_/  \\_\\  /_/  \\_\\</pre>` +
    `<h2>${won ? 'THE MOUNTAIN LETS YOU GO' : 'THE MOUNTAIN KEEPS YOU'}</h2>` +
    `<p>${esc(state.outcomeText)}</p>` +
    `<p>Seed ${esc(state.seed)} · quest: ${esc(state.world.quest.title)} · ` +
    `${state.turn} turns · ${state.kills} kills · regions ${state.visited.size}/9 · ` +
    `gear carried: ${[...state.gear].map((g) => GEAR[g].name).join(', ') || 'none'}</p>` +
    `<p>Outcome: <b>${won ? 'RUN WON — quest done and home' : 'RUN ENDED — death on the pass'}</b></p>` +
    `<p>Press <kbd>R</kbd> for a new seed, a new quest, a new pass.</p></div>`;
}
