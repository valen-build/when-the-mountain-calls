// The keyboard: each key press becomes one command. Directions come from the arrows, the numpad
// and the h j k l y u b n keys; Shift with a direction shoves; f then a direction slings.

const DIRECTION_KEYS = {
  ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0],
  k: [0, -1], j: [0, 1], h: [-1, 0], l: [1, 0], y: [-1, -1], u: [1, -1], b: [-1, 1], n: [1, 1],
  Numpad8: [0, -1], Numpad2: [0, 1], Numpad4: [-1, 0], Numpad6: [1, 0],
  Numpad7: [-1, -1], Numpad9: [1, -1], Numpad1: [-1, 1], Numpad3: [1, 1],
  Home: [-1, -1], PageUp: [1, -1], End: [-1, 1], PageDown: [1, 1],
};

/**
 * Turn a keydown event into a command: { dir: [dx, dy], shove } for a direction, or
 * { cmd: 'sling' | 'brace' | 'herb' | 'wait' | 'confirm' | 'cancel' }. `key` is always the
 * lower-case key, for the title and end screens (N for a new seed, R for the same one).
 */
export function readKey(event) {
  const key = event.key.length === 1 ? event.key.toLowerCase() : event.key;
  const code = event.code ?? '';
  const dir = DIRECTION_KEYS[code.startsWith('Numpad') && DIRECTION_KEYS[code] ? code : key];
  if (dir) return { dir, shove: event.shiftKey, key };
  const cmd = { Escape: 'cancel', f: 'sling', c: 'brace', q: 'herb', '.': 'wait', ' ': 'wait', Clear: 'wait', Enter: 'confirm' }[key]
    ?? (code === 'Numpad5' ? 'wait' : null);
  return { cmd, key };
}
