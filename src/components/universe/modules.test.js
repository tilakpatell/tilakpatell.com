import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { CREWS } from './crews';
import { PARTS, STOCK_LOADOUT } from './outfit';
import { OWN_LOOKS, buildModules } from './modules';
import { ENGINES } from './shipModels';
import { MOUNTS } from './moduleMounts';

const SHIPS = CREWS.map((c) => c.id);
const meshes = (g) => {
  let n = 0;
  g.traverse((o) => (n += o.isMesh ? 1 : 0));
  return n;
};

describe('the parts bolted on', () => {
  it('are nothing at all as the ship comes', () => {
    for (const kind of SHIPS) {
      const m = buildModules(kind, STOCK_LOADOUT, ENGINES[kind]);
      expect(meshes(m.group)).toBe(0);
      expect(m.nozzles).toEqual([]);
      expect(m.muzzles).toEqual([]);
      expect(m.flame).toBe(1);
      m.dispose();
    }
  });

  it('build every part on every ship, inside the ship’s own size', () => {
    for (const kind of SHIPS) {
      for (const p of PARTS.filter((q) => q.id !== 'stock')) {
        const m = buildModules(kind, { ...STOCK_LOADOUT, [p.slot]: p.id }, ENGINES[kind]);
        expect(meshes(m.group), `${kind} ${p.id}`).toBeGreaterThan(0);
        for (const at of [...m.nozzles, ...m.muzzles]) for (const v of at) expect(Math.abs(v), `${kind} ${p.id}`).toBeLessThan(0.3);
        m.update(1 / 60, { throttle: 1, boost: true, turn: 1, climb: -1 });
        m.dispose();
      }
    }
  });

  it('draws a part that borrows another’s look the way that one is drawn, unless it has a model of its own', () => {
    for (const p of PARTS.filter((q) => q.look && !OWN_LOOKS[q.slot]?.includes(q.id))) {
      const own = buildModules('falcon', { ...STOCK_LOADOUT, [p.slot]: p.id }, ENGINES.falcon);
      const looks = buildModules('falcon', { ...STOCK_LOADOUT, [p.slot]: p.look }, ENGINES.falcon);
      expect(meshes(own.group), p.id).toBe(meshes(looks.group));
      expect(own.muzzles, p.id).toEqual(looks.muzzles);
      expect(own.nozzles, p.id).toEqual(looks.nozzles);
      expect(own.boosterColor, p.id).toBe(looks.boosterColor);
      own.dispose();
      looks.dispose();
    }
  });

  it('gives the parts with a model of their own one unlike the look they borrow', () => {
    const shape = (m) => {
      const out = [];
      m.group.traverse((o) => o.isMesh && out.push(o.geometry.attributes.position.count));
      return out.join(',');
    };
    for (const [slot, ids] of Object.entries(OWN_LOOKS)) {
      for (const id of ids) {
        const p = PARTS.find((q) => q.slot === slot && q.id === id);
        expect(p, `${slot} ${id}`).toBeTruthy();
        // (a look of its own slot's: drawn there before; a gun's look on the secondary or ordnance line is a launcher of its own now)
        if (!p.look || !PARTS.some((q) => q.slot === slot && q.id === p.look)) continue;
        const own = buildModules('xwing', { ...STOCK_LOADOUT, [slot]: id }, ENGINES.xwing);
        const looks = buildModules('xwing', { ...STOCK_LOADOUT, [slot]: p.look }, ENGINES.xwing);
        expect(shape(own), `${slot} ${id}`).not.toBe(shape(looks));
        own.dispose();
        looks.dispose();
      }
    }
    // and each launcher on the ordnance line its own kind
    const kinds = OWN_LOOKS.ordnance.map((id) => {
      const m = buildModules('falcon', { ...STOCK_LOADOUT, ordnance: id }, ENGINES.falcon);
      const out = shape(m);
      m.dispose();
      return out;
    });
    expect(new Set(kinds).size).toBe(kinds.length);
  });

  it('settles every part on the hull it’s given, the same each time', () => {
    for (const kind of SHIPS) {
      // (a block of a hull round the middle, wider than any hardpoint, to settle on)
      const hull = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.04, 0.24), new THREE.MeshBasicMaterial());
      const ship = new THREE.Group();
      ship.add(hull);
      const all = { booster: 'srb', thrusters: 'rcs', guns: 'twin', shields: 'fastcharge', fins: 'fins' };
      const a = buildModules(kind, all, ENGINES[kind]);
      ship.add(a.group);
      const before = a.group.children.map((h) => h.position.toArray());
      a.seat(hull);
      const after = a.group.children.map((h) => h.position.toArray());
      a.seat(hull); // (again: from where it was built, so nothing moves twice)
      expect(a.group.children.map((h) => h.position.toArray())).toEqual(after);
      expect(after).not.toEqual(before);
      for (const at of [...a.nozzles, ...a.muzzles]) for (const v of at) expect(Number.isFinite(v)).toBe(true);
      a.dispose();
    }
  });

  it('lights the boosters’ exhaust from a nozzle each side, and fires the guns from their barrels', () => {
    const srb = buildModules('xwing', { ...STOCK_LOADOUT, booster: 'srb' }, ENGINES.xwing);
    expect(srb.nozzles).toHaveLength(2);
    expect(srb.nozzles[0][0]).toBeCloseTo(-srb.nozzles[1][0], 6); // (a mirror pair)
    expect(srb.boosterColor).toBeTruthy();
    // a ship with a fuel of its own burns it in whatever's strapped on: the cruiser's rockets and pipes are portal green
    const green = buildModules('cruiser', { ...STOCK_LOADOUT, booster: 'srb' }, ENGINES.cruiser);
    expect(green.boosterColor).toBe('#7dff9a');
    expect(green.boosterColor).not.toBe(srb.boosterColor);
    expect(buildModules('cruiser', { ...STOCK_LOADOUT, thrusters: 'racing' }, ENGINES.cruiser).boosterColor).toBe('#7dff9a');
    expect(buildModules('cruiser', STOCK_LOADOUT, ENGINES.cruiser).boosterColor).toBeNull();
    green.dispose();
    // (a repulsor pushes, it doesn't burn: a short tongue, not an ion drive's needle)
    expect(buildModules('xwing', { ...STOCK_LOADOUT, booster: 'repulsor' }, ENGINES.xwing).boosterStyle).toBe('pulse');
    expect(buildModules('falcon', { ...STOCK_LOADOUT, booster: 'afterburner' }, ENGINES.falcon).flame).toBeGreaterThan(1);
    expect(buildModules('rv', { ...STOCK_LOADOUT, guns: 'twin' }, ENGINES.rv).muzzles).toHaveLength(2);
    const fusion = buildModules('cruiser', { ...STOCK_LOADOUT, guns: 'fusion' }, ENGINES.cruiser);
    expect(fusion.muzzles).toHaveLength(1);
    expect(fusion.muzzles[0][2]).toBeLessThan(0); // (out front: the nose is −z)
  });
});

