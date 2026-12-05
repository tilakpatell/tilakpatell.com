import { describe, expect, it } from 'vitest';
import { buildWorld, near } from './map';
import { surfaceAt } from './flight';
import { STAGES } from './demolish';
import { isTenement } from './streetPlan';
import { ATLAS, BOARDS, PAD_CELL, ROOFS, SIGNS, addRoofs, boardCell, classOf, crownOf, footprint, roofOf, settle, signCell, skylineOf, solidsOf, tileOf, tilesNear } from './roofs';

const world = buildWorld();
const towers = world.buildings.filter((b) => b.h > ROOFS.tall);
const all = world.buildings.map((b) => [b, roofOf(b)]);
const things = all.flatMap(([, list]) => list);
const overlap = (a, b, pad = 0) => a.x0 < b.x1 - pad && b.x0 < a.x1 - pad && a.z0 < b.z1 - pad && b.z0 < a.z1 - pad;

describe('the crowns', () => {
  it('gives every tall tower a crown, and nothing else one', () => {
    for (const b of world.buildings) expect(crownOf(b).type === 'none', b.id).toBe(!(b.h > ROOFS.tall));
    const types = new Set(towers.map((b) => crownOf(b).type));
    for (const t of ['flat', 'setback', 'pyramid', 'lantern', 'spire']) expect(types.has(t), t).toBe(true);
  });

  it('stacks each tier on the one below, inside it, under the ceiling for solid things', () => {
    for (const b of towers) {
      const { deck, tiers, cap } = crownOf(b);
      let under = deck;
      for (const t of tiers) {
        expect(t.y).toBeCloseTo(under === deck ? deck.y : under.y + under.h, 6);
        expect(t.x - t.w / 2).toBeGreaterThanOrEqual(under.x - under.w / 2 - 1e-6);
        expect(t.x + t.w / 2).toBeLessThanOrEqual(under.x + under.w / 2 + 1e-6);
        expect(t.z - t.d / 2).toBeGreaterThanOrEqual(under.z - under.d / 2 - 1e-6);
        expect(t.z + t.d / 2).toBeLessThanOrEqual(under.z + under.d / 2 + 1e-6);
        expect(t.y + t.h).toBeLessThanOrEqual(ROOFS.cap + 1e-6);
        under = t;
      }
      if (cap) expect(cap.y).toBeCloseTo(tiers.length ? under.y + under.h : deck.y, 6);
    }
  });

  it('is the same every time', () => {
    const again = buildWorld();
    for (const b of towers.slice(0, 40)) expect(crownOf(again.buildings[b.id])).toEqual(crownOf(b));
    for (const [b, list] of all.slice(0, 200)) expect(roofOf(again.buildings[b.id])).toEqual(list);
  });
});

describe('what stands on the roofs', () => {
  it('has a city’s worth of things, of every kind', () => {
    const kinds = new Set(things.map((t) => t.kind));
    for (const k of ['stair', 'lift', 'tank', 'cooler', 'unit', 'duct', 'skylight', 'dish', 'aerial', 'solar', 'chairs', 'garden', 'bmu', 'billboard', 'sign', 'helipad']) expect(kinds.has(k), k).toBe(true);
    // (downtown, a roof is never bare)
    const core = all.filter(([b]) => b.zone === 'core');
    expect(core.filter(([, l]) => l.length === 0).length / core.length).toBeLessThan(0.05);
    expect(things.length / world.buildings.length).toBeGreaterThan(4);
  });

  it('keeps everything on its own roof, at its height, clear of the crown and of each other', () => {
    // (plain comparisons, one assertion over what failed: 54,000 things, and an expect each is seconds on CI)
    const bad = [];
    const E = 1e-6;
    for (const [b, list] of all) {
      const crown = crownOf(b);
      const { deck } = crown;
      const roofs = [{ ...deck, y: isTenement(b) ? deck.y - ROOFS.kitRoof : deck.y }, ...(b.top ? [{ x: b.x, z: b.z, w: b.w, d: b.d, y: b.h }] : [])];
      const tiers = crown.tiers.map((t) => ({ y: t.y, x0: t.x - t.w / 2, x1: t.x + t.w / 2, z0: t.z - t.d / 2, z1: t.z + t.d / 2 }));
      const solid = [];
      if (list.length > ROOFS.most) bad.push(`${b.id}: ${list.length} things`);
      for (const t of list) {
        const f = footprint(t);
        const on = roofs.find((r) => Math.abs(r.y - t.y) < E);
        if (!on) bad.push(`${b.id} ${t.kind}: on no roof`);
        else if (f.x0 < on.x - on.w / 2 - E || f.x1 > on.x + on.w / 2 + E || f.z0 < on.z - on.d / 2 - E || f.z1 > on.z + on.d / 2 + E) bad.push(`${b.id} ${t.kind}: over its roof's edge`);
        for (const tier of tiers) if (Math.abs(tier.y - t.y) < E && overlap(f, tier)) bad.push(`${b.id} ${t.kind}: in the crown`);
        for (const o of solid) if (overlap(f, o)) bad.push(`${b.id} ${t.kind}: over another`);
        solid.push(f);
      }
    }
    expect(bad.slice(0, 20)).toEqual([]);
  });

  it('leaves the tenements’ air-conditioning to the street kit, and stands their things on the kit’s roof', () => {
    const ten = all.filter(([b]) => isTenement(b));
    expect(ten.length).toBeGreaterThan(500);
    for (const [b, list] of ten) {
      expect(classOf(b)).toBe('tenement');
      for (const t of list) {
        expect(t.kind).not.toBe('unit');
        expect(t.y).toBeCloseTo(b.h - ROOFS.kitRoof, 6);
      }
    }
  });

  it('puts a helipad on a few flat-topped towers, with room round it', () => {
    const pads = all.flatMap(([b, l]) => l.filter((t) => t.kind === 'helipad').map((t) => [b, t]));
    expect(pads.length).toBeGreaterThan(3);
    expect(pads.length).toBeLessThan(80);
    for (const [b, t] of pads) {
      expect(crownOf(b).type).toBe('flat');
      expect(t.w).toBeGreaterThanOrEqual(12);
    }
  });

  it('names the signs and boards from the made-up lists, and their lettering has its own place on the sheet', () => {
    for (const t of things.concat(world.buildings.flatMap(skylineOf))) {
      if (t.kind === 'sign') expect(SIGNS[t.name]).toBeTruthy();
      if (t.kind === 'billboard') expect(BOARDS[t.pic]).toBeTruthy();
    }
    const cells = [...SIGNS.map((_, i) => signCell(i)), ...BOARDS.map((_, i) => boardCell(i)), PAD_CELL];
    for (const c of cells) {
      expect(c.x + c.w).toBeLessThanOrEqual(ATLAS.w);
      expect(c.y + c.h).toBeLessThanOrEqual(ATLAS.h);
    }
    for (let i = 0; i < cells.length; i++) for (let j = i + 1; j < cells.length; j++) expect(overlap({ x0: cells[i].x, x1: cells[i].x + cells[i].w, z0: cells[i].y, z1: cells[i].y + cells[i].h }, { x0: cells[j].x, x1: cells[j].x + cells[j].w, z0: cells[j].y, z1: cells[j].y + cells[j].h })).toBe(false);
  });
});

