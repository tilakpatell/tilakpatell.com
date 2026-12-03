// The spells you find rather than learn (docs/superpowers/specs/2026-12-03-
// hogwarts-spellbook-and-duels-design.md §1): seven dark, three rarer school
// spells, hidden through the castle and the grounds, kept in the save
// (`grimoire` under tp-hogwarts) and shown in the spellbook. Each is a row
// in rules/spells.js’s shape (its word, colour, move, cooldown, a bolt’s
// speed and size) with what it does in a duel (`duel`, rules/arts.js reads
// it), its price (`price`), where it hides (`where`), the hint the spellbook
// prints until it’s found, the line you read when you find it (`page`), and
// how it looks and sounds (`look`, `sound`: play/wandfx.js, play/spellSounds.js).
// Their names, looks, sounds and effects are this world’s own. Pure.
//
//   FOUND, DARK, SCHOOL, foundById(id)
//   finds({ room, place, hour, lit, event }) → the ids a moment like this finds
//     (room: the room you’re in; place: a place on the grounds you stand in;
//     event: the room’s word, e.g. { type: 'restricted', opened, night })
//   spotsIn(room, found) → the spells still to find lying in a room
//   spotFor(spell, room) → { at: [x, z], r } where its page hangs in the room’s frame
//   find(found, id) → { found, fresh }
//   newGrimoire(), grimoireOf(saved) → the save’s `grimoire`, checked
//   carried(g) → the ids on keys 1 to 3 in a duel (picked, else the first found)
//   carry(g, ids) → g with those carried (found ones only, three at most)
//   book(g) → the spellbook’s rows: { id, word, school, duel, price, hint, where, found, carried }
//   isNight(hour), isDusk(hour)

export const CARRY = 3; // spells on keys 1 to 3 in a duel

// what a find is, said where it’s found
const near = (place, off = [0, 0]) => ({ place, off });

