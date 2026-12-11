// The rules of one turn: what each of the adventurer's actions does (move, bump-attack, shove,
// sling, brace, herbs, wait), then the foes' turn, in which every marked intent strikes and every
// other foe thinks. Nothing here draws or reads the keyboard, so forecast.js can run a turn on a copy.

import { GEAR, HERB, MONSTERS, SHOVE_WIND, TERRAIN } from './config.js';
import { idx, inMap } from './regionGen.js';
import { distanceMap, foeAt, foeCanEnter, think } from './foes.js';

/** Add a line to the message log (a forecast's copy keeps its own lines). */
export function say(game, text, tone = '') {
  game.log.push({ text, tone, turn: game.turn });
}

const tileAt = (game, x, y) => TERRAIN[game.region.tiles[idx(x, y)]];
const nameOf = (foe) => MONSTERS[foe.kind].name;

/** The bump damage the adventurer deals with the gear carried. */
export function playerDamage(player) {
  return player.gear.axe ? 2 : 1;
}

/** Damage the adventurer; `cause` names what killed them, should it come to that. */
export function hurtPlayer(game, dmg, cause) {
  const p = game.player;
  let taken = dmg;
  if (p.braced && p.gear.shield) taken = Math.ceil(dmg / 2);
  p.hp -= taken;
  game.tally.taken += taken;
  if (p.hp <= 0 && !game.dead) game.dead = cause;
  return taken;
}

/** Remove a foe from the fight, saying how it went. */
export function killFoe(game, foe, how) {
  foe.hp = 0;
  foe.intent = null;
  game.tally.kills.push(foe.kind);
  game.tally.how.push(`${nameOf(foe)} ${how}`);
  if (foe.kind === 'beast') {
    say(game, `The Old Horn bellows, breaks away and flees down the far side of the mountain: ${how}.`, 'good');
    game.events.push('beastGone');
  } else say(game, `The ${nameOf(foe)} ${how}.`, 'good');
}

/** Hurt a foe; a foe taken to 0 dies (the beast is driven off). */
export function hurtFoe(game, foe, dmg, how) {
  foe.hp -= dmg;
  foe.asleep = false;
  if (foe.hp <= 0) killFoe(game, foe, how);
}

/** Slide an entity on (x, y) along sheet ice in (dx, dy); returns where it stops and what stopped it. */
function slide(game, x, y, dx, dy, isFree) {
  let cx = x;
  let cy = y;
  while (tileAt(game, cx, cy).slick) {
    const nx = cx + dx;
    const ny = cy + dy;
    if (!inMap(nx, ny) || !isFree(nx, ny)) return { x: cx, y: cy, slammed: true };
    cx = nx;
    cy = ny;
  }
  return { x: cx, y: cy, slammed: false };
}

/** Push a foe one cell in (dx, dy): into a chasm or torrent it is gone, into rock it is slammed. */
export function shoveFoe(game, foe, dx, dy) {
  const def = MONSTERS[foe.kind];
  foe.intent = null;
  const nx = foe.x + dx;
  const ny = foe.y + dy;
  const t = tileAt(game, nx, ny);
  if (!def.ghost && (t.fall || t.name === 'torrent')) {
    killFoe(game, foe, t.fall ? 'is shoved into the chasm' : 'is swept away by the torrent');
    return;
  }
  const other = foeAt(game.region, nx, ny);
  const blocked = other || (nx === game.player.x && ny === game.player.y) || !foeCanEnter(game.region, foe.kind, nx, ny);
  if (blocked) {
    foe.stun = 1;
    say(game, `The ${nameOf(foe)} slams into ${other ? `the ${nameOf(other)}` : 'the rock'} and reels.`, 'good');
    if (other) hurtFoe(game, other, 1, 'is crushed in the pile-up');
    hurtFoe(game, foe, 1, 'is dashed against the rock');
    return;
  }
  foe.x = nx;
  foe.y = ny;
  if (!def.ghost && t.slick) {
    const end = slide(game, nx, ny, dx, dy, (x, y) => foeCanEnter(game.region, foe.kind, x, y) && !foeAt(game.region, x, y) && !(x === game.player.x && y === game.player.y));
    foe.x = end.x;
    foe.y = end.y;
    say(game, `The ${nameOf(foe)} skids across the ice${end.slammed ? ' and crashes to a stop' : ''}.`, 'good');
    if (end.slammed) {
      foe.stun = 1;
      hurtFoe(game, foe, 1, 'breaks its neck on the ice');
    }
  } else say(game, `You shove the ${nameOf(foe)} back; it loses its aim.`);
}

