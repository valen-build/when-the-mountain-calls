// Foes: who lives in each region, and how each kind thinks. Every foe telegraphs: on one turn it
// marks the cells it will strike (its intent), on its next turn it strikes whatever stands in them.
// The thinking here is deterministic (no dice), so forecast.js can play a turn ahead exactly.

import { MAP_H, MAP_W, MONSTERS, TERRAIN } from './config.js';
import { idx, inMap } from './regionGen.js';

/** Which foes a biome breeds, by weight; deeper regions get more of them. */
const BREEDS = {
  forest: ['wolf', 'wolf', 'slinger'],
  gorge: ['slinger', 'wolf', 'slinger'],
  scree: ['troll', 'ram', 'ram'],
  shelf: ['ram', 'slinger', 'wolf'],
  icefall: ['wolf', 'ram', 'slinger'],
  cave: ['troll', 'wolf', 'wolf'],
  glacier: ['ram', 'wolf', 'slinger'],
  summit: ['troll', 'slinger', 'ram'],
};

let nextId = 1;

export function makeFoe(kind, x, y) {
  return { id: nextId++, kind, x, y, hp: MONSTERS[kind].hp, intent: null, stun: 0, fear: 0, tick: 0, reload: 0, asleep: false };
}

/** Can a foe of this kind stand on (x, y)? Ghosts drift through rock but never off the map. */
export function foeCanEnter(region, kind, x, y) {
  if (x <= 0 || y <= 0 || x >= MAP_W - 1 || y >= MAP_H - 1) return false;
  const t = TERRAIN[region.tiles[idx(x, y)]];
  if (MONSTERS[kind].ghost) return !t.bump && !t.exit;
  return t.walk === true && !t.exit;
}

export function foeAt(region, x, y) {
  return region.foes.find((f) => f.hp > 0 && f.x === x && f.y === y) ?? null;
}

/** Fill a freshly built region with foe groups, away from its ways in. */
export function populate(region, depth, plan) {
  if (region.biome === 'village') return;
  const rng = region.rng;
  const kinds = BREEDS[region.biome];
  const groups = Math.min(5, 2 + Math.floor(depth / 2));
  const open = [];
  for (let y = 2; y < MAP_H - 2; y += 1) {
    for (let x = 2; x < MAP_W - 2; x += 1) {
      if (!foeCanEnter(region, 'wolf', x, y)) continue;
      if (region.exitPoints.some(([ex, ey]) => Math.max(Math.abs(ex - x), Math.abs(ey - y)) < 8)) continue;
      open.push([x, y]);
    }
  }
  const spots = rng.shuffle(open);
  for (let g = 0; g < groups && spots.length > 0; g += 1) {
    const kind = rng.pick(kinds);
    const [x, y] = spots.pop();
    const size = kind === 'wolf' ? rng.range(2, 3) : kind === 'slinger' ? rng.range(1, 2) : 1;
    placeGroup(region, kind, x, y, size);
  }
  if (plan.quest === 'beast' && plan.goal === region.id) {
    const den = region.sites.find((s) => s.true);
    const [bx, by] = den.xy;
    const beast = makeFoe('beast', bx, by + 1);
    beast.asleep = true;
    region.foes.push(beast);
  }
}

/** Put `size` foes of `kind` on free cells around (x, y). */
export function placeGroup(region, kind, x, y, size) {
  let placed = 0;
  for (let r = 0; r <= 3 && placed < size; r += 1) {
    for (let dy = -r; dy <= r && placed < size; dy += 1) {
      for (let dx = -r; dx <= r && placed < size; dx += 1) {
        const px = x + dx;
        const py = y + dy;
        if (Math.max(Math.abs(dx), Math.abs(dy)) !== r || !inMap(px, py)) continue;
        if (!foeCanEnter(region, kind, px, py) || foeAt(region, px, py)) continue;
        region.foes.push(makeFoe(kind, px, py));
        placed += 1;
      }
    }
  }
}

