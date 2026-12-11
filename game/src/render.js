// Drawing: the region map as coloured text (red cells are where foes will strike next turn, amber
// ground is what changed when the mountain called), the side panel (health, quest, clue, gear, the
// nine-region pass map, threats), the choices panel, the message log, and the title and end screens.

import { COLOURS, EXIT_GLYPH, GEAR, HERB, MAP_H, MAP_W, MONSTERS, QUESTS, TERRAIN, SITE_SIDES } from './config.js';
import { GRID } from './pass.js';
import { options } from './forecast.js';
import { clueText, siteName } from './quest.js';
import { visionRadius } from './fov.js';

const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/** Mix a #rrggbb colour toward the background by `k` (0 keeps it, 1 is the background). */
function dim(hex, k) {
  const bg = [11, 13, 18];
  const c = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
  return `#${c.map((v, i) => Math.round(v + (bg[i] - v) * k).toString(16).padStart(2, '0')).join('')}`;
}

const span = (text, fg, bg, cls = '') => `<span${cls ? ` class="${cls}"` : ''} style="color:${fg}${bg ? `;background:${bg}` : ''}">${esc(text)}</span>`;

/** The cells each visible foe's intent will strike, with the colour to mark them. */
function dangerCells(game) {
  const marks = new Map();
  for (const foe of game.region.foes) {
    if (!foe.intent || foe.hp <= 0 || !game.visible[foe.y * MAP_W + foe.x]) continue;
    const colour = foe.intent.kind === 'shot' ? COLOURS.dangerAim : COLOURS.danger;
    for (const [x, y] of foe.intent.cells) if (!marks.has(y * MAP_W + x) || colour === COLOURS.danger) marks.set(y * MAP_W + x, colour);
  }
  return marks;
}

/** The map as HTML: one line per row, runs of one colour merged into one span. */
export function mapHtml(game) {
  const region = game.region;
  const p = game.player;
  const marks = dangerCells(game);
  const exitSide = new Map();
  for (const e of region.exits) for (const [x, y] of e.cells) exitSide.set(y * MAP_W + x, e.side);
  const items = new Map(region.items.map((it) => [it.xy[1] * MAP_W + it.xy[0], it.kind]));
  const foes = new Map(region.foes.filter((f) => f.hp > 0).map((f) => [f.y * MAP_W + f.x, f]));
  const lines = [];
  for (let y = 0; y < MAP_H; y += 1) {
    let line = '';
    let run = '';
    let runKey = '';
    let runFg = '';
    let runBg = '';
    const flush = () => {
      if (run) line += span(run, runFg, runBg);
      run = '';
    };
    for (let x = 0; x < MAP_W; x += 1) {
      const i = y * MAP_W + x;
      const seen = region.seen[i];
      const vis = game.visible[i];
      let ch = ' ';
      let fg = '#000000';
      let bg = '';
      if (seen) {
        const tile = region.tiles[i];
        const t = TERRAIN[tile];
        ch = t.exit ? EXIT_GLYPH[exitSide.get(i)] : t.ch;
        fg = vis ? t.fg : dim(t.fg, region.dark ? 0.75 : 0.62);
        if (region.changed[i]) bg = vis ? COLOURS.changed : dim(COLOURS.changed, 0.4);
        if (vis && items.has(i)) {
          const kind = items.get(i);
          ch = kind === 'herb' ? HERB.ch : GEAR[kind].ch;
          fg = kind === 'herb' ? HERB.fg : GEAR[kind].fg;
        }
      }
      if (vis && marks.has(i)) bg = marks.get(i);
      if (vis && foes.has(i)) {
        const foe = foes.get(i);
        ch = MONSTERS[foe.kind].ch;
        fg = foe.asleep ? dim(MONSTERS[foe.kind].fg, 0.4) : MONSTERS[foe.kind].fg;
      }
      if (x === p.x && y === p.y) {
        ch = '@';
        fg = COLOURS.player;
        bg = marks.has(i) ? '#8a1c1c' : COLOURS.playerBg;
      }
      const key = `${fg}|${bg}`;
      if (key !== runKey) {
        flush();
        runKey = key;
        runFg = fg;
        runBg = bg;
      }
      run += ch;
    }
    flush();
    lines.push(line);
  }
  return lines.join('\n');
}

/** A bar of `n` of `max` blocks. */
function bar(n, max, width) {
  const full = Math.max(0, Math.round((n / max) * width));
  return '█'.repeat(full) + '░'.repeat(width - full);
}

