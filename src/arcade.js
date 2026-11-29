// Arcade flow and the LCD's text. The console is always on screen; instead of
// pop-up screens, the LCD tells you what's happening and you press one of the
// console's keys to carry on.
//
//   attract -> (press a key) -> round: ready -> playing -> won -> (press a key) -> round ...
//
// The LCD has a big top line (a message) and a small coloured stats line.
import { formatTime } from './game.js';

const BLINK = 0.55; // seconds per blink
const pressesText = (n) => `${n} ${n === 1 ? 'PRESS' : 'PRESSES'}`;

export function createArcade({ ringCount }) {
  const state = {
    mode: 'attract', // 'attract' until the first key press, then 'round'
  };
  let clock = 0;
  let toast = null; // short message { text, until }
  let lastScored = 0;

  function say(text, seconds = 1.8) {
    toast = { text, until: clock + seconds };
  }

  return {
    state,
    say,

    // A key was pressed while waiting (attract screen or after a win).
    // Returns true if the press was used to start/continue (so it shouldn't
    // also fire a jet).
    keyToContinue(game) {
      if (state.mode === 'attract' || game.state.phase === 'won') {
        state.mode = 'round';
        return true;
      }
      return false;
    },

    startedRound() {
      lastScored = 0;
      say('HOLD STILL... LEVEL SET :)', 2.2);
    },

    // Once per physics step
    update(dt, game, scored, shaking) {
      clock += dt;
      if (state.mode !== 'round' || game.state.phase === 'won') return;
      if (scored > lastScored) say(scored === ringCount - 1 ? 'ONE MORE TO GO!' : 'RING ON! :)');
      else if (scored < lastScored) say('OOPS, RING OFF :(');
      else if (shaking && (!toast || toast.until < clock)) say('SHAKE SHAKE SHAKE', 0.8);
      lastScored = scored;
    },

    // What the LCD shows right now: { title, stats: [{ text, color }], cursor }
    lines(game, scored) {
      const blinkOn = Math.floor(clock / BLINK) % 2 === 0;
      const { phase, time, presses } = game.state;
      const stats = [
        { text: formatTime(time), color: 'white' },
        { text: pressesText(presses), color: 'orange' },
        { text: `RINGS ${scored}/${ringCount}`, color: 'green' },
      ];

      if (state.mode === 'attract') {
        return {
          title: 'WATER RING TOSS',
          stats: [{ text: blinkOn ? 'PRESS A KEY TO START' : '', color: 'green' }],
          cursor: blinkOn,
        };
      }
      if (phase === 'won') {
        return {
          title: 'ALL RINGS ON! YOU WIN :D',
          stats: blinkOn
            ? [{ text: 'PRESS A KEY TO PLAY AGAIN', color: 'green' }]
            : [
                { text: formatTime(time), color: 'white' },
                { text: pressesText(presses), color: 'orange' },
              ],
          cursor: false,
        };
      }
      let title = 'PUMP TO PLAY';
      if (toast && toast.until > clock) title = toast.text;
      else if (phase === 'playing') title = 'GET EVERY RING ON A PEG';
      return { title, stats, cursor: blinkOn && phase === 'ready' };
    },
  };
}
