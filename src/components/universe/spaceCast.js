// The map's hunters on the living cast (docs/superpowers/specs/2026-12-13-
// the-living-cast-design.md; lane C): the adapter space takes the cast
// through, as the ground's is galaxy/surface/groundCast.js. The brains stay hunterRules.js's;
// this says who each hunter is, what a meeting writes, who comes back and
// what it says when it does. Pure (no three.js), so it's tested in Node.
//
// Who: a hunter's place in a pack is a slot (its faction, its kind, the
// sector it came to, the hour, its place in the pack), and a slot's person
// is the cast's persona from that seed in this universe (the home one, or a
// pocket's word), so two pilots in one sector in one hour meet the same
// people (the decision: identity is seeded for all). A fandom's faction
// borrows a people of the generated universe for its temper, weakness and
// epithets (FOLK), and keeps its own ships; a military faction's pilots go
// by a call sign made from their id. A faction's ace and the bounty hunters
// are authored, with a fixed id (Vader's is `vader`, as on the rest of the
// map); a drone or a car bomb is nobody.
//
// Memory is the ledger's, promoted on notice (your hit on it, its hit on
// you, it shot down, it got away, it downed you), each ending written
// through encounter.js's `end`, so one that flees home is `gone` with what
// it had left and cause (`due`). The next time its faction comes for you it
// comes along, the first of the pack: marked by what you did to it
// (story.js's markOf, drawn as scorch through lib/three/castMarks.js), with
// what it learnt (story.js's counterOf, a trait hunterRules.js flies), its
// name on the lock and a line that refers to last time. A meeting writes
// only to whoever was in it (the decision: the cast changes only who was
// there).
//
//   castWordOf(location) → the ledger's universe: the home one's word, or a pocket's
//   FOLK, AUTHORED, CALLS
//   folkOf(faction, kind, kinds?) → { people, role, call? } | { authored } | null (nobody)
//   hunterSlot({ faction, kind, place, hour, i }) → a seed; slotParts(seed) → { faction, kind } | null
//   castOfHunter({ faction, kind, slot }, { ledger, universe, kinds? }) → { id, kind, faction, persona, who, record } | null
//   labelOf(cast) → its name or call sign, and its epithet once earned
//   howOf({ d, behind, ram }) → how it lost: 'ram' | 'range' | 'close' | 'tail' | null
//   SPACE_RULES, spaceLines(), backLine(lines, cast, opts) / downLine(lines, cast, opts) → text | null
//   RETURN_AFTER: one that fled this visit isn't back before this (ms); a reload is later
//   createSpaceCast({ ledger, universe, now?, kinds?, place?, hour?, back?(cast) }) → {
//     (back: told when a returner joins a pack, for its line and its name on the HUD)
//     join(members, faction) → the casts joined (h.cast set; the first that is a
//       returner's kind is the returner, its counter on h.type and its name on h.target),
//     due(faction) → the returner's { record, kind } | null,
//     hit(id, { d, behind, ram }), hitYou(id), downed(id), fled({ id, hp, of }), downedYou(id),
//     cast(id) → the cast for a hunter id | null, flush() }

import { hash64, fold } from '../../lib/space/hash64';
import { authoredPersona, personaOf } from '../../lib/npc/persona';
import { counterOf, epithetOf, markOf, salient } from '../../lib/npc/story';
import { encounterOf, end } from '../../lib/npc/encounter';
import { createLines } from '../../lib/npc/lines';
import { shipScorchOf } from '../../lib/three/castMarks';
import { TRAITS, traitsOf } from './hunterRules';
import { pocketOf } from '../expanse/pocket';

// the universe a page is in, for its ledger: a pocket's word from the hash's
// query (#/universe?seed=bright sea) or the page's, else the home one's
export function castWordOf({ search = '', hash = '' } = {}) {
  const q = String(hash).indexOf('?');
  const inHash = pocketOf(q >= 0 ? String(hash).slice(q) : '');
  return inHash.pocket ? inHash.word : pocketOf(String(search)).word;
}

