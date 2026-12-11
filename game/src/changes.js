// When the Mountain Calls: the moment the quest's deed is done, the pass answers, and the way home
// is not the way up. Snowbound ledges break open, an avalanche buries a stretch of trail, torrents
// freeze into sheet ice, rope bridges fall, fresh snow covers the old tracks, a blizzard cuts sight,
// and the quest's thralls stalk the regions already crossed. Every changed cell is marked so the
// map shows it, and every region keeps a note of what changed there.

import { MAP_H, MAP_W, QUESTS, TERRAIN } from './config.js';
import { reachable } from './pass.js';
import { idx } from './regionGen.js';
import { placeGroup, foeCanEnter } from './foes.js';
import { say } from './rules.js';

function mark(region, i, tile) {
  region.tiles[i] = tile;
  region.changed[i] = 1;
}

/** Bury the cells around a way out under rubble. */
function bury(region, exit) {
  for (const [x, y] of exit.cells) {
    mark(region, idx(x, y), 'rubble');
    const ix = x === 0 ? 1 : x === MAP_W - 1 ? MAP_W - 2 : x;
    const iy = y === 0 ? 1 : y === MAP_H - 1 ? MAP_H - 2 : y;
    mark(region, idx(ix, iy), 'rubble');
  }
}

/** Apply every change to the pass. `game.plan.goal` is where the deed was done. */
export function mountainCalls(game) {
  const { plan, regions } = game;
  const rng = regions[plan.goal].rng;
  game.called = true;
  const notes = [];
  const note = (r, text) => {
    regions[r].notes.push(text);
    notes.push({ region: r, text });
  };

  // The ledges break open.
  for (const link of plan.links) {
    if (link.kind !== 'ledge') continue;
    link.open = true;
    for (const r of [link.a, link.b]) {
      const exit = regions[r].exits.find((e) => e.link === link);
      for (const [x, y] of exit.cells) mark(regions[r], idx(x, y), 'exit');
      note(r, `A snowbound ledge has broken open toward region ${(r === link.a ? link.b : link.a) + 1}.`);
    }
  }

  // An avalanche buries one stretch of trail the deed's region still reaches home without.
  const candidates = plan.links.filter((l) => l.kind === 'trail' && l.a >= 1 && l.b <= plan.goal && l.b !== plan.goal
    && reachable(plan, plan.goal, l, plan.goal).has(0));
  if (candidates.length > 0) {
    const link = rng.pick(candidates);
    link.open = false;
    link.buried = true;
    for (const r of [link.a, link.b]) {
      bury(regions[r], regions[r].exits.find((e) => e.link === link));
      note(r, `An avalanche has buried the trail to region ${(r === link.a ? link.b : link.a) + 1}.`);
    }
  }

  for (const region of regions) {
    const r = region.id;
    let froze = 0;
    let fell = 0;
    let snow = 0;
    for (let i = 0; i < region.tiles.length; i += 1) {
      const t = region.tiles[i];
      if (t === 'water') {
        mark(region, i, 'ice');
        froze += 1;
      } else if (t === 'bridge' && game.player.gear.rope && r !== 0) {
        const x = i % MAP_W;
        const y = Math.floor(i / MAP_W);
        const overChasm = [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => region.tiles[idx(x + dx, y + dy)] === 'chasm');
        if (overChasm) {
          mark(region, i, 'chasm');
          fell += 1;
        }
      } else if (!region.dark && (t === 'floor' || t === 'grass' || t === 'firn') && rng.chance(0.14)) {
        mark(region, i, 'snow');
        snow += 1;
      }
    }
    if (froze > 0) note(r, 'The torrent has frozen: sheet ice spans it now.');
    if (fell > 0) note(r, 'The rope bridges have fallen into the chasm.');
    if (snow > 0 && r !== 0 && r !== plan.goal) note(r, 'Fresh snow hides your old tracks.');
  }

  // The thralls: in every region between the deed and home, hunters wait.
  const thrall = QUESTS[plan.quest].thrall;
  for (let r = 1; r <= plan.goal; r += 1) {
    const region = regions[r];
    const open = [];
    for (let y = 2; y < MAP_H - 2; y += 1) {
      for (let x = 2; x < MAP_W - 2; x += 1) {
        if (!foeCanEnter(region, 'wolf', x, y) || !TERRAIN[region.tiles[idx(x, y)]].walk) continue;
        if (region === game.region && Math.max(Math.abs(x - game.player.x), Math.abs(y - game.player.y)) < 7) continue;
        if (region !== game.region && region.exitPoints.some(([ex, ey]) => Math.max(Math.abs(ex - x), Math.abs(ey - y)) < 5)) continue;
        open.push([x, y]);
      }
    }
    const spots = rng.shuffle(open);
    const groups = r === plan.goal ? 1 : 2;
    for (let g = 0; g < groups && spots.length > 0; g += 1) {
      const [x, y] = spots.pop();
      placeGroup(region, thrall, x, y, thrall === 'wraith' ? 2 : 3);
    }
    note(r, thrall === 'wraith' ? 'Frost wraiths drift among the rocks, hunting you.' : 'Ash whelps of the Old Horn prowl here now.');
  }
  note(0, 'The hearth-fire burns for your return.');
  game.changeNotes = notes;
  say(game, 'THE MOUNTAIN CALLS. Ice cracks, snow slides, a blizzard rises. The way home has changed.', 'call');
}