describe('the skyline', () => {
  it('lights every tall building for aircraft, above its top', () => {
    for (const b of world.buildings) {
      const lights = skylineOf(b).filter((t) => t.kind === 'beacon');
      if (!(b.h > ROOFS.lit)) {
        expect(lights).toEqual([]);
        continue;
      }
      expect(lights.length, b.id).toBeGreaterThan(0);
      const { deck, tiers } = crownOf(b);
      const top = tiers.length ? tiers.at(-1).y + tiers.at(-1).h : deck.y;
      for (const l of lights) expect(l.y).toBeGreaterThan(top);
    }
  });
});

describe('flying into it', () => {
  const W = addRoofs(buildWorld());

  it('puts the big things among the map’s boxes, each its tower’s', () => {
    const roof = W.boxes.filter((b) => b.roof);
    expect(roof.length).toBeGreaterThan(5000);
    for (const box of roof.slice(0, 3000)) {
      const b = W.buildings[box.building];
      expect(box.y0).toBeGreaterThanOrEqual(b.h - ROOFS.kitRoof - 1e-6);
      expect(near(W, (box.x0 + box.x1) / 2, (box.z0 + box.z1) / 2, 1).includes(box)).toBe(true);
    }
    expect(addRoofs(W).boxes.length).toBe(W.boxes.length); // (once only)
  });

  it('stands him on a stair house and a crown, as they are drawn', () => {
    const [b, stair] = all.flatMap(([q, l]) => l.filter((t) => t.kind === 'stair').map((t) => [q, t])).find(([q]) => !isTenement(q));
    expect(surfaceAt(W, stair.x, stair.z, 1e4).y).toBeCloseTo(stair.y + stair.h, 6);
    expect(surfaceAt(W, stair.x, stair.z, stair.y + 0.1).y).toBeCloseTo(b.h + (b.top?.h ?? 0), 6);
    const tower = towers.find((q) => crownOf(q).tiers.length);
    const tier = crownOf(tower).tiers[0];
    expect(surfaceAt(W, tier.x, tier.z, tier.y + tier.h + 0.01).y).toBeCloseTo(tier.y + tier.h, 6);
    expect(solidsOf(tower).length).toBeGreaterThan(0);
  });

  it('lets a top bitten off take its roof with it, and a mended one put it back', () => {
    const tower = towers.find((q) => crownOf(q).tiers.length);
    const tier = crownOf(tower).tiers[0];
    const at = [tier.x, tier.z];
    settle(W, tower.id, STAGES[0]);
    expect(surfaceAt(W, ...at, 1e4).y).toBeCloseTo(tower.h + (tower.top?.h ?? 0), 6);
    settle(W, tower.id, 0);
    expect(surfaceAt(W, ...at, 1e4).y).toBeGreaterThanOrEqual(tier.y + tier.h - 1e-6);
  });
});

describe('the streamed tiles', () => {
  it('names a point by its tile and lists the tiles round it, nearest first', () => {
    const round = tilesNear(30, 50, ROOFS.tile * 2);
    expect(round[0]).toBe(tileOf(30, 50));
    expect(new Set(round).size).toBe(round.length);
    expect(round).toContain(tileOf(-ROOFS.tile * 1.5, ROOFS.tile * 1.5));
  });
});
