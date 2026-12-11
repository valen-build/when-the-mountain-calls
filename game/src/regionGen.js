// Map making for one region: the ground of its biome, its ways out (one per link, on the side
// facing the next region), the gate band in front of a gated way out, and the things placed on it:
// gear, herbs, the hermit, trail markers and the quest's three sites. Foes are placed by foes.js.

import { MAP_H, MAP_W, TERRAIN, SITE_SIDES } from './config.js';
import { createRandom, subSeed } from './rng.js';
import { BIOME_NAMES, linksOf } from './pass.js';

/** Per biome: the open ground, what clutters it and how much. */
const BIOME = {
  village: { ground: 'grass', clutter: 'tree', density: 0.3, extra: null },
  forest: { ground: 'floor', clutter: 'tree', density: 0.44, extra: 'grass' },
  gorge: { ground: 'floor', clutter: 'rock', density: 0.36, extra: 'river' },
  scree: { ground: 'floor', clutter: 'rock', density: 0.42, extra: 'drops' },
  shelf: { ground: 'grass', clutter: 'rock', density: 0.38, extra: 'drops' },
  icefall: { ground: 'floor', clutter: 'rock', density: 0.4, extra: 'ice' },
  cave: { ground: 'floor', clutter: 'rock', density: 0.5, extra: null },
  glacier: { ground: 'firn', clutter: 'rock', density: 0.3, extra: 'crevasses' },
  summit: { ground: 'firn', clutter: 'rock', density: 0.4, extra: 'ice' },
};

export const idx = (x, y) => y * MAP_W + x;
export const inMap = (x, y) => x >= 0 && y >= 0 && x < MAP_W && y < MAP_H;

/** Cells the adventurer could stand on with every piece of gear (used to keep a map whole). */
function passable(tile) {
  const t = TERRAIN[tile];
  return t.walk !== false;
}

/** Carve a wobbly path from (x0, y0) to (x1, y1): rock becomes ground, water and chasm a bridge. */
function carve(tiles, rng, ground, x0, y0, x1, y1) {
  let x = x0;
  let y = y0;
  const clear = () => {
    if (x <= 0 || y <= 0 || x >= MAP_W - 1 || y >= MAP_H - 1) return;
    const here = tiles[idx(x, y)];
    if (here === 'water' || here === 'chasm') tiles[idx(x, y)] = 'bridge';
    else if (!passable(here) || here === 'ice') tiles[idx(x, y)] = ground;
  };
  clear();
  for (let guard = 0; guard < 400 && (x !== x1 || y !== y1); guard += 1) {
    const horizontal = x !== x1 && (y === y1 || rng.chance(0.6));
    if (horizontal) x += Math.sign(x1 - x);
    else y += Math.sign(y1 - y);
    clear();
  }
}

/** The border cells of a way out on `side`, three wide, centred on `at`. */
function exitCells(side, at) {
  const cells = [];
  for (let d = -1; d <= 1; d += 1) {
    if (side === 'N') cells.push([at + d, 0]);
    if (side === 'S') cells.push([at + d, MAP_H - 1]);
    if (side === 'W') cells.push([0, at + d]);
    if (side === 'E') cells.push([MAP_W - 1, at + d]);
  }
  return cells;
}

/** The cell just inside a way out: where the adventurer stands on arriving through it. */
export function insideOf(side, at) {
  if (side === 'N') return [at, 1];
  if (side === 'S') return [at, MAP_H - 2];
  if (side === 'W') return [1, at];
  return [MAP_W - 2, at];
}

/** Flood fill from (x, y) over tiles `ok` accepts; returns a Uint8Array mask. */
export function flood(tiles, x, y, ok) {
  const mask = new Uint8Array(MAP_W * MAP_H);
  const stack = [[x, y]];
  mask[idx(x, y)] = 1;
  while (stack.length > 0) {
    const [cx, cy] = stack.pop();
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = cx + dx;
      const ny = cy + dy;
      if (!inMap(nx, ny) || mask[idx(nx, ny)] || !ok(tiles[idx(nx, ny)])) continue;
      mask[idx(nx, ny)] = 1;
      stack.push([nx, ny]);
    }
  }
  return mask;
}

/** Lay the gate band across the region in front of the way out on `side`. */
function gateBand(tiles, side, kind) {
  for (let y = 1; y < MAP_H - 1; y += 1) {
    for (let x = 1; x < MAP_W - 1; x += 1) {
      const inBand = (side === 'E' && (x === MAP_W - 6 || x === MAP_W - 5))
        || (side === 'W' && (x === 4 || x === 5))
        || (side === 'N' && (y === 3 || y === 4))
        || (side === 'S' && (y === MAP_H - 5 || y === MAP_H - 4));
      if (inBand) tiles[idx(x, y)] = kind;
    }
  }
}

