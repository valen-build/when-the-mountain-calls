// The pass as a whole: nine regions on a 3x3 mountainside, joined by a winding trail (the
// backbone) and two snowbound ledges that only open once the mountain calls. This file decides,
// from the seed alone, which region is which, which links are gated by which gear, where that gear
// lies, which quest the seed sets, where its true clue waits and which of the three sites is true.

import { createRandom } from './rng.js';

/** Grid cell (column, row) of each region, in trail order: the trail snakes down the 3x3 grid. */
export const GRID = [
  [0, 0], [1, 0], [2, 0],
  [2, 1], [1, 1], [0, 1],
  [0, 2], [1, 2], [2, 2],
];

/** Pairs of regions that sit one above the other but are not trail neighbours: ledge candidates. */
const LEDGE_PAIRS = [[0, 5], [1, 4], [4, 7], [3, 8]];

export const BIOME_NAMES = {
  village: 'Larchford Village',
  forest: 'Pinewood Switchbacks',
  gorge: 'Rushing Gorge',
  scree: 'Scree Fields',
  shelf: "Ravens' Shelf",
  icefall: 'Icefall Stair',
  cave: 'Hollow Caves',
  glacier: 'Glacier Saddle',
  summit: 'The Crown of the Pass',
};

/** The side of region `a` that faces region `b` (they must be grid neighbours). */
export function sideToward(a, b) {
  const [ax, ay] = GRID[a];
  const [bx, by] = GRID[b];
  if (bx > ax) return 'E';
  if (bx < ax) return 'W';
  if (by > ay) return 'S';
  return 'N';
}

/**
 * Build the pass plan for a seed: no maps yet, only the decisions that tie the regions together.
 * Each link is { a, b, kind: 'trail' | 'ledge', gate: null | 'slope' | 'chasm' | 'dark', open }.
 */
export function planPass(seed) {
  const rng = createRandom(seed ^ 0x51ed270b);

  // Biomes: the village is the trailhead, the summit the last; the middle six are shuffled, the
  // caves never straight after the woods (the lantern has to lie somewhere before them).
  let middle;
  do middle = rng.shuffle(['gorge', 'scree', 'shelf', 'icefall', 'cave', 'glacier']);
  while (middle[0] === 'cave');
  const biomes = ['village', 'forest', ...middle, 'summit'];
  const cave = biomes.indexOf('cave');

  const links = [];
  for (let i = 0; i < 8; i += 1) links.push({ a: i, b: i + 1, kind: 'trail', gate: null, open: true });
  for (const [a, b] of rng.shuffle(LEDGE_PAIRS).slice(0, 2)) links.push({ a, b, kind: 'ledge', gate: null, open: false });

  // Gates: the trail into the caves needs the lantern; two more trail links, picked from those
  // that neither leave the village nor touch the caves, need crampons and a rope.
  links[cave - 1].gate = 'dark';
  const free = rng.shuffle([1, 2, 3, 4, 5, 6, 7].filter((i) => i !== cave - 1 && i !== cave));
  links[free[0]].gate = 'slope';
  links[free[1]].gate = 'chasm';

  // Gate gear always lies on the near side of its gate: in a region the trail reaches first.
  const gear = [];
  const gateGear = { dark: 'lantern', slope: 'crampons', chasm: 'rope' };
  for (const link of links) {
    if (link.gate) gear.push({ kind: gateGear[link.gate], region: rng.range(Math.max(1, link.a - 2), link.a) });
  }
  for (const kind of rng.shuffle(['axe', 'spear', 'shield', 'sling', 'torch']).slice(0, 4)) {
    gear.push({ kind, region: rng.range(1, 6) });
  }
  const herbs = [];
  for (let i = 0; i < 5; i += 1) herbs.push(rng.range(1, 8));

  // The quest, its goal region, the region of its true clue and two unreliable trail markers.
  const quest = rng.pick(['relic', 'curse', 'beast']);
  const goal = quest === 'relic' ? 8 : quest === 'beast' ? rng.range(6, 8) : rng.range(5, 8);
  const trueSite = rng.int(3);
  const clueRegion = rng.range(2, goal - 1);
  const rumourRegions = rng.shuffle([1, 2, 3, 4, 5].filter((r) => r !== clueRegion && r < goal)).slice(0, 2);
  const rumours = rumourRegions.map((region) => ({ region, side: rng.int(3) }));

  return { seed, biomes, links, gear, herbs, quest, goal, trueSite, clueRegion, rumours, cave };
}

/** The links that touch region `r`, with the far region and the side of `r` they leave from. */
export function linksOf(plan, r) {
  const out = [];
  for (const link of plan.links) {
    if (link.a === r) out.push({ link, to: link.b, side: sideToward(r, link.b) });
    else if (link.b === r) out.push({ link, to: link.a, side: sideToward(r, link.a) });
  }
  return out;
}

/** Regions reachable from `from` over open links, ignoring gates, never above region `limit`. */
export function reachable(plan, from, skip = null, limit = 8) {
  const seen = new Set([from]);
  const queue = [from];
  while (queue.length > 0) {
    const r = queue.shift();
    for (const { link, to } of linksOf(plan, r)) {
      if (!link.open || link === skip || seen.has(to) || to > limit) continue;
      seen.add(to);
      queue.push(to);
    }
  }
  return seen;
}