/** The nine-region pass map: trail links, gates, ledges, the current region and the goal. */
export function passMapHtml(game) {
  const W = 26;
  const H = 5;
  const cells = Array.from({ length: H }, () => Array.from({ length: W }, () => [' ', '#3a404c']));
  const put = (x, y, ch, fg) => {
    cells[y][x] = [ch, fg];
  };
  const at = (r) => [GRID[r][0] * 9 + 1, GRID[r][1] * 2];
  const gateGlyph = { slope: ['≡', TERRAIN.slope.fg, 'crampons'], chasm: ['░', '#9b8fd6', 'rope'], dark: ['¤', GEAR.lantern.fg, 'lantern'] };
  for (const link of game.plan.links) {
    const [ax, ay] = at(link.a);
    const [bx, by] = at(link.b);
    let ch;
    let fg;
    if (link.buried) [ch, fg] = ['%', TERRAIN.rubble.fg];
    else if (link.kind === 'ledge') [ch, fg] = link.open ? ['║', '#ffb347'] : ['┆', '#5b6170'];
    else [ch, fg] = [ay === by ? '─' : '│', '#8b93a1'];
    if (ay === by) {
      const x0 = Math.min(ax, bx) + 3;
      for (let x = x0; x < x0 + 6; x += 1) put(x, ay, ch === '%' ? '%' : ay === by && ch !== '║' && ch !== '┆' ? '─' : ch, fg);
      if (link.gate && !link.buried) {
        const [g, gfg, need] = gateGlyph[link.gate];
        put(x0 + 2, ay, g, game.player.gear[need] ? gfg : '#ff5c5c');
        put(x0 + 3, ay, g, game.player.gear[need] ? gfg : '#ff5c5c');
      }
    } else {
      put(ax + 1, Math.min(ay, by) + 1, ch, fg);
      if (link.gate && !link.buried) {
        const [g, gfg, need] = gateGlyph[link.gate];
        put(ax + 1, Math.min(ay, by) + 1, g, game.player.gear[need] ? gfg : '#ff5c5c');
      }
    }
  }
  for (let r = 0; r < 9; r += 1) {
    const [x, y] = at(r);
    const reg = game.regions[r];
    const here = reg === game.region;
    const goal = r === game.plan.goal && game.quest.clue;
    const fg = here ? '#0b0d12' : goal ? '#ffd166' : reg.visited ? '#e6e9ef' : '#5b6170';
    put(x, y, here ? '[' : goal ? '«' : '[', fg);
    put(x + 1, y, String(r + 1), fg);
    put(x + 2, y, here ? ']' : goal ? '»' : ']', fg);
    if (here) for (const k of [0, 1, 2]) cells[y][x + k][2] = '#7ee0a0';
    if (game.called && reg.notes.length > 0 && r !== 0) cells[y][x + 2] = ['!', '#ffb347', here ? '#7ee0a0' : undefined];
  }
  return cells.map((row) => row.map(([ch, fg, bg]) => (bg ? span(ch, fg, bg) : span(ch, fg, ''))).join('')).join('\n');
}

/** What a foe is about to do, in words. */
function intentText(game, foe) {
  const def = MONSTERS[foe.kind];
  if (foe.asleep) return 'asleep in its den';
  if (foe.stun > 0) return 'dazed, loses a turn';
  if (foe.fear > 0) return 'fleeing your torch';
  if (foe.reload > 0) return 'reloading its sling';
  const i = foe.intent;
  if (!i) return def.slow && foe.tick % 2 === 1 ? 'lumbering, slow' : 'closing in';
  const onYou = i.cells.some(([x, y]) => x === game.player.x && y === game.player.y);
  if (i.kind === 'shot') return `aims a stone down the line (${i.dmg})${onYou ? ' — at you' : ''}`;
  if (i.kind === 'charge') return `will CHARGE ${['', ''][0]}${dirWord(i.dir)} (${i.dmg}, throws back)${onYou ? ' — at you' : ''}`;
  const what = def.ai === 'wraith' ? 'gathers a chill burst' : i.cells.length > 1 ? 'winds up a sweep' : `readies to ${def.verb.replace(/s$/, '')}`;
  return `${what} (${i.dmg})${onYou ? ' — at you' : ''}`;
}

const dirWord = ([dx, dy]) => (dy < 0 ? 'north' : dy > 0 ? 'south' : dx < 0 ? 'west' : 'east');

