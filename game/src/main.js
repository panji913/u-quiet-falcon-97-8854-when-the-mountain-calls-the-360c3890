// main.js — one adventurer, nine regions, keyboard turns. Gear gates the
// danger, the clue tells the truth, and the way back is not the way up.

import { generateWorld, regionAt, tileAt, setTile, REGION_NAMES, GEAR } from './world.js';
import { ENEMIES, playerDamage, enemyDamage, dist } from './rules.js';
import { makeRng } from './random.js';
import { render, renderEnd } from './render.js';
import { bindKeys } from './input.js';
import { setupShot } from './shots.js';

const params = new URLSearchParams(location.search);
let seed = params.get('seed') || String(Math.floor(Math.random() * 90000) + 1000);
let state;

function newState(seedValue) {
  const world = generateWorld(seedValue);
  const s = {
    seed: seedValue, world, player: { ...world.start },
    hp: 14, maxHp: 14, stamina: 6, rations: 2, stones: 5,
    gear: new Set(), turn: 0, kills: 0, bracing: false,
    questDone: false, outcome: null, outcomeText: '',
    visited: new Set([1]), changedTiles: new Set(),
    enemies: world.enemies.map((e) => ({ ...e, hp: ENEMIES[e.kind].hp, snared: 0, fled: false })),
    log: ['The mountain calls. Nine regions up, one quest, one way home.',
          'Follow the true clue — gear first, summit second.'],
    rng: makeRng(`play:${seedValue}`),
    tile: (x, y) => tileAt(world, x, y),
    get region() { return regionAt(this.player.x, this.player.y); },
    get wind() { return this.region >= 5 ? (this.questDone ? -1 : 1) : 0; },
  };
  if (world.quest.kind === 'beast') {
    s.enemies.push({ kind: 'beast', region: 9, x: world.summit.x, y: world.summit.y,
                     hp: ENEMIES.beast.hp, snared: 0, fled: false });
  }
  return s;
}

const say = (msg) => { state.log.push(msg); };
const passable = (x, y) => tileAt(state.world, x, y) !== '#';
const enemyAt = (x, y) => state.enemies.find((e) => e.hp > 0 && e.x === x && e.y === y);
const nearest = (maxDist) => state.enemies
  .filter((e) => e.hp > 0 && dist(e, state.player) <= maxDist)
  .sort((a, b) => dist(a, state.player) - dist(b, state.player))[0];

function hurt(amount, why) {
  if (amount <= 0) return;
  state.hp -= amount;
  say(`${why} (−${amount} HP)`);
  if (state.hp <= 0) {
    state.hp = 0; state.outcome = 'dead';
    state.outcomeText = `You died in region ${state.region} (${REGION_NAMES[state.region - 1]}), ` +
      `${state.questDone ? 'on the changed way back, quest in hand' : 'with the quest unfinished'}. ` +
      'Death ends the run — the pass keeps its secret this seed.';
  }
}

function completeQuest(how) {
  state.questDone = true;
  say(how);
  // THE PASS CHANGES: avalanche, cracks, reversed wind, fresh wolves.
  const c = state.world.centers[7];
  for (let x = c.x - 5; x <= c.x + 5; x++) {
    if (tileAt(state.world, x, c.y - 2) !== '#') {
      setTile(state.world, x, c.y - 2, '#'); state.changedTiles.add(`${x},${c.y - 2}`);
    }
  }
  for (let y = 0; y < 24; y++) for (let x = 0; x < 66; x++) {
    if (regionAt(x, y) === 4 && tileAt(state.world, x, y) === '^' && state.rng.chance(0.25)) {
      setTile(state.world, x, y, '~'); state.changedTiles.add(`${x},${y}`);
    }
    if (regionAt(x, y) === 7 && tileAt(state.world, x, y) === '~' && state.rng.chance(0.4)) {
      setTile(state.world, x, y, '.'); state.changedTiles.add(`${x},${y}`); // fallen slab = new shortcut
    }
  }
  for (const region of [5, 3]) {
    const cc = state.world.centers[region - 1];
    state.enemies.push({ kind: 'wolf', region, x: cc.x + 3, y: cc.y, hp: ENEMIES.wolf.hp, snared: 0, fled: false });
  }
  say('⚠ THE PASS CHANGES: avalanche seals Storm Ridge, ice cracks open, a slab bridges the Chasm, wind reverses, wolves hunt the way back.');
}

