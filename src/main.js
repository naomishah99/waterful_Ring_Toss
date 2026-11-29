// Step 9: visual design. The game lives inside a handheld console: the LCD
// shows messages and you press the console's keys to start and carry on.
// Debug tools only with ?debug in the URL; the Tune panel with ?debug or ?tune.
import Matter from 'matter-js';
import '@fontsource/vt323';
import { RING } from './config.js';
import { createView } from './view.js';
import { createWorld } from './world.js';
import { startLoop } from './loop.js';
import { drawScene } from './render.js';
import { createDevice3D } from './device3d.js';
import { drawDebug } from './debugRender.js';
import { createBubbles } from './bubbles.js';
import { spawnRings } from './rings.js';
import { createWater } from './water.js';
import { createJets } from './jets.js';
import { setupControls, buttonLayout } from './controls.js';
import { createTilt } from './tilt.js';
import { createShake } from './shake.js';
import { createPegs, updateScoring, totalScored, resetScoring } from './pegs.js';
import { createGame } from './game.js';
import { createArcade } from './arcade.js';
import { createTuningPanel } from './tuningPanel.js';
import { setupDebugInput } from './debugInput.js';

const canvas = document.getElementById('game');
const status = document.getElementById('status');

const view = createView(canvas);
const { engine } = createWorld();
const pegs = createPegs(engine.world);
const water = createWater();
const jets = createJets();
const tilt = createTilt();
const shake = createShake();
const bubbles = createBubbles();
let rings = spawnRings(engine.world);

const device3d = createDevice3D({ canvas: document.getElementById('device3d'), view, buttons: buttonLayout });
const debugInput = setupDebugInput({ canvas, view, engine, getRings: () => rings });
const arcade = createArcade({ ringCount: RING.count });
const game = createGame({ ringCount: RING.count, onWin: () => bubbles.burst(1.3) });

// Motion sensors (tilt and shake). iPhones only allow asking for them from a
// tap or click, so this runs on the first one (or the first key on a laptop).
let sensorsRequested = false;
function ensureSensors() {
  if (sensorsRequested) return;
  sensorsRequested = true;
  tilt.enable().then((source) => {
    if (source === 'sensor') shake.start();
  });
}
canvas.addEventListener('click', ensureSensors);
canvas.addEventListener('touchend', ensureSensors);
window.addEventListener('keydown', ensureSensors);

// The jet keys either fire a jet or, while the LCD is waiting ("press a key"),
// start the next round. A key press used to start doesn't also fire a jet.
const swallowed = new Set();
const keys = {
  press(i) {
    if (arcade.keyToContinue(game)) {
      swallowed.add(i);
      startRound();
      return;
    }
    jets.press(i);
  },
  release(i) {
    if (swallowed.delete(i)) return;
    jets.release(i);
  },
};
function startRound() {
  newRound('floor');
  arcade.startedRound();
}
const controls = setupControls({
  canvas,
  view,
  jets: keys,
  onReset: () => {
    arcade.keyToContinue(game);
    startRound();
  },
});

// Start a fresh round with the rings placed by `mode` ('floor' or 'scatter')
function newRound(mode) {
  debugInput.releaseAll();
  resetScoring(pegs);
  water.reset();
  jets.reset();
  bubbles.reset();
  rings = spawnRings(engine.world, rings, mode);
  game.reset(jets.pressCount);
}

// Dragging/poking rings is a testing tool only: it isn't offered in the real
// game. Add ?debug to the URL to get the toggle.
const params = new URLSearchParams(location.search);
const debugAllowed = params.has('debug');
const tuning = createTuningPanel({
  'Re-level': () => tilt.relevel(),
  ...(debugAllowed && {
    'Drop rings from top': () => newRound('scatter'),
    'Debug: off': (e) => {
      debugInput.enabled = !debugInput.enabled;
      e.currentTarget.textContent = `Debug: ${debugInput.enabled ? 'on' : 'off'}`;
      status.classList.toggle('debug-on', debugInput.enabled);
    },
  }),
});
// The Tune panel is a developer tool; it would sit on top of the console
document.querySelector('.tune-toggle').hidden = !(debugAllowed || params.has('tune'));

startLoop({
  update(dt) {
    tilt.state.amount = tuning.tiltAmount;
    tilt.state.limit = (tuning.tiltLimit * Math.PI) / 180;
    tilt.update(dt / 1000);
    jets.update(dt / 1000);
    const jolt = shake.take();
    if (jolt.strength > 0) {
      water.shake(jolt.x * tuning.shakeStrength, jolt.y * tuning.shakeStrength, jolt.strength * tuning.shakeSwirl);
      bubbles.burst(jolt.strength);
    }
    water.step(tuning, jets.jets);
    water.applyToRings(rings, tuning, tilt.down());
    bubbles.step(jets.jets, water);
    Matter.Engine.update(engine, dt);
    updateScoring(rings, pegs);
    game.update(dt / 1000, jets.pressCount, totalScored(pegs));
    arcade.update(dt / 1000, game, totalScored(pegs), shake.state.level > 0);
  },
  render(stats) {
    const scored = totalScored(pegs);
    drawScene(view, engine, {
      pegs,
      jets: jets.jets,
      buttons: buttonLayout,
      bubbles: bubbles.list,
      down: tilt.down(),
      lcd: arcade.lines(game, scored),
    });
    device3d.update(jets.jets.map((j) => j.held), controls.resetHeld());
    if (debugInput.enabled) drawDebug(view, engine, { water });
    if (debugInput.enabled) {
      const tiltDeg = Math.round((tilt.state.angle * 180) / Math.PI);
      const keysHelp = tilt.state.source === 'keys' ? ' (arrows, space)' : '';
      status.textContent =
        `fps ${stats.fps}  ${game.state.phase}\n` +
        `tilt ${tiltDeg}° ${tilt.state.source}${keysHelp}\n` +
        `shakes ${shake.state.count} ${shake.state.level > 0 ? '~' : ''}\n` +
        `drag rings, or tap water to poke`;
    }
  },
});

// Exposed for testing from the browser console
window.game = { Matter, engine, pegs, water, jets, tilt, shake, bubbles, game, arcade, debugInput, get rings() { return rings; } };