/** Random ground cells from a mask, at least `gap` cells from each `avoid` point. */
function spots(rng, tiles, mask, ground, avoid, gap) {
  const list = [];
  for (let y = 2; y < MAP_H - 2; y += 1) {
    for (let x = 2; x < MAP_W - 2; x += 1) {
      const t = tiles[idx(x, y)];
      if (!mask[idx(x, y)] || !(t === ground || t === 'floor' || t === 'grass' || t === 'firn')) continue;
      if (avoid.some(([ax, ay]) => Math.max(Math.abs(ax - x), Math.abs(ay - y)) < gap)) continue;
      list.push([x, y]);
    }
  }
  return rng.shuffle(list);
}

/** Build region `r` of the plan: its ground, ways out, gate bands and placed things. */
export function buildRegion(plan, r) {
  const rng = createRandom(subSeed(plan.seed, r));
  const biome = plan.biomes[r];
  const style = BIOME[biome];
  const tiles = new Array(MAP_W * MAP_H).fill(style.ground);

  // Clutter by cellular smoothing, then the border of mountainside.
  for (let y = 1; y < MAP_H - 1; y += 1) {
    for (let x = 1; x < MAP_W - 1; x += 1) if (rng.chance(style.density)) tiles[idx(x, y)] = style.clutter;
  }
  for (let pass = 0; pass < 3; pass += 1) {
    const copy = tiles.slice();
    for (let y = 1; y < MAP_H - 1; y += 1) {
      for (let x = 1; x < MAP_W - 1; x += 1) {
        let n = 0;
        for (let dy = -1; dy <= 1; dy += 1) for (let dx = -1; dx <= 1; dx += 1) if ((dx || dy) && copy[idx(x + dx, y + dy)] === style.clutter) n += 1;
        tiles[idx(x, y)] = n >= 5 ? style.clutter : n <= 2 ? style.ground : copy[idx(x, y)];
      }
    }
  }
  for (let x = 0; x < MAP_W; x += 1) {
    tiles[idx(x, 0)] = 'peak';
    tiles[idx(x, MAP_H - 1)] = 'peak';
  }
  for (let y = 0; y < MAP_H; y += 1) {
    tiles[idx(0, y)] = 'peak';
    tiles[idx(MAP_W - 1, y)] = 'peak';
  }

  // Biome features: a torrent, patches of ice, cliff drops and crevasses.
  if (style.extra === 'river') {
    let x = rng.range(20, 34);
    for (let y = 1; y < MAP_H - 1; y += 1) {
      x = Math.max(14, Math.min(MAP_W - 15, x + rng.range(-1, 1)));
      tiles[idx(x, y)] = 'water';
      tiles[idx(x + 1, y)] = 'water';
    }
    // Two rope bridges span it, one in the upper half and one in the lower.
    for (const y of [rng.range(5, 8), rng.range(11, 13)]) {
      for (let x2 = 1; x2 < MAP_W - 1; x2 += 1) if (tiles[idx(x2, y)] === 'water') tiles[idx(x2, y)] = 'bridge';
    }
  }
  const blobs = { ice: ['ice', 5, 4], drops: ['chasm', 4, 2], crevasses: ['chasm', 5, 2], grass: ['grass', 6, 4] }[style.extra];
  if (blobs) {
    const [kind, count, size] = blobs;
    for (let i = 0; i < count; i += 1) {
      const cx = rng.range(8, MAP_W - 9);
      const cy = rng.range(4, MAP_H - 5);
      const long = rng.chance(0.5);
      for (let k = -size; k <= size; k += 1) {
        const x = long ? cx + k : cx + (k % 2);
        const y = long ? cy + (k % 2) : cy + Math.trunc(k / 2);
        if (x > 1 && y > 1 && x < MAP_W - 2 && y < MAP_H - 2) tiles[idx(x, y)] = kind;
      }
    }
  }

  // The village: a few huts around the hearth.
  const centre = [Math.floor(MAP_W / 2), Math.floor(MAP_H / 2)];
  if (biome === 'village') {
    for (const [hx, hy] of [[12, 4], [12, 13], [34, 4], [34, 13], [22, 15]]) {
      for (let y = hy; y < hy + 3; y += 1) for (let x = hx; x < hx + 5; x += 1) tiles[idx(x, y)] = y === hy + 1 && x > hx && x < hx + 4 ? 'grass' : 'hut';
      tiles[idx(hx + 2, hy + 2)] = 'grass';
    }
    for (let y = centre[1] - 2; y <= centre[1] + 2; y += 1) for (let x = centre[0] - 4; x <= centre[0] + 4; x += 1) tiles[idx(x, y)] = 'floor';
  }

  // Ways out: one per link on the side facing it, a path carved from each to the centre.
  const exits = [];
  for (const { link, to, side } of linksOf(plan, r)) {
    const at = side === 'N' || side === 'S' ? rng.range(14, MAP_W - 15) : rng.range(6, MAP_H - 7);
    const cells = exitCells(side, at);
    for (const [x, y] of cells) tiles[idx(x, y)] = link.open ? 'exit' : 'ledge';
    const [ix, iy] = insideOf(side, at);
    carve(tiles, rng, style.ground, ix, iy, centre[0], centre[1]);
    exits.push({ link, to, side, at, cells });
  }
  tiles[idx(centre[0], centre[1])] = biome === 'village' ? 'floor' : style.ground;

  // The gate band in front of a gated trail leading on from here.
  for (const exit of exits) {
    if (exit.link.a === r && (exit.link.gate === 'slope' || exit.link.gate === 'chasm')) gateBand(tiles, exit.side, exit.link.gate);
  }

  // Close off pockets no gear could reach, so every open cell is part of the region.
  const whole = flood(tiles, centre[0], centre[1], passable);
  for (let i = 0; i < tiles.length; i += 1) {
    if (!whole[i] && passable(tiles[i]) && tiles[i] !== 'exit') tiles[i] = style.clutter === 'tree' ? 'tree' : 'rock';
  }

  // The quest's three sites, west, centre and east, each on open ground joined to the centre.
  const sites = [];
  if (plan.goal === r) {
    for (let s = 0; s < 3; s += 1) {
      const x = [9, 28, 46][s];
      const y = rng.range(5, MAP_H - 7);
      for (let dy = -1; dy <= 1; dy += 1) for (let dx = -1; dx <= 1; dx += 1) tiles[idx(x + dx, y + dy)] = style.ground;
      carve(tiles, rng, style.ground, x, y + 1, centre[0], centre[1]);
      tiles[idx(x, y)] = 'site';
      sites.push({ xy: [x, y], side: SITE_SIDES[s], true: s === plan.trueSite, opened: false });
    }
  }

  // The part of the region open before its own gate band: where gear and the hermit are placed.
  const entry = exits.find((e) => e.to === r - 1) ?? exits[0];
  const [ex, ey] = insideOf(entry.side, entry.at);
  const near = flood(tiles, ex, ey, (t) => TERRAIN[t].walk === true);
  const exitPoints = exits.map((e) => insideOf(e.side, e.at));

  const region = {
    id: r,
    biome,
    name: BIOME_NAMES[biome],
    tiles,
    seen: new Uint8Array(MAP_W * MAP_H),
    changed: new Uint8Array(MAP_W * MAP_H),
    exits,
    items: [],
    foes: [],
    sites,
    dark: biome === 'cave',
    visited: false,
    notes: [],
    near,
    exitPoints,
    rng,
  };

  const free = spots(rng, tiles, near, style.ground, exitPoints, 3);
  const take = () => free.pop() ?? centre;
  if (biome === 'village') tiles[idx(centre[0], centre[1] - 1)] = 'hearth';
  for (const g of plan.gear) if (g.region === r) region.items.push({ kind: g.kind, xy: take() });
  for (const h of plan.herbs) if (h === r) region.items.push({ kind: 'herb', xy: take() });
  // The hermit and the trail markers stand in the way, so each goes only where it cuts no path.
  const standing = (tile) => {
    for (let tries = 0; tries < 60 && free.length > 0; tries += 1) {
      const [x, y] = free.pop();
      tiles[idx(x, y)] = tile;
      const [sx, sy] = exitPoints[0];
      const open = flood(tiles, sx, sy, passable);
      const around = [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => open[idx(x + dx, y + dy)]);
      if (around && exitPoints.every(([ex, ey]) => open[idx(ex, ey)]) && sites.every((st) => open[idx(st.xy[0], st.xy[1] + 1)])) return;
      tiles[idx(x, y)] = style.ground;
    }
  };
  if (plan.clueRegion === r) standing('hermit');
  for (const rumour of plan.rumours) {
    if (rumour.region !== r) continue;
    standing('marker');
    region.rumourSide = rumour.side;
  }

  return region;
}