function checkTile() {
  const { x, y } = state.player;
  const item = state.world.items.find((i) => !i.taken && i.x === x && i.y === y);
  if (item) {
    item.taken = true; state.gear.add(item.kind);
    say(`Picked up ${GEAR[item.kind].glyph} ${GEAR[item.kind].name} — ${GEAR[item.kind].use}.`);
  }
  const t = tileAt(state.world, x, y);
  if (t === '~' && !state.gear.has('rope')) hurt(3, 'You fall into a crack with no rope');
  if (t === '^' && !state.gear.has('crampons')) hurt(1, 'Ice bites through your boots');
  if (state.region === 6 && !state.gear.has('lantern')) say('Dark Cleft: no lantern — things here hit harder.');
  const s = state.world.summit;
  if (!state.questDone && x === s.x && y === s.y) {
    if (state.world.quest.kind === 'relic') completeQuest('✦ You take the Sun Relic. It is warm, and far too loud.');
    else if (state.world.quest.kind === 'curse') {
      if (state.gear.has('salt')) completeQuest('✦ Grave salt on the altar — the curse breaks like thin ice.');
      else say('The cursed altar repels you. The clue named the gear: grave salt.');
    }
  }
  if (state.questDone && x === state.world.shrine.x && y === state.world.shrine.y) {
    state.outcome = 'won';
    state.outcomeText = 'You cross the changed pass and lay the quest down at the shrine. ' +
      'The mountain called; you answered, and you came back down alive.';
  }
}

function strike(enemy, ranged) {
  const dmg = playerDamage(state, enemy, ranged);
  enemy.hp -= dmg;
  say(`${ranged ? 'Stone' : 'Strike'} hits ${ENEMIES[enemy.kind].name} for ${dmg}.`);
  if (enemy.hp <= 0) {
    state.kills++;
    say(`${ENEMIES[enemy.kind].name} is down. The pass is quieter.`);
    if (enemy.kind === 'beast' && !state.questDone) completeQuest('✦ The summit beast breaks and flees the pass.');
  }
}

function enemyTurn() {
  for (const e of state.enemies) {
    if (e.hp <= 0 || state.outcome) continue;
    if (e.snared > 0) { e.snared--; say(`${ENEMIES[e.kind].name} struggles in the snare.`); continue; }
    const d = dist(e, state.player);
    if (d > 7) continue;
    if (e.kind === 'marmot' && d === 1 && !e.fled && state.rations > 0) {
      state.rations--; e.fled = true; say('Thief marmot snatches a ration and bolts!');
    }
    if (d === 1 && !e.fled) {
      let dmg = enemyDamage(state, e);
      if (state.region === 6 && !state.gear.has('lantern')) dmg += 1;
      hurt(dmg, `${ENEMIES[e.kind].name} hits you`);
      continue;
    }
    const steps = e.kind === 'marmot' && e.fled ? 2 : 1;
    for (let i = 0; i < steps; i++) {
      const dx = Math.sign(state.player.x - e.x) * (e.fled ? -1 : 1);
      const dy = Math.sign(state.player.y - e.y) * (e.fled ? -1 : 1);
      const options = Math.abs(state.player.x - e.x) > Math.abs(state.player.y - e.y)
        ? [[dx, 0], [0, dy]] : [[0, dy], [dx, 0]];
      for (const [mx, my] of options) {
        const nx = e.x + mx, ny = e.y + my;
        const t = tileAt(state.world, nx, ny);
        if (e.kind !== 'wraith' && t === '#') continue;
        if (e.kind === 'goat' && t === ',') continue; // scree stops the charge
        if (enemyAt(nx, ny) || (nx === state.player.x && ny === state.player.y)) continue;
        e.x = nx; e.y = ny; break;
      }
    }
  }
}

function endTurn() {
  state.turn++;
  if (state.stamina < 6) state.stamina++;
  enemyTurn();
  state.bracing = false;
  draw();
}

