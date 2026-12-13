// What a home station’s visitor plays, and when (the body’s half of lane F1’s
// visitors: homeBody.js rigs and bakes them, homeFolk.js draws them). Pure.
//
//   MOVES: { move: a clip of lib/three/clipLibrary.js’s CLIPS }   every figure on Meshy’s skeleton, the
//     universe’s own aliens too, plays the library’s, laid on its own rest (clipLibrary.js’s retarget). A
//     figure’s own idle from Meshy is never played: Meshy’s idle turns the hips a third of the way round and
//     bends the back over them, which on a body not built as a person’s pushes the belly out (and every
//     still copy was baked from it). A walk of its own, made with its rig, is (homeCast.js’s FOLK `clips`).
//   keepTrack(name) → whether a body takes a clip’s track: a bone’s turn, and the hips’ height; never
//     another bone’s position or any scale (another skeleton’s bone lengths would stretch it)
//   idleOf(id) → 'idle' | 'idle2'   which of the two idles someone stands in, by their id, so a room is not
//     in step
//   talkOf(wide) → the talk a body plays: the open-handed one for a broad body (`wide`: homeBody.js’s
//     wideOf, its waist’s half-width over its arm’s reach), whose hands the usual talk puts through its belly
//   chatTurn(clock, offset) → 0 | 1   which of two stood face to face speaks (the first or its mate), the
//     other listening; they swap every CHAT_SWAP seconds, a pair `offset` (0…1) of a turn in

export const MOVES = Object.freeze({
  idle: 'idle.calm', // Idle_Loop (the UAL’s)
  idle2: 'look.short', // Short_Breathe_and_Look_Around (Meshy’s library, on Luke’s rig)
  walk: 'walk.ual', // Walk_Loop: for a figure without a walk of its own
  talk: 'talk', // Idle_Talking_Loop
  talkWide: 'talk.open', // Talk_with_Hands_Open
  listen: 'listen', // Listening_Gesture
  nod: 'nod', // Yes
  wave: 'wave',
  reach: 'interact', // Interact
  sit: 'sit.idle', // Sitting_Idle_Loop
  sitTalk: 'sit.talk', // Sitting_Talking_Loop
});

export const CHAT_SWAP = 4.5; // seconds a speaker has before the other answers
export const WIDE = 0.45; // a waist this broad for its arm’s reach talks with open hands (people measure 0.06 to 0.44 by homeBody.js’s wideOf; Brakk 0.46, Tikk 0.48, Vex 0.62)

export const keepTrack = (name) => /^[^.]+\.quaternion$/.test(name) || name === 'Hips.position';

function hash(text) {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  return h >>> 0;
}

export const idleOf = (id) => ((hash(String(id)) >>> 7) & 1 ? 'idle2' : 'idle');

export const talkOf = (wide) => (Number.isFinite(wide) && wide >= WIDE ? MOVES.talkWide : MOVES.talk);

export const chatTurn = (clock, offset = 0) => {
  const n = Math.floor(clock / CHAT_SWAP + offset);
  return ((n % 2) + 2) % 2;
};
