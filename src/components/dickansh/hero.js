// The hero’s entry and the party after it, as numbers: no drawing here, so
// it’s all tested (./hero.test.js). The scene (./scene.js) keeps the entry’s
// clock and draws from cueAt(); the page (./HeroEntry.jsx) hears the cue and
// puts up what goes over the 3D.
//
// The entry: a five-second count, a boom (the cut from the gateway to the
// party is at its middle), nine seconds of slow motion down the red carpet
// with the title cards, and the reveal, as the lights come up on the party.
//
// cueAt(t) → { phase: 'count' | 'boom' | 'slowmo' | 'reveal' | 'party', n,
//   u, speed, party } at `t` seconds into the entry: `n` the count’s number,
//   `u` how far through the phase (0 to 1), `speed` the party’s own clock
//   against the wall’s (slow motion is slow), `party` whether the party is
//   what’s on screen
// advance(t, dt, ready) → the entry’s clock a frame on; it waits at the
//   count’s last second until the party is built (and on the chip). The real
//   entry (CLIP: the birthday video’s 2:30 to 3:55, the night he came in)
//   plays over it in a corner from the boom (./HeroClip.jsx) and holds nothing
// titleAt(t) → the title card that’s up ({ id, u }), or null
// poseOf(kind, t, seed, into?) → a dancer’s pose (written into `into`, kept by the caller, if given): the body’s bob (metres), sway,
//   twist, lean and nod, and each arm’s and leg’s angles, [left, right], in
//   radians: fwd lifts an arm forward, out lifts it out to the side, elbow
//   bends it; hip lifts a thigh forward, knee bends it back
// embedFor(id, { origin, wall, start, end, player, autoplay }) → the YouTube player’s
//   address: the party’s wall plays silent, round and round, with nothing to
//   press; the music plays out loud from `start` seconds (to `end`, where
//   it’s given); `player` one of ./watch.js's PLAYERS (the first by default);
//   `autoplay` false for one cued and told to play later (the birthday clip)
// musicAfter(failed) → what to play when a source won't: the next of MUSIC
//   not in the Set `failed`, else the hype beat

import { PLAYER } from './watch';

// the party's own view (./heroset.js's `party` spot, where the entry's crane
// ends): from over the gate, down the red carpet to the dance floor and the
// house; high enough that the cutouts at the gate stand below the frame
// rather than in its bottom corners
export const PARTY_VIEW = { target: [0, 3, 2], dist: 62, pitch: 0.5 };
// the marigolds on the red carpet's arches (./heroset.js, radius 3.4): from
// shoulder to shoulder, their lowest bead well over a walker's head and out
// of the eye's way on foot
export const ARCH_SWAG = { x: 1.7, y: 2.95, sag: 0.25 };

export const COUNT = 5;
export const BOOM = 1;
export const SLOW = 9;
export const REVEAL = 3.5;
export const ENTRY = COUNT + BOOM + SLOW + REVEAL;
const HOLD = 0.05; // (where the count waits for the party: still its last second)
const SLOWMO = 0.22; // the party’s clock in slow motion

const clamp01 = (x) => Math.min(1, Math.max(0, x));
const smooth = (x) => {
  const u = clamp01(x);
  return u * u * (3 - 2 * u);
};

export function cueAt(t) {
  const s = Math.max(0, t);
  if (s < COUNT) return { phase: 'count', n: COUNT - Math.floor(s), u: s - Math.floor(s), speed: 1, party: false };
  if (s < COUNT + BOOM) {
    const u = (s - COUNT) / BOOM;
    return { phase: 'boom', n: 0, u, speed: 1 - (1 - SLOWMO) * smooth(u), party: u >= 0.5 };
  }
  if (s < COUNT + BOOM + SLOW) return { phase: 'slowmo', n: 0, u: (s - COUNT - BOOM) / SLOW, speed: SLOWMO, party: true };
  if (s < ENTRY) {
    const u = (s - COUNT - BOOM - SLOW) / REVEAL;
    return { phase: 'reveal', n: 0, u, speed: SLOWMO + (1 - SLOWMO) * smooth(u * 1.6), party: true };
  }
  return { phase: 'party', n: 0, u: 1, speed: 1, party: true };
}

export function advance(t, dt, ready) {
  const next = t + Math.min(0.25, Math.max(0, dt));
  if (!ready) return Math.max(t, Math.min(next, COUNT - HOLD));
  return next;
}

