// The ground's hostiles on the living cast (docs/superpowers/specs/2026-12-13-
// the-living-cast-design.md; lane E): the adapter the galaxy's surface takes
// the cast through, so a trooper who shot you on Tatooine is somebody, is
// remembered between visits, and can be met again. The brains stay
// hostiles.js's; this only says who each one is, what a meeting writes and
// what it says when it sees you again. Pure, so it's tested in Node.
//
// Who: a quest's spawn is a slot (the site, the quest, the step, the spawn
// and its place in it), and a slot's person is the cast's persona from that
// seed, so every pilot meets the same person there (the decision: identity
// is seeded for all). The fandom's kinds reach the cast through FOLK: each
// borrows a people of the generated universe for its temper, its weakness
// and its epithets' words, and keeps its own face; an armoured or a machine
// kind goes by a designation made from its id, not a name. The authored
// (Vader, Jango and the rest) keep their rows with a fixed id. A beast, a
// machine of war and a target nobody is somebody: they are as they were.
//
// Memory is the ledger's (src/lib/npc/ledger.js), promoted on notice: a hit
// either way, a downing, or leaving it alive in a fight. One shot down is
// dead, and its slot has someone new, unless the story brings it back once.
// A meeting writes only to whoever was in it (the decision: the cast
// changes only who was there).
//
//   FOLK[kind] → { people, role, tag? }   AUTHORED: kinds with their own row
//   matters(spec) → whether a spawn is somebody
//   slotOf({ site, quest, step, spawn, i }) → the seed of a spawn's place
//   castOf(spec, slot, { ledger, universe?, rand? }) → { id, kind, persona,
//     who (what the ledger keeps to derive it again), record (as it was
//     before this visit, or null), back (it came back from the dead now) }
//   labelOf(cast) → its name, and its epithet once earned
//   howOf({ d, behind }) → 'range' | 'close' | 'tail' | null: how it lost
//   partingOf({ hp, hpMax, fought, downedYou }) → what leaving it writes
//   leaderOf(spec), warSlot(site, spec) → the ground war's leaders and their slots
//   soldierCounter(record, persona, soldier) → { weapon } | { hpMax } | null
//   counterPatch(record, persona, hostile) → its hostile with what it brings
//     because of how it lost (hostiles.js's own traits), or hostile itself
//   scarsOf(record) → its marks as scars on a body (castKits' biped table)
//   GROUND_RULES, castLines() → the matcher's rules for the ground
//   againLine(lines, cast, opts) / downLine(lines, cast, opts) → [speaker, text] | null

import { hash64, fold } from '../../../lib/space/hash64';
import { authoredPersona, personaOf } from '../../../lib/npc/persona';
import { counterOf, epithetOf, mayReturn, salient } from '../../../lib/npc/story';
import { createLines } from '../../../lib/npc/lines';
import { PEOPLE_KITS } from '../../../lib/three/castKits';

// people: whose temper, weakness and words a kind borrows; tag: a designation's prefix
const F = (people, role, tag = null) => Object.freeze({ people, role, tag });
export const FOLK = Object.freeze({
  stormtrooper: F('warden', 'fodder', 'TK'),
  scouttrooper: F('warden', 'harasser', 'TK'),
  shoretrooper: F('warden', 'fodder', 'TK'),
  snowtrooper: F('warden', 'fodder', 'TK'),
  deathtrooper: F('warden', 'heavy', 'DT'),
  clone: F('warden', 'fodder', 'CT'),
  battledroid: F('chorus', 'fodder', 'B1'),
  superdroid: F('chorus', 'heavy', 'B2'),
  tusken: F('ashkin', 'sniper'),
  aqualish: F('ashkin', 'harasser'),
  mercenary: F('ashkin', 'harasser'),
  ugnaught: F('ashkin', 'fodder'),
  wingguard: F('warden', 'caller'),
  wookiee: F('rime', 'heavy'),
  // (the ground war's sides: ground/troops.js's KINDS_OF_SIDE, and the sites' uniforms)
  sandtrooper: F('warden', 'fodder', 'TK'),
  rebel: F('lumen', 'harasser'),
  hothtrooper: F('lumen', 'harasser'),
});
export const AUTHORED = new Set(['vader', 'jango', 'greedo', 'maul', 'dooku', 'grievous', 'shin', 'inquisitor', 'luke']);
// the kinds that speak as a machine
const MACHINES = new Set(['battledroid', 'superdroid']);

export const matters = (spec) => Boolean(spec?.hostile) && spec.side !== 'yours' && (Object.hasOwn(FOLK, spec.kind) || AUTHORED.has(spec.kind));

export const slotOf = ({ site = '', quest = '', step = 0, spawn = 0, i = 0 } = {}) => `ground:${site}:${quest}:${step}:${spawn}:${i}`;

