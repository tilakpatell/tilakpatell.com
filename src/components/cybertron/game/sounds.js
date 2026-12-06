// What Cybertron's world sounds like: the truck's engine following its
// speed (and the servos' whine as a robot), the transformation's own sound,
// blasters, hits, booms, energon picked up, the Decepticons' fire, and a
// mission's beats (taken, a step on, a beacon, the clock, down and up). All
// of it the site's own synthesised sounds (lib/sfx, games/gameAudio) and
// clips (lib/clips), nothing new to download.

import { audioContext } from '../../../lib/audio';

export function createSounds() {
  let engine = null;
  let sfx = null;
  let ga = null;
  let clips = null;
  // (loaded on the first sound, inside a click or a key, so they can play)
  const ready = () => {
    if (!audioContext()) return false;
    if (!sfx) {
      import('../../../lib/sfx').then((m) => (sfx = m));
      import('../../games/gameAudio').then((m) => {
        ga = m;
        engine = m.engine({ diesel: true });
      });
      import('../../../lib/clips').then((m) => (clips = m));
    }
    return true;
  };
  let lastFoe = 0;
  return {
    wake: ready,
    engine(state) {
      engine?.set(state);
    },
    transform() {
      if (ready()) clips?.playClip('transform');
    },
    blaster(mine) {
      if (!ready()) return;
      if (mine) sfx?.laser();
      else {
        const now = performance.now();
        if (now - lastFoe > 120) {
          lastFoe = now;
          ga?.zap();
        }
      }
    },
    hit() {
      if (ready()) sfx?.hit();
    },
    boom(big = false) {
      if (ready()) (big ? sfx?.boom : sfx?.blast)?.();
    },
    pickup() {
      if (ready()) ga?.energon();
    },
    jump() {
      if (ready()) ga?.servoJump();
    },
    bridge() {
      if (ready()) sfx?.bridge();
    },
    done() {
      if (ready()) sfx?.fanfare();
    },
    boss() {
      if (ready()) ga?.bossSting();
    },
    // a mission's own beats: taken, a step on, a beacon through, the last
    // seconds of a step against the clock, out of time; and him going down,
    // getting up, and someone speaking
    start() {
      if (ready()) ga?.gadget();
    },
    step() {
      if (ready()) sfx?.ding();
    },
    gate() {
      if (ready()) ga?.seed();
    },
    tick() {
      if (ready()) ga?.tick();
    },
    failed() {
      if (ready()) ga?.timeUp();
    },
    down() {
      if (ready()) ga?.powerDown();
    },
    up() {
      if (ready()) ga?.servoJump();
    },
    talk() {
      if (ready()) sfx?.beeps();
    },
    boost() {
      if (ready()) ga?.boost();
    },
    dispose() {
      engine?.stop();
    },
  };
}
