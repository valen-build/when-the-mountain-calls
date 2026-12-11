// The seed's one quest: the hermit's true clue, the trail markers' unreliable rumours, the three
// sites in the goal region (only one true), the deed itself and the way it ends at the hearth.

import { QUESTS, SITE_SIDES } from './config.js';
import { mountainCalls } from './changes.js';
import { placeGroup } from './foes.js';
import { idx } from './regionGen.js';
import { say } from './rules.js';

/** What the quest sites are called in this quest, e.g. 'the east cairn'. */
export function siteName(game, side) {
  return `the ${side} ${QUESTS[game.plan.quest].site}`;
}

const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);

/** The hermit's words: the true clue. */
export function clueText(game) {
  const plan = game.plan;
  const side = SITE_SIDES[plan.trueSite];
  const where = `region ${plan.goal + 1}, ${game.regions[plan.goal].name}`;
  if (plan.quest === 'relic') return `The Crown lies under ${siteName(game, side)} in ${where}. The other two are graves.`;
  if (plan.quest === 'curse') return `Only ${siteName(game, side)} in ${where} holds the curse. Break no other.`;
  return `The Old Horn sleeps in ${siteName(game, side)} of ${where}. The other dens are full of teeth.`;
}

/** The adventurer bumps something that is not a foe: the hermit, a marker, a site or the hearth. */
export function bumpThing(game, bump) {
  const q = game.quest;
  if (bump.tile === 'hermit') {
    if (!q.clue) say(game, 'The hermit looks up from his fire: "So the mountain calls you too."', 'call');
    q.clue = true;
    say(game, `Hermit: "${clueText(game)}"`, 'clue');
    return false;
  }
  if (bump.tile === 'marker') {
    const side = SITE_SIDES[game.region.rumourSide];
    if (!q.rumours.includes(side)) q.rumours.push(side);
    say(game, `A trail marker, carved by some earlier climber: "${siteName(game, side)}…?" It may be wrong.`, 'warn');
    return false;
  }
  if (bump.tile === 'hearth') {
    if (q.done) {
      game.won = true;
      return true;
    }
    say(game, `Elder Ysolde: "${QUESTS[game.plan.quest].goal}"`, 'clue');
    return false;
  }
  if (bump.tile === 'site') return openSite(game, bump.x, bump.y);
  return false;
}

/** Open a quest site: the true one does the deed, a false one wakes something. Spends a turn. */
function openSite(game, x, y) {
  const site = game.region.sites.find((s) => s.xy[0] === x && s.xy[1] === y);
  if (!site || site.opened) return false;
  site.opened = true;
  game.region.tiles[idx(x, y)] = 'spent';
  const kind = game.plan.quest;
  if (!site.true) {
    game.quest.wrong += 1;
    say(game, `${cap(siteName(game, site.side))} is false! The ground splits and frost wraiths claw out of it.`, 'bad');
    placeGroup(game.region, 'wraith', x, y + 1, 2);
    return true;
  }
  if (kind === 'beast') {
    const beast = game.region.foes.find((f) => f.kind === 'beast');
    if (beast) beast.asleep = false;
    say(game, 'You hammer on the den\'s stones. Out of the dark comes the Old Horn, awake and furious!', 'call');
    return true;
  }
  if (kind === 'relic') say(game, 'You dig through the true cairn and lift out the Ember Crown, warm as a coal.', 'good');
  else say(game, 'You shatter the true ward-stone. The Hoarfrost Curse breaks with a sound like river ice.', 'good');
  finishDeed(game);
  return true;
}

/** The deed is done: the quest turns homeward and the mountain calls. */
export function finishDeed(game) {
  if (game.quest.done) return;
  game.quest.done = true;
  game.quest.doneTurn = game.turn;
  mountainCalls(game);
}
