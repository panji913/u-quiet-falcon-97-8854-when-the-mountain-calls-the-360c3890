// shots.js — deterministic screenshot scenes (?shot=start|play|return|end),
// each a real state of the real game, staged so the four frames show the
// whole loop: the pass, a tactical choice, the changed return, the outcome.

import { setTile, GEAR } from './world.js';
import { ENEMIES } from './rules.js';

function give(state, kinds) {
  for (const kind of kinds) {
    state.gear.add(kind);
    const item = state.world.items.find((i) => i.kind === kind);
    if (item) item.taken = true;
  }
}

function place(state, region, dx = 0, dy = 0) {
  const c = state.world.centers[region - 1];
  state.player.x = c.x + dx; state.player.y = c.y + dy;
  setTile(state.world, state.player.x, state.player.y, '.');
  for (let r = 1; r <= region; r++) state.visited.add(r);
}

function foe(state, kind, dx, dy, hp) {
  const e = { kind, region: state.region, x: state.player.x + dx, y: state.player.y + dy,
              hp: hp ?? ENEMIES[kind].hp, snared: 0, fled: false };
  setTile(state.world, e.x, e.y, '.');
  state.enemies = state.enemies.filter((o) => Math.abs(o.x - e.x) + Math.abs(o.y - e.y) > 6);
  state.enemies.push(e);
  return e;
}

export function setupShot(state, shot, { completeQuest, say }) {
  if (shot === 'start') {
    say(`Seed ${state.seed}: ${state.world.quest.title}. Region 1/9, Shrine Meadow.`);
    say('Gear gates danger: crampons for ice, rope for cracks, lantern for the dark.');
  } else if (shot === 'play') {
    give(state, ['spear', 'crampons', 'rope']);
    place(state, 5, -2, 0); // Wind Col
    setTile(state.world, state.player.x, state.player.y, ','); // scree = high ground
    setTile(state.world, state.player.x + 1, state.player.y, 'o'); // cairn cover
    foe(state, 'wolf', 2, 0);
    state.hp = 11; state.turn = 47; state.stones = 4;
    say('Wolf dist 2. You: scree (,) + cairn (o) cover.');
    say('Spear = 5 dmg here. Or brace, snare, stone.');
  } else if (shot === 'return') {
    give(state, ['spear', 'crampons', 'rope', 'lantern', 'cloak',
                 state.world.quest.kind === 'curse' ? 'salt'
                 : state.world.quest.kind === 'beast' ? 'horn' : 'bell']);
    place(state, 6, -3, 0); // Dark Cleft, on the way back
    state.turn = 128; state.hp = 9; state.kills = 4;
    completeQuest('✦ Quest done at The Summit. Now the hard part: home.');
    foe(state, 'wraith', 3, 0);
    say('RETURN: avalanche seals Storm Ridge; ice cracks;');
    say('slab shortcut opens; wind reverses; wolves hunt.');
  } else if (shot === 'end') {
    give(state, ['spear', 'crampons', 'rope', 'lantern', 'cloak']);
    place(state, 1, 0, 0);
    state.player.x = state.world.shrine.x; state.player.y = state.world.shrine.y;
    state.questDone = true; state.turn = 171; state.kills = 6; state.hp = 7;
    for (let r = 1; r <= 9; r++) state.visited.add(r);
    state.outcome = 'won';
    state.outcomeText = 'You crossed the changed pass and laid the quest down at the shrine. ' +
      'Death would have ended the run on the mountain; instead the outcome is home, alive, ' +
      `carrying ${[...state.gear].map((g) => GEAR[g].name).join(', ')}.`;
    say('Outcome: RUN WON — quest done and home.');
  }
}