const F = (people, call = null) => Object.freeze({ people, call });
// a faction's pilots: whose temper, weakness and words they borrow; a call: their call signs' words
export const FOLK = Object.freeze({
  empire: F('warden', 'Cinder'),
  navy: F('warden', 'Basalt'),
  isb: F('warden', 'Lantern'),
  weequay: F('ashkin'),
  federation: F('warden', 'Pike'),
  fedfleet: F('warden', 'Pike'),
  fedpolice: F('warden', 'Badge'),
  mortys: F('ashkin'),
  zigerions: F('chorus'),
  council: F('lumen'),
  bugs: F('chorus'),
  dea: F('warden', 'Unit'),
  apd: F('warden', 'Car'),
  cartel: F('ashkin'),
  pollos: F('ashkin'),
  jacks: F('ashkin'),
  // (who comes for the Star Destroyer: the Alliance's squadrons, by their colours, and the same pirates)
  rebellion: F('warden', 'Red'),
  rebelnavy: F('warden', 'Gold'),
  alliance: F('warden', 'Green'),
  corsairs: F('ashkin'),
});
// a faction's ace and the bounty hunters, by kind: the same person every
// time (a character's own id where the map has one: npcs/index.js)
export const AUTHORED = Object.freeze({
  tieadvanced: 'vader', slave1: 'fett', evilmortyship: 'evilmorty', suvace: 'hank', gusvolvo: 'hunter:gusvolvo',
  ig2000: 'hunter:ig2000', houndstooth: 'hunter:houndstooth', punishingone: 'hunter:punishingone',
  phoenixperson: 'hunter:phoenixperson', krombopulos: 'hunter:krombopulos', cousins: 'hunter:cousins',
  redleader: 'hunter:redleader', goldleader: 'hunter:goldleader',
});
export const CALLS = Object.freeze(Object.fromEntries(Object.entries(FOLK).filter(([, f]) => f.call).map(([k, f]) => [k, f.call])));

// a role from what the kind flies: its traits, read as the persona's roles
function roleOf(type) {
  const t = type ? traitsOf(type) : [];
  if (t.includes('sniper')) return 'sniper';
  if (t.includes('bomber') || t.includes('missile') || t.includes('ion')) return 'heavy';
  if (t.includes('medic') || t.includes('spotlight')) return 'caller';
  if (t.includes('flicker') || t.includes('holdoff')) return 'harasser';
  return 'fodder';
}

export function folkOf(faction, kind, kinds = {}) {
  if (Object.hasOwn(AUTHORED, kind)) return { authored: AUTHORED[kind] };
  const type = kinds[kind];
  // (a drone, a car bomb: nobody flies it)
  if (type && traitsOf(type).includes('rammer')) return null;
  const f = FOLK[faction];
  if (!f) return null;
  return { people: f.people, role: roleOf(type), call: f.call };
}

const word = (s) => String(s ?? '').replace(/:/g, '_');
export const hunterSlot = ({ faction, kind, place = 'open', hour = 0, i = 0 } = {}) => `space:${word(faction)}:${word(kind)}:${word(place)}:${hour}:${i}`;
export function slotParts(seed) {
  const m = /^space:([^:]+):([^:]+):/.exec(String(seed ?? ''));
  return m ? { faction: m[1], kind: m[2] } : null;
}

const hashed = (...parts) => fold(hash64(...parts.map(String))) >>> 0;
// an epithet once earned is the record's for good
function earned(ledger, record) {
  const ep = record && record.epithet == null ? epithetOf(record) : null;
  return ep ? ledger.update(record.id, { epithet: ep }) : record;
}

export function castOfHunter({ faction, kind, slot }, { ledger = null, universe = ledger?.universe ?? 'tilakverse', kinds = {} } = {}) {
  const folk = folkOf(faction, kind, kinds);
  if (!folk) return null;
  if (folk.authored) {
    const id = folk.authored;
    const persona = authoredPersona(id, { name: kind, role: 'ace' });
    return { id, kind, faction, persona, who: { seed: id, authored: true, role: 'ace' }, record: ledger?.get(id) ?? null, call: null };
  }
  const persona = personaOf(slot, { people: folk.people, role: folk.role, universe });
  const record = ledger ? earned(ledger, ledger.get(persona.id)) : null;
  const call = folk.call ? `${folk.call} ${1 + (hashed('call', persona.id) % 12)}` : null;
  return { id: persona.id, kind, faction, persona, who: { seed: slot, people: persona.people, role: persona.role }, record, call };
}

export function labelOf(c) {
  const name = c?.call ?? c?.persona?.name ?? '';
  const ep = c?.record ? epithetOf(c.record) : null;
  return ep ? `${name} ${ep}` : name;
}

