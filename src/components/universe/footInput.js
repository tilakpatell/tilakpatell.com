// What moves you on foot, on a world's ground or in a station's inside
// (scene.js's footFrame and dockFrame read it each frame): the keys, the
// touch stick and the Run and Jump buttons, and a controller (games/pad.js's
// reading, already held to its dead zone). The controller's left stick walks
// (up forward, side to side a sidestep), its right stick turns you, A jumps
// and the left trigger held runs. Its X and Y are presses (FOOT_PRESSES, for
// controls.js's padPresses), named for what the scene's handle does with
// them: X `out` (a door, or back in the ship: what E and the touch Board do),
// Y `swap` (the other crewmate on a world's ground, first person in a
// station: the touch View). Start is the menu, as in flight (the pad poll's).
// Pure.
//
//   footInputOf({ keys, stick, stickMax, run, jump, pad }) → { move, turn, strafe, run, jump }
//     keys: the scene's state.keys; stick: the touch stick ({ on, dx, dy }) or null, full at stickMax px;
//     run, jump: the touch buttons held; pad: a controller's reading while it's in use, else null

const clamp1 = (v) => Math.max(-1, Math.min(1, v));

export const FOOT_PRESSES = Object.freeze({ x: 'out', y: 'swap' });

export function footInputOf({ keys = {}, stick = null, stickMax = 1, run = false, jump = false, pad = null } = {}) {
  let move = (keys.up ? 1 : 0) - (keys.down ? 1 : 0);
  let turn = (keys.right ? 1 : 0) - (keys.left ? 1 : 0);
  let strafe = (keys.strafeR ? 1 : 0) - (keys.strafeL ? 1 : 0);
  if (stick?.on) {
    move = clamp1(move - stick.dy / stickMax);
    turn = clamp1(turn + stick.dx / stickMax);
  }
  if (pad) {
    move = clamp1(move - (pad.ly || 0));
    strafe = clamp1(strafe + (pad.lx || 0));
    turn = clamp1(turn + (pad.rx || 0));
  }
  return {
    move,
    turn,
    strafe,
    run: Boolean(keys.boost || run || pad?.lt || pad?.ltv > 0.15),
    jump: Boolean(keys.jump || jump || pad?.a),
  };
}
