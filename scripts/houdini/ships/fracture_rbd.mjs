// A short rigid-body preview of a ship's break, against the rule it is meant to
// follow: lib/combat/flight/breakup.js says how each piece leaves (its mass, its
// way, its turn) and that it then flies as it left; Houdini's Bullet solver flies
// the same pieces, from the same start, as the bodies their shapes make.
//
//   npx vite-node scripts/houdini/ships/fracture_rbd.mjs -- tie start [--cut hq] [--energy 900] [--seed 7]
//   hython scripts/houdini/ships/fracture_rbd.py tie [cut]
//   npx vite-node scripts/houdini/ships/fracture_rbd.mjs -- tie compare
//
// `start` writes .work/<kind>/rbd/start.json: every piece as pieceOf throws it,
// a ship at rest hit with the energy hunters.js gives (900), the rand seeded as
// fracture_view.html's, so the frames and the preview are the same break; the
// ball takes the pieces' summed recoil. `compare` reads the solver's
// .work/<kind>/rbd/sim.json and writes compare.md: each piece's mass by the rule
// and by its shape at one density, its spin at the start and after a second,
// how far its path parts from the rule's, and the momentum the break keeps.
// It reports; it never changes the rule.

import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { partsOf } from '../../../src/lib/combat/shipParts.js';
import { pieceOf, recoil } from '../../../src/lib/combat/flight/breakup.js';
import { bodyEntry, breakTable } from './fracture_lib.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const args = process.argv.slice(2).filter((a) => a !== '--');
const opt = (name, fallback) => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 ? args[i + 1] : fallback;
};
const [kind = 'tie', step = 'start'] = args.filter((a, i) => !a.startsWith('--') && !(i > 0 && args[i - 1].startsWith('--')));
const work = join(HERE, '.work', kind);
const out = join(work, 'rbd');
mkdirSync(out, { recursive: true });

const ship = JSON.parse(readFileSync(join(work, 'ship.json'), 'utf8'));
const { frame, kg } = ship;
const perUnit = frame.metres / frame.length; // a file unit in metres
const row = partsOf(kind);
const table = breakTable(row, { metres: frame.metres, kg });
const body = bodyEntry(row, { metres: frame.metres, kg });

const add = (a, b) => a.map((v, k) => v + b[k]);
const sub = (a, b) => a.map((v, k) => v - b[k]);
const mul = (a, s) => a.map((v) => v * s);
const len = (a) => Math.hypot(...a);
const fmt = (v, d = 2) => (Number.isFinite(v) ? v.toFixed(d) : '–');
const vec = (a, d = 2) => `(${a.map((v) => fmt(v, d)).join(', ')})`;

if (step === 'start') {
  const energy = Number(opt('energy', 900));
  let seed = Number(opt('seed', 7));
  const rand = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296); // fracture_view.html's
  const at = (l) => l.map((v, k) => (v * frame.length + frame.mid[k]) * perUnit);
  const view = { at, way: (d) => mul(d, 1 / (len(d) || 1)), vel: [0, 0, 0], spin: [0, 0, 0], metres: frame.metres, mass: kg };
  const pieces = table.map((t) => {
    const p = pieceOf({ id: t.id, kind: t.kind, break: { root: t.root, seam: t.seam, mass: t.share, collider: { shape: 'cuboid', ...t.collider } } }, view, { energy, rand });
    return { id: t.id, pos: p.pos, vel: p.vel, spin: p.spin, mass: p.mass, size: p.collider.size };
  });
  const vel = pieces.reduce((a, p) => add(a, recoil(p, view)), [0, 0, 0]);
  pieces.push({ id: 'body', pos: at(body.collider.at), vel, spin: [0, 0, 0], mass: body.mass, size: body.metres, recoilEach: pieces.map((p) => ({ id: p.id, recoil: recoil(p, view) })) });
  const start = { kind, cut: opt('cut', 'hq'), energy, seed: Number(opt('seed', 7)), perUnit, kg, fps: 60, seconds: 1, gravity: 0, pieces };
  writeFileSync(join(out, 'start.json'), JSON.stringify(start, null, 1));
  console.log(`start: ${pieces.length} bodies → ${join(out, 'start.json')}`);
} else if (step === 'compare') {
  const start = JSON.parse(readFileSync(join(out, 'start.json'), 'utf8'));
  const sim = JSON.parse(readFileSync(join(out, 'sim.json'), 'utf8'));
  const T = start.seconds;
  const lines = [];
  const rule = Object.fromEntries(start.pieces.map((p) => [p.id, p]));
  const last = sim.frames.at(-1);
  const first = sim.frames[0];
  const total = Object.values(sim.volumes).reduce((s, v) => s + v, 0);
  lines.push(`# ${kind}: the break flown by Houdini's Bullet against breakup.js`, '');
  lines.push(`Cut ${sim.cut}; a ship of ${kg} kg at rest, hit with ${start.energy} (pieceOf's push ${fmt(len(rule[table[0].id].vel), 2)} m/s along each seam), the rand seeded ${start.seed}; ${T} s at ${start.fps} frames a second, ${sim.substeps} substeps, no gravity; Houdini ${sim.houdini}. Each body is its piece's convex hull at one density, so its mass is ${kg} kg shared by hull volume.`, '');
  lines.push('| piece | rule kg | by shape kg | rule spin rad/s | Bullet spin at start | Bullet spin at 1 s | rule path at 1 s m | Bullet path at 1 s m | parted m | centre off m |');
  lines.push('| --- | ---: | ---: | --- | --- | --- | ---: | ---: | ---: | ---: |');
  let pRule = [0, 0, 0], pSim0 = [0, 0, 0], pSim1 = [0, 0, 0];
  for (const id of Object.keys(rule)) {
    const r = rule[id];
    const s0 = first.bodies[id], s1 = last.bodies[id];
    if (!s0 || !s1) continue;
    const shapeKg = (kg * sim.volumes[id]) / total;
    const rulePos = add(r.pos, mul(r.vel, T));
    const parted = len(sub(s1.P, add(sim.start[id].P, mul(r.vel, T))));
    pRule = add(pRule, mul(r.vel, r.mass));
    pSim0 = add(pSim0, mul(s0.v, shapeKg));
    pSim1 = add(pSim1, mul(s1.v, shapeKg));
    lines.push(`| ${id} | ${fmt(r.mass, 0)} | ${fmt(shapeKg, 0)} | ${vec(r.spin)} | ${vec(s0.w)} | ${vec(s1.w)} | ${fmt(len(sub(rulePos, r.pos)))} | ${fmt(len(sub(s1.P, sim.start[id].P)))} | ${fmt(parted)} | ${fmt(len(sub(sim.start[id].P, r.pos)))} |`);
  }
  lines.push('', `Momentum, kg m/s: the rule's pieces and ball ${vec(pRule, 0)}; Bullet's bodies at the first frame ${vec(pSim0, 0)}, after a second ${vec(pSim1, 0)}.`);
  lines.push('', '"parted" is how far Bullet\'s body ends from where it would be had it kept its start way, so it is what contact did; "centre off" is how far the hull\'s middle of mass is from the collider\'s middle the rule throws it from.');
  writeFileSync(join(out, 'compare.md'), `${lines.join('\n')}\n`);
  console.log(lines.join('\n'));
}
