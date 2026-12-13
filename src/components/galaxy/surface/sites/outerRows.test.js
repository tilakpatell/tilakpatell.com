import { describe, it, expect } from 'vitest';
import { standRows } from './outerRows';
import { siteOf } from './index';
import { heightFor, standable } from './validity';
import FOOT from './footprints.json';

describe('stands as scatter rows (`standRows`)', () => {
  it('makes a row a kind and sink, each item in the world’s frame', () => {
    const rows = standRows(
      [
        { kind: 'tree', at: [10, 0], yaw: 1, scale: 2, sink: 0.3 },
        { kind: 'tree', at: [0, 10], sink: 0.3 },
        { kind: 'tree', at: [0, 0] },
        { kind: 'fern', at: [1, 1] },
      ],
      { at: [100, 50], yaw: Math.PI / 2, solid: { tree: 0.5, fern: false }, canopy: { tree: 3 }, shadow: { fern: false } },
    );
    expect(rows.map((r) => [r.kind, r.sink, r.items.length])).toEqual([['tree', 0.3, 2], ['tree', 0.1, 1], ['fern', 0.1, 1]]);
    // (a place turned a quarter: its +x is the world's -z, as sites/index.js turns a place's things)
    expect(rows[0].items[0]).toEqual({ at: [100, 40], yaw: 2.57, scale: 2 });
    expect(rows[0].items[1].at).toEqual([110, 50]);
    expect(rows[0]).toMatchObject({ solid: 0.5, canopy: 3 });
    expect(rows[2]).toMatchObject({ solid: false, shadow: false });
    expect(rows[0].shadow).toBeUndefined();
  });

  it('gives a built kind its options', () => {
    const [lamp] = standRows([{ kind: 'lamp', at: [4, 0] }], { solid: 0.2, opts: { lamp: { h: 5 } } });
    expect(lamp).toMatchObject({ kind: 'lamp', solid: 0.2, opts: { h: 5 } });
  });

  it('refuses a thing with a height or a pose of its own', () => {
    expect(() => standRows([{ kind: 'vaporator', at: [0, 0], y: 7 }])).toThrow(/y of its own/);
    expect(() => standRows([{ kind: 'wreck', at: [0, 0], roll: 1 }])).toThrow(/roll/);
  });
});

// The Mandalorian's worlds, held to what their audit found (2026-12-06,
// docs/superpowers/evidence/sw-audit-outer/README.md)
const WORLDS = ['nevarro', 'mandalore', 'lothal', 'sorgan'];
// the light kinds (3,000 triangles and under) a world has many of: a row's,
// never put one by one. The heavy and few (Nevarro's houses, domes and
// stalls, Lothal's spires: 10,000 to 16,000 triangles, no far copy of some)
// stay put, drawn only when in view: as rows they drew a third more
// triangles in Nevarro's square for a tenth fewer draws
const LIGHT = ['sorganbirch', 'sorganfir', 'sorganfern', 'glassshard', 'lavarock', 'lamp'];