// how it lost, from where you were when you last hit it (map units: the
// guns reach 30, a pass is under 6)
export function howOf({ d = Infinity, behind = false, ram = false } = {}) {
  if (ram) return 'ram';
  if (behind) return 'tail';
  if (d >= 18) return 'range';
  if (d <= 6) return 'close';
  return null;
}

// The matcher's rules for space: `back` when one you've met comes for you
// again, `down` when it has just downed you. Facts: last (story.js's salient
// kind), counter (the trait it brings because of how it lost), met. The
// rule with the most facts wins, so its counter's line beats its kind's.
const R = (concept, when, ...texts) => texts.map((text) => ({ concept, when, say: [['comms', text]] }));
export const SPACE_RULES = Object.freeze([
  ...R('back', {}, 'You again. I remember this ship.', 'Your hull is on my board. I kept the spot.'),
  ...R('back', { last: 'fled' }, 'I got home last time. I came back on purpose.', 'You let me limp off. You should not have.'),
  ...R('back', { last: 'maimed' }, 'You burned my hull. I kept the scorch to show you.', 'I flew home in pieces. Now you get the rest.'),
  ...R('back', { last: 'downedYou' }, 'I put you down once. Lie still this time.'),
  ...R('back', { last: 'youFled' }, 'You ran last time. Not far enough.'),
  ...R('back', { last: 'maimed', counter: 'holdoff' }, 'You sat on my tail and cut me up. I keep my distance now.'),
  ...R('back', { last: 'fled', counter: 'holdoff' }, 'You chased me off from behind. Not this time.'),
  ...R('back', { last: 'maimed', counter: 'missile' }, 'You outflew me once. These will not be outflown.'),
  ...R('back', { last: 'fled', counter: 'missile' }, 'You outran me. Try outrunning these.'),
  ...R('back', { last: 'maimed', counter: 'flicker' }, 'You picked me off from far out. Try finding me now.'),
  ...R('back', { last: 'fled', counter: 'flicker' }, 'You shot me from range. I learnt to be hard to see.'),
  ...R('back', { last: 'maimed', counter: 'sniper' }, 'Close in, you had me. I will stay out here.'),
  ...R('back', { last: 'fled', counter: 'sniper' }, 'You beat me up close. I fight from far now.'),
  ...R('back', { last: 'maimed', counter: 'bomber' }, 'You rammed me. I brought something heavier.'),
  ...R('back', { last: 'fled', counter: 'bomber' }, 'You put your hull through mine. Mine is ready now.'),
  ...R('back', { met: [3, 99] }, 'How many times now? One of us has to stop.'),
  ...R('down', {}, 'Down you go. Remember who did it.', 'That one is for my board.'),
]);
export const spaceLines = () => createLines(SPACE_RULES);

const factsOf = (c) => {
  const s = salient(c.record);
  const counter = c.counter ?? null;
  return {
    met: c.record?.tally?.met ?? 0,
    ...(s ? { last: s.kind === 'humiliated' ? 'maimed' : s.kind } : {}),
    ...(counter ? { counter } : {}),
  };
};
const ask = (lines, concept, c, opts) => lines.ask({ concept, ...factsOf(c) }, opts)?.say?.[0]?.[1] ?? null;
export const backLine = (lines, c, opts = {}) => (c?.record ? ask(lines, 'back', c, opts) : null);
export const downLine = (lines, c, opts = {}) => (c ? ask(lines, 'down', c, opts) : null);

const SPACE_TRAITS = new Set(TRAITS);
// one that got away comes back on a later visit, or this long after on this one (ms)
export const RETURN_AFTER = 4 * 60 * 1000;