export const FOUND = [
  {
    id: 'spinacorda', word: 'Spinacorda', school: 'dark', colour: '#a3285e', move: 'push', icon: 'bolt', cooldown: 2.2,
    duel: { kind: 'bolt', speed: 14, radius: 0.18, lands: 'round', breaks: true },
    price: { points: 10 },
    does: 'A barbed bolt. A shield it meets breaks instead of stopping it, and their Protego is slow to come back.',
    costs: 'Ten points from your house every time you cast it in a duel.',
    where: { room: 'library', event: 'restricted', night: true },
    hint: 'In the chained book of the Restricted Section, after curfew',
    page: 'The chained book falls open on a page that has been torn out and put back. The word on it pricks your fingers.',
    look: 'thorns', sound: 'rasp',
  },
  {
    id: 'nocticula', word: 'Nocticula', school: 'dark', colour: '#3a3f6e', move: 'push', icon: 'bolt', cooldown: 2.6,
    duel: { kind: 'bolt', speed: 17, radius: 0.16, lands: 'round', unseen: true },
    price: { night: true },
    does: 'A bolt with no light of its own. It can’t be seen until it is nearly on you.',
    costs: 'Only after dark. By day it is a grey puff, and the wand needs time all the same.',
    where: { place: 'forest-edge', night: true, lit: true },
    hint: 'At the forest’s edge, after dark, with your wand lit',
    page: 'Your light reaches the first trees and stops, as if something there had drunk it. Something in the dark says a word back.',
    look: 'ink', sound: 'breath',
  },
  {
    id: 'fulgur', word: 'Fulgur Atrum', school: 'dark', colour: '#7b4dff', move: 'push', icon: 'bolt', cooldown: 2.8,
    duel: { kind: 'bolt', speed: 30, radius: 0.14, lands: 'round' },
    price: { backfire: 4 },
    does: 'The fastest bolt there is. It is across the stage before a shield can be thought of.',
    costs: 'One cast in four goes off in your own hand, and the round is theirs.',
    where: { room: 'shack', near: near('shack', [1.3, 0.9]) },
    hint: 'Among the broken floorboards of the Shrieking Shack',
    page: 'Scratched into a floorboard, deep, and scorched round the edges: a word, and under it, “not again”.',
    look: 'fork', sound: 'crack',
  },
  {
    id: 'vinculum', word: 'Vinculum', school: 'dark', colour: '#4f8a63', move: 'push', icon: 'bolt', cooldown: 3,
    duel: { kind: 'bolt', speed: 9, radius: 0.34, lands: 'bind', bind: 2.5 },
    price: { open: 3 },
    does: 'Slow and wide. It doesn’t win the round: it binds, and nothing comes out of their wand for a while.',
    costs: 'It leaves you open: your own Protego takes three seconds to come back.',
    where: { room: 'tunnel', near: near('passage', [0, 0]) },
    hint: 'In the passage under the Whomping Willow, halfway along',
    page: 'A page pinned to a root with a rusty nail. The root has grown round it, and round the word.',
    look: 'rope', sound: 'creak',
  },
  {
    id: 'mutesco', word: 'Mutesco', school: 'dark', colour: '#cfc6a3', move: 'flick', icon: 'bolt', cooldown: 2,
    duel: { kind: 'bolt', speed: 16, radius: 0.2, lands: 'hush', hush: 4 },
    price: { once: true },
    does: 'It hushes: every bolt they have goes cold for four seconds. Their shield still answers.',
    costs: 'Once a duel. The wand won’t say it twice.',
    where: { room: 'requirement', ahead: 3.2, left: -1 },
    hint: 'In the Room of Requirement, if you ask it for somewhere quiet',
    page: 'A page with nothing on it, until you stop listening for anything. Then it is one word, very quiet.',
    look: 'ribbon', sound: 'hush',
  },
  {
    id: 'larvaris', word: 'Larvaris', school: 'dark', colour: '#7f93b8', move: 'push', icon: 'bolt', cooldown: 1.6,
    duel: { kind: 'bolt', speed: 19, radius: 0.2, lands: 'none', decoy: 'stupefy' },
    price: { read: true },
    does: 'A false Stupefy. To them it looks and sounds like the real one, and does nothing if it lands.',
    costs: 'If they throw it back on the beat it turns real, and it’s coming for you.',
    where: { room: 'potions', ahead: 3, left: 0.6 },
    hint: 'Behind the jars in the Potions dungeon, label side in',
    page: 'A jar with nothing in it and a label turned to the wall. On the back of the label, a word in a neat hand.',
    look: 'mask', sound: 'stupefy',
  },
  {
    id: 'contraria', word: 'Contraria', school: 'dark', colour: '#c08a32', move: 'flick', icon: 'shield', cooldown: 6,
    duel: { kind: 'ward', ward: 'mirror', up: 2 },
    price: { points: 20, still: true },
    does: 'A brass ward for two seconds. Every bolt that reaches you goes back where it came from, shield or no shield.',
    costs: 'Twenty points from your house, and you can’t cast anything while it’s up.',
    where: { room: 'staircase', ahead: 1.6, left: 1.1 },
    hint: 'Behind a portrait on the Grand Staircase that would rather you didn’t look',
    page: 'The portrait sighs and swings aside. Behind it, chalked on the stone, a word written backwards.',
    look: 'ring', sound: 'bell',
  },
  {
    id: 'finite', word: 'Finite', school: 'school', colour: '#f3efe2', move: 'flick', icon: 'sun', cooldown: 5,
    duel: { kind: 'self', self: 'free' },
    price: null,
    does: 'Frees you at once of a bind or a hush.',
    costs: 'Nothing but the five seconds it takes to come back.',
    // (by the houses lane's named place in the rebuilt room; until it's there, from the door)
    where: { room: 'ravenclaw', near: near('eagle-page'), ahead: 2.6, left: -1.4 },
    hint: 'In the Ravenclaw common room, past the eagle’s riddle',
    page: 'A slip of paper in a book about knockers, in a very tidy hand: “for when the riddle is someone else’s”.',
    look: 'clean', sound: 'chime',
  },
  {
    id: 'murus', word: 'Murus', school: 'school', colour: '#a6c79b', move: 'flick', icon: 'shield', cooldown: 6,
    duel: { kind: 'ward', ward: 'wall', up: 2 },
    price: null,
    does: 'A flat wall of light for two seconds that nothing breaks, Spinacorda included. It never throws a bolt back.',
    costs: 'Slow to come back: six seconds.',
    where: { room: 'owlery', ahead: 1.6, left: 0.8 },
    hint: 'In the Owlery, under the straw the owls don’t use',
    page: 'An owl drops a scrap of parchment at your feet and looks away, as owls do. One word, and a drawing of a wall.',
    look: 'wall', sound: 'grind',
  },
  {
    id: 'celeritas', word: 'Celeritas', school: 'school', colour: '#ffe07a', move: 'flick', icon: 'feather', cooldown: 12,
    duel: { kind: 'self', self: 'quick', up: 3 },
    price: null,
    does: 'For three seconds every spell of yours comes back twice as fast.',
    costs: 'Twelve seconds before you can do it again.',
    where: { place: 'stone-circle', dusk: true },
    hint: 'In the stone circle, at dusk',
    page: 'The stones’ shadows run together as the sun goes, and for a moment the word they make is one you can say.',
    look: 'spin', sound: 'whistle',
  },
].map((s) => ({ ...s, kind: s.duel.kind === 'bolt' ? 'bolt' : 'ward', range: s.duel.kind === 'bolt' ? 30 : 0, cost: 0, needs: null, ...(s.duel.kind === 'bolt' ? { bolt: { speed: s.duel.speed, radius: s.duel.radius } } : {}) }));