describe('parts fitted together', () => {
  const holder = (m, name) => m.group.children.find((c) => c.name === name) ?? null;
  const box = (o) => new THREE.Box3().setFromObject(o);

  it('fire each weapon line from its own part, and the guns’ barrels when the line has none', () => {
    for (const kind of SHIPS) {
      const m = buildModules(kind, { ...STOCK_LOADOUT, guns: 'twin', secondary: 'flak', ordnance: 'missiles' }, ENGINES[kind]);
      expect(m.muzzlesFor('primary')).toBe(m.muzzles);
      expect(m.muzzlesFor('secondary'), kind).toHaveLength(2); // (a pod either side)
      expect(m.muzzlesFor('ordnance'), kind).toHaveLength(6); // (the box's six tubes)
      for (const p of m.muzzlesFor('secondary')) expect(p[2]).toBeLessThan(0.2);
      const bare = buildModules(kind, { ...STOCK_LOADOUT, guns: 'twin' }, ENGINES[kind]);
      expect(bare.muzzlesFor('secondary')).toBe(bare.muzzles);
      expect(bare.muzzlesFor('ordnance')).toBe(bare.muzzles);
      m.dispose();
      bare.dispose();
    }
    for (const id of ['mk2', 'seismic', 'crystal']) {
      const m = buildModules('falcon', { ...STOCK_LOADOUT, ordnance: id }, ENGINES.falcon);
      expect(m.muzzlesFor('ordnance').length, id).toBeGreaterThan(0);
      m.dispose();
    }
  });

  it('flares only the lights of the part that fired', () => {
    const m = buildModules('xwing', { ...STOCK_LOADOUT, guns: 'fusion', secondary: 'energon' }, ENGINES.xwing);
    const lit = (slot) => {
      const out = [];
      holder(m, slot).traverse((o) => o.isMesh && o.material.color && out.push(o.material.color.r + o.material.color.g + o.material.color.b));
      return out.reduce((a, b) => a + b, 0);
    };
    m.update(1, {});
    const [gunsAt, secondAt] = [lit('guns'), lit('secondary')];
    m.fire('secondary');
    m.update(1 / 60, {});
    expect(lit('secondary')).toBeGreaterThan(secondAt * 1.5);
    expect(lit('guns')).toBeCloseTo(gunsAt, 3);
    m.dispose();
  });

  it('burns each exhaust its own colour, the boosters’ and the racing pipes’', () => {
    const m = buildModules('xwing', { ...STOCK_LOADOUT, booster: 'srb', thrusters: 'racing' }, ENGINES.xwing);
    expect(m.nozzles).toHaveLength(4);
    expect(m.nozzleColors).toHaveLength(4);
    expect(new Set(m.nozzleColors).size).toBe(2);
    m.dispose();
    // (and its own kind of fire: an ion drive's needles beside the pipes' rockets)
    const ion = buildModules('xwing', { ...STOCK_LOADOUT, booster: 'iondrive', thrusters: 'racing' }, ENGINES.xwing);
    expect(ion.nozzleStyles).toEqual(['ion', 'ion', 'rocket', 'rocket']);
    ion.dispose();
  });

  it('draws the racing pipes on both sides', () => {
    for (const kind of SHIPS) {
      const m = buildModules(kind, { ...STOCK_LOADOUT, thrusters: 'racing' }, ENGINES[kind]);
      const pipes = holder(m, 'thrusters');
      // (each mesh as wide to port as to starboard: the pipe's mirrored, not drawn twice on one side)
      pipes.traverse((o) => {
        if (!o.isMesh) return;
        o.geometry.computeBoundingBox();
        const { min, max } = o.geometry.boundingBox;
        expect(min.x + pipes.position.x, kind).toBeCloseTo(-(max.x + pipes.position.x), 4);
      });
      m.dispose();
    }
  });

  it('slings the ion drive as a pair where a booster goes, clear of the belly’s weapons', () => {
    for (const kind of SHIPS) {
      const m = buildModules(kind, { ...STOCK_LOADOUT, booster: 'iondrive', guns: 'fusion', ordnance: 'mk2' }, ENGINES[kind]);
      m.group.updateMatrixWorld(true);
      expect(m.nozzles, kind).toHaveLength(2);
      expect(m.nozzles[0][0]).toBeCloseTo(-m.nozzles[1][0], 6);
      expect(Math.abs(m.nozzles[0][0]), kind).toBeGreaterThan(0.04);
      // (the cannon forward of the rack: seated up or down, a part keeps its place along the ship)
      expect(box(holder(m, 'guns')).max.z, kind).toBeLessThan(box(holder(m, 'ordnance')).min.z);
      m.dispose();
    }
  });

  it('stops the RV’s plating above the tanks strapped to its sides', () => {
    for (const booster of ['srb', 'iondrive', 'portal']) {
      for (const shields of ['reinforced', 'ablative']) {
        const m = buildModules('rv', { ...STOCK_LOADOUT, booster, shields }, ENGINES.rv);
        m.group.updateMatrixWorld(true);
        expect(box(holder(m, 'shields')).min.y, `${booster} ${shields}`).toBeGreaterThan(box(holder(m, 'booster')).max.y);
        m.dispose();
      }
    }
  });

  it('hinges the vanes outside an afterburner’s collar', () => {
    for (const kind of SHIPS) {
      const m = buildModules(kind, { ...STOCK_LOADOUT, booster: 'afterburner', thrusters: 'vector' }, ENGINES[kind]);
      m.group.updateMatrixWorld(true);
      const ends = MOUNTS[kind].engines ?? ENGINES[kind];
      // (how far the collar reaches aft of its engine's mouth: the same round each one)
      const reach = box(holder(m, 'booster')).max.z - Math.max(...ends.map((e) => e[2]));
      let vanes = 0;
      holder(m, 'thrusters').traverse((o) => {
        if (!o.isMesh || !o.userData.side) return;
        vanes++;
        const own = ends.reduce((a, e) => (Math.hypot(e[0] - o.position.x, e[1] - o.position.y) < Math.hypot(a[0] - o.position.x, a[1] - o.position.y) ? e : a));
        // (a vane's leading edge behind its own collar's petals)
        expect(box(o).min.z, kind).toBeGreaterThan(own[2] + reach - 1e-4);
      });
      expect(vanes, kind).toBe(ends.length * 2);
      m.dispose();
    }
  });
});