/** Knock the adventurer one cell along (dx, dy): a chasm without a rope ends the run. */
function knockPlayer(game, dx, dy, cause) {
  const p = game.player;
  if (p.braced && p.gear.shield) return;
  const nx = p.x + dx;
  const ny = p.y + dy;
  const t = tileAt(game, nx, ny);
  if (t.fall) {
    if (p.gear.rope) {
      say(game, 'You are flung to the chasm\'s lip; your rope catches you.', 'warn');
      return;
    }
    p.hp = 0;
    if (!game.dead) game.dead = `${cause}, flung into a chasm`;
    return;
  }
  if (t.walk !== true || foeAt(game.region, nx, ny)) {
    hurtPlayer(game, 1, `${cause}, slammed against rock`);
    return;
  }
  p.x = nx;
  p.y = ny;
}

/** One foe's marked intent strikes. */
function strike(game, foe) {
  const def = MONSTERS[foe.kind];
  const intent = foe.intent;
  foe.intent = null;
  const p = game.player;
  const cause = `${def.verb.split(' ')[0] === 'slings' ? 'struck by a stone from' : 'killed by'} a ${def.name}`;
  if (intent.kind === 'strike') {
    for (const [x, y] of intent.cells) {
      if (p.x === x && p.y === y) {
        const n = hurtPlayer(game, intent.dmg, cause);
        say(game, `The ${def.name} ${def.verb} you for ${n}.`, 'bad');
      }
      const other = foeAt(game.region, x, y);
      if (other && other !== foe && other.kind !== foe.kind) {
        say(game, `The ${def.name} ${def.verb} the ${nameOf(other)} by mistake!`, 'good');
        hurtFoe(game, other, intent.dmg, `is caught by the ${def.name}`);
      }
    }
    if (!intent.cells.some(([x, y]) => (p.x === x && p.y === y))) say(game, `The ${def.name} ${def.verb} empty air.`);
    return;
  }
  if (intent.kind === 'shot') {
    foe.reload = 1;
    for (const [x, y] of intent.cells) {
      if (p.x === x && p.y === y) {
        const n = hurtPlayer(game, intent.dmg, cause);
        say(game, `The ${def.name} ${def.verb} you for ${n}.`, 'bad');
        return;
      }
      const other = foeAt(game.region, x, y);
      if (other && other !== foe) {
        say(game, `The ${def.name}'s stone hits the ${nameOf(other)} instead!`, 'good');
        hurtFoe(game, other, intent.dmg, 'is felled by a stray stone');
        return;
      }
    }
    say(game, `The ${def.name}'s stone clatters off the rocks.`);
    return;
  }
  // A charge: run the marked line until something stops it.
  const [dx, dy] = intent.dir;
  for (const [x, y] of intent.cells) {
    if (p.x === x && p.y === y) {
      if (p.braced && p.gear.spear) {
        killFoe(game, foe, 'runs onto your braced spear');
        return;
      }
      const n = hurtPlayer(game, intent.dmg, cause);
      say(game, `The ${def.name} ${def.verb} you for ${n} and throws you back!`, 'bad');
      knockPlayer(game, dx, dy, cause);
      foe.stun = 1;
      return;
    }
    const other = foeAt(game.region, x, y);
    if (other && other !== foe) {
      say(game, `The ${def.name} tramples the ${nameOf(other)}!`, 'good');
      hurtFoe(game, other, intent.dmg, `is trampled by the ${def.name}`);
      foe.stun = 1;
      return;
    }
    foe.x = x;
    foe.y = y;
    if (tileAt(game, x, y).fall) {
      killFoe(game, foe, 'charges over the edge into the chasm');
      return;
    }
  }
  foe.stun = 2;
  say(game, `The ${def.name} charges past and staggers, dazed.`, 'good');
}

/**
 * The adventurer acts. Returns { spent, travel } where `spent` says a turn passed and `travel` is
 * the way out stepped onto, if any. Bumps into the hermit, markers, sites and the hearth come back
 * as { bump: tile } for game.js to handle.
 */
