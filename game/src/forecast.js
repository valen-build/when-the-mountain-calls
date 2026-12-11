// The choices panel: for each thing the adventurer could do this turn (step, strike, shove, sling,
// brace, herbs, wait), play the turn out on a copy with the real rules and report how it would
// end: who dies, who loses their aim, what it costs in health. Foes think without dice, so the
// forecast is exact for one turn; what happens after that is the player's to judge.

import { MAP_W, MONSTERS } from './config.js';
import { foesTurn, playerAct } from './rules.js';
import { foeAt } from './foes.js';

export const DIRS = [
  { dx: 0, dy: -1, arrow: '↑', name: 'N' },
  { dx: 0, dy: 1, arrow: '↓', name: 'S' },
  { dx: -1, dy: 0, arrow: '←', name: 'W' },
  { dx: 1, dy: 0, arrow: '→', name: 'E' },
  { dx: -1, dy: -1, arrow: '↖', name: 'NW' },
  { dx: 1, dy: -1, arrow: '↗', name: 'NE' },
  { dx: -1, dy: 1, arrow: '↙', name: 'SW' },
  { dx: 1, dy: 1, arrow: '↘', name: 'SE' },
];

/** A copy of the game the rules may change freely: foes, the adventurer and the tallies. */
export function cloneGame(game) {
  const region = { ...game.region, foes: game.region.foes.map((f) => ({ ...f, intent: f.intent ? { ...f.intent } : null })) };
  return {
    ...game,
    region,
    player: { ...game.player, gear: { ...game.player.gear } },
    log: [],
    events: [],
    tally: { taken: 0, kills: [], how: [] },
    dead: null,
  };
}

/** Is a foe near enough, and awake, to make this turn a fight? */
export function inFight(game) {
  const p = game.player;
  return game.region.foes.some((f) => f.hp > 0 && !f.asleep && game.visible[f.y * MAP_W + f.x] && Math.max(Math.abs(f.x - p.x), Math.abs(f.y - p.y)) <= 7);
}

/** Run one action on a copy and sum up what it did. */
function trial(game, action) {
  const sim = cloneGame(game);
  const before = sim.player.hp;
  const foesBefore = sim.region.foes.filter((f) => f.hp > 0 && f.intent).length;
  const res = playerAct(sim, action);
  if (!res.spent || res.travel || res.bump) return null;
  const afterAct = sim.region.foes.filter((f) => f.hp > 0 && f.intent).length;
  foesTurn(sim);
  const p = sim.player;
  const danger = sim.region.foes.filter((f) => f.intent && f.intent.cells.some(([x, y]) => x === p.x && y === p.y)).length;
  return {
    action,
    loss: before - Math.max(0, p.hp),
    dead: !!sim.dead,
    kills: sim.tally.kills,
    how: sim.tally.how,
    spoiled: Math.max(0, foesBefore - afterAct - sim.tally.kills.length),
    danger,
    moved: p.x !== game.player.x || p.y !== game.player.y,
  };
}

/** The words for one tried action, and how it reads (good, warn, bad). */
function describe(t, label) {
  const parts = [];
  if (t.how.length > 0) parts.push(t.how.map((h) => h.replace(/^the /, '').replace(/ falls$/, ' dies')).join(' + '));
  if (t.spoiled > 0) parts.push(t.spoiled > 1 ? `${t.spoiled} foes lose their aim` : 'a foe loses its aim');
  if (t.dead) parts.push('YOU DIE');
  else parts.push(t.loss > 0 ? `you take ${t.loss}` : 'unhurt');
  if (!t.dead && t.danger > 0) parts.push(`then ${t.danger} strike${t.danger > 1 ? 's' : ''} marked on you`);
  const tone = t.dead ? 'bad' : t.loss > 0 ? 'warn' : t.kills.length > 0 || t.spoiled > 0 ? 'good' : '';
  return { label, text: parts.join(' · '), tone };
}

/**
 * The options worth showing this turn: every strike, shove and sling shot, brace and herbs when
 * they apply, the safest and the boldest step, and waiting. At most `limit` lines.
 */
export function options(game, limit = 6) {
  if (!inFight(game)) return [];
  const p = game.player;
  const out = [];
  const steps = [];
  for (const d of DIRS) {
    const target = foeAt(game.region, p.x + d.dx, p.y + d.dy)
      ?? (p.gear.spear ? foeAt(game.region, p.x + 2 * d.dx, p.y + 2 * d.dy) : null);
    const t = trial(game, { type: 'move', dx: d.dx, dy: d.dy });
    if (t) {
      if (target) out.push(describe(t, `${d.arrow} strike ${MONSTERS[target.kind].name.replace(/^the /, '')}`));
      else steps.push({ t, label: `${d.arrow} step ${d.name}` });
    }
    const adj = foeAt(game.region, p.x + d.dx, p.y + d.dy);
    if (adj && !MONSTERS[adj.kind].heavy && !(p.winded > 0)) {
      const s = trial(game, { type: 'shove', dx: d.dx, dy: d.dy });
      if (s) out.push(describe(s, `⇧${d.arrow} shove ${MONSTERS[adj.kind].name}`));
    }
    if (p.gear.sling) {
      const s = trial(game, { type: 'sling', dx: d.dx, dy: d.dy });
      if (s && !adj) out.push(describe(s, `f${d.arrow} sling ${d.name}`));
    }
  }
  if (p.gear.shield || p.gear.spear) {
    const t = trial(game, { type: 'brace' });
    if (t) out.push(describe(t, `c brace ${p.gear.spear ? 'spear' : 'shield'}`));
  }
  if (p.herbs > 0 && p.hp < p.maxHp) {
    const t = trial(game, { type: 'herb' });
    if (t) out.push(describe(t, 'q eat herbs'));
  }
  // The safest step (least harm, fewest strikes waiting), then any step that kills something.
  steps.sort((a, b) => (a.t.loss - b.t.loss) || (a.t.danger - b.t.danger) || (b.t.kills.length - a.t.kills.length));
  if (steps.length > 0) out.push(describe(steps[0].t, steps[0].label));
  const lure = steps.find((s, i) => i > 0 && s.t.kills.length > 0);
  if (lure) out.push(describe(lure.t, `${lure.label} (lure)`));
  const w = trial(game, { type: 'wait' });
  if (w) out.push(describe(w, '. wait'));
  const rank = { good: 0, '': 1, warn: 2, bad: 3 };
  return out.sort((a, b) => rank[a.tone] - rank[b.tone]).slice(0, limit);
}
