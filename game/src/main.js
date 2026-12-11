// Boot: read ?seed=N (else a fresh random seed), show the title, then play one keyboard turn per
// key press until the run ends. ?shot=fight|goal|return|end (with &seed=N) stages that scene with
// the real rules instead, draws it once and sets window.__shotReady for a screenshot.

import { BEST_KEY } from './config.js';
import { act, newGame } from './game.js';
import { readKey } from './input.js';
import { bottomHtml, endHtml, mapHtml, sideHtml, titleHtml, topHtml } from './render.js';
import { stageShot } from './shots.js';

const params = new URLSearchParams(window.location.search);
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const shot = params.get('shot');
const randomSeed = () => Math.floor(Math.random() * 99999) + 1;

const el = (id) => document.getElementById(id);
let game = newGame(Number.isInteger(seedParam) && seedParam > 0 ? seedParam : randomSeed());
let screen = 'title';
let aiming = false;

/** Draw everything for the current screen. */
function draw() {
  el('top').innerHTML = topHtml(game);
  el('map').innerHTML = mapHtml(game);
  el('side').innerHTML = sideHtml(game);
  el('bottom').innerHTML = bottomHtml(game, aiming);
  const overlay = el('overlay');
  overlay.innerHTML = screen === 'title' ? titleHtml(game) : screen === 'over' ? endHtml(game) : '';
  overlay.hidden = screen === 'play';
}

/** Fit the fixed 1280x800 screen into the window. */
function fit() {
  const s = Math.min(window.innerWidth / 1280, window.innerHeight / 800);
  el('screen').style.transform = `scale(${s})`;
}

function remember() {
  try {
    const best = JSON.parse(window.localStorage.getItem(BEST_KEY) ?? '{"wins":0,"runs":0}');
    best.runs += 1;
    if (game.won) best.wins += 1;
    window.localStorage.setItem(BEST_KEY, JSON.stringify(best));
  } catch {
    // Storage may be off (a private window): the tally then lasts this visit only.
  }
}

function onKey(event) {
  const k = readKey(event);
  if (screen !== 'play') {
    if (k.cmd === 'confirm' && screen === 'title') screen = 'play';
    else if ((k.cmd === 'confirm' || k.key === 'n') && (screen === 'over' || k.key === 'n')) {
      game = newGame(randomSeed());
      screen = 'title';
    } else if (k.key === 'r' && screen === 'over') {
      game = newGame(game.seed);
      screen = 'play';
    } else return;
    event.preventDefault();
    draw();
    return;
  }
  let action = null;
  if (k.dir) {
    const [dx, dy] = k.dir;
    action = aiming ? { type: 'sling', dx, dy } : { type: k.shove ? 'shove' : 'move', dx, dy };
    aiming = false;
  } else if (k.cmd === 'sling') {
    aiming = !!game.player.gear.sling && !aiming;
    if (!game.player.gear.sling) game.log.push({ text: 'You have no sling.', tone: '' });
  } else if (k.cmd === 'cancel') aiming = false;
  else if (k.cmd === 'brace') action = { type: 'brace' };
  else if (k.cmd === 'herb') action = { type: 'herb' };
  else if (k.cmd === 'wait') action = { type: 'wait' };
  else if (!k.cmd) return;
  event.preventDefault();
  if (action) act(game, action);
  if (game.over) {
    screen = 'over';
    remember();
  }
  draw();
}

if (shot) {
  const staged = stageShot(shot, Number.isInteger(seedParam) ? seedParam : 1);
  game = staged.game;
  screen = staged.screen;
  draw();
  window.__shotReady = true;
} else {
  window.addEventListener('keydown', onKey);
  window.addEventListener('resize', fit);
  fit();
  draw();
}
