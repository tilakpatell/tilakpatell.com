// Where you are and what has the screen: the second word beside presence (the game UI's design, §3.3; the closed list
// ruled on #3001, comment 7801035459). One value at a time from a closed list of twelve. The first seven are the
// ground (flying, docking, landed, on foot, at a seat); the last five lie over one of them, which is kept and comes
// back when they go: a sheet opened on foot is `sheet` over `afoot`. Each is read in one of four ways, which is what
// a part's row in the combat UI's one table asks of it (`shows(part, state, where)`). Pure: values in, frozen values
// out; wired into the universe map's calm HUD (components/universe/calmHud.js).
//
//   WHERE: the closed list, in order; GROUND: its first seven; OVER: its last five
//   READ: { [where]: reading }; READINGS: 'play', 'sheet', 'cover', 'between'
//   readOf(where) → its reading;  isGround(where), isOver(where)
//   start(ground = 'cruise') → { now, under }: on the ground, nothing over it
//   enter(state, where) → { now, under }: an over lies over the ground kept (a newer over replaces the one up: never
//     two); a ground moves `under`, and `now` with it when nothing is over it (the world goes on under a sheet)
//   leave(state) → { now, under }: the over lifted, the ground back; the same state when nothing was over it
//   overOf(state) → the over that is up, or null

export const GROUND = Object.freeze(['cruise', 'bound', 'parked', 'docking', 'landed', 'afoot', 'seated']);
export const OVER = Object.freeze(['talk', 'sheet', 'cover', 'between', 'page']);
export const WHERE = Object.freeze([...GROUND, ...OVER]);
export const READINGS = Object.freeze(['play', 'sheet', 'cover', 'between']);

// a talk lies over the ground but the world goes on and the answers have the hand: it reads as play
export const READ = Object.freeze({
  ...Object.fromEntries(GROUND.map((w) => [w, 'play'])),
  talk: 'play',
  sheet: 'sheet',
  cover: 'cover',
  between: 'between',
  page: 'between',
});

const known = (w) => {
  if (!WHERE.includes(w)) throw new Error(`no where ${JSON.stringify(w)} (the list: ${WHERE.join(', ')})`);
  return w;
};

export const isGround = (w) => GROUND.includes(known(w));
export const isOver = (w) => OVER.includes(known(w));
export const readOf = (w) => READ[known(w)];

const state = (now, under) => Object.freeze({ now, under });

export function start(ground = 'cruise') {
  if (!isGround(ground)) throw new Error(`start on the ground, one of ${GROUND.join(', ')}; not ${ground}`);
  return state(ground, ground);
}

export function enter(s, w) {
  if (isOver(w)) return state(w, s.under);
  return state(s.now === s.under ? w : s.now, w);
}

export function leave(s) {
  return s.now === s.under ? s : state(s.under, s.under);
}

export const overOf = (s) => (s.now === s.under ? null : s.now);