const hashed = (...parts) => fold(hash64(...parts.map(String))) >>> 0;
const seededRand = (...parts) => {
  let s = hashed(...parts) || 1;
  return () => ((s = Math.imul(s ^ (s >>> 15), 0x2c1b3c6d) ^ (s + 0x6d2b79f5)) >>> 0) / 4294967296;
};

// an epithet once earned is kept on the record for good (story.js's epithetOf)
function earned(ledger, record) {
  const ep = record && record.epithet == null ? epithetOf(record) : null;
  return ep ? ledger.update(record.id, { epithet: ep }) : record;
}

// a person for a slot: its first, or the one after if the first is dead
// (looked up to four deep), or the first back once from the dead
// (role: in place of the kind's, a leader's 'caller')
export function castOf(spec, slot, { ledger, universe = ledger?.universe ?? '', rand = null, role = null } = {}) {
  const kind = spec?.kind ?? '';
  if (AUTHORED.has(kind)) {
    const id = `ground:${kind}`;
    const persona = authoredPersona(id, { name: kind });
    const record = ledger?.get(id) ?? null;
    return { id, kind, persona, who: { seed: id, authored: true, role: persona.role }, record, back: false };
  }
  const own = FOLK[kind] ?? F('ashkin', 'fodder');
  const f = role ? { ...own, role } : own;
  for (let gen = 0; gen < 4; gen++) {
    const seed = gen ? `${slot}#${gen}` : slot;
    const persona = personaOf(seed, { people: f.people, role: f.role, universe });
    const who = { seed, people: persona.people, role: persona.role };
    const record = ledger?.get(persona.id) ?? null;
    if (!record || record.status === 'alive') return { id: persona.id, kind, persona, who, record: earned(ledger, record), back: false };
    if (record.status === 'dead') {
      const r = mayReturn(record, rand ?? seededRand(persona.id, record.seen));
      if (r.back) {
        ledger.update(persona.id, { status: 'alive', mark: 'returned' });
        ledger.update(persona.id, { mark: r.mark });
        return { id: persona.id, kind, persona, who, record: ledger.get(persona.id), back: true };
      }
    }
  }
  // (four dead in one place: the fifth is nobody you've met)
  const persona = personaOf(`${slot}#4`, { people: f.people, role: f.role, universe });
  return { id: persona.id, kind, persona, who: { seed: `${slot}#4`, people: persona.people, role: persona.role }, record: null, back: false };
}

// The ground war's leaders (ground/population.js's rosters): a squad's first
// is its leader, a post's and a beat's `:0`, each fill pair's even one. Its
// slot is its place in the war and its side, so a turf that changes hands
// has someone else at the post.
export function leaderOf(spec) {
  const id = String(spec?.id ?? '');
  if (/:[pb]\d+:0$/.test(id)) return true;
  const fill = /^f:[^:]+:(\d+)$/.exec(id);
  return Boolean(fill) && Number(fill[1]) % 2 === 0;
}
export const warSlot = (site, spec) => `ground:${site}:war:${spec?.side ?? ''}:${spec?.id ?? ''}`;

// story.js's counters as a soldier's (the ground war fights on fight.js's
// head, so a counter is what it carries): kept at range, a long-reach rifle;
// beaten close, a scoped carbine; outrun, a repeater; picked off from range
// or rammed, it comes armoured
const SOLDIER_COUNTERS = Object.freeze({ holdoff: { weapon: 'a280' }, sniper: { weapon: 'ee3' }, missile: { weapon: 'dlt19' }, flicker: { armour: 1.4 }, bomber: { armour: 1.4 } });
export function soldierCounter(record, persona, soldier) {
  const c = SOLDIER_COUNTERS[counterOf(record, persona)];
  if (!c) return null;
  if (c.weapon) return c.weapon === soldier?.weapon ? null : { weapon: c.weapon };
  return { hpMax: Math.round((soldier?.hpMax ?? 100) * c.armour) };
}

// a designation is the kind's prefix and digits from the person's own id
const designation = (tag, id) => `${tag}-${String(hashed('tag', id) % (tag.startsWith('B') ? 1000 : 10000)).padStart(tag.startsWith('B') ? 3 : 4, '0')}`;
const nameOfCast = (c) => {
  const tag = FOLK[c.kind]?.tag;
  return tag ? designation(tag, c.id) : c.persona?.name ?? c.kind;
};
export function labelOf(c) {
  const name = nameOfCast(c);
  const ep = c.record ? epithetOf(c.record) : null;
  return ep ? `${name} ${ep}` : name;
}

export function howOf({ d = Infinity, behind = false } = {}) {
  if (d >= 14) return 'range';
  if (d <= 5) return 'close';
  if (behind) return 'tail';
  return null;
}