// the cards over the slow motion, from the boom’s end; the page has their words
const S0 = COUNT + BOOM;
const TITLES = [
  { id: 'presents', from: S0 + 0.5, to: S0 + 2.5 },
  { id: 'introducing', from: S0 + 2.8, to: S0 + 4.5 },
  { id: 'name', from: S0 + 4.7, to: S0 + SLOW },
  { id: 'mass', from: S0 + SLOW + 0.3, to: ENTRY },
];
export function titleAt(t) {
  const card = TITLES.find((c) => t >= c.from && t < c.to);
  return card ? { id: card.id, u: (t - card.from) / (card.to - card.from) } : null;
}

// ---- the dances ----

export const DANCES = ['disco', 'bolly', 'thumka', 'bhangra', 'pushpa', 'uncle', 'statue', 'slow', 'paparazzi', 'dj', 'walk', 'dhol', 'cook', 'wave', 'jump', 'handsup', 'tiger', 'theenmaar', 'stand', 'sit', 'eat', 'carry', 'stir'];
export const BPM = 128;
const TAU = Math.PI * 2;

const rest = () => ({ bob: 0, sway: 0, twist: 0, lean: 0, nod: 0, fwd: [0.05, 0.05], out: [0.12, 0.12], elbow: [0.15, 0.15], hip: [0, 0], knee: [0, 0] });
const pulse = (x) => Math.pow(Math.abs(Math.sin(x * Math.PI)), 3); // a hit on every beat

// the classical poses the marble dancers move between
const STATUES = [
  { sway: 0.08, twist: 0.1, lean: 0, fwd: [0.1, -0.1], out: [0.15, 0.2], elbow: [0.3, 0.1], hip: [0.12, -0.05], knee: [0.25, 0] }, // at ease, weight on one foot
  { sway: 0, twist: 0, lean: -0.08, fwd: [0.3, 0.3], out: [2.6, 2.6], elbow: [0.2, 0.2], hip: [0, 0], knee: [0, 0] }, // victory
  { sway: 0.05, twist: 0.55, lean: 0.3, fwd: [0.8, -1.1], out: [0.3, 0.7], elbow: [0.4, 0.1], hip: [0.5, -0.2], knee: [0.7, 0.3] }, // the throw
  { sway: 0, twist: -0.1, lean: 0, fwd: [0, 0], out: [1.45, 1.45], elbow: [2.1, 2.1], hip: [0.05, 0.05], knee: [0.15, 0.15] }, // the flex
];
// (a pose's two-sided parts written in place, and a pose reset in place: a
// dancer posed every frame makes no garbage when its caller keeps the pose)
const two = (arr, a, b) => {
  arr[0] = a;
  arr[1] = b;
  return arr;
};
const restInto = (o) => {
  o.bob = o.sway = o.twist = o.lean = o.nod = 0;
  two((o.fwd ??= [0, 0]), 0.05, 0.05);
  two((o.out ??= [0, 0]), 0.12, 0.12);
  two((o.elbow ??= [0, 0]), 0.15, 0.15);
  two((o.hip ??= [0, 0]), 0, 0);
  two((o.knee ??= [0, 0]), 0, 0);
  return o;
};
const SIDES = ['fwd', 'out', 'elbow', 'hip', 'knee'];
const blend = (a, b, k, out) => {
  const mix = (x, y) => x + (y - x) * k;
  out.sway = mix(a.sway, b.sway);
  out.twist = mix(a.twist, b.twist);
  out.lean = mix(a.lean, b.lean);
  for (let n = 0; n < SIDES.length; n++) {
    const key = SIDES[n];
    two(out[key], mix(a[key][0], b[key][0]), mix(a[key][1], b[key][1]));
  }
  return out;
};

