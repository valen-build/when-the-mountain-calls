// The screenshot scenes behind ?shot=fight|goal|return|end. Each builds the seed's real pass,
// puts the adventurer somewhere in it with the gear a run would have by then, and plays real turns
// with the real rules until the scene is reached, so every frame is the game's own state.

import { MAP_H, MAP_W, TERRAIN } from './config.js';
import { act, newGame, travelTo } from './game.js';
import { makeFoe } from './foes.js';
import { idx } from './regionGen.js';
import { bumpThing, finishDeed } from './quest.js';
import { updateSight } from './fov.js';
import { say } from './rules.js';

const ground = (region, x, y) => x > 0 && y > 0 && x < MAP_W - 1 && y < MAP_H - 1 && TERRAIN[region.tiles[idx(x, y)]].walk === true && !TERRAIN[region.tiles[idx(x, y)]].exit;
const isChasm = (region, x, y) => x > 0 && y > 0 && x < MAP_W - 1 && y < MAP_H - 1 && region.tiles[idx(x, y)] === 'chasm';

/** Walk the trail from the village to region `r`, carrying the gear its gates need and `gear`. */
function journey(game, r, gear) {
  const need = { slope: 'crampons', chasm: 'rope', dark: 'lantern' };
  const carried = new Set(gear);
  for (const link of game.plan.links) if (link.kind === 'trail' && link.b <= r && link.gate) carried.add(need[link.gate]);
  for (const g of carried) {
    game.player.gear[g] = true;
    game.gearFound.push(g);
  }
  game.region.seen.fill(1);
  for (let k = 1; k <= r; k += 1) {
    const exit = game.region.exits.find((e) => e.to === k);
    travelTo(game, exit);
    game.region.seen.fill(1);
  }
  game.turn = 40 + r * 37;
}

/** The first cell in `region` where `fits` holds, scanning from the centre outwards. */
function findCell(region, fits) {
  for (let d = 0; d < MAP_W; d += 1) {
    for (let y = 2; y < MAP_H - 2; y += 1) {
      for (let x = 2; x < MAP_W - 2; x += 1) {
        if (Math.max(Math.abs(x - 28), Math.abs(y - 10)) !== d) continue;
        if (fits(x, y)) return [x, y];
      }
    }
  }
  return [28, 10];
}

function clearAround(region, x, y, r) {
  region.foes = region.foes.filter((f) => Math.max(Math.abs(f.x - x), Math.abs(f.y - y)) > r);
}

function spawn(region, kind, x, y) {
  const foe = makeFoe(kind, x, y);
  region.foes.push(foe);
  return foe;
}

/** An ordinary fight beside a chasm: wolves, a bandit's sling and a mountain ram, all telegraphing. */
function fightScene(seed) {
  const game = newGame(seed);
  const r = game.plan.biomes.findIndex((b, i) => i >= 2 && (b === 'shelf' || b === 'scree' || b === 'glacier'));
  journey(game, r, ['axe', 'sling']);
  game.quest.clue = game.plan.clueRegion < r;
  const region = game.region;
  const [px, py] = findCell(region, (x, y) => ground(region, x, y) && ground(region, x + 1, y) && isChasm(region, x + 2, y)
    && [1, 2, 3, 4].every((k) => ground(region, x - k, y)) && [1, 2, 3].every((k) => ground(region, x - k, y - k) || ground(region, x, y + k)));
  clearAround(region, px, py, 12);
  game.player.x = px;
  game.player.y = py;
  game.player.hp = 9;
  spawn(region, 'wolf', px + 1, py);
  spawn(region, 'wolf', px + 1, py - 2);
  spawn(region, 'ram', px - 5, py);
  if ([1, 2, 3].every((k) => ground(region, px - k, py - k))) spawn(region, 'slinger', px - 4, py - 4);
  else spawn(region, 'slinger', px, py + 4);
  say(game, 'You take the Sling: 1 dmg at range, cancels a foe\'s windup.', 'good');
  updateSight(game);
  act(game, { type: 'wait' });
  return { game, screen: 'play' };
}