/** The side panel. */
export function sideHtml(game) {
  const p = game.player;
  const q = game.quest;
  const quest = QUESTS[game.plan.quest];
  const out = [];
  const hpColour = p.hp > p.maxHp / 2 ? '#7ee07e' : p.hp > 3 ? '#ffcc4d' : '#ff5c5c';
  out.push(`<div class="row"><span class="lbl">HEALTH</span> ${span(bar(Math.max(0, p.hp), p.maxHp, 12), hpColour, '')} <b>${Math.max(0, p.hp)}/${p.maxHp}</b> <span class="lbl">HERBS</span> ${span(`${HERB.ch}×${p.herbs}`, HERB.fg, '')}${p.braced ? ' <span class="tag">BRACED</span>' : ''} <span class="lbl">SHOVE</span> ${p.winded > 0 ? `<span class="bad">winded ${p.winded}</span>` : '<span class="ok">ready</span>'}</div>`);
  out.push(`<h3>QUEST <span class="dim">· seed ${game.seed}</span></h3><div class="quest">${esc(quest.title)}</div><div class="sub">${esc(q.done ? quest.done : quest.goal)}</div>`);
  if (q.clue) out.push(`<h3>TRUE CLUE <span class="ok">✓ the hermit</span></h3><div class="clue">${esc(clueText(game))}</div>`);
  else {
    const rumours = q.rumours.map((s) => `${siteName(game, s)}?`).join(', ');
    out.push(`<h3>CLUE <span class="bad">not found</span></h3><div class="sub">A hermit (?) on the pass knows the truth.${rumours ? ` Markers say: ${esc(rumours)} — unverified.` : ''}</div>`);
  }
  const gearRows = [];
  for (const kind of ['crampons', 'rope', 'lantern']) {
    const g = GEAR[kind];
    gearRows.push(p.gear[kind] ? `${span(g.ch, g.fg, '')} <b>${g.name}</b> <span class="sub">${esc(g.uses)}</span>` : `${span(g.ch, '#5b6170', '')} <span class="missing">${g.name}: not found — ${g.gate === 'slope' ? 'ice slopes' : g.gate === 'chasm' ? 'chasms' : 'the caves'} bar the way</span>`);
  }
  for (const kind of ['axe', 'spear', 'shield', 'sling', 'torch']) {
    if (!p.gear[kind]) continue;
    const g = GEAR[kind];
    gearRows.push(`${span(g.ch, g.fg, '')} <b>${g.name}</b> <span class="sub">${esc(g.uses)}</span>`);
  }
  out.push(`<h3>GEAR</h3><div class="gear">${gearRows.join('<br>')}</div>`);
  out.push(`<h3>THE PASS <span class="dim">· ${game.called ? '<span class="call">changed: the mountain called</span>' : 'nine regions'}</span></h3><div class="passmap"><pre>${passMapHtml(game)}</pre><div class="legend">${span('≡', TERRAIN.slope.fg, '')} crampons ${span('░', '#9b8fd6', '')} rope ${span('¤', GEAR.lantern.fg, '')} lantern<br>${span('┆', '#5b6170', '')} snowbound ledge<br>${span('«»', '#ffd166', '')} goal ${span('!', '#ffb347', '')} changed<br>red gate: gear missing</div></div>`);
  const threats = game.region.foes.filter((f) => f.hp > 0 && game.visible[f.y * MAP_W + f.x]);
  threats.sort((a, b) => (b.intent ? 1 : 0) - (a.intent ? 1 : 0));
  if (threats.length > 0) {
    const rows = threats.slice(0, 4).map((f) => {
      const def = MONSTERS[f.kind];
      return `${span(def.ch, def.fg, '')} ${esc(def.name)} <span class="dim">${f.hp}hp</span> — <span class="${f.intent ? 'warnt' : 'sub'}">${esc(intentText(game, f))}</span>`;
    });
    if (threats.length > 4) rows.push(`<span class="dim">…and ${threats.length - 4} more</span>`);
    out.push(`<h3>THREATS IN SIGHT <span class="dim">· red cells: struck next turn</span></h3><div class="threats">${rows.join('<br>')}</div>`);
  }
  return out.join('');
}

