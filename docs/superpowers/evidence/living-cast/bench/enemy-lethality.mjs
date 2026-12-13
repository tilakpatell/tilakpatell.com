// Sim 1: what a pack does to a ship that never fires. hunterRules.js's createHunt, seeded, flown frame by frame.
import { hr, shipjs, diffjs, squad, seeded, DT, mean, sd, fmt, start, move, createShield, pct } from './lib.mjs';
const { SHIP, PACE } = shipjs;
const { DIFFICULTY, packSkill } = diffjs;
const SEEDS = Number(process.env.SEEDS ?? 40);
const SECONDS = Number(process.env.SECONDS ?? 120);
const PROFILES = {
  'straight@cruise': (s) => ({ ...s, speed: SHIP.cruise }),
  still: (s) => ({ ...s, speed: 0 }),
  'weave@cruise': (s, t) => ({ ...s, speed: SHIP.cruise, heading: s.heading + Math.sin(t * 0.7) * 0.012 }), // (the repo's own gentle weave, hunterSkills.test.js)
  'boost-away': (s) => ({ ...s, speed: SHIP.boost }),
  'hard-circle@cruise': (s) => ({ ...s, speed: SHIP.cruise, heading: s.heading + 1.6 * DT }),
};
export function fight({ seed, level, profile, faction = 'empire', ablate = {}, seconds = SECONDS, size, kinds }) {
  const d = DIFFICULTY[level];
  const rand = seeded(seed);
  const hunt = hr.createHunt({ rand, pressure: d.pressure ?? {} }); // (the level's hit budget, as hunters.js tunes it)
  const skill = ablate.skill ?? packSkill(d.skill, { heat: 0, promote: d.promote, rand: seeded(seed * 7 + 1) });
  let s = start();
  hunt.pack(faction, s, { skill, more: d.size, heat: 0, first: false, size, kinds });
  const n0 = hunt.live.length;
  if (ablate.slots) { const p = hunt.live[0].pack; p.tokens = squad.createTokens({ pools: { run: 99, tail: 99 }, timeout: 30 }); }
  if (ablate.noReact) for (const h of hunt.live) h.cool = 0;
  const sh = createShield({ regen: d.regen, bucket: !ablate.noBucket, regenOn: !ablate.noRegen });
  let shots = 0, lasers = 0, escapedAt = null, firstHit = null, firstShot = null;
  for (let t = 0; t < seconds; t += DT) {
    s = move(PROFILES[profile](s, t));
    for (const e of hunt.update(DT, s)) {
      if (e.type === 'shot' || e.type === 'missile') { shots += 1; firstShot ??= t; }
      else if (e.type === 'laser') { lasers += 1; firstHit ??= t; sh.hit(e.damage * d.damage, t); }
      else if (e.type === 'escaped') escapedAt ??= t;
    }
    sh.tick(DT, t);
    if (sh.st.dead !== null) break;
  }
  const dur = sh.st.dead ?? (escapedAt ?? seconds);
  return { n0, skill, shots, lasers, dead: sh.st.dead, escapedAt, dur, taken: sh.st.taken, raw: sh.st.raw, min: sh.st.min, firstHit, firstShot };
}
export function table(level, profile, ablate = {}, label = '', opts = {}) {
  const runs = [];
  for (let seed = 1; seed <= SEEDS; seed++) runs.push(fight({ seed, level, profile, ablate, ...opts }));
  const died = runs.filter((r) => r.dead !== null);
  const per = (f) => runs.map((r) => (f(r) / Math.max(1e-9, r.dur)) * 60);
  const out = {
    level, profile, label,
    pack: mean(runs.map((r) => r.n0)).toFixed(1),
    'shots/min': fmt(per((r) => r.shots), 0),
    'hits/min': fmt(per((r) => r.lasers), 1),
    'hit%': ((100 * runs.reduce((a, r) => a + r.lasers, 0)) / Math.max(1, runs.reduce((a, r) => a + r.shots, 0))).toFixed(1),
    'dmg/min(after bucket)': fmt(per((r) => r.taken), 0),
    died: `${died.length}/${runs.length}`,
    'ttd(s) of those': died.length ? fmt(died.map((r) => r.dead), 0) : '-',
    'min shield (mean)': mean(runs.map((r) => r.min)).toFixed(0),
    escaped: `${runs.filter((r) => r.escapedAt !== null).length}`,
    'first hit s': fmt(runs.filter((r) => r.firstHit !== null).map((r) => r.firstHit), 1),
  };
  return out;
}
// (run as a script; the benchmark test imports fight and table: scripts/ai-e2e/fight-bench.test.mjs)
const which = process.env.VITEST ? null : (process.argv[2] ?? 'base');
if (which === 'base') {
  for (const level of ['normal', 'hard', 'outlaw']) for (const p of Object.keys(PROFILES)) console.log(JSON.stringify(table(level, p)));
} else if (which === 'ablate') {
  // each mercy rule switched off alone (constants mutated in memory only), against the Normal straight@cruise baseline
  const level = process.argv[3] ?? 'normal';
  const profile = process.argv[4] ?? 'straight@cruise';
  const F = hr.FIGHT, L = hr.LASER;
  const keep = { spread: F.spread, lead: F.lead, sights: F.sights, range: F.range, near: F.near, speed: L.speed, tailSpread: F.tailSpread };
  const reset = () => { F.spread = keep.spread; F.lead = keep.lead; F.sights = keep.sights; F.range = keep.range; F.near = keep.near; L.speed = keep.speed; F.tailSpread = keep.tailSpread; };
  const cases = [
    ['baseline', () => {}, {}],
    ['no spread (FIGHT.spread 0)', () => { F.spread = 0; }, {}],
    ['half spread', () => { F.spread = keep.spread / 2; }, {}],
    ['full lead (FIGHT.lead 1)', () => { F.lead = 1.5; }, {}],
    ['no spread + full lead', () => { F.spread = 0; F.lead = 1.5; }, {}],
    ['no sights cone (fires at any angle)', () => { F.sights = -1; }, {}],
    ['all on a run at once (no slots/tokens)', () => {}, { slots: true }],
    ['no first-shot delay', () => {}, { noReact: true }],
    ['no fire bucket', () => {}, { noBucket: true }],
    ['no shield regen', () => {}, { noRegen: true }],
    ['range 16 -> 32', () => { F.range = 32; }, {}],
    ['no near limit', () => { F.near = 0; }, {}],
    ['all of the above aim rules: no spread, full lead, slots off', () => { F.spread = 0; F.lead = 1.5; }, { slots: true }],
    ['elite pilots (skill elite)', () => {}, { skill: 'elite' }],
  ];
  const K = process.env.KINDS ? process.env.KINDS.split(',') : undefined;
  for (const [label, set, ab] of cases) { reset(); set(); console.log(JSON.stringify(table(level, profile, ab, label, K ? { kinds: K } : {}))); }
  reset();
} else if (which === 'kinds') {
  for (const k of ['tie', 'interceptor', 'tiebomber', 'gunboat', 'missileboat', 'tieadvanced', 'slave1', 'patrol', 'suv', 'lowrider', 'mortyfighter', 'wardrone']) console.log(JSON.stringify(table('normal', 'straight@cruise', {}, `3x ${k}`, { kinds: [k, k, k] })));
}