export function playerAct(game, action) {
  const p = game.player;
  const region = game.region;
  p.braced = false;
  if (action.type === 'wait') return { spent: true };
  if (action.type === 'brace') {
    if (!p.gear.shield && !p.gear.spear) {
      say(game, 'You need a shield or a spear to brace.');
      return { spent: false };
    }
    p.braced = true;
    say(game, p.gear.spear ? 'You set your spear and brace.' : 'You raise your shield and brace.');
    return { spent: true };
  }
  if (action.type === 'herb') {
    if (p.herbs <= 0 || p.hp >= p.maxHp) {
      say(game, p.herbs <= 0 ? 'You have no herbs.' : 'You are not hurt.');
      return { spent: false };
    }
    p.herbs -= 1;
    p.hp = Math.min(p.maxHp, p.hp + HERB.heal);
    say(game, `You chew snowbloom herbs: +${HERB.heal} health.`, 'good');
    return { spent: true };
  }
  const { dx, dy } = action;
  const tx = p.x + dx;
  const ty = p.y + dy;
  if (action.type === 'sling') {
    if (!p.gear.sling) return { spent: false };
    for (let k = 1; k <= 7; k += 1) {
      const x = p.x + dx * k;
      const y = p.y + dy * k;
      if (!inMap(x, y) || !tileAt(game, x, y).clear) break;
      const foe = foeAt(region, x, y);
      if (foe) {
        const aimed = foe.intent !== null;
        foe.intent = null;
        say(game, `Your sling stone cracks the ${nameOf(foe)}${aimed ? ' and spoils its aim' : ''}.`, 'good');
        hurtFoe(game, foe, 1, 'drops to your sling');
        return { spent: true };
      }
    }
    say(game, 'Nothing to sling at that way.');
    return { spent: false };
  }
  const foe = foeAt(region, tx, ty);
  if (action.type === 'shove') {
    if (!foe) {
      say(game, 'Nothing there to shove.');
      return { spent: false };
    }
    if (MONSTERS[foe.kind].heavy) {
      say(game, `The ${nameOf(foe)} is far too heavy to shove.`, 'warn');
      return { spent: false };
    }
    if (p.winded > 0) {
      say(game, `You are still winded from your last shove (${p.winded} more turn${p.winded > 1 ? 's' : ''}).`, 'warn');
      return { spent: false };
    }
    shoveFoe(game, foe, dx, dy);
    p.winded = SHOVE_WIND + 1;
    return { spent: true };
  }
  // A move: bump-attack a foe, reach past an empty cell with the spear, or step.
  let target = foe;
  if (!target && p.gear.spear && inMap(tx + dx, ty + dy) && tileAt(game, tx, ty).clear) target = foeAt(region, tx + dx, ty + dy);
  if (target) {
    const dmg = playerDamage(p);
    say(game, `You strike the ${nameOf(target)} for ${dmg}${target === foe ? '' : ' with your spear'}.`);
    hurtFoe(game, target, dmg, 'falls');
    const scared = target.hp > 0 && p.gear.torch && MONSTERS[target.kind].ai !== 'troll' && MONSTERS[target.kind].ai !== 'slinger';
    if (scared) {
      target.fear = 3;
      target.intent = null;
      say(game, `Your torch sends the ${nameOf(target)} running.`, 'good');
    }
    return { spent: true };
  }
  if (!inMap(tx, ty)) return { spent: false };
  const t = tileAt(game, tx, ty);
  if (t.bump) return { spent: false, bump: { tile: region.tiles[idx(tx, ty)], x: tx, y: ty } };
  if (t.exit) return { spent: false, travel: region.exits.find((e) => e.cells.some(([x, y]) => x === tx && y === ty)) };
  if (t.walk === false) return { spent: false };
  if (t.walk === 'crampons' && !p.gear.crampons) {
    say(game, 'The ice slope is glass-smooth. You need crampons to climb it.', 'warn');
    return { spent: false };
  }
  if (t.walk === 'rope' && !p.gear.rope) {
    say(game, 'A sheer chasm. Without a rope you cannot cross it.', 'warn');
    return { spent: false };
  }
  p.x = tx;
  p.y = ty;
  if (t.slick && !p.gear.crampons) {
    const end = slide(game, tx, ty, dx, dy, (x, y) => tileAt(game, x, y).walk === true && !tileAt(game, x, y).exit && !foeAt(region, x, y));
    p.x = end.x;
    p.y = end.y;
    say(game, 'You skid across the sheet ice!', 'warn');
  }
  return { spent: true, moved: true };
}

/** The foes' turn: intents strike, stunned foes recover, the rest think. */
export function foesTurn(game) {
  const region = game.region;
  const p = game.player;
  let dist = null;
  let ghostDist = null;
  for (const foe of region.foes) {
    if (foe.hp <= 0 || game.dead) continue;
    if (foe.asleep) {
      if (Math.max(Math.abs(foe.x - p.x), Math.abs(foe.y - p.y)) <= 2) {
        foe.asleep = false;
        say(game, `The ${nameOf(foe)} wakes, snorting frost!`, 'warn');
      }
      continue;
    }
    if (foe.stun > 0) {
      foe.stun -= 1;
      continue;
    }
    if (foe.intent) {
      strike(game, foe);
      continue;
    }
    const ghost = !!MONSTERS[foe.kind].ghost;
    if (ghost) ghostDist ??= distanceMap(region, p.x, p.y, true);
    else dist ??= distanceMap(region, p.x, p.y, false);
    think(game, foe, ghost ? ghostDist : dist);
  }
  region.foes = region.foes.filter((f) => f.hp > 0);
  p.braced = false;
  if (p.winded > 0) p.winded -= 1;
}

/** The gear name, for messages. */
export const gearName = (kind) => (kind === 'herb' ? HERB.name : GEAR[kind].name);