function move(dx, dy) {
  const nx = state.player.x + dx, ny = state.player.y + dy;
  const foe = enemyAt(nx, ny);
  if (foe) { strike(foe, false); return endTurn(); }
  if (!passable(nx, ny)) { say('Rock. The pass does not go that way.'); draw(); return; }
  const before = state.region;
  state.player.x = nx; state.player.y = ny;
  // ice slide: momentum is a decision you made one tile ago
  if (tileAt(state.world, nx, ny) === '^' && !state.gear.has('crampons') &&
      passable(nx + dx, ny + dy) && !enemyAt(nx + dx, ny + dy)) {
    state.player.x += dx; state.player.y += dy;
    say('Ice! You slide one tile further than you meant to.');
  }
  if (state.region >= 8 && !state.gear.has('cloak') && state.rng.chance(0.35) &&
      passable(state.player.x + state.wind, state.player.y)) {
    state.player.x += state.wind;
    say('Storm wind shoves you sideways — a cloak would stop this.');
  }
  if (state.region !== before) {
    const fresh = !state.visited.has(state.region);
    state.visited.add(state.region);
    say(`Region ${state.region}/9 — ${REGION_NAMES[state.region - 1]}${fresh ? ' (new)' : ''}.`);
    if (fresh && state.gear.has('bell')) state.stamina = Math.min(6, state.stamina + 2);
  }
  checkTile();
  endTurn();
}

function choice(n) {
  const foe = nearest(6);
  if (n === 3) {
    state.bracing = true; state.stamina = Math.min(6, state.stamina + 2);
    if (state.gear.has('cloak')) state.hp = Math.min(state.maxHp, state.hp + 1);
    say('You brace behind cover. Let it come.');
    return endTurn();
  }
  if (!foe) { say('No enemy near enough for that.'); draw(); return; }
  if (n === 1) {
    const reach = state.gear.has('spear') ? 2 : 1;
    if (dist(foe, state.player) <= reach) strike(foe, false);
    else say(`Out of reach — ${state.gear.has('spear') ? 'spear reaches 2' : 'knife reaches 1; find the spear'}.`);
  } else if (n === 2) {
    if (state.stones <= 0) say('No stones left. The mountain provides, but not here.');
    else {
      state.stones--;
      if (state.wind !== 0 && state.rng.chance(0.3)) say('Wind bends the stone wide!');
      else strike(foe, true);
    }
  } else if (n === 4) {
    if (foe.kind === 'wraith' && state.gear.has('lantern')) {
      foe.x += Math.sign(foe.x - state.player.x) * 3; foe.snared = 1;
      say('Lantern flare! The wraith recoils into the rock.');
    } else if (foe.kind === 'beast' && state.gear.has('horn')) {
      foe.hp -= 3; foe.snared = 1;
      say('Horn blast! The beast recoils (−3, loses a turn).');
      if (foe.hp <= 0 && !state.questDone) { state.kills++; completeQuest('✦ Horn and spear drive the beast from the summit.'); }
    } else if (state.gear.has('rope')) {
      foe.snared = 2; say(`Rope snare! ${ENEMIES[foe.kind].name} loses two turns — strike or slip past.`);
    } else say('No gear trick yet — the clue says where the gear lies.');
  }
  endTurn();
}

function draw() {
  render(state);
  if (state.outcome) renderEnd(state);
}

function start(seedValue, shot) {
  seed = seedValue;
  state = newState(seed);
  document.getElementById('overlay').style.display = 'none';
  if (shot) setupShot(state, shot, { completeQuest, say });
  draw();
}

bindKeys((action) => {
  if (action.type === 'restart') return start(String(Math.floor(Math.random() * 90000) + 1000));
  if (state.outcome) return;
  if (action.type === 'move') move(action.dx, action.dy);
  else if (action.type === 'choice') choice(action.n);
  else if (action.type === 'wait') { say('You wait. The mountain does not.'); endTurn(); }
  else if (action.type === 'eat') {
    if (state.rations > 0 && state.hp < state.maxHp) {
      state.rations--; state.hp = Math.min(state.maxHp, state.hp + 4);
      say('You eat a ration (+4 HP).');
    } else say(state.rations > 0 ? 'Full already — save the ration.' : 'No rations. Marmots permitting.');
    endTurn();
  }
});

start(seed, params.get('shot'));
