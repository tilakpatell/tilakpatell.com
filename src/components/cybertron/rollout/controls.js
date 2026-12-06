// Roll out's hands: what the keys held, a pad's numbers and a finger on the
// glass ask for this frame, whatever the screen is showing. Pure, so every
// way of playing is tested without a canvas; RollOut.jsx reads the devices
// and does what this says.
//
//   readControls({ phase, mode, keys, pad, pressed, dragging }) →
//     { steer, boost, transform, jump, pause, resume, start }
//
// phase: 'ready' | 'running' | 'paused' | 'won' | 'lost' (anything else asks
// for nothing); mode: the run's form, 'vehicle' or 'robot'; keys: { left,
// right, boost } held; pad: games/pad's reading, or null; pressed: its
// buttons that went down this frame (games/pad's edges); dragging: a finger
// is steering, so the keys and the stick don't.
//
// A pad: the stick or the d-pad steers; A (or the right trigger) boosts as a
// vehicle and A jumps as a robot; X, B, Y or RB transforms; Start pauses and
// resumes, and A resumes too; on the garage and the end card, A or Start
// rolls out.

const NOTHING = Object.freeze({ steer: 0, boost: false, transform: false, jump: false, pause: false, resume: false, start: false });

export function readControls({ phase, mode = 'vehicle', keys = {}, pad = null, pressed = {}, dragging = false } = {}) {
  if (phase === 'paused') return pressed.start || pressed.a ? { ...NOTHING, resume: true } : NOTHING;
  if (phase === 'ready' || phase === 'won' || phase === 'lost') return pressed.a || pressed.start ? { ...NOTHING, start: true } : NOTHING;
  if (phase !== 'running') return NOTHING;
  const robot = mode === 'robot';
  let steer = (keys.right ? 1 : 0) - (keys.left ? 1 : 0);
  if (pad && !steer) steer = pad.lx || (pad.right ? 1 : 0) - (pad.left ? 1 : 0);
  return {
    steer: dragging ? 0 : steer,
    boost: Boolean(keys.boost) || Boolean(pad && !robot && (pad.a || pad.rt)),
    transform: Boolean(pressed.x || pressed.b || pressed.y || pressed.rb),
    jump: Boolean(robot && pressed.a),
    pause: Boolean(pressed.start),
    resume: false,
    start: false,
  };
}