describe.each(WORLDS)('%s, as its audit left it', (id) => {
  const site = siteOf(id);
  const h = heightFor(site);
  const things = [...site.places.flatMap((p) => p.things), ...(site.things ?? [])];
  const rows = site.scatter.filter((r) => r.items && !r.city);
  // (what's solid over a footprint: a put building or tent, where its plan is known)
  const walls = things.filter((t) => t.solid !== false && FOOT[t.kind] && !t.abs).map((t) => ({ kind: t.kind, at: t.at, r: (Math.min(FOOT[t.kind][0], FOOT[t.kind][1]) / 2) * (t.scale ?? 1) * 0.85 }));
  const inWall = (at) => walls.find((w) => Math.hypot(at[0] - w.at[0], at[1] - w.at[1]) < w.r);

  it('draws its light, many things as rows, and bumps into a tree at its trunk, not its crown', () => {
    for (const r of rows) expect(LIGHT, r.kind).toContain(r.kind);
    // (put on its own, a model is solid over its whole box: a tree says its trunk, a fern nothing)
    const TREE = /birch|fir$|fern/;
    for (const t of things.filter((q) => TREE.test(q.kind))) expect(t.solid === false || t.solid?.r < 1.2, `${t.kind} at ${t.at}`).toBe(true);
    // (and the rest of the light kinds are never put one by one)
    for (const t of things) expect(LIGHT.filter((k) => !TREE.test(k)), `${t.kind} at ${t.at}`).not.toContain(t.kind);
  });

  it('gives every row’s items a spot in the world, and its trees a trunk, not a crown, to bump into', () => {
    for (const r of rows) {
      expect(r.items.length, r.kind).toBeGreaterThan(0);
      for (const it of r.items) {
        expect(Number.isFinite(it.at[0]) && Number.isFinite(it.at[1]) && Number.isFinite(it.yaw), r.kind).toBe(true);
        expect(Math.hypot(...it.at), `${r.kind} at ${it.at}`).toBeLessThan(site.reach ?? 700);
      }
      if (/birch|fir$/.test(r.kind)) expect(r.solid).toBeLessThan(1);
    }
  });

  it('stands nobody, no quest’s squad, no ride and no door inside a building', () => {
    const spots = [
      ...site.life.filter((a) => !a.zone && a.at).map((a) => [`${a.name ?? a.kind}`, a.at]),
      ...site.quests.flatMap((q) => q.steps.filter((st) => !st.zone).flatMap((st) => [].concat(st.spawn ?? []).map((sp) => [`${q.id}'s ${sp.kind}`, sp.at]))),
      ...site.quests.flatMap((q) => q.steps.filter((st) => !st.zone && st.type === 'collect').flatMap((st) => st.spots.map((at) => [`${q.id}'s ${st.item}`, at]))),
      ...(site.rides ?? []).map((r) => [r.kind, r.at]),
      ...(site.zones ?? []).flatMap((z) => [[`${z.id}'s way back`, z.back]]),
    ];
    for (const [name, at] of spots) expect(inWall(at)?.kind, `${name} at ${at}`).toBeUndefined();
  });

  it('keeps every quest’s spot dry, every row’s lamp and house out of the water, and its trees no deeper than their roots', () => {
    for (const q of site.quests)
      for (const st of q.steps.filter((s) => !s.zone)) {
        for (const at of [st.at, ...(st.spots ?? []), ...[].concat(st.spawn ?? []).map((sp) => sp.at)].filter(Boolean)) expect(standable(site, at), `${q.id} at ${at}`).toBe(true);
      }
    if (site.water)
      for (const r of rows.filter((q) => /birch|fir|fern|lamp|house|dome|row|tower|stall/.test(q.kind)))
        for (const it of r.items) expect(h(...it.at), `${r.kind} at ${it.at}`).toBeGreaterThan(site.water.level - (/birch|fir|fern/.test(r.kind) ? 0.5 : 0));
  });

  it('puts a quest’s step you use or reach on ground you can walk onto', () => {
    const steep = (at, e = 1.5) => Math.max(Math.abs(h(at[0] + e, at[1]) - h(at[0] - e, at[1])), Math.abs(h(at[0], at[1] + e) - h(at[0], at[1] - e))) / (2 * e);
    for (const q of site.quests) for (const st of q.steps.filter((s) => !s.zone && s.at && (s.type === 'use' || s.type === 'reach'))) expect(steep(st.at), `${q.id}'s ${st.type}`).toBeLessThan(0.7);
  });
});

describe('Sorgan’s krill ponds', () => {
  const site = siteOf('sorgan');
  const h = heightFor(site);
  const village = site.places.find((p) => p.id === 'village');
  const ponds = site.things.filter((t) => t.kind === 'krillpond');
  it('lie in the pits dug for them, knee-deep, their water under the bank', () => {
    expect(village.pits.length).toBe(5);
    expect(ponds.length).toBe(5);
    for (const [i, p] of village.pits.entries()) {
      const pond = ponds[i];
      expect(pond.at[0]).toBeCloseTo(p.at[0], 1);
      expect(pond.at[1]).toBeCloseTo(p.at[1], 1);
      expect(pond.abs && pond.solid === false).toBe(true);
      const depth = pond.y - h(...p.at);
      expect(depth, `pond at ${p.at}`).toBeGreaterThan(0.4);
      expect(depth).toBeLessThan(0.9);
      // (the bank at the pit's rim stands over the water, and the sheet reaches it)
      expect(h(p.at[0] + p.r, p.at[1])).toBeGreaterThan(pond.y + 0.2);
      expect(h(p.at[0] + pond.opts.r, p.at[1])).toBeGreaterThan(pond.y);
    }
  });
  it('leave the huts and everyone who stands still on the dry middle', () => {
    for (const t of village.things.filter((q) => Math.hypot(q.at[0] - village.at[0], q.at[1] - village.at[1]) < 30)) expect(h(...t.at), `${t.kind} at ${t.at}`).toBeGreaterThan(ponds[0].y + 0.3);
    for (const a of site.life.filter((q) => q.still && Math.hypot(q.at[0] - village.at[0], q.at[1] - village.at[1]) < 46)) expect(h(...a.at), a.name).toBeGreaterThan(ponds[0].y + 0.3);
  });
});

// The planet flight stands these places at its POIs from the air out of its
// own pack of files: what the audit added is the site's, not the place's
// (docs/superpowers/evidence/sw-audit-outer)
describe('the places the planet flight draws keep what they had', () => {
  it.each([
    ['mandalore', 'covert', ['tent', 'tent', 'fire']],
    ['lothal', 'factory', ['bunkerash', 'crates']],
    ['sorgan', 'raiders', ['tent', 'fire', 'crates']],
  ])('%s’s %s', (id, place, kinds) => {
    expect(siteOf(id).places.find((p) => p.id === place).things.map((t) => t.kind)).toEqual(kinds);
  });
});
