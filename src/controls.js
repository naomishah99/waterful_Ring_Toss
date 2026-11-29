// The jet buttons: on-screen (multi-touch, so both can be held at once) and
// keyboard for testing on a laptop (A = left, L = right, R = reset).
import { BUTTONS, CONTROLS_AREA, JETS, RESET_KEY } from './config.js';

// Each button sits under its nozzle
export const buttonLayout = JETS.nozzles.map(({ x }) => ({
  x,
  y: CONTROLS_AREA.y + CONTROLS_AREA.height / 2 - 6,
  size: BUTTONS.size,
}));

const KEYS = { a: 0, l: 1 };

// `jets` gets press(i) / release(i); `onReset` runs when the Reset key is tapped.
// `resetHeld()` tells the renderer to draw the Reset key pushed in.
export function setupControls({ canvas, view, jets, onReset }) {
  let resetPointer = null;
  const pointerToButton = new Map(); // pointerId -> button index
  const pressedBy = buttonLayout.map(() => new Set()); // button -> sources holding it

  function hold(i, source) {
    if (pressedBy[i].size === 0) jets.press(i);
    pressedBy[i].add(source);
  }
  function letGo(i, source) {
    pressedBy[i].delete(source);
    if (pressedBy[i].size === 0) jets.release(i);
  }

  canvas.addEventListener('pointerdown', (e) => {
    const p = view.toWorld(e.clientX, e.clientY);
    const i = buttonLayout.findIndex(
      (b) => Math.hypot(p.x - b.x, p.y - b.y) < BUTTONS.hitRadius,
    );
    if (i === -1) {
      const r = RESET_KEY;
      if (Math.abs(p.x - r.x) < r.width / 2 + 10 && Math.abs(p.y - r.y) < r.height / 2 + 10) {
        e.preventDefault();
        resetPointer = e.pointerId;
      }
      return;
    }
    e.preventDefault();
    pointerToButton.set(e.pointerId, i);
    hold(i, `p${e.pointerId}`);
  });

  function pointerEnd(e) {
    if (e.pointerId === resetPointer) {
      resetPointer = null;
      if (e.type === 'pointerup') onReset?.();
      return;
    }
    const i = pointerToButton.get(e.pointerId);
    if (i === undefined) return;
    pointerToButton.delete(e.pointerId);
    letGo(i, `p${e.pointerId}`);
  }
  canvas.addEventListener('pointerup', pointerEnd);
  canvas.addEventListener('pointercancel', pointerEnd);

  window.addEventListener('keydown', (e) => {
    if (e.key.toLowerCase() === 'r' && !e.repeat) onReset?.();
    const i = KEYS[e.key.toLowerCase()];
    if (i === undefined || e.repeat) return;
    hold(i, 'key');
  });
  window.addEventListener('keyup', (e) => {
    const i = KEYS[e.key.toLowerCase()];
    if (i !== undefined) letGo(i, 'key');
  });

  // If the app loses focus mid-press, don't leave a button stuck down
  window.addEventListener('blur', () => {
    resetPointer = null;
    pointerToButton.clear();
    pressedBy.forEach((set, i) => {
      set.clear();
      jets.release(i);
    });
  });

  return { resetHeld: () => resetPointer !== null };
}