/** The goal region: three sites, one true; a false one opened, its wraiths loose, the true clue known. */
function goalScene(seed) {
  const game = newGame(seed);
  const goal = game.plan.goal;
  journey(game, goal, ['crampons', 'rope', 'lantern', 'spear', 'shield']);
  game.quest.clue = true;
  game.quest.rumours = ['west'];
  const region = game.region;
  const sites = region.sites;
  const wrong = sites.find((s) => !s.true);
  const right = sites.find((s) => s.true);
  const [wx, wy] = wrong.xy;
  clearAround(region, wx, wy, 9);
  game.player.x = wx;
  game.player.y = wy + 1;
  game.player.hp = 10;
  bumpThing(game, { tile: 'site', x: wx, y: wy });
  act(game, { type: 'wait' });
  void right;
  return { game, screen: 'play' };
}

/** The way home after the call: rubble, frozen torrents, fresh snow and the quest's thralls. */
function returnScene(seed) {
  const game = newGame(seed);
  const goal = game.plan.goal;
  journey(game, goal, ['crampons', 'rope', 'lantern', 'axe', 'shield', 'torch']);
  game.quest.clue = true;
  finishDeed(game);
  const buried = game.plan.links.find((l) => l.buried);
  const target = buried ? buried.b : goal - 1;
  // Walk back down the trail to the region below the burial.
  while (game.region.id > target) {
    const exit = game.region.exits.find((e) => e.to === game.region.id - 1 && e.link.open)
      ?? game.region.exits.find((e) => e.link.open && e.to < game.region.id);
    travelTo(game, exit);
  }
  const region = game.region;
  const rubble = region.exits.find((e) => e.link === buried);
  const [rx, ry] = rubble ? rubble.cells[1] : [28, 10];
  const [px, py] = findCell(region, (x, y) => ground(region, x, y) && Math.abs(x - rx) + Math.abs(y - ry) >= 4 && Math.abs(x - rx) + Math.abs(y - ry) <= 7);
  clearAround(region, px, py, 10);
  game.player.x = px;
  game.player.y = py;
  game.player.hp = 7;
  const [wx, wy] = findCell(region, (x, y) => ground(region, x, y) && Math.abs(x - px) === 1 && Math.abs(y - py) <= 1);
  spawn(region, game.plan.quest === 'beast' ? 'whelp' : 'wraith', wx, wy);
  game.turn += 61;
  updateSight(game);
  act(game, { type: 'wait' });
  return { game, screen: 'play' };
}

/**
 * A death: a region whose chasms come before any rope, a wolf beaten, then, low on health, a ram
 * lines up with the chasm at the adventurer's back.
 */
function endScene(seed) {
  const game = newGame(seed);
  const ropeAt = game.plan.links.find((l) => l.gate === 'chasm').b;
  const hasChasm = (i) => game.regions[i].tiles.some((t, k) => t === 'chasm' && game.regions[i].near[k] !== undefined);
  let r = game.plan.biomes.findIndex((b, i) => i >= 2 && i < ropeAt && (b === 'shelf' || b === 'scree' || b === 'glacier') && hasChasm(i));
  if (r < 0) r = Math.max(2, Math.min(ropeAt - 1, 4));
  journey(game, r, ['axe']);
  delete game.player.gear.rope;
  const region = game.region;
  const [px, py] = findCell(region, (x, y) => ground(region, x, y) && isChasm(region, x + 1, y) && [1, 2, 3, 4, 5].every((k) => ground(region, x - k, y)) && ground(region, x, y - 1));
  clearAround(region, px, py, 12);
  game.player.x = px;
  game.player.y = py;
  game.player.hp = 6;
  spawn(region, 'wolf', px, py - 1);
  spawn(region, 'ram', px - 5, py);
  updateSight(game);
  act(game, { type: 'move', dx: 0, dy: -1 });
  act(game, { type: 'move', dx: 0, dy: -1 });
  for (let t = 0; t < 8 && !game.over; t += 1) act(game, { type: 'wait' });
  return { game, screen: game.over ? 'over' : 'play' };
}

/** Stage the named scene on `seed`; any unknown name is the title screen. */
export function stageShot(name, seed) {
  if (name === 'fight') return fightScene(seed);
  if (name === 'goal') return goalScene(seed);
  if (name === 'return') return returnScene(seed);
  if (name === 'end') return endScene(seed);
  return { game: newGame(seed), screen: 'title' };
}
