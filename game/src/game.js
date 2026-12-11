// One run from start to end: build the whole pass from the seed, take the adventurer's actions
// one turn at a time (the rules, then pickups and bumps, then the foes), move between regions
// through their ways out and their gates, and end the run in death or at the Larchford hearth.

import { GEAR, MONSTERS, PLAYER_HP, REST_HEAL } from './config.js';
import { planPass } from './pass.js';
import { buildRegion, idx, insideOf } from './regionGen.js';
import { foeAt, populate } from './foes.js';
import { foesTurn, gearName, playerAct, say } from './rules.js';
import { bumpThing, finishDeed } from './quest.js';
import { updateSight } from './fov.js';

/** A new run on `seed`, standing in Larchford by the hearth. */
export function newGame(seed) {
  const plan = planPass(seed);
  const regions = plan.biomes.map((_, r) => buildRegion(plan, r));
  regions.forEach((region, r) => populate(region, r, plan));
  const start = regions[0];
  const game = {
    seed,
    plan,
    regions,
    region: start,
    player: { x: 28, y: 11, hp: PLAYER_HP, maxHp: PLAYER_HP, gear: {}, herbs: 1, braced: false, winded: 0 },
    turn: 0,
    log: [],
    events: [],
    tally: { taken: 0, kills: [], how: [] },
    quest: { kind: plan.quest, clue: false, rumours: [], done: false, wrong: 0, doneTurn: null },
    called: false,
    changeNotes: [],
    dead: null,
    won: false,
    over: false,
    visible: null,
    gearFound: [],
  };
  start.visited = true;
  say(game, 'Larchford, at the foot of the pass. Elder Ysolde waits by the hearth (⌂).', 'call');
  updateSight(game);
  return game;
}

/** Pick up whatever lies on the adventurer's cell. */
function pickUp(game) {
  const p = game.player;
  const items = game.region.items;
  for (let i = items.length - 1; i >= 0; i -= 1) {
    const item = items[i];
    if (item.xy[0] !== p.x || item.xy[1] !== p.y) continue;
    items.splice(i, 1);
    if (item.kind === 'herb') {
      p.herbs += 1;
      say(game, 'You gather snowbloom herbs (+1 herbs).', 'good');
    } else {
      p.gear[item.kind] = true;
      game.gearFound.push(item.kind);
      say(game, `You take the ${gearName(item.kind)}: ${GEAR[item.kind].uses}.`, 'good');
    }
  }
}

/** Go through a way out, if its link is open and its gate lets the adventurer pass. */
export function travelTo(game, exit) {
  const p = game.player;
  if (!exit.link.open) {
    say(game, exit.link.buried ? 'Avalanche rubble fills the way.' : 'The ledge is snowbound and sheer. It will not open for you.', 'warn');
    return;
  }
  const to = game.regions[exit.to];
  if (to.dark && !p.gear.lantern) {
    say(game, 'The cave mouth is pitch black and the floor drops away. You need a lantern.', 'warn');
    return;
  }
  const from = game.region.id;
  game.region = to;
  const back = to.exits.find((e) => e.link === exit.link);
  let [x, y] = insideOf(back.side, back.at);
  const blocker = foeAt(to, x, y);
  if (blocker) {
    blocker.x = x + (back.side === 'E' ? -1 : back.side === 'W' ? 1 : 0);
    blocker.y = y + (back.side === 'S' ? -1 : back.side === 'N' ? 1 : 0);
  }
  p.x = x;
  p.y = y;
  for (const foe of to.foes) foe.intent = null;
  say(game, `Region ${to.id + 1} · ${to.name}.`, 'call');
  if (!to.visited) {
    to.visited = true;
    if (p.hp < p.maxHp) {
      p.hp = Math.min(p.maxHp, p.hp + REST_HEAL);
      say(game, `You catch your breath at the region's edge (+${REST_HEAL} health).`, 'good');
    }
  }
  if (game.called && to.notes.length > 0 && !to.noted) {
    to.noted = true;
    for (const n of to.notes) say(game, `Changed: ${n}`, 'call');
  }
  void from;
}

/** The adventurer's action, and the turn that follows from it. */
export function act(game, action) {
  if (game.over) return;
  const res = playerAct(game, action);
  let spent = res.spent;
  if (res.travel) {
    travelTo(game, res.travel);
    updateSight(game);
    return;
  }
  if (res.bump) spent = bumpThing(game, res.bump) || spent;
  if (game.won) {
    endRun(game);
    return;
  }
  if (res.moved) pickUp(game);
  if (spent) {
    foesTurn(game);
    game.turn += 1;
    for (const e of game.events.splice(0)) if (e === 'beastGone') finishDeed(game);
  }
  if (game.dead) endRun(game);
  updateSight(game);
}

/** The run is over: death, or home with the deed done. */
export function endRun(game) {
  game.over = true;
  const region = `region ${game.region.id + 1}, ${game.region.name}`;
  if (game.won) {
    say(game, 'You lay your hand on the Larchford hearth. The mountain is quiet. You are home.', 'good');
    game.outcome = { won: true, headline: 'HOME AGAINST THE MOUNTAIN', detail: `The deed is done and told, on turn ${game.turn}.` };
  } else {
    say(game, `You die: ${game.dead}.`, 'bad');
    game.outcome = { won: false, headline: 'THE MOUNTAIN KEEPS YOU', detail: `${capital(game.dead)} in ${region}, on turn ${game.turn}.` };
  }
}

const capital = (s) => s.charAt(0).toUpperCase() + s.slice(1);

/** Name of the foe kind, for panels. */
export const foeName = (kind) => MONSTERS[kind].name;

/** Is the cell (x, y) in sight right now? */
export const inSight = (game, x, y) => game.visible[idx(x, y)] === 1;