/** The choices panel and the log. */
export function bottomHtml(game, aiming) {
  const opts = game.over ? [] : options(game, 6);
  let left;
  if (aiming) left = '<h3>SLING</h3><div class="sub">Choose a direction to loose a stone (Esc cancels).</div>';
  else if (game.over) {
    left = `<h3>THE RUN IS OVER</h3><div class="sub">${esc(game.won ? 'The deed is done and the pass is behind you.' : 'Death ends the run: the pass keeps what it takes. A new seed builds a new mountain.')}</div><div class="sub">Enter — a new seed · R — this seed again</div>`;
  } else if (opts.length > 0) {
    left = `<h3>YOUR CHOICES THIS TURN <span class="dim">· the real rules, played one turn ahead</span></h3>${opts.map((o) => `<div class="opt ${o.tone}"><span class="key">${esc(o.label)}</span> <span class="res">${esc(o.text)}</span></div>`).join('')}`;
  } else {
    const r = game.region;
    left = `<h3>REGION ${r.id + 1} OF 9 · ${esc(r.name.toUpperCase())}</h3><div class="sub">${esc(regionBlurb(game))}</div>`;
  }
  const log = game.log.slice(-7).map((l) => `<div class="msg ${l.tone}">${esc(l.text)}</div>`).join('');
  return `<div id="options">${left}</div><div id="log"><h3>LOG <span class="dim">· turn ${game.turn}</span></h3>${log}</div>`;
}

function regionBlurb(game) {
  const r = game.region;
  const parts = [];
  if (r.dark) parts.push('Pitch-black caves: your lantern lights a small ring.');
  if (game.called) parts.push(`Blizzard: you see ${visionRadius(game)} cells.`);
  if (r.notes.length > 0 && game.called) parts.push(...r.notes);
  if (r.id === game.plan.goal && game.quest.clue && !game.quest.done) parts.push(`The true site is ${siteName(game, SITE_SIDES[game.plan.trueSite])}.`);
  if (parts.length === 0) parts.push('No foe in sight. Red cells mark where a foe will strike next turn; every fight lists your choices here.');
  return parts.join(' ');
}

/** The top bar. */
export function topHtml(game) {
  const r = game.region;
  return `<span class="title">WHEN THE MOUNTAIN CALLS</span><span>SEED <b>${game.seed}</b></span><span>REGION <b>${r.id + 1}/9</b> · ${esc(r.name)}</span><span>TURN <b>${game.turn}</b></span>${game.called ? '<span class="call">THE MOUNTAIN HAS CALLED · RETURN TO LARCHFORD</span>' : ''}`;
}

/** The title screen, shown over the map. */
export function titleHtml(game) {
  const quest = QUESTS[game.plan.quest];
  const art = [
    '                    /\\',
    '               /\\  /  \\    /\\',
    '              /  \\/ ^^ \\  /  \\',
    '         /\\  / ^^  \\    \\/ ^^ \\',
    '        /  \\/       \\    \\     \\',
    '   ____/ @  \\  ♣  ♣  \\    \\  ♣  \\____',
  ].join('\n');
  return `<div class="card"><pre class="art">${esc(art)}</pre><div class="big">WHEN THE MOUNTAIN CALLS</div><div class="sub">An ASCII roguelike of one adventurer, nine regions and the gear you carry.</div><div class="quest">Seed ${game.seed}: ${esc(quest.title)}</div><div class="sub">${esc(quest.goal)}</div><div class="keys">Enter — begin · N — another seed<br>Move: arrows / hjkl yubn / numpad · Shift+dir: shove · f+dir: sling · c: brace · q: herbs · . wait</div></div>`;
}

/** The end screen, shown over the map. */
export function endHtml(game) {
  const o = game.outcome;
  const kills = game.tally.kills.length;
  const visited = game.regions.filter((r) => r.visited).length;
  const gear = game.gearFound.map((k) => GEAR[k].name).join(', ') || 'none';
  return `<div class="card ${o.won ? 'won' : 'lost'}"><div class="big">${esc(o.headline)}</div><div class="detail">${esc(o.detail)}</div><table class="stats"><tr><td>Seed</td><td>${game.seed}</td></tr><tr><td>Quest</td><td>${esc(QUESTS[game.plan.quest].title)} — ${game.quest.done ? 'deed done' : 'deed not done'}</td></tr><tr><td>True clue</td><td>${game.quest.clue ? 'found' : 'never found'}${game.quest.wrong ? ` · ${game.quest.wrong} false site${game.quest.wrong > 1 ? 's' : ''} opened` : ''}</td></tr><tr><td>Regions</td><td>${visited} of 9 reached</td></tr><tr><td>Foes beaten</td><td>${kills}</td></tr><tr><td>Gear</td><td>${esc(gear)}</td></tr><tr><td>Turns</td><td>${game.turn}</td></tr></table><div class="credit">Credits — an original roguelike; every tile is a text glyph its own code draws (no art pack) · type: DejaVu Sans Mono</div><div class="keys">Enter — a new seed · R — this seed again</div></div>`;
}