export function partingOf({ hp = 1, hpMax = 1, fought = false, downedYou = false } = {}) {
  if (hp > 0 && hp / Math.max(1, hpMax) <= 0.5) return 'maimed';
  if (downedYou || !fought) return null;
  return 'youFled';
}

// story.js's counters (space's traits) as the ground's: kept at range, it
// circles wide; picked off from range, it comes in weaving; beaten close, it
// stands off further; outrun, it fires in bursts; rammed, it brings a shield
const GROUND_COUNTERS = Object.freeze({
  holdoff: (h) => ({ ...h, strafe: { speed: 2.6, every: 2, keep: 14 } }),
  flicker: (h) => ({ ...h, strafe: { speed: 3.2, every: 1.4, keep: 9 } }),
  sniper: (h) => ({ ...h, range: Math.round((h.range ?? 20) * 1.3) }),
  missile: (h) => ({ ...h, burst: { n: 3, gap: 0.14 } }),
  bomber: (h) => ({ ...h, shield: Math.max(h.shield ?? 0, 2) }),
});
export function counterPatch(record, persona, hostile) {
  if (!hostile || hostile.blade || hostile.melee) return hostile;
  const trait = counterOf(record, persona);
  return trait && GROUND_COUNTERS[trait] ? GROUND_COUNTERS[trait](hostile) : hostile;
}

// the ledger's marks (story.js's markOf) as the biped's scars
const SCAR_OF = Object.freeze({ scar: 'scar.face', burn: 'burn.side', plate: 'scar.chest', patch: 'scar.arm', scorch: 'burn.side' });
export function scarsOf(record) {
  const table = PEOPLE_KITS.biped.marks;
  const out = [];
  for (const m of record?.marks ?? []) {
    const name = SCAR_OF[m];
    if (!name || out.length >= 4) continue;
    const at = table[name];
    out.push({ kind: name.split('.')[0], at: at.at, dir: at.dir, len: at.len, width: at.width });
  }
  return out;
}

// The matcher's rules for the ground: `again` when someone you've met sees
// you, `down` when it has downed you. Facts: last (story.js's salient kind),
// machine, met, returned. A rule with more facts is the more specific.
const R = (concept, when, ...texts) => texts.map((text) => ({ concept, when, say: [['', text]] }));
export const GROUND_RULES = Object.freeze([
  ...R('again', {}, 'I know your face.', 'You. I remember you.'),
  ...R('again', { machine: true }, 'Profile match. Engaging.'),
  ...R('again', { last: 'maimed' }, 'You again. I still feel the last one.', 'I healed. You won’t.'),
  ...R('again', { last: 'maimed', machine: true }, 'Damage on record. Source located.'),
  ...R('again', { last: 'downedYou' }, 'Back on your feet? It won’t last.', 'I put you down once.'),
  ...R('again', { last: 'downedYou', machine: true }, 'Target previously dropped. Repeating.'),
  ...R('again', { last: 'youFled' }, 'You ran last time. Where to now?', 'Running again, or staying this time?'),
  ...R('again', { last: 'youFled', machine: true }, 'Subject withdrew at last contact. Pursuing.'),
  ...R('again', { last: 'fled' }, 'I got away once. I came back on purpose.'),
  ...R('again', { last: 'fled', machine: true }, 'Retreat logged. Returning to complete.'),
  ...R('again', { returned: true, last: 'maimed' }, 'You left me for dead. You should have made sure.'),
  ...R('again', { returned: true, last: 'maimed', machine: true }, 'Unit rebuilt. Grievance on file.'),
  ...R('again', { met: [3, 99] }, 'This again. One of us has to stop.'),
  ...R('down', {}, 'Stay down this time.', 'Remember who did that.'),
  ...R('down', { machine: true }, 'Target down. Logging it.'),
]);
export const castLines = () => createLines(GROUND_RULES);

const factsOf = (c) => {
  const s = salient(c.record);
  return {
    machine: MACHINES.has(c.kind),
    met: c.record?.tally?.met ?? 0,
    ...(s ? { last: s.kind === 'humiliated' ? 'maimed' : s.kind } : {}),
    ...(c.record?.marks?.includes('returned') ? { returned: true } : {}),
  };
};
// (`machine: false` is a fact a machine's rule fails on, so only machines get theirs)
const ask = (lines, concept, c, opts) => {
  const hit = lines.ask({ concept, ...factsOf(c) }, opts);
  return hit ? [labelOf(c), hit.say[0][1]] : null;
};
export const againLine = (lines, c, opts = {}) => (c?.record ? ask(lines, 'again', c, opts) : null);
export const downLine = (lines, c, opts = {}) => (c ? ask(lines, 'down', c, opts) : null);
