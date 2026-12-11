// Every tuning number, glyph and colour of When the Mountain Calls in one place. The other files
// read these tables and never hard-code a glyph or a damage figure of their own.

/** One region's map, in cells. */
export const MAP_W = 56;
export const MAP_H = 20;

/** The player's starting and maximum health. */
export const PLAYER_HP = 12;

/** How far the adventurer sees outdoors, in a blizzard (after the mountain calls), and by lantern. */
export const VISION = { clear: 9, blizzard: 6, lantern: 6 };

/** Turns a shove leaves the adventurer winded, unable to shove again. */
export const SHOVE_WIND = 2;

/** Health restored the first time the adventurer reaches a region (a sheltered rest at its edge). */
export const REST_HEAL = 2;

/**
 * The ground. `walk` is true, false, or the gear that lets the adventurer cross it; `clear` says
 * whether light and sight pass. Monsters walk only where `walk` is plainly true.
 */
export const TERRAIN = {
  floor: { ch: '.', fg: '#8b93a1', name: 'trail', walk: true, clear: true },
  grass: { ch: '.', fg: '#6f9a55', name: 'alpine grass', walk: true, clear: true },
  firn: { ch: '.', fg: '#b4c3d4', name: 'old snow', walk: true, clear: true },
  snow: { ch: '*', fg: '#ffffff', name: 'fresh snow', walk: true, clear: true },
  rock: { ch: '#', fg: '#9a8b78', name: 'rock', walk: false, clear: false },
  peak: { ch: '^', fg: '#6c7385', name: 'mountainside', walk: false, clear: false },
  tree: { ch: '♣', fg: '#3f8a4f', name: 'pine', walk: false, clear: false },
  water: { ch: '≈', fg: '#3d8bd6', name: 'torrent', walk: false, clear: true },
  ice: { ch: '~', fg: '#9fe3ff', name: 'sheet ice', walk: true, clear: true, slick: true },
  slope: { ch: '≡', fg: '#e6f7ff', name: 'ice slope', walk: 'crampons', clear: true },
  chasm: { ch: '░', fg: '#8576d6', name: 'chasm', walk: 'rope', clear: true, fall: true },
  bridge: { ch: '=', fg: '#b8844a', name: 'rope bridge', walk: true, clear: true },
  ledge: { ch: '^', fg: '#f2f6fb', name: 'snowbound ledge', walk: false, clear: false },
  rubble: { ch: '%', fg: '#c9a36b', name: 'avalanche rubble', walk: false, clear: false },
  hut: { ch: '#', fg: '#b07a45', name: 'timber wall', walk: false, clear: false },
  hearth: { ch: '⌂', fg: '#ffcf5a', name: 'Larchford hearth', walk: false, clear: true, bump: 'hearth' },
  hermit: { ch: '?', fg: '#ffe066', name: 'the hermit', walk: false, clear: true, bump: 'hermit' },
  marker: { ch: '†', fg: '#c7b28a', name: 'trail marker', walk: false, clear: true, bump: 'marker' },
  site: { ch: 'Ω', fg: '#ffd166', name: 'quest site', walk: false, clear: true, bump: 'site' },
  spent: { ch: 'Ω', fg: '#6b6250', name: 'opened site', walk: false, clear: true },
  exit: { ch: '>', fg: '#7ee0a0', name: 'way on', walk: true, clear: true, exit: true },
};

/** Arrows drawn on a region's way out, by the side it leaves from. */
export const EXIT_GLYPH = { N: '↑', S: '↓', E: '→', W: '←' };

/**
 * Gear found in the pass. `gate` gear opens one kind of ground; the rest changes how fights go.
 * `uses` is shown in the panel, `key` the key that uses it (if any).
 */