/** Steps from every cell to the adventurer, over cells foes walk on (rock for ghosts). */
export function distanceMap(region, px, py, ghost) {
  const dist = new Int16Array(MAP_W * MAP_H).fill(-1);
  const queue = [[px, py]];
  dist[idx(px, py)] = 0;
  for (let head = 0; head < queue.length; head += 1) {
    const [x, y] = queue[head];
    for (let dy = -1; dy <= 1; dy += 1) {
      for (let dx = -1; dx <= 1; dx += 1) {
        const nx = x + dx;
        const ny = y + dy;
        if ((!dx && !dy) || !inMap(nx, ny) || dist[idx(nx, ny)] !== -1) continue;
        if (!foeCanEnter(region, ghost ? 'wraith' : 'wolf', nx, ny)) continue;
        dist[idx(nx, ny)] = dist[idx(x, y)] + 1;
        queue.push([nx, ny]);
      }
    }
  }
  return dist;
}

/** The straight line of cells from (x, y) in direction (dx, dy), up to `range`, stopped by rock. */
export function lineCells(region, x, y, dx, dy, range) {
  const cells = [];
  for (let k = 1; k <= range; k += 1) {
    const cx = x + dx * k;
    const cy = y + dy * k;
    if (!inMap(cx, cy) || !TERRAIN[region.tiles[idx(cx, cy)]].clear) break;
    cells.push([cx, cy]);
  }
  return cells;
}

/** The unit direction from a to b when they share a row, column or diagonal; else null. */
export function alignment(ax, ay, bx, by, diagonals) {
  const dx = bx - ax;
  const dy = by - ay;
  if (dx === 0 && dy === 0) return null;
  if (dx === 0 || dy === 0 || (diagonals && Math.abs(dx) === Math.abs(dy))) return [Math.sign(dx), Math.sign(dy)];
  return null;
}

const near = (a, x, y) => Math.max(Math.abs(a.x - x), Math.abs(a.y - y));

/**
 * Decide what a foe that holds no intent does this turn: mark an intent, or move. `game` gives the
 * adventurer (game.player) and the current region; `dist` is the shared distance map.
 */
export function think(game, foe, dist) {
  const region = game.region;
  const p = game.player;
  const def = MONSTERS[foe.kind];
  const d = near(foe, p.x, p.y);

  if (foe.fear > 0) {
    foe.fear -= 1;
    stepBy(game, foe, dist, +1);
    return;
  }

  if (def.ai === 'wolf' || def.ai === 'troll') {
    if (d === 1) {
      foe.intent = { kind: 'strike', cells: def.ai === 'troll' ? sweepCells(foe, p) : [[p.x, p.y]], dmg: def.dmg };
      return;
    }
    if (def.slow && (foe.tick++ % 2 === 1)) return;
    stepBy(game, foe, dist, -1);
    return;
  }

  if (def.ai === 'wraith') {
    if (d === 1) {
      const cells = [];
      for (let dy = -1; dy <= 1; dy += 1) for (let dx = -1; dx <= 1; dx += 1) if (dx || dy) cells.push([foe.x + dx, foe.y + dy]);
      foe.intent = { kind: 'strike', cells, dmg: def.dmg };
      return;
    }
    stepBy(game, foe, dist, -1);
    return;
  }

  if (def.ai === 'slinger') {
    // A bandit backs off from a foe at arm's length, but must reload after each shot.
    if (foe.reload > 0) {
      foe.reload -= 1;
      if (d === 1) stepBy(game, foe, dist, +1);
      return;
    }
    if (d === 1 && foe.tick++ % 2 === 0) {
      stepBy(game, foe, dist, +1);
      return;
    }
    const dir = alignment(foe.x, foe.y, p.x, p.y, true);
    if (dir && d <= def.range) {
      const cells = lineCells(region, foe.x, foe.y, dir[0], dir[1], def.range);
      if (cells.some(([x, y]) => x === p.x && y === p.y)) {
        foe.intent = { kind: 'shot', cells, dmg: def.dmg };
        return;
      }
    }
    stepToLine(game, foe, dist);
    return;
  }

  // Rams and the beast charge along a row or column; the beast also sweeps when it is close.
  if (def.ai === 'beast' && d === 1) {
    foe.intent = { kind: 'strike', cells: sweepCells(foe, p), dmg: def.dmg };
    return;
  }
  const dir = alignment(foe.x, foe.y, p.x, p.y, false);
  if (dir && d <= def.range && d >= 2) {
    const cells = chargeCells(region, foe, dir, def.range + 2);
    if (cells.some(([x, y]) => x === p.x && y === p.y)) {
      foe.intent = { kind: 'charge', cells, dir, dmg: def.dmg };
      return;
    }
  }
  if (d === 1 && def.ai === 'ram') {
    stepBy(game, foe, dist, +1);
    return;
  }
  stepToLine(game, foe, dist, false);
}

