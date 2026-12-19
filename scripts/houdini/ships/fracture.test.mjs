// The broken ships' files hold the rule: each piece's body is the part's own
// collider from lib/combat/shipParts.js and its mass the share
// lib/combat/flight/breakup.js gives it, named as docs/assets/colliders.md asks,
// and a break never asks lib/physics/breaks.js for more bodies than it allows.
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { MeshoptDecoder } from 'meshoptimizer';
import { describe, expect, it } from 'vitest';
import { partsOf } from '../../../src/lib/combat/shipParts.js';
import { breakOf } from '../../../src/lib/combat/flight/breakup.js';
import { BREAK } from '../../../src/lib/physics/breaks.js';
import { CUTS, HULLS_PER_BREAK, LIVE, bodyEntry, bodyName, breakTable, fuseEntry, piecesFor, toFile, toUnit, tornName } from './fracture_lib.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..', '..');
const SHIPS = { tie: { metres: 7.24, kg: 4000 } };
const near = (a, b, tol = 1e-4) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

describe('fracture_lib', () => {
  it('keeps breaks.js and breakup.js limits', () => {
    expect(HULLS_PER_BREAK).toBe(BREAK.hullsPerBreak);
    expect(LIVE).toBe(BREAK.live);
  });

  it('moves a point between the unit frame and the file frame and back', () => {
    const frame = { mid: [0.1, -0.2, 0.3], length: 6.18 };
    const p = [0.4, 0.13, -0.5];
    expect(toUnit(frame, toFile(frame, p)).every((v, k) => near(v, p[k]))).toBe(true);
  });

  it('reads the TIE row as breakup.js does: a share floored at 0.02, mass in kg', () => {
    const table = breakTable(partsOf('tie'), SHIPS.tie);
    const row = partsOf('tie').parts.filter((p) => p.break);
    expect(table.map((t) => t.id)).toEqual(row.map((p) => p.id));
    for (const t of table) {
      const p = row.find((r) => r.id === t.id);
      expect(t.share).toBe(Math.max(0.02, p.break.mass));
      expect(t.mass).toBeCloseTo(4000 * t.share, 6);
      expect(t.collider).toEqual({ at: p.break.collider.at, size: p.break.collider.size });
    }
  });

  it('gives Low fewer, bigger pieces of the same break, each wing with its pylon', () => {
    const table = breakTable(partsOf('tie'), SHIPS.tie);
    const all = piecesFor(table, 'ultra');
    const lo = piecesFor(table, 'lo');
    expect(all).toHaveLength(table.length + 1);
    expect(lo.length).toBeLessThan(all.length);
    // every part is drawn once on Low: as a piece of its own or riding in one
    const drawn = lo.flatMap((p) => (p.id === 'body' ? p.parts : [...new Set([p.id, ...p.parts])]));
    expect(drawn.sort()).toEqual(table.map((t) => t.id).sort());
    expect(lo.find((p) => p.id === 'wing-port').parts).toEqual(['wing-port', 'pylon-port']);
  });

  it('fuses masses and boxes: a box that holds both, the summed mass', () => {
    const a = { id: 'a', share: 0.5, mass: 2000, collider: { at: [0.4, 0, 0], size: [0.1, 1, 1] } };
    const b = { id: 'b', share: 0.25, mass: 1000, collider: { at: [0.2, 0, 0], size: [0.3, 0.1, 0.1] } };
    const f = fuseEntry(a, [b]);
    expect(f.mass).toBe(3000);
    expect(f.share).toBe(0.75);
    expect(f.collider.at[0]).toBeCloseTo(0.25, 9);
    expect(f.collider.size).toEqual([expect.closeTo(0.4, 9), 1, 1]);
    expect(fuseEntry({ ...a, id: 'body' }, [b]).collider).toEqual(a.collider);
  });

  it('never sheds more bodies than a break holds, halves included', () => {
    const row = partsOf('tie');
    const ship = { pos: [0, 0, 0], vel: [0, 0, 0], mass: SHIPS.tie.kg, metres: SHIPS.tie.metres, at: (p) => p, way: (v) => v };
    for (const [how, blow] of [['burn', 1], ['split', 3]]) {
      for (let seed = 0; seed < 20; seed++) {
        const out = breakOf(row, ship, { hull: 1, blow, seed });
        expect(out.how).toBe(how);
        expect(out.pieces.length).toBeLessThanOrEqual(HULLS_PER_BREAK);
      }
    }
  });
});

const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder });

for (const [kind, ship] of Object.entries(SHIPS)) {
  const row = partsOf(kind);
  const table = breakTable(row, ship);
  const body = bodyEntry(row, ship);
  for (const [cut, { suffix }] of Object.entries(CUTS)) {
    const file = join(ROOT, 'public', 'models', 'broken', `${kind}${suffix}.glb`);
    describe.skipIf(!existsSync(file))(`${kind}${suffix}.glb`, () => {
      it('has a piece a part, each body the part’s collider and mass', async () => {
        await MeshoptDecoder.ready;
        const doc = await io.readBinary(new Uint8Array(readFileSync(file)));
        const top = doc.getRoot().listNodes().find((n) => n.getName() === `${kind}_broken`);
        const { fracture } = top.getExtras();
        expect(fracture.metres).toBe(ship.metres);
        expect(fracture.kg).toBe(ship.kg);
        const length = fracture.unit.length;
        const wanted = piecesFor(table, cut);
        const nodes = top.listChildren();
        const byId = Object.fromEntries(nodes.map((n) => [n.getName().replace(/^piece_/, ''), n]));
        for (const { id, parts } of wanted) {
          const node = byId[id];
          expect(node, `piece_${id}`).toBeDefined();
          const own = id === 'body' ? body : table.find((t) => t.id === id);
          const e = fuseEntry(own, parts.filter((p) => p !== id).map((p) => table.find((t) => t.id === p)));
          const physical = node.listChildren().find((c) => c.getName() === bodyName(id));
          expect(physical, bodyName(id)).toBeDefined();
          expect(physical.getExtras().mass).toBeCloseTo(e.mass, 0);
          const cuboid = physical.listChildren().find((c) => c.getName() === 'cuboid');
          cuboid.getScale().forEach((v, k) => expect(v).toBeCloseTo(e.collider.size[k] * length, 4));
          node.getTranslation().forEach((v, k) => expect(v).toBeCloseTo(e.collider.at[k] * length + fracture.unit.mid[k], 4));
          expect(node.listChildren().some((c) => c.getName() === `part_${id}`), `part_${id}`).toBe(true);
          if (id !== 'body') expect(node.listChildren().some((c) => c.getName() === tornName(id)), tornName(id)).toBe(true);
        }
        const dynamic = nodes.filter((n) => n.listChildren().some((c) => c.getName().endsWith('_physical_dynamic')));
        const fixed = nodes.filter((n) => n.listChildren().some((c) => c.getName() === 'part_body_physical_fixed'));
        expect(fixed).toHaveLength(1);
        // every moving piece is one of the row's parts or a half the seam makes, and the
        // file has no more pieces than one break plus the halves; how many one break
        // draws at once is breakup.js's `shed` (above)
        const halves = ['body-fore', 'body-aft'];
        for (const n of dynamic) expect([...table.map((t) => t.id), ...halves]).toContain(n.getName().replace(/^piece_/, ''));
        expect(nodes.length).toBeLessThanOrEqual(table.length + 1 + halves.length);
        if (cut === 'lo') expect(nodes.length).toBeLessThan(table.length + 1);
      });
    });
  }
}