export function poseOf(kind, t, seed = 0, into = null) {
  const off = ((seed * 0.6180339) % 1) * 2; // each dancer a little off the others’ beat
  const tempo = 1 + (((seed * 0.377) % 1) - 0.5) * 0.06;
  const b = (t * BPM * tempo) / 60 + off;
  const p = into ? restInto(into) : rest();
  const s1 = Math.sin(b * Math.PI); // once every two beats
  const s2 = Math.sin(b * TAU); // once a beat
  const hit = pulse(b);
  switch (kind) {
    case 'disco': {
      // the finger to the sky and down across: Saturday night, the uncle way
      const up = (s1 + 1) / 2;
      two(p.out, 0.55, -0.4 + up * 2.9);
      two(p.fwd, 0.15, 0.5);
      two(p.elbow, 1.7, 0.1);
      p.sway = s1 * 0.12;
      p.twist = s1 * 0.25;
      two(p.knee, 0.15 + hit * 0.25, 0.15 + (1 - hit) * 0.25);
      p.bob = -hit * 0.05;
      p.nod = hit * 0.12;
      break;
    }
    case 'bolly': {
      // arms out at the shoulder, the wrists turning, the shoulders shimmying, a step to each side
      two(p.out, 1.35 + s2 * 0.15, 1.35 - s2 * 0.15);
      two(p.fwd, 0.4 + s1 * 0.3, 0.4 - s1 * 0.3);
      two(p.elbow, 0.35 + Math.abs(s2) * 0.6, 0.35 + Math.abs(Math.cos(b * TAU)) * 0.6);
      p.twist = Math.sin(b * TAU * 2) * 0.14;
      p.sway = s1 * 0.08;
      two(p.hip, Math.max(0, s1) * 0.35, Math.max(0, -s1) * 0.35);
      two(p.knee, Math.max(0, s1) * 0.5, Math.max(0, -s1) * 0.5);
      p.bob = -hit * 0.04;
      break;
    }
    case 'thumka': {
      // the hip thrown out on the beat, a hand on the hip, the other arm up
      const throw_ = Math.sign(s1) * Math.pow(Math.abs(s1), 0.4);
      p.sway = throw_ * 0.17;
      two(p.out, 0.6, 2.4 + hit * 0.2);
      two(p.fwd, -0.1, 0.25);
      two(p.elbow, 1.8, 0.45);
      two(p.knee, throw_ > 0 ? 0.35 : 0.05, throw_ > 0 ? 0.05 : 0.35);
      p.twist = throw_ * 0.12;
      p.nod = hit * 0.1;
      break;
    }
    case 'bhangra': {
      // both arms high, the shoulders bouncing, a knee up on every other beat
      two(p.out, 2.45 + hit * 0.15, 2.45 + hit * 0.15);
      two(p.fwd, 0.35, 0.35);
      two(p.elbow, 0.2 + hit * 0.35, 0.2 + hit * 0.35);
      two(p.hip, Math.max(0, s1) * 1.0, Math.max(0, -s1) * 1.0);
      two(p.knee, Math.max(0, s1) * 1.2, Math.max(0, -s1) * 1.2);
      p.bob = hit * 0.08;
      p.lean = -0.06;
      break;
    }
    case 'pushpa': {
      // the back of the hand under the chin, swept across, one shoulder up: never coming down
      const swipe = smooth((Math.sin((b / 4) * TAU) + 1) / 2);
      two(p.fwd, 0.05, 1.55 + swipe * 0.12);
      two(p.out, 0.1, -0.2 + swipe * 0.28);
      two(p.elbow, 0.2, 2.15 + swipe * 0.1);
      p.sway = -0.12;
      p.twist = -0.15 + swipe * 0.2;
      p.nod = -0.12 - swipe * 0.08;
      p.lean = 0.04;
      two(p.knee, 0.08, 0.2);
      break;
    }
    case 'uncle': {
      // arms up, screwing in two light bulbs, the knees well bent, a beat behind everyone
      const late = b - 0.37;
      two(p.out, 2.55 + Math.sin(late * TAU * 2) * 0.2, 2.55 + Math.cos(late * TAU * 2) * 0.2);
      two(p.fwd, 0.5, 0.5);
      two(p.elbow, 0.5 + Math.abs(Math.sin(late * TAU)) * 0.4, 0.5 + Math.abs(Math.cos(late * TAU)) * 0.4);
      p.twist = Math.sin(late * Math.PI) * 0.35;
      p.sway = Math.sin(late * Math.PI * 0.5) * 0.1;
      two(p.knee, 0.55 + pulse(late) * 0.2, 0.55 + pulse(late) * 0.2);
      two(p.hip, 0.3, 0.3);
      p.bob = -0.12 - pulse(late) * 0.06;
      p.lean = -0.1;
      break;
    }
    case 'statue': {
      // four seconds in each classical pose, a slow second between
      const at = t / 4 + seed;
      const i = Math.floor(at);
      const k = smooth((at - i - 0.75) * 4);
      blend(STATUES[i % STATUES.length], STATUES[(i + 1) % STATUES.length], k, p);
      p.bob = 0;
      break;
    }
    case 'slow': {
      // arms round someone, swaying, slowly turning
      const w = t * 0.9 + off;
      two(p.fwd, 1.0, 1.0);
      two(p.out, 0.35, 0.35);
      two(p.elbow, 0.9, 0.9);
      p.sway = Math.sin(w) * 0.07;
      two(p.hip, Math.max(0, Math.sin(w)) * 0.12, Math.max(0, -Math.sin(w)) * 0.12);
      p.nod = 0.15;
      break;
    }
    case 'paparazzi': {
      // the camera at the eye, leaning in, crouching now and then for the angle
      const crouch = smooth((Math.sin(t * 0.7 + off * 3) - 0.3) * 2);
      two(p.fwd, 1.3, 1.5);
      two(p.out, 0.15, -0.15);
      two(p.elbow, 1.9, 1.75);
      p.lean = 0.18 + crouch * 0.15;
      two(p.knee, crouch * 1.1, crouch * 1.1);
      two(p.hip, crouch * 0.9, crouch * 0.9);
      p.bob = -crouch * 0.32;
      p.twist = Math.sin(t * 1.3 + off) * 0.3;
      break;
    }
    case 'dj': {
      // a hand on the decks, the other fist pumping, the head nodding on every beat
      two(p.fwd, 0.85, 0.2);
      two(p.out, 0.2, 2.1 + hit * 0.45);
      two(p.elbow, 0.7, 0.5 - hit * 0.3);
      p.nod = hit * 0.3;
      p.bob = -hit * 0.04;
      two(p.knee, hit * 0.15, hit * 0.15);
      break;
    }
    case 'walk':
    case 'dhol': {
      // a walk; the drummer beats as he walks
      const w = t * 4.4 + off;
      two(p.hip, Math.sin(w) * 0.42, -Math.sin(w) * 0.42);
      two(p.knee, Math.max(0, -Math.cos(w)) * 0.7, Math.max(0, Math.cos(w)) * 0.7);
      p.bob = Math.abs(Math.cos(w)) * 0.035 - 0.035;
      p.sway = Math.sin(w) * 0.03;
      if (kind === 'walk') {
        two(p.fwd, -Math.sin(w) * 0.32, Math.sin(w) * 0.32);
        two(p.elbow, 0.25, 0.25);
      } else {
        two(p.fwd, 0.95, 0.95);
        two(p.out, 0.25, 0.25);
        two(p.elbow, 0.8 + Math.max(0, s2) * 0.7, 0.8 + Math.max(0, -s2) * 0.7);
        p.nod = hit * 0.12;
      }
      break;
    }
    case 'stand':
      // waiting about: a breath, the weight shifting
      p.sway = Math.sin(t * 0.7 + off) * 0.025;
      p.nod = Math.sin(t * 0.4 + off * 2) * 0.05;
      two(p.out, 0.1, 0.1);
      two(p.elbow, 0.25, 0.25);
      break;
    case 'sit':
    case 'eat': {
      // on a chair (the pelvis down to its seat: ./tiffin/staff.js stands the chair under it), forearms on the table
      p.bob = -0.47;
      two(p.hip, 1.5, 1.5);
      two(p.knee, 1.45, 1.45);
      p.lean = 0.12;
      two(p.fwd, 0.75, 0.75);
      two(p.out, 0.12, 0.12);
      two(p.elbow, 0.85, 0.85);
      p.nod = 0.12 + Math.sin(t * 0.5 + off) * 0.05;
      if (kind === 'eat') {
        // the right hand from the plate to the mouth and back, the head down to meet it
        const bite = Math.max(0, Math.sin(t * 1.9 + off * 3));
        two(p.fwd, 0.75, 0.6 + bite * 0.45);
        two(p.elbow, 0.85, 0.9 + bite * 1.35);
        p.nod = 0.2 + bite * 0.12;
      }
      break;
    }
    case 'carry': {
      // walking with a plate held out in both hands (./tiffin/staff.js puts the plate in them)
      const w = t * 4.4 + off;
      two(p.hip, Math.sin(w) * 0.36, -Math.sin(w) * 0.36);
      two(p.knee, Math.max(0, -Math.cos(w)) * 0.6, Math.max(0, Math.cos(w)) * 0.6);
      p.bob = Math.abs(Math.cos(w)) * 0.03 - 0.03;
      two(p.fwd, 0.85, 0.85);
      two(p.out, 0.18, 0.18);
      two(p.elbow, 0.75, 0.75);
      break;
    }
    case 'stir': {
      // a ladle round the pot: the right hand round and round, the left on the pot's handle
      const w = t * 2.6 + off;
      two(p.fwd, 0.7, 0.85 + Math.sin(w) * 0.2);
      two(p.out, 0.25, 0.15 + Math.cos(w) * 0.2);
      two(p.elbow, 1.0, 0.9 + Math.sin(w) * 0.15);
      p.lean = 0.15;
      p.nod = 0.3;
      break;
    }
    case 'cook': {
      // spreading the batter round the tawa, the other hand steadying the pan
      const w = t * 3 + off;
      two(p.fwd, 0.6, 0.95 + Math.cos(w) * 0.15);
      two(p.out, 0.2, 0.2 + Math.sin(w) * 0.25);
      two(p.elbow, 1.1, 0.65);
      p.lean = 0.2;
      p.nod = 0.25;
      break;
    }
    case 'jump': {
      // the drop: everyone off the ground between beats, landing on them, both arms up (all at once, whatever the seed)
      const up = Math.max(0, Math.sin((((t * BPM) / 60) % 1) * Math.PI));
      p.bob = up * 0.38;
      two(p.out, 2.5 + up * 0.3, 2.5 + up * 0.3);
      two(p.fwd, 0.2, 0.2);
      two(p.elbow, 0.2, 0.2);
      two(p.knee, 0.5 * (1 - up), 0.5 * (1 - up));
      two(p.hip, 0.25 * (1 - up), 0.25 * (1 - up));
      p.nod = -up * 0.15;
      break;
    }
    case 'handsup': {
      // the build: hands up and waving side to side, bouncing on the knees
      two(p.out, 2.4 + s1 * 0.2, 2.4 - s1 * 0.2);
      two(p.fwd, 0.15, 0.15);
      two(p.elbow, 0.25, 0.25);
      p.sway = s1 * 0.12;
      two(p.knee, 0.12 + hit * 0.2, 0.12 + hit * 0.2);
      p.bob = -hit * 0.06;
      break;
    }
    case 'tiger': {
      // puli vesham: the painted tigers, crouched low, claws up at the face,
      // swiping one paw then the other on the beat, prowling side to side, the head snapping round
      two(p.knee, 0.8, 0.8);
      two(p.hip, 0.6, 0.6);
      p.bob = -0.22 + hit * 0.04;
      p.lean = 0.35;
      two(p.fwd, 1.15 + hit * 0.45, 1.15 + (1 - hit) * 0.45);
      two(p.out, 0.45 + s1 * 0.15, 0.45 - s1 * 0.15);
      two(p.elbow, 1.7 - hit * 0.6, 1.1 + hit * 0.6);
      p.sway = s1 * 0.18;
      p.twist = s1 * 0.35;
      p.nod = -0.2 + hit * 0.25;
      break;
    }
    case 'theenmaar': {
      // teenmaar, to the dappu: a knee kicked up and an arm flung over the head,
      // the other side each beat, the chest out, hopping
      const l = Math.max(0, s2);
      const r = Math.max(0, -s2);
      two(p.out, 1.2 + hit * 1.4, 1.2 + (1 - hit) * 1.4);
      two(p.fwd, 0.4, 0.4);
      two(p.elbow, 0.6, 0.6);
      two(p.hip, l * 0.9, r * 0.9);
      two(p.knee, l * 1.2, r * 1.2);
      p.bob = Math.abs(s2) * 0.08;
      p.lean = -0.12;
      p.twist = s1 * 0.3;
      p.nod = hit * 0.2;
      break;
    }
    case 'wave': {
      two(p.out, 0.15, 2.6);
      two(p.fwd, 0.05, 0.2);
      two(p.elbow, 0.15, 0.3 + (s2 + 1) * 0.35);
      p.sway = s1 * 0.05;
      break;
    }
    default: {
      p.sway = s1 * 0.05;
    }
  }
  return p;
}