/** A charge runs straight on through open ground and over chasms, until rock or the map's edge. */
export function chargeCells(region, foe, [dx, dy], range) {
  const cells = [];
  for (let k = 1; k <= range; k += 1) {
    const x = foe.x + dx * k;
    const y = foe.y + dy * k;
    if (x <= 0 || y <= 0 || x >= MAP_W - 1 || y >= MAP_H - 1) break;
    const t = TERRAIN[region.tiles[idx(x, y)]];
    if (!(t.walk === true || t.fall || t.walk === 'crampons') || t.exit) break;
    cells.push([x, y]);
    if (t.fall) break;
  }
  return cells;
}

/** The adventurer's cell and the two cells beside it that the attacker can also reach. */
export function sweepCells(foe, p) {
  const cells = [[p.x, p.y]];
  for (let dy = -1; dy <= 1; dy += 1) {
    for (let dx = -1; dx <= 1; dx += 1) {
      const x = p.x + dx;
      const y = p.y + dy;
      if ((dx || dy) && Math.max(Math.abs(x - foe.x), Math.abs(y - foe.y)) === 1 && Math.abs(dx) + Math.abs(dy) === 1) cells.push([x, y]);
    }
  }
  return cells;
}

/** Move one cell down (sign -1) or up (sign +1) the distance map; ties keep a fixed order. */
function stepBy(game, foe, dist, sign) {
  const region = game.region;
  let best = null;
  let bestScore = 0;
  const here = dist[idx(foe.x, foe.y)];
  for (let dy = -1; dy <= 1; dy += 1) {
    for (let dx = -1; dx <= 1; dx += 1) {
      const x = foe.x + dx;
      const y = foe.y + dy;
      if ((!dx && !dy) || !foeCanEnter(region, foe.kind, x, y) || foeAt(region, x, y)) continue;
      if (x === game.player.x && y === game.player.y) continue;
      const v = dist[idx(x, y)];
      if (v < 0) continue;
      const score = sign < 0 ? (here < 0 ? 999 : here) - v : v - here;
      if (score > bestScore) {
        bestScore = score;
        best = [x, y];
      }
    }
  }
  if (best) [foe.x, foe.y] = best;
}

/** Move to a cell that lines up with the adventurer (diagonals too, unless told not), else closer. */
function stepToLine(game, foe, dist, diagonals = true) {
  const region = game.region;
  const p = game.player;
  for (let dy = -1; dy <= 1; dy += 1) {
    for (let dx = -1; dx <= 1; dx += 1) {
      const x = foe.x + dx;
      const y = foe.y + dy;
      if ((!dx && !dy) || !foeCanEnter(region, foe.kind, x, y) || foeAt(region, x, y)) continue;
      const dd = Math.max(Math.abs(p.x - x), Math.abs(p.y - y));
      if (dd >= 2 && dd <= 6 && alignment(x, y, p.x, p.y, diagonals)) {
        foe.x = x;
        foe.y = y;
        return;
      }
    }
  }
  stepBy(game, foe, dist, -1);
}
