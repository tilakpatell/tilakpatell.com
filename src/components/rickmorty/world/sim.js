// A fresh C-137 simulation: Morty, the cruiser and everything the frame
// keeps between steps (./RmWorld.jsx). Moved out of RmWorld.jsx unchanged.
import { START, behindYaw, newCruiser, newMorty } from './rules';
import { newChase } from './games/chase';
import { createPress } from '../../../lib/press';
import { newFedShip, newShipVoice } from './ship';
import { newPresses } from './presses';

// (hand: how far the lift goes, behind him and out of his eyes (V), where below its rest is a look up)
export const LIFT = { low: -0.1, eyes: -1, high: 0.95 };
// a memory's run in the Mind Blowers chair, and how far Morty can stray from the chair before it stops
export const MEMORY_S = 5.5;
// Total Rickall: how long a memory of someone stays up over them
export const RECALL_MS = 9000;
export const TALK_MS = 3200; // how long someone talks before what they've said counts
export const SHIP_WAIT = 6; // how long the cruiser keeps a line it was about to say, in seconds
export const CHAIR_R = 1.2;

export const BOARD_R = 2.7; // how near the cruiser's middle Morty can get in from

export const FADE_MS = 260;
export const CLIMB_MS = 480; // down the hatch or up the ladder: a slower fade
export const clamp1 = (v) => Math.max(-1, Math.min(1, v));

export const PITCH = 0.17; // the walking camera's lift, as the scene has it

// (at a planet's way in, out of its portal: the camera off to one side, as go() has it)
export const newSim = (at = START, portal = false) => ({
  area: at.area,
  m: newMorty(at),
  c: newCruiser(),
  flying: false,
  landing: false,
  landT: 0,
  chase: newChase(), // (the cruiser's, through the rings: ./games/chase.js)
  yaw: behindYaw(at.face) + (portal ? 0.85 : 0),
  pitch: PITCH,
  dragAt: portal ? 0 : -1e9,
  t: 0,
  keys: new Set(),
  stick: { x: 0, y: 0 },
  lift: 0,
  jump: false, // asked to jump (Space, or the jump button), till the next step takes it
  press: createPress(), // the jump's: a moment early on landing, or a moment late off an edge, still jumps
  presses: newPresses(), // E through a fade, F through a duel's gap (./presses.js)
  near: null,
  moved: false,
  fading: false,
  events: [],
  emit: null,
  duel: null, // a fight on (hearts in the HUD; F fires)
  frame: 0,
  padBefore: {},
  view: { link: null, hotspot: null },
  // the cruiser's voice and what it's noticed; the Federation's ship; a memory playing
  voice: newShipVoice(),
  tookOff: false,
  fastT: 0,
  landedAt: -1e9,
  leftFrom: null,
  shipNext: null,
  fed: newFedShip(),
  mind: null,
  // Total Rickall, while it's on: { phase ('hatching', 'on', 'over'), seed,
  // game (./interiors/rickall.js's), aim (who's in the sights), hide (who's
  // right at his shoulder, out of the picture), told (the memory up over
  // someone), end (how it ended), crowd (who's standing, for Morty to walk
  // round) }
  rickall: null,
  // Morty's word to someone, while it plays ({ id, n, hold, x, z, at }: n a
  // new number for each, so they know it's a new one), how many he's said,
  // the emote he's struck ({ id, at }), and whether he's done something
  // since the last frame (which ends it)
  talk: null,
  talkN: 0,
  emote: null,
  acted: false,
});

// who's standing in Total Rickall, for Morty to walk round (made again when someone's shot)
export const crowdOf = (run) => {
  if (run.crowdN !== run.game.shot.length) {
    run.crowdN = run.game.shot.length;
    run.crowd = run.game.people.filter((p) => !run.game.shot.includes(p.id)).map(({ id, x, z, r }) => ({ id, x, z, r }));
  }
  return run.crowd;
};

// Out the other side of a link (`l`, rules.js's LINKS): in its area at its
// arrival, the camera behind him; out of a portal, off to one side, so the
// swirl is beside him rather than between him and the camera. The keys he's
// holding stay held: he walks on.
export function arrive(s, l) {
  s.area = l.to;
  s.m = newMorty(l.arrive);
  s.yaw = behindYaw(l.arrive.face) + (l.kind === 'portal' ? 0.85 : 0);
  s.pitch = PITCH;
  s.dragAt = l.kind === 'portal' ? s.t : -1e9;
}
