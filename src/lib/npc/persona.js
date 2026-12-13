// Who a person is: a stable person from a seed, the same on every device and
// for every pilot, since identity comes from the universe's seed and only
// memory is each pilot's own (decisions/2026-12-13-the-cast-is-seeded-for-all-
// and-remembered-by-each.md). Nothing here is saved: a person is derived when
// asked, and the ledger keeps only what happened.
//
// The role is rolled first and decides the rest, so a fight reads at a glance:
// the role sets the temper's range, how many strengths and which, and the
// voice. A strength is a trait a brain already flies or fights (hunterRules.js's
// ten in space, the surface's four on foot); a weakness is one thing that always
// works on this person. The epithet is earned (story.js), never rolled.
//
// personaOf(seed, { people?, role?, universe? }) → { id, name, epithet: null, people, role,
//   temper: { nerve, pride, patience }, strengths, weakness, look: { palette, build, marks: [], kit }, voice }
// authoredPersona(id, row) → the same shape over a hand-written row, with a fixed id
// nameOf(rand, people) → a name in that people's sounds
// readPersona(value) → a persona checked field by field, or null
// STRENGTHS, WEAKNESSES, BUILDS, ROLE_RULES

import { hash64, fold } from '../space/hash64';
import { seeded } from '../seeded';
import { PEOPLES, ROLES, peopleOf } from './peoples';

// hunterRules.js's TRAITS, then the surface's (galaxy/surface/hostiles.js);
// universe/cast.test.js holds the first ten equal to hunterRules'
export const SPACE_STRENGTHS = Object.freeze(['bomber', 'holdoff', 'quietUntilFired', 'flicker', 'spotlight', 'missile', 'ion', 'rammer', 'medic', 'sniper']);
export const STRENGTHS = Object.freeze([...SPACE_STRENGTHS, 'burst', 'strafe', 'shield', 'blade']);
// `runsFrom` is written `runsFrom:<people>`, and only of a people it fears
export const WEAKNESSES = Object.freeze(['breaksLeft', 'breaksRight', 'flinches', 'noNebula', 'chasesBait', 'runsFrom']);
// lib/three/castLook.js's names, so the look it draws reads the build a persona has
export const BUILDS = Object.freeze(['lean', 'standard', 'heavy']);

// a role's temper as [lo, hi] for each trait, its strengths as [fewest, most]
// from a pool, the voice it speaks in, and a lean toward a heavy build
const R = (nerve, pride, patience, count, pool, voice, broad = 0) => Object.freeze({ nerve, pride, patience, count, pool: Object.freeze(pool), voice, broad });
const COMBAT = ['bomber', 'holdoff', 'flicker', 'missile', 'ion', 'rammer', 'sniper', 'burst', 'strafe', 'shield', 'blade'];
export const ROLE_RULES = Object.freeze({
  fodder: R([0.1, 0.5], [0.1, 0.5], [0.2, 0.6], [0, 1], ['rammer', 'flicker', 'burst'], 'plain'),
  harasser: R([0.4, 0.7], [0.3, 0.7], [0.1, 0.4], [1, 1], ['flicker', 'holdoff', 'strafe', 'missile'], 'quick'),
  heavy: R([0.5, 0.9], [0.5, 0.9], [0.4, 0.8], [1, 2], ['bomber', 'shield', 'ion', 'missile'], 'deep', 0.5),
  sniper: R([0.3, 0.7], [0.4, 0.8], [0.6, 1], [1, 2], ['holdoff', 'quietUntilFired', 'spotlight'], 'cool'),
  caller: R([0.2, 0.6], [0.3, 0.7], [0.3, 0.7], [1, 1], ['spotlight', 'medic', 'holdoff'], 'loud'),
  ace: R([0.7, 1], [0.7, 1], [0.3, 0.8], [2, 3], COMBAT, 'sharp', 0.2),
  trader: R([0.1, 0.4], [0.2, 0.6], [0.5, 0.9], [0, 0], [], 'warm'),
  watcher: R([0.2, 0.5], [0.1, 0.5], [0.6, 1], [0, 0], [], 'quiet'),
  drifter: R([0.2, 0.6], [0.1, 0.4], [0.2, 0.6], [0, 0], [], 'wry'),
});

const r2 = (x) => Math.round(x * 100) / 100;
const within = (rand, [lo, hi]) => r2(lo + rand() * (hi - lo));
const pick = (rand, list) => list[Math.floor(rand() * list.length) % list.length];
function weighted(rand, weights) {
  const entries = Object.entries(weights);
  let roll = rand() * entries.reduce((s, [, w]) => s + w, 0);
  for (const [k, w] of entries) if ((roll -= w) < 0) return k;
  return entries[entries.length - 1][0];
}
// draw n distinct from a list, in the order drawn
function some(rand, list, n) {
  const left = [...list];
  const out = [];
  while (out.length < n && left.length) out.push(left.splice(Math.floor(rand() * left.length) % left.length, 1)[0]);
  return out;
}