export const GEAR = {
  crampons: { ch: ']', fg: '#d8f3ff', name: 'Crampons', gate: 'slope', uses: 'climb ice slopes; no skidding on ice' },
  rope: { ch: '§', fg: '#e0b070', name: 'Rope', gate: 'chasm', uses: 'cross chasms; a fall becomes a catch' },
  lantern: { ch: '¤', fg: '#ffd27a', name: 'Lantern', gate: 'dark', uses: 'see in the Hollow Caves' },
  axe: { ch: '(', fg: '#cfd6e0', name: 'Ice axe', uses: 'bump attacks deal 2' },
  spear: { ch: '/', fg: '#e8d7a8', name: 'Spear', uses: 'hit foes 2 cells away; [c] brace kills a charging ram' },
  shield: { ch: '[', fg: '#a7b8c8', name: 'Shield', uses: '[c] brace: halve a hit, no knockback' },
  sling: { ch: ')', fg: '#d9a86c', name: 'Sling', uses: '[f]+dir: 1 dmg at range, cancels a foe\'s windup' },
  torch: { ch: '!', fg: '#ff9a3c', name: 'Torch', uses: 'your hits scare wolves and beasts off for 3 turns' },
};

/** Herbs are a stack, not gear: each heals this much. */
export const HERB = { ch: '+', fg: '#7fe07f', name: 'Snowbloom herbs', heal: 4 };

/**
 * Foes. Every foe telegraphs: on one turn it marks the cells it will strike (drawn red on the map),
 * on its next turn it strikes whatever stands there. `heavy` foes cannot be shoved.
 */
export const MONSTERS = {
  wolf: { ch: 'w', fg: '#c8ccd4', name: 'grey wolf', hp: 3, dmg: 2, ai: 'wolf', verb: 'bites' },
  slinger: { ch: 's', fg: '#ff9f5a', name: 'pass bandit', hp: 2, dmg: 2, ai: 'slinger', verb: 'slings a stone at', range: 7 },
  ram: { ch: 'r', fg: '#e3c48f', name: 'mountain ram', hp: 4, dmg: 3, ai: 'ram', verb: 'rams', range: 6 },
  troll: { ch: 'T', fg: '#7fc97f', name: 'scree troll', hp: 7, dmg: 4, ai: 'troll', verb: 'sweeps its club at', heavy: true, slow: true },
  wraith: { ch: 'W', fg: '#bfefff', name: 'frost wraith', hp: 2, dmg: 2, ai: 'wraith', verb: 'chills', ghost: true },
  whelp: { ch: 'h', fg: '#ff7a6b', name: 'ash whelp', hp: 2, dmg: 2, ai: 'wolf', verb: 'claws' },
  beast: { ch: 'B', fg: '#ff4d4d', name: 'the Old Horn', hp: 16, dmg: 4, ai: 'beast', verb: 'gores', heavy: true, range: 6 },
};

/** The three quests a seed can set; each has three sites in its goal region, one of them true. */
export const QUESTS = {
  relic: {
    title: 'Recover the Ember Crown',
    site: 'cairn',
    goal: 'Dig the true cairn on the summit, then carry the Crown home to Larchford.',
    done: 'Carry the Ember Crown home to the Larchford hearth.',
    thrall: 'wraith',
  },
  curse: {
    title: 'Break the Hoarfrost Curse',
    site: 'ward-stone',
    goal: 'Shatter the true ward-stone, then bring word home to Larchford.',
    done: 'The curse is broken. Bring word home to the Larchford hearth.',
    thrall: 'wraith',
  },
  beast: {
    title: 'Drive out the Old Horn',
    site: 'den',
    goal: 'Wake the beast in its true den and drive it off the mountain.',
    done: 'The Old Horn is gone. Bring word home to the Larchford hearth.',
    thrall: 'whelp',
  },
};

/** Where on its region's map each of the three quest sites stands, named for the clue. */
export const SITE_SIDES = ['west', 'centre', 'east'];

/** Colours the renderer uses for things that are not ground. */
export const COLOURS = {
  player: '#ffffff',
  danger: '#5c1414',
  dangerAim: '#4a2a08',
  changed: '#3b2c0a',
  remembered: '#3a404c',
  playerBg: '#24406a',
};

/** The localStorage key for the best result kept between visits. */
export const BEST_KEY = 'mountain-calls-best';
