// Sight: which cells the adventurer sees now, by straight lines that rock, pines and timber block.
// What has once been seen stays on the map, drawn dim; foes show only while in sight.

import { MAP_H, MAP_W, TERRAIN, VISION } from './config.js';

/** How far the adventurer sees in the current region. */
export function visionRadius(game) {
  if (game.region.dark) return VISION.lantern;
  return game.called ? VISION.blizzard : VISION.clear;
}

function lineClear(tiles, x0, y0, x1, y1) {
  let x = x0;
  let y = y0;
  const dx = Math.abs(x1 - x0);
  const dy = -Math.abs(y1 - y0);
  const sx = x0 < x1 ? 1 : -1;
  const sy = y0 < y1 ? 1 : -1;
  let err = dx + dy;
  while (x !== x1 || y !== y1) {
    if ((x !== x0 || y !== y0) && !TERRAIN[tiles[y * MAP_W + x]].clear) return false;
    const e2 = 2 * err;
    if (e2 >= dy) {
      err += dy;
      x += sx;
    }
    if (e2 <= dx) {
      err += dx;
      y += sy;
    }
  }
  return true;
}

/** Recompute game.visible for the adventurer's cell and mark what is seen. */
export function updateSight(game) {
  const { x: px, y: py } = game.player;
  const region = game.region;
  const radius = visionRadius(game);
  const visible = new Uint8Array(MAP_W * MAP_H);
  for (let y = Math.max(0, py - radius); y <= Math.min(MAP_H - 1, py + radius); y += 1) {
    for (let x = Math.max(0, px - radius); x <= Math.min(MAP_W - 1, px + radius); x += 1) {
      const ddx = x - px;
      const ddy = (y - py) * 1.6;
      if (ddx * ddx + ddy * ddy > radius * radius * 1.6) continue;
      if (lineClear(region.tiles, px, py, x, y)) {
        visible[y * MAP_W + x] = 1;
        region.seen[y * MAP_W + x] = 1;
      }
    }
  }
  game.visible = visible;
}