export function nameOf(rand, people) {
  const s = (peopleOf(people) ?? PEOPLES[0]).sounds;
  return pick(rand, s.starts) + pick(rand, s.middles) + pick(rand, s.ends);
}

export function personaOf(seed, { people, role, universe = '' } = {}) {
  const key = hash64(String(universe ?? ''), 'persona', String(seed ?? ''));
  const rand = seeded(fold(key));
  const who = peopleOf(people) ?? pick(rand, PEOPLES);
  const as = ROLES.includes(role) && ROLE_RULES[role] ? role : weighted(rand, who.roles);
  const rule = ROLE_RULES[as];
  const temper = { nerve: within(rand, rule.nerve), pride: within(rand, rule.pride), patience: within(rand, rule.patience) };
  const n = rule.count[0] + Math.floor(rand() * (rule.count[1] - rule.count[0] + 1));
  // a sniper is always a sniper; the rest of its strengths from its role's pool
  const strengths = as === 'sniper' ? ['sniper', ...some(rand, rule.pool, n - 1)] : some(rand, rule.pool, n);
  const feared = Object.entries(who.takes).filter(([, [kind]]) => kind === 'fears').map(([p]) => p);
  const kinds = feared.length ? WEAKNESSES : WEAKNESSES.filter((w) => w !== 'runsFrom');
  const w = pick(rand, kinds);
  const weakness = w === 'runsFrom' ? `runsFrom:${pick(rand, feared)}` : w;
  const name = nameOf(rand, who.id);
  const b = rand();
  const build = b < rule.broad ? 'heavy' : pick(rand, BUILDS);
  const look = { palette: Math.floor(rand() * who.palettes) % who.palettes, build, marks: [], kit: some(rand, who.kit, Math.floor(rand() * 3)) };
  return { id: `${who.id}:${key.toString(36)}`, name, epithet: null, people: who.id, role: as, temper, strengths, weakness, look, voice: `${who.voice}-${rule.voice}` };
}

// An authored character (universe/npcs/index.js's Vader, Tammy and the rest)
// keeps its row: its persona is that row with a fixed id, and it gains the
// ledger, not a face. Its people is null: it is a fandom's, not the Expanse's.
export function authoredPersona(id, row = {}) {
  return {
    id: String(id),
    name: typeof row.name === 'string' ? row.name : String(id),
    epithet: null,
    people: null,
    role: ROLES.includes(row.role) ? row.role : 'ace',
    temper: { nerve: 1, pride: 1, patience: 0.5 },
    strengths: [],
    weakness: null,
    look: { palette: 0, build: 'standard', marks: [], kit: [] },
    voice: null,
    authored: true,
  };
}

const unit = (x) => typeof x === 'number' && Number.isFinite(x) && x >= 0 && x <= 1;
const strings = (a, of) => Array.isArray(a) && a.length <= 8 && a.every((x) => typeof x === 'string' && (!of || of.includes(x)));

// A persona from anywhere outside this module (a save, a message) is read
// field by field: a wrong one is no persona at all, never a half-trusted one.
export function readPersona(v) {
  if (!v || typeof v !== 'object') return null;
  const who = peopleOf(v.people);
  if (!who || !ROLES.includes(v.role)) return null;
  if (typeof v.id !== 'string' || v.id.length > 64 || typeof v.name !== 'string' || v.name.length > 64) return null;
  if (v.epithet !== null && (typeof v.epithet !== 'string' || v.epithet.length > 64)) return null;
  const t = v.temper;
  if (!t || !unit(t.nerve) || !unit(t.pride) || !unit(t.patience)) return null;
  if (!strings(v.strengths, STRENGTHS) || typeof v.weakness !== 'string' || !WEAKNESSES.includes(v.weakness.split(':')[0])) return null;
  const l = v.look;
  if (!l || !Number.isInteger(l.palette) || l.palette < 0 || l.palette >= who.palettes || !BUILDS.includes(l.build)) return null;
  if (!strings(l.marks) || !strings(l.kit, who.kit) || typeof v.voice !== 'string') return null;
  return {
    id: v.id, name: v.name, epithet: v.epithet, people: who.id, role: v.role,
    temper: { nerve: t.nerve, pride: t.pride, patience: t.patience },
    strengths: [...v.strengths], weakness: v.weakness,
    look: { palette: l.palette, build: l.build, marks: [...l.marks], kit: [...l.kit] }, voice: v.voice,
  };
}