const BY_ID = new Map(FOUND.map((s) => [s.id, s]));
export const foundById = (id) => BY_ID.get(id) ?? null;
export const DARK = FOUND.filter((s) => s.school === 'dark').map((s) => s.id);
export const SCHOOL = FOUND.filter((s) => s.school === 'school').map((s) => s.id);

export const isNight = (hour) => {
  const h = ((Number(hour) % 24) + 24) % 24;
  return h >= 20 || h < 5;
};
export const isDusk = (hour) => {
  const h = ((Number(hour) % 24) + 24) % 24;
  return h >= 18 && h < 21;
};

// What a moment finds: a spell whose place you stand in at its hour (and
// with your wand lit if it asks), or whose room’s word this is.
export function finds({ room = null, place = null, hour = 12, lit = false, event = null } = {}) {
  const out = [];
  for (const s of FOUND) {
    const w = s.where;
    if (w.event) {
      if (event?.type === w.event && room === w.room && event.opened !== false && (!w.night || event.night || isNight(hour))) out.push(s.id);
      continue;
    }
    if (!w.place || w.place !== place || room) continue;
    if (w.night && !isNight(hour)) continue;
    if (w.dusk && !isDusk(hour)) continue;
    if (w.lit && !lit) continue;
    out.push(s.id);
  }
  return out;
}

// the spells still to find lying in a room (as a page to read)
export const spotsIn = (room, found = []) => (room ? FOUND.filter((s) => s.where.room === room && !s.where.event && !found.includes(s.id)) : []);

// Where a spell’s page hangs in a room’s frame: by the place its row names
// when the room has it, else `ahead` and `left` of where you come in
// (the walk’s yaw looks along (−sin, −cos))
export function spotFor(spell, room = {}) {
  const w = spell.where ?? {};
  const place = w.near && (room.places ?? []).find((p) => p.id === w.near.place);
  if (place) return { at: [place.at[0] + w.near.off[0], place.at[1] + w.near.off[1]], r: 1.1 };
  const s = room.spawn ?? { at: [0, 0, 0], yaw: 0 };
  const [x, z] = s.at.length === 3 ? [s.at[0], s.at[2]] : s.at;
  const yaw = s.yaw ?? 0;
  const ahead = w.ahead ?? 3;
  const left = w.left ?? 0;
  return { at: [x - Math.sin(yaw) * ahead - Math.cos(yaw) * left, z - Math.cos(yaw) * ahead + Math.sin(yaw) * left], r: 1.1 };
}

export function find(found = [], id) {
  if (!BY_ID.has(id) || found.includes(id)) return { found, fresh: false };
  return { found: [...found, id], fresh: true };
}

const LIGHTS = new Set(['nightshade', 'ember', 'dawn']);
const FINISHES = new Set(['silvered', 'ironwood']);
export const newGrimoire = () => ({ found: [], carry: null, light: null, finish: null });

// the save’s `grimoire`, whatever was there: only known spells, once each
export function grimoireOf(saved) {
  const g = saved && typeof saved === 'object' && !Array.isArray(saved) ? saved : {};
  const ids = (list) => (Array.isArray(list) ? [...new Set(list.filter((id) => BY_ID.has(id)))] : []);
  const found = ids(g.found);
  return {
    found,
    carry: Array.isArray(g.carry) ? ids(g.carry).filter((id) => found.includes(id)).slice(0, CARRY) : null,
    light: LIGHTS.has(g.light) ? g.light : null,
    finish: FINISHES.has(g.finish) ? g.finish : null,
  };
}

export const carried = (g) => (Array.isArray(g.carry) ? g.carry : g.found).slice(0, CARRY);

export function carry(g, ids = []) {
  const pick = [...new Set(ids)].filter((id) => g.found.includes(id)).slice(0, CARRY);
  return { ...g, carry: pick };
}

export const book = (g) => {
  const on = carried(g);
  return FOUND.map((s) => ({ id: s.id, word: s.word, school: s.school, colour: s.colour, does: s.does, costs: s.costs, hint: s.hint, found: g.found.includes(s.id), carried: on.includes(s.id) }));
};