// ---- the playlist and the wall ----

export const VIDEOS = {
  birthday: '7GrxUtMTMcg', // the birthday video (./names.js's `birthday`), by Ossum Events & Entertainments
  album: '7kJ6kQznl20', // Dhurandhar, the extended album (Saregama Music)
  full: 'I6ps_05Wsf0', // Dhurandhar, the first album (Saregama Music)
  score: 'sF0UG1mP3Es', // Dhurandhar, the background score (Jio Studios)
};

// the playlist's sources in the order they're tried when one won't play
// (its player's error); after them, the hype beat, which always will
export const MUSIC = ['album', 'full', 'score'];
export const musicAfter = (failed) => MUSIC.find((m) => !failed.has(m)) ?? 'hype';

// the real entry, from the birthday video: 2:30 to 3:55
export const CLIP = { id: VIDEOS.birthday, start: 150, end: 235 };

// the extended album’s songs, as its sleeve has them (Shashwat Sachdev’s music)
export const PLAYLIST = {
  name: 'Dickansh’s playlist',
  tracks: [
    { title: 'Dhurandhar (Title Track)', who: 'Hanumankind, Jasmine Sandlas, Sudhir Yaduvanshi, Muhammad Sadiq, Ranjit Kaur, Shashwat Sachdev', length: '2:36' },
    { title: 'Ishq Jalakar (Karvaan)', who: 'Shashwat Sachdev, Shahzad Ali, Subhadeep Das Chowdhury, Armaan Khan', length: '4:10' },
    { title: 'Gehra Hua', who: 'Arijit Singh, Armaan Khan', length: '6:02' },
    { title: 'Teri Ni Kararan', who: 'Diljit Dosanjh, Shashwat Sachdev', length: '3:58' },
    { title: 'Run Down the City – Monica', who: 'Reble, Asha Bhosle', length: '2:21' },
    { title: 'Shararat', who: 'Madhubanti Bagchi, Jasmine Sandlas', length: '3:44' },
    { title: 'Ez-Ez', who: 'Diljit Dosanjh, Hanumankind, Shashwat Sachdev', length: '3:03' },
    { title: 'Lutt Le Gaya', who: 'Simran Choudhary', length: '4:14' },
    { title: 'Move – Yeh Ishq Ishq', who: 'Reble, Sonu Nigam', length: '3:24' },
    { title: 'Naal Nachna', who: 'Afsana Khan, Reble', length: '2:35' },
    { title: 'Ramba Ho', who: 'Madhubanti Bagchi, Usha Uthup', length: '2:47' },
  ],
};