describe('the tiers that show on the hull', () => {
  const holder = (m, name) => m.group.children.find((c) => c.name === name) ?? null;
  it('wears nothing for a tier under Mk III', () => {
    for (const kind of SHIPS) {
      const m = buildModules(kind, STOCK_LOADOUT, ENGINES[kind], { tiers: { hold: 2, scanner: 2 } });
      expect(meshes(m.group)).toBe(0);
      m.dispose();
    }
  });

  it('wears cargo pods from the hold’s Mk III and a dish from the scanner’s, on every ship', () => {
    for (const kind of SHIPS) {
      const m = buildModules(kind, STOCK_LOADOUT, ENGINES[kind], { tiers: { hold: 3, scanner: 3 } });
      expect(meshes(holder(m, 'cargo')), kind).toBe(2);
      expect(meshes(holder(m, 'scanner')), kind).toBe(2);
      m.dispose();
    }
  });

  it('grows them at Mk V, and turns the dish as it flies', () => {
    const size = (tier) => {
      const m = buildModules('falcon', STOCK_LOADOUT, ENGINES.falcon, { tiers: { hold: tier, scanner: tier } });
      const g = holder(m, 'cargo').children[0].geometry;
      g.computeBoundingBox();
      const dish = holder(m, 'scanner').children[1];
      const before = dish.rotation.y;
      m.update(0.5, {});
      const turned = dish.rotation.y !== before;
      m.dispose();
      return { len: g.boundingBox.max.z - g.boundingBox.min.z, turned };
    };
    expect(size(5).len).toBeCloseTo(size(3).len * 1.4, 5);
    expect(size(3).turned).toBe(true);
  });
});
