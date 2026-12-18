// The bay's three rings (docs/superpowers/specs/2026-12-17-combat-ux-and-ui-design.md, §6.2): the fighter coming home
// is told how its approach stands by three rings in the bay's mouth, drawn in the world's place on the screen, nested:
// its speed outermost, its angle to the axis within, its offset from the axis innermost. Each is in ink while its test
// passes and in the warning's colour when it does not. No words. The tests are the capital lane's
// (src/lib/capital/reading.js's bay.landing, on claude/capital-fight-reading, #3330): each { value, max }, passing at
// its max and under it. Strokes about the mouth's middle (`mouth.at`), in screen pixels over the sight's unit. Pure.
import { LOOK } from './look.js';

export const RINGS = Object.freeze({ order: ['speed', 'angle', 'off'], scale: [1, 0.72, 0.46] });

export const passes = (test) => Boolean(test) && test.value <= test.max;

export const ringsOf = ({ mouth, speed, angle, off }) => {
  if (!speed && !angle && !off) return [];
  if (!mouth?.width || !mouth?.height) return [];
  const tests = { speed, angle, off };
  return RINGS.order.map((k, i) => ({
    role: passes(tests[k]) ? 'ink' : 'warn',
    w: LOOK.line,
    ellipse: [0, 0, (mouth.width / 2) * RINGS.scale[i], (mouth.height / 2) * RINGS.scale[i]],
    tag: k,
  }));
};