const ID = /^[\w-]{11}$/;
export function embedFor(id, { origin, wall = false, start = 0, end = 0, player = PLAYER, autoplay = true } = {}) {
  if (!ID.test(String(id))) return null;
  const q = new URLSearchParams({ autoplay: autoplay ? '1' : '0', playsinline: '1', rel: '0', enablejsapi: '1', origin: String(origin ?? '') });
  if (wall) {
    for (const [k, v] of Object.entries({ mute: '1', loop: '1', playlist: id, controls: '0', disablekb: '1', iv_load_policy: '3', fs: '0' })) q.set(k, v);
  } else {
    if (start > 0) q.set('start', String(Math.floor(start)));
    if (end > start) q.set('end', String(Math.floor(end)));
  }
  return `${player}/embed/${id}?${q}`;
}

// a playlist or an album (YouTube's `list`), through the same player: the
// wall's loops on its own, muted
const LIST = /^[\w-]{10,64}$/;
export function embedListFor(list, { origin, wall = false, player = PLAYER } = {}) {
  if (!LIST.test(String(list))) return null;
  const q = new URLSearchParams({ list, autoplay: '1', playsinline: '1', rel: '0', enablejsapi: '1', origin: String(origin ?? '') });
  if (wall) for (const [k, v] of Object.entries({ mute: '1', loop: '1', controls: '0', disablekb: '1', iv_load_policy: '3', fs: '0' })) q.set(k, v);
  return `${player}/embed/videoseries?${q}`;
}
// a pick ({ kind: 'video' | 'list', id }) through the player
export const embedPick = (pick, opts) => (pick?.kind === 'list' ? embedListFor(pick.id, opts) : embedFor(pick?.id, opts));