export function createSpaceCast({ ledger, universe = ledger?.universe ?? 'tilakverse', now = () => Date.now(), kinds = {}, place = () => 'open', hour = () => Math.floor(now() / 3600000), back: onBack = null } = {}) {
  const byId = new Map(); // hunter id → { cast, how, by, hitYou, shot }
  const fledNow = new Set(); // (got away this visit: back on a later one, or once RETURN_AFTER has gone by)
  let packs = 0;
  const write = (c, ending, detail = {}) => {
    const enc = encounterOf({ who: [c.id], cast: { [c.id]: c.who }, why: c.back ? 'revenge' : 'patrol', from: c.place, to: c.place });
    return enc ? end(ledger, enc, { [c.id]: ending }, { place: c.place, ...detail })[0] : null;
  };
  const refresh = (c) => {
    c.record = ledger.get(c.id);
    c.scorch = shipScorchOf(c.record?.marks ?? []);
  };

  function due(faction) {
    const owed = ledger.people()
      .filter((r) => !r.authored && r.status !== 'dead' && r.due && (!fledNow.has(r.id) || now() - r.due.t >= RETURN_AFTER) && slotParts(r.seed)?.faction === faction && kinds[slotParts(r.seed).kind])
      .sort((a, b) => a.due.t - b.due.t || (a.id < b.id ? -1 : 1));
    return owed.length ? { record: owed[0], kind: slotParts(owed[0].seed).kind } : null;
  }

  function join(members, faction, back = null) {
    const at = word(place());
    const h0 = hour();
    packs += 1;
    const out = [];
    let returned = false;
    members.forEach((h, i) => {
      let c;
      if (back && !returned && h.kind === back.kind) {
        returned = true;
        const r = back.record;
        const persona = personaOf(r.seed, { people: r.people, role: r.role, universe });
        c = { id: r.id, kind: h.kind, faction, persona, who: { seed: r.seed, people: r.people, role: r.role }, record: r, call: castOfHunter({ faction, kind: h.kind, slot: r.seed }, { universe, kinds })?.call ?? null, back: true };
        // it has come: its cause answered, alive again, met once more
        ledger.update(r.id, { status: 'alive', due: null });
        ledger.notice(r.id, c.who, { type: 'met', place: at });
        c.record = earned(ledger, ledger.get(r.id));
        const trait = counterOf(c.record, persona);
        if (trait && SPACE_TRAITS.has(trait) && !traitsOf(h.type).includes(trait)) {
          c.counter = trait;
          h.type = { ...h.type, traits: [...traitsOf(h.type), trait] };
        }
      } else {
        c = castOfHunter({ faction, kind: h.kind, slot: hunterSlot({ faction, kind: h.kind, place: `${at}#${packs}`, hour: h0, i }) }, { ledger, universe, kinds });
        if (!c) return;
      }
      c.place = at;
      c.scorch = shipScorchOf(c.record?.marks ?? []);
      h.cast = c;
      if (h.target) h.target.name = labelOf(c) || undefined;
      byId.set(h.id, { cast: c, how: null, by: null, hitYou: false, shot: false });
      out.push(c);
    });
    const comer = out.find((c) => c.back);
    if (comer) onBack?.(comer);
    return out;
  }

  const of = (id) => byId.get(id) ?? null;
  return {
    join,
    due,
    cast: (id) => of(id)?.cast ?? null,
    // your shot landed on it: noticed once a meeting, and how and with what remembered
    hit(id, { d = Infinity, behind = false, ram = false } = {}) {
      const m = of(id);
      if (!m) return;
      m.how = howOf({ d, behind, ram }) ?? m.how;
      m.by = ram ? 'ram' : 'bolt';
      if (!m.shot) {
        m.shot = true;
        ledger.notice(m.cast.id, m.cast.who, { type: 'shot', place: m.cast.place });
      }
    },
    hitYou(id) {
      const m = of(id);
      if (!m || m.hitYou) return;
      m.hitYou = true;
      ledger.notice(m.cast.id, m.cast.who, { type: 'hitYou', place: m.cast.place });
    },
    downed(id) {
      const m = of(id);
      if (!m) return;
      write(m.cast, 'downed', { how: m.how, by: m.by });
      byId.delete(id);
    },
    // it got away (hunterRules.js's `fled`): gone home with what it had left,
    // with cause; maimed if it went at half or less, marked by what hit it
    fled({ id, hp = 1, of: most = 1 } = {}) {
      const m = of(id);
      if (!m) return null;
      const left = Math.max(0, Math.min(1, hp / Math.max(1e-6, most)));
      if (m.by && left <= 0.5) ledger.notice(m.cast.id, m.cast.who, { type: 'maimed', place: m.cast.place, data: { how: m.how, by: m.by } });
      const r = write(m.cast, 'fled', { how: m.how, left });
      fledNow.add(m.cast.id);
      const mark = m.by ? markOf({ type: 'fled', data: { by: m.by } }) : null;
      if (mark) ledger.update(m.cast.id, { mark });
      byId.delete(id);
      return r && ledger.get(m.cast.id);
    },
    downedYou(id) {
      const m = of(id);
      if (!m) return null;
      write(m.cast, 'youDowned');
      refresh(m.cast);
      return m.cast;
    },
    forget: (id) => byId.delete(id),
    clear: () => byId.clear(),
    flush: () => ledger.flush(),
  };
}
