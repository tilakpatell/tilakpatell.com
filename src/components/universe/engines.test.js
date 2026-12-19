import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { BURN, ENGINES, ENGINE_CAP, FLAME_CAP, FLAME_HEART, FLAME_STYLES, HERO_ENGINES, MAX_STRETCH, MOUNTED_ENGINES, SHEET_PITCH, burn, capPlume, createEngines, burnHeat, burnReach, enginePeak, enginesFor, flameLength, glowCap, flameStyle, glowSize, guessEngines, plumeLength } from './engines';
import { exhaustOf, plumeIn } from '../../lib/flight/exhaustSpec';
import { hazeRadii } from '../../lib/flight/nozzle';
import { LENGTH } from './scale';
import { engineList } from './ships/looks';
import { createTrail } from './trail';
import { TYPES } from './traffic';

// (a clock a second on each frame: clamped to 0.1 s a step, so tests that want a
// settled flame call settle())
const settled = () => {
  let s = 0;
  return () => (s += 1);
};
const settle = (engines, t = 0, camera = new THREE.PerspectiveCamera(), steps = 60) => {
  for (let i = 0; i < steps; i++) engines.update(t, camera);
};

describe('the ships’ engines', () => {
  it('every ship kind has engines, guessed from its stern where none are listed', () => {
    const box = { x: 0.6, y: 0.4, z: 1 };
    for (const kind of Object.keys(TYPES)) {
      const list = enginesFor(kind, box);
      // (a balloon, a Meeseeks and Birdperson have none, by name)
      if (ENGINES[kind]?.length === 0) continue;
      expect(list.length, kind).toBeGreaterThan(0);
      for (const e of list) {
        expect(e.r, kind).toBeGreaterThan(0);
        expect(Math.abs(e.at[0]), kind).toBeLessThanOrEqual(box.x / 2);
        expect(e.at[2], `${kind} at its stern`).toBeLessThan(0);
      }
    }
    expect(guessEngines(box)).toEqual([{ at: [0, 0, -0.5], r: 0.18 * 0.4, colour: expect.any(String) }]);
    expect(enginesFor('gearship', box)).toEqual(guessEngines(box));
    for (const kind of ['falcon', 'xwing', 'rv', 'cruiser']) expect(HERO_ENGINES[kind].length, kind).toBeGreaterThan(0);
  });

  it('keeps a lit Imperial hull’s own exhaust without a second guessed glow', () => {
    const parent = new THREE.Group();
    const engines = createEngines({ air: 1, parent });
    const ship = new THREE.Group();
    ship.userData.ownExhaust = true;
    expect(engines.add('tie', ship).list).toEqual([]);
    expect(engines.add('tie', new THREE.Group()).list).toEqual(enginesFor('tie'));
    engines.dispose();
  });

  it('centres the Council ship’s twin jets in the saucer’s cans, with shock diamonds only in the cruiser plasma', () => {
    const list = enginesFor('councilship', { x: 8.532, y: 4.085, z: 6.919 });
    expect(list).toHaveLength(2);
    for (const [i, side] of [[0, -1], [1, 1]]) {
      expect(list[i].at[0]).toBeCloseTo(side * 3.57, 2);
      expect(list[i].at[1]).toBeCloseTo(0.006, 2);
      expect(list[i].at[2]).toBeCloseTo(-1.66, 2);
      expect(list[i].r).toBeCloseTo(0.4, 3);
      expect(list[i].colour).toBe(HERO_ENGINES.cruiser[0].colour);
    }
    const engines = createEngines();
    const ship = new THREE.Group();
    const drive = (kind) => engines.add(kind, ship).style;
    expect(drive('cruiser')).toBe(drive('councilship'));
    expect(drive('cruiser').shape[2]).toBeGreaterThan(0);
    expect(drive('cruiser').shape[3]).toBeGreaterThan(0);
    expect(drive('saucer')).toBe(FLAME_STYLES.plasma);
    expect(drive('saucer').shape[2]).toBe(0);
    engines.dispose();
  });

  it('the glow grows with the throttle and the boost, never under its floor', () => {
    expect(glowSize(0, 0, 0.004, 0.05)).toBeCloseTo(Math.max(0.004, 0.6 * 0.05));
    expect(glowSize(0, 0, 0.004, 0.001)).toBe(0.004);
    expect(glowSize(1, 1)).toBeCloseTo(2.7);
    expect(glowSize(1, 1, 0.004, 0.05)).toBeCloseTo(2.7 * 0.05);
    expect(glowSize(0.5, 0, 0.004, 1)).toBeGreaterThan(glowSize(0, 0, 0.004, 1));
    // and burns brighter: dim at idle (a parked ship's isn't a beacon), more boosting
    expect(burn(0, 0)).toBeCloseTo(0.35);
    expect(burn(1, 0)).toBeCloseTo(1);
    expect(burn(1, 1)).toBeCloseTo(1.5);
  });

  it('is one draw for every ship, placed where each one’s engines are', () => {
    const scene = new THREE.Scene();
    const engines = createEngines({ air: 1, clock: settled(), parent: scene });
    const a = new THREE.Group();
    a.position.set(10, 0, 0);
    const b = new THREE.Group();
    b.scale.setScalar(2);
    scene.add(a, b);
    const ha = engines.add('falcon', a, { list: HERO_ENGINES.falcon });
    engines.add('gearship', b, { size: { x: 1, y: 1, z: 1 } });
    engines.update(0, new THREE.PerspectiveCamera());
    // (two draws: every glow, and every flame)
    expect(scene.children.filter((o) => o.isInstancedMesh)).toEqual([engines.mesh, engines.flames]);
    expect(engines.count).toBe(HERO_ENGINES.falcon.length + 1);
    const m = new THREE.Matrix4();
    const p = new THREE.Vector3();
    engines.mesh.getMatrixAt(HERO_ENGINES.falcon.length, m);
    p.setFromMatrixPosition(m);
    expect(p.toArray()).toEqual([0, 0, -1]); // (the stern of a box 1 long, scaled 2)
    // the throttle and the boost make the glow brighter, never wider than its mouth (nozzle.js); gone, it's not drawn
    engines.mesh.getMatrixAt(0, m);
    const idle = new THREE.Vector3().setFromMatrixScale(m).x;
    const dim = new THREE.Color();
    engines.mesh.getColorAt(0, dim);
    engines.set(ha, { throttle: 1, boost: 1 });
    engines.update(0, new THREE.PerspectiveCamera());
    engines.mesh.getMatrixAt(0, m);
    expect(new THREE.Vector3().setFromMatrixScale(m).x).toBeCloseTo(idle, 9);
    const bright = new THREE.Color();
    engines.mesh.getColorAt(0, bright);
    expect(bright.r + bright.g + bright.b).toBeGreaterThan(dim.r + dim.g + dim.b);
    engines.remove(ha);
    a.visible = false;
    engines.update(0, new THREE.PerspectiveCamera());
    expect(engines.count).toBe(1);
    engines.dispose();
    expect(scene.children.some((o) => o.isInstancedMesh)).toBe(false);
  });
});

describe('the exhausts', () => {
  const flameOf = (engines, i) => {
    const m = new THREE.Matrix4();
    engines.flames.getMatrixAt(i, m);
    const p = new THREE.Vector3();
    const q = new THREE.Quaternion();
    const s = new THREE.Vector3();
    m.decompose(p, q, s);
    return { p, s, aft: new THREE.Vector3(0, 0, 1).applyQuaternion(q) };
  };

  it('a flame is a pilot light idling, longer with the throttle and longer again boosting', () => {
    expect(flameLength(0, 0)).toBeGreaterThan(1);
    expect(flameLength(1, 0)).toBeGreaterThan(flameLength(0.4, 0));
    expect(flameLength(1, 1)).toBeGreaterThan(flameLength(1, 0));
    expect(flameLength(4, 9)).toBe(flameLength(1, 1));
  });

  it('burns out of each nozzle along the ship’s own stern, whichever way it’s turned', () => {
    const scene = new THREE.Scene();
    const engines = createEngines({ air: 1, clock: settled(), parent: scene });
    const a = new THREE.Group();
    a.position.set(4, 0, 0);
    a.rotation.y = Math.PI / 2; // (its nose, +z, turned to +x: its stern is −x)
    scene.add(a);
    engines.add('tie', a, { list: [{ at: [0, 0, -0.5], r: 0.05, colour: '#ff8a6a' }], size: { x: 1, y: 1, z: 1 } });
    engines.update(0, new THREE.PerspectiveCamera());
    expect(engines.flames.count).toBe(1);
    const f = flameOf(engines, 0);
    expect(f.p.x).toBeCloseTo(3.5);
    expect(f.aft.x).toBeCloseTo(-1);
    expect(f.aft.z).toBeCloseTo(0);
    expect(f.s.z).toBeGreaterThan(f.s.x); // (longer than it's wide)
    engines.dispose();
  });

  it('stays seated in its nozzle far out on the map, where a jump leaves the ship', () => {
    // (a jump's way out: hundreds of thousands of units from the map's middle, where a
    // float32 is a thirtieth of a unit apart, wider than a nozzle; the batch is drawn round the camera)
    const scene = new THREE.Scene();
    const map = new THREE.Group();
    map.rotation.y = 0.7;
    scene.add(map);
    const engines = createEngines({ air: 1, clock: settled(), parent: map });
    const ship = new THREE.Group();
    ship.position.set(400782.37, 12.81, 53956.59);
    ship.rotation.set(0.1, 2.3, -0.2, 'YXZ');
    map.add(ship);
    const list = [{ at: [0.011, -0.004, -0.13], r: 0.009, colour: '#8fd0ff' }];
    engines.add('falcon', ship, { list, aft: [0, 0, -1], size: { z: 0.26 } });
    const camera = new THREE.PerspectiveCamera();
    map.updateWorldMatrix(true, true);
    camera.position.copy(ship.localToWorld(new THREE.Vector3(0, 0.12, -0.9)));
    engines.update(0, camera);
    const want = ship.localToWorld(new THREE.Vector3(...list[0].at));
    for (const batch of [engines.mesh, engines.flames]) {
      const m = new THREE.Matrix4();
      batch.getMatrixAt(0, m);
      // (the instance as the GPU has it, in float32: near the camera, so it keeps its place)
      expect(new THREE.Vector3().setFromMatrixPosition(m).length()).toBeLessThan(2);
      const got = new THREE.Vector3().setFromMatrixPosition(m.premultiply(batch.matrixWorld));
      expect(got.distanceTo(want)).toBeLessThan(list[0].r * 0.01);
    }
    engines.dispose();
  });

  it('fits the hero flames to their apertures and banks the Falcon’s flat exhaust with its hull', () => {
    const scene = new THREE.Scene();
    const map = new THREE.Group();
    scene.add(map);
    map.rotation.y = 0.8;
    map.scale.setScalar(2);
    const engines = createEngines({ air: 1, clock: settled(), parent: map });
    const ship = new THREE.Group();
    ship.rotation.z = Math.PI / 2;
    map.add(ship);
    engines.add('falcon', ship, { list: HERO_ENGINES.falcon, aft: [0, 0, 1] });
    engines.update(0, new THREE.PerspectiveCamera());

    expect(HERO_ENGINES.xwing[0].r).toBeCloseTo(0.012, 3);
    expect(HERO_ENGINES.rv[0].r).toBeCloseTo(0.0095, 4);
    // (the band's middle section, square to the ship: the others lean along the stern)
    const mid = (HERO_ENGINES.falcon.length - 1) / 2;
    for (const mesh of [engines.mesh, engines.flames]) {
      const matrix = new THREE.Matrix4();
      mesh.getMatrixAt(mid, matrix);
      const across = new THREE.Vector3().setFromMatrixColumn(matrix, 0);
      const high = new THREE.Vector3().setFromMatrixColumn(matrix, 1);
      expect(high.length()).toBeLessThan(across.length()); // (a section of a slot: flatter than it's wide)
      expect(across.normalize().y).toBeCloseTo(1);
      expect(high.normalize().x).toBeCloseTo(-1);
      expect(new THREE.Vector3().setFromMatrixColumn(matrix, 2).normalize().z).toBeCloseTo(1);
      expect(new THREE.Vector3().setFromMatrixPosition(matrix).z).toBeCloseTo(HERO_ENGINES.falcon[mid].at[2]);
    }
    expect(flameOf(engines, mid).s.x).toBeCloseTo(HERO_ENGINES.falcon[mid].r, 6);
    engines.dispose();
  });

  it('the Falcon’s band is one light round the curve of its stern, not flat pieces with steps between', () => {
    for (const band of [HERO_ENGINES.falcon, MOUNTED_ENGINES.falcon]) {
      expect(band.length).toBeGreaterThanOrEqual(9);
      const mid = (band.length - 1) / 2;
      for (let i = 1; i < band.length; i++) {
        const [a, b] = [band[i - 1], band[i]];
        // each section is as far across from the last as two sheets sit apart: they run together, none over another
        expect((b.at[0] - a.at[0]) / a.r).toBeCloseTo(SHEET_PITCH, 6);
        // the band falls away from its middle either side, as the stern does
        expect(i <= mid ? b.at[2] : a.at[2]).toBeGreaterThan(i <= mid ? a.at[2] : b.at[2]);
        // and each root lies along the stern, so one ends where the next begins: no step between them
        const meet = (e, side) => e.at[2] + e.slope * side * (b.at[0] - a.at[0]) / 2;
        expect(Math.abs(meet(a, 1) - meet(b, -1))).toBeLessThan(a.r * 0.08);
      }
      expect(band[mid].slope).toBeCloseTo(0, 6);
      expect(band[0].slope).toBeGreaterThan(0.2);
      expect(band[0].slope).toBeCloseTo(-band.at(-1).slope, 6);
      expect(band[0].at[0]).toBeCloseTo(-band.at(-1).at[0], 6);
      // the whole band's light, three wakes
      expect(band.filter((e) => e.wake).length).toBe(3);
    }
    // and a section is drawn leaning as its root lies: a step across it is its slope aft
    const scene = new THREE.Scene();
    const engines = createEngines({ air: 1, clock: settled(), parent: scene });
    const ship = new THREE.Group();
    scene.add(ship);
    engines.add('falcon', ship, { list: HERO_ENGINES.falcon, aft: [0, 0, 1], size: { z: 1 } });
    engines.update(0, new THREE.PerspectiveCamera());
    const m = new THREE.Matrix4();
    engines.flames.getMatrixAt(0, m);
    expect(m.elements[2] / m.elements[0]).toBeCloseTo(HERO_ENGINES.falcon[0].slope, 5);
    engines.dispose();
  });

  it('the Falcon’s band burns a tongue of light: its middle longest, its ends shorter, alike either side', () => {
    const scene = new THREE.Scene();
    const engines = createEngines({ air: 1, clock: settled(), parent: scene });
    const ship = new THREE.Group();
    scene.add(ship);
    const h = engines.add('falcon', ship, { list: MOUNTED_ENGINES.falcon, aft: [0, 0, 1], size: { z: 1 } });
    engines.set(h, { throttle: 1 });
    engines.update(0, new THREE.PerspectiveCamera());
    const long = MOUNTED_ENGINES.falcon.map((_, i) => flameOf(engines, i).s.z);
    const mid = (long.length - 1) / 2;
    for (let i = 1; i <= mid; i++) {
      expect(long[i]).toBeGreaterThan(long[i - 1]); // (longer toward the middle)
      expect(long[long.length - 1 - i]).toBeCloseTo(long[i], 9);
    }
    expect(long[0] / long[mid]).toBeGreaterThan(0.5);
    expect(long[0] / long[mid]).toBeLessThan(0.75);
    engines.dispose();
  });

  it('moves all four X-wing jets to the smaller mouths at the stern of the mounted model', () => {
    const parent = new THREE.Scene();
    const pivot = new THREE.Group();
    parent.add(pivot);
    const engines = createEngines({ air: 1, clock: settled(), parent });
    const handle = engines.add('xwing', pivot, { list: HERO_ENGINES.xwing, aft: [0, 0, 1] });
    engines.set(handle, { list: MOUNTED_ENGINES.xwing });
    engines.update(0, new THREE.PerspectiveCamera());
    expect(engines.flames.count).toBe(4);
    for (let i = 0; i < engines.flames.count; i++) {
      const { p, s } = flameOf(engines, i);
      // (the hero X-wing's mouths, measured on its hull: docs/assets/hero-ships.md)
      expect(p.z).toBeCloseTo((5.611 * 0.36) / 12.262, 5);
      expect(Math.abs(p.y)).toBeCloseTo((p.y > 0 ? 0.749 : 0.783) * (0.36 / 12.262), 5);
      expect(Math.abs(p.x)).toBeCloseTo((1.494 * 0.36) / 12.262, 5);
      expect(s.x).toBeCloseTo(0.0085, 5);
    }
    engines.dispose();
  });

  it('is a haze in its nozzle’s own radii, following the thrust, never longer than the cap’s share of its ship, and a ship that asks for none has none', () => {
    const scene = new THREE.Scene();
    const engines = createEngines({ air: 1, clock: settled(), parent: scene });
    const a = new THREE.Group();
    a.scale.setScalar(3);
    const hero = new THREE.Group();
    scene.add(a, hero);
    const h = engines.add('tie', a, { list: [{ at: [0, 0, -0.5], r: 0.05, colour: '#ff8a6a' }], size: { x: 1, y: 1, z: 1 } });
    engines.add('falcon', hero, { list: HERO_ENGINES.falcon, flame: false });
    engines.set(h, { throttle: 1 });
    engines.update(0, new THREE.PerspectiveCamera());
    const cruise = flameOf(engines, 0).s.z;
    engines.set(h, { throttle: 1, boost: 1 });
    settle(engines, 0);
    expect(engines.flames.count).toBe(1);
    expect(engines.count).toBe(1 + HERO_ENGINES.falcon.length);
    const tie = exhaustOf('tie');
    expect(cruise).toBeCloseTo(0.05 * 3 * hazeRadii(tie.drive, 1, 1, 0, tie.metres), 6);
    expect(flameOf(engines, 0).s.z).toBeCloseTo(0.05 * 3 * hazeRadii(tie.drive, 1, 1, 1, tie.metres), 6);
    expect(flameOf(engines, 0).s.z).toBeGreaterThan(cruise);
    // (a nozzle far too wide for its ship: held to the cap's share of it)
    const wide = engines.add('tie', a, { list: [{ at: [0, 0, -0.5], r: 0.4, colour: '#ff8a6a' }], size: { x: 1, y: 1, z: 1 } });
    engines.set(wide, { throttle: 1, boost: 1 });
    engines.update(0, new THREE.PerspectiveCamera());
    expect(flameOf(engines, 1).s.z).toBeCloseTo(FLAME_CAP * 3, 6);
    engines.dispose();
    expect(scene.children).toHaveLength(2);
  });

  it('heats painted exhaust with engine upgrades and restores each factory nozzle colour', () => {
    const scene = new THREE.Scene();
    const pivot = new THREE.Group();
    scene.add(pivot);
    const engines = createEngines({ air: 1, clock: settled(), parent: scene });
    const nozzles = [
      { at: [-0.3, 0, 0.5], r: 0.04, colour: '#224400' },
      { at: [0.3, 0, 0.5], r: 0.04, colour: '#440022' },
    ];
    const handle = engines.add('cruiser', pivot, { list: engineList(nozzles, 1, '#774400') });
    engines.set(handle, { throttle: 1 });
    const camera = new THREE.PerspectiveCamera();
    const colour = new THREE.Color();
    const expectColours = (expected) => {
      engines.update(0, camera);
      for (const mesh of [engines.mesh, engines.flames]) {
        expected.forEach((hex, i) => {
          mesh.getColorAt(i, colour);
          expect(colour.getHexString()).toBe(hex);
        });
      }
    };
    expectColours(['774400', '774400']);
    engines.set(handle, { list: engineList(nozzles, 5, '#774400') });
    expectColours(['a39480', 'a39480']);
    engines.set(handle, { list: engineList(nozzles, 5, null) });
    expectColours(['799480', '8a7291']);
    engines.set(handle, { list: engineList(nozzles, 5, '#774400') });
    expectColours(['a39480', 'a39480']);
    engines.dispose();
  });

  it('recolours the exhaust and glow while keeping the current thrust', () => {
    const scene = new THREE.Scene();
    const engines = createEngines({ air: 1, clock: settled(), parent: scene });
    const pivot = new THREE.Group();
    scene.add(pivot);
    const h = engines.add('tie', pivot, { list: [{ at: [0, 0, -0.5], r: 0.05, colour: '#ff0000' }] });
    const camera = new THREE.PerspectiveCamera();
    const colour = new THREE.Color();
    engines.set(h, { throttle: 1, boost: 1 });
    engines.update(0, camera);
    const length = flameOf(engines, 0).s.z;

    engines.set(h, { colour: '#0000ff' });
    engines.update(0, camera);
    for (const batch of [engines.mesh, engines.flames]) {
      batch.getColorAt(0, colour);
      expect(colour.b).toBeGreaterThan(0);
      expect(colour.r).toBe(0);
    }
    expect(flameOf(engines, 0).s.z).toBe(length);

    engines.set(h, { colour: null });
    engines.update(0, camera);
    engines.flames.getColorAt(0, colour);
    expect(colour.r).toBeGreaterThan(0);
    expect(colour.b).toBe(0);
    engines.dispose();
  });
  it('a ship built nose to −z burns the other way, and a booster is out till it’s lit', () => {
    const scene = new THREE.Scene();
    const engines = createEngines({ air: 1, clock: settled(), parent: scene, steps: 8 });
    const pivot = new THREE.Group();
    scene.add(pivot);
    engines.add('xwing', pivot, { list: [{ at: [0, 0, 0.1], r: 0.03, colour: '#ffb0c8' }], aft: [0, 0, 1], size: { z: 0.36 } });
    const booster = engines.add('booster', pivot, { list: [{ at: [0.1, 0, 0.1], r: 0.02, colour: '#ffb15c' }], aft: [0, 0, 1], size: { z: 0.36 } });
    engines.set(booster, { throttle: 1, power: 0 });
    engines.update(0, new THREE.PerspectiveCamera());
    expect(engines.flames.count).toBe(1);
    expect(engines.count).toBe(1);
    expect(flameOf(engines, 0).aft.z).toBeCloseTo(1);
    // (lit: its own flame and glow, its light by how far it's lit)
    engines.set(booster, { boost: 1, power: 0.5 });
    settle(engines, 0);
    expect(engines.flames.count).toBe(2);
    const half = new THREE.Color();
    engines.flames.getColorAt(1, half);
    engines.set(booster, { power: 1 });
    settle(engines, 0);
    const all = new THREE.Color();
    engines.flames.getColorAt(1, all);
    expect(half.r).toBeCloseTo(all.r / 2, 5);
    // (the cap holds on a hero's: its share of the 0.36 it's built at, an ion needle half as long again, the burn's reach boosting)
    expect(flameOf(engines, 1).s.z).toBeLessThanOrEqual(FLAME_CAP * 0.36 * 1.5 * burnReach(1) + 1e-6);
    engines.dispose();
  });

  it('a flame’s heart is hotter than the bloom’s threshold, its body under the cap', () => {
    // (post.js blooms what's over 1.7: only the small heart in the nozzle's mouth does)
    expect(FLAME_HEART).toBeGreaterThan(1.7);
    expect(ENGINE_CAP.luminance).toBeLessThan(1);
    const engines = createEngines({ air: 1, clock: settled(), parent: new THREE.Scene(), steps: 2 });
    // (never fewer samples than draw a flame at all)
    expect(engines.flames.material.fragmentShader).toContain('i < 4');
    expect(engines.flames.material.side).toBe(THREE.FrontSide);
    engines.dispose();
  });

  it('a nozzle burns its drive’s kind of fire, or its own named, as the air shapes it; a longer reach burns longer', () => {
    const scene = new THREE.Scene();
    const engines = createEngines({ air: 1, clock: settled(), parent: scene });
    const ship = new THREE.Group();
    scene.add(ship);
    const nozzle = (style) => [{ at: [0, 0, 0], r: 0.01, colour: '#7ccaff', style }];
    const jet = engines.add('xwing', ship, { list: nozzle(), size: { z: 1 } });
    engines.add('xwing', ship, { list: nozzle('ion'), size: { z: 1 } });
    engines.add('xwing', ship, { list: nozzle('rocket'), size: { z: 1 } });
    for (const h of [jet]) engines.set(h, { throttle: 1, boost: 1 });
    engines.update(0, new THREE.PerspectiveCamera());
    const shape = (i) => Array.from(engines.flames.geometry.attributes.aStyle.array.slice(i * 4, i * 4 + 4));
    // (the X-wing's drive is a sublight ion drive: its plume in air, exhaustSpec.js's plumeIn)
    const air = plumeIn('ion', 1);
    const shaped = ([ragged, tight, diamonds, twist]) => [ragged * air.ragged, tight / air.spread, diamonds * air.diamonds, twist].map(Math.fround);
    expect(shape(0)).toEqual(shaped(FLAME_STYLES.jet.shape));
    expect(shape(1)).toEqual(shaped(FLAME_STYLES.ion.shape));
    expect(shape(2)).toEqual(shaped(FLAME_STYLES.rocket.shape));
    // (a name it doesn't know is a jet)
    expect(flameStyle('nonsense')).toBe(FLAME_STYLES.jet);
    // the crews' own drives: the Falcon's band
    const falcon = engines.add('falcon', ship, { list: nozzle(), size: { z: 1 } });
    engines.update(0, new THREE.PerspectiveCamera());
    expect(shape(3)[3]).toBe(FLAME_STYLES.slot.shape[3]);
    expect(shape(3)[1]).toBe(FLAME_STYLES.slot.shape[1]); // (a sheet keeps its width whatever the air)
    // a longer reach: the same jet, longer
    const before = flameOf(engines, 0).s.z;
    engines.set(jet, { reach: 1.7 });
    engines.update(0, new THREE.PerspectiveCamera());
    expect(flameOf(engines, 0).s.z).toBeCloseTo(before * 1.7, 5);
    engines.remove(falcon);
    engines.dispose();
  });

  it('a flame follows its throttle frame to frame, and a long gap takes it there at once', () => {
    const scene = new THREE.Scene();
    let now = 0; // (the flames' clock, kept with the frame's time)
    const engines = createEngines({ air: 1, parent: scene, clock: () => now });
    const ship = new THREE.Group();
    scene.add(ship);
    const h = engines.add('xwing', ship, { list: [{ at: [0, 0, 0], r: 0.01, colour: '#ffb0c8' }], size: { z: 1 } });
    const camera = new THREE.PerspectiveCamera();
    engines.set(h, { throttle: 0, boost: 0 });
    engines.update((now = 0), camera);
    const idle = flameOf(engines, 0).s.z;
    engines.set(h, { throttle: 1, boost: 1 });
    engines.update((now = 1 / 60), camera);
    const lighting = flameOf(engines, 0).s.z;
    expect(lighting).toBeGreaterThan(idle);
    // (all of it: the haze boosting, nozzle.js)
    const full = 0.01 * hazeRadii('ion', 1, 1, 1, exhaustOf('xwing').metres);
    expect(lighting).toBeLessThan(full);
    // it grows, it doesn't step: from rest a frame is a small part of the way, the next a
    // little more than it, and no frame more than a tenth of all there is to grow
    engines.update((now = 2 / 60), camera);
    const next = flameOf(engines, 0).s.z;
    const all = full - idle;
    expect(lighting - idle).toBeLessThan(all * 0.03);
    expect(next - lighting).toBeGreaterThan(lighting - idle);
    let was = next;
    for (let i = 3; i < 60; i++) {
      engines.update((now = i / 60), camera);
      const z = flameOf(engines, 0).s.z;
      expect(z).toBeGreaterThan(was);
      expect(z - was).toBeLessThan(all * 0.1);
      was = z;
    }
    // (and where it has got to is the handle's to read: the wake goes by it, shipExhaust.js)
    expect(h.now.throttle).toBeGreaterThan(0.9);
    expect(h.now.throttle).toBeLessThanOrEqual(1);
    // (settled, and the lighting's kick spent)
    for (let i = 60; i < 300; i++) engines.update((now = i / 60), camera);
    expect(flameOf(engines, 0).s.z).toBeCloseTo(full, 4);
    // let go, then a long gap: clamped to 0.1 s rather than snapping to idle in one frame
    engines.set(h, { throttle: 0, boost: 0 });
    engines.update((now = 30), camera);
    const afterGap = flameOf(engines, 0).s.z;
    expect(afterGap).toBeLessThan(full);
    expect(afterGap).toBeGreaterThan(idle);
    for (let i = 1; i <= 60; i++) engines.update((now = 30 + i * 0.1), camera);
    expect(flameOf(engines, 0).s.z).toBeCloseTo(idle, 6);
    engines.dispose();
  });

  it('carries the flame forward by the current frame when the throttle changes late in a flight', () => {
    for (const start of [0, 600]) {
      const scene = new THREE.Scene();
      const ship = new THREE.Group();
      scene.add(ship);
      const engines = createEngines({ air: 1, parent: scene, clock: settled() });
      const camera = new THREE.PerspectiveCamera();
      const handles = ['falcon', 'xwing'].map((kind) => engines.add(kind, ship, { list: [HERO_ENGINES[kind][0]] }));
      const burn = engines.flames.geometry.attributes.aBurn;
      const frame = 1 / 60;
      let t = start;
      engines.update(t, camera);
      for (const throttle of [1, 0]) {
        for (const h of handles) engines.set(h, { throttle, boost: throttle });
        const before = handles.map((_, i) => burn.getW(i));
        engines.update((t += frame), camera);
        for (const [i, last] of before.entries()) {
          expect(burn.getW(i) - last).toBeCloseTo(frame * (5 + 9 * burn.getX(i)), 5);
        }
        // The reduced-motion clock can hold while the pilot still changes throttle.
        const held = burn.getW(0);
        engines.update(t, camera);
        expect(burn.getW(0)).toBe(held);
      }
      engines.dispose();
    }
  });

  it('a flame follows its throttle on its own clock where the scene’s stands still', () => {
    // (the quality floor and less motion hold the scene’s `t`; the ship still flies)
    const scene = new THREE.Scene();
    let now = 100;
    const engines = createEngines({ air: 1, parent: scene, clock: () => now });
    const ship = new THREE.Group();
    scene.add(ship);
    const h = engines.add('xwing', ship, { list: [{ at: [0, 0, 0], r: 0.01, colour: '#ffb0c8' }], size: { z: 1 } });
    const camera = new THREE.PerspectiveCamera();
    engines.set(h, { throttle: 0, boost: 0 });
    engines.update(5, camera);
    engines.set(h, { throttle: 1, boost: 1 });
    now += 1 / 60;
    engines.update(5, camera);
    // a frame is a small part of the way, not all of it
    expect(h.now.throttle).toBeGreaterThan(0);
    expect(h.now.throttle).toBeLessThan(0.05);
    for (let i = 0; i < 20; i++) {
      now += 1 / 60;
      engines.update(5, camera);
    }
    // and the boost lighting kicks while it grows
    expect(h.kick).toBeGreaterThan(0);
    expect(h.now.throttle).toBeLessThan(1);
    engines.dispose();
  });
});

describe('the engines under the ship', () => {
  it('a plume is never longer than 0.6 of the ship, and the boost adds length', () => {
    expect(ENGINE_CAP).toEqual({ length: 0.6, luminance: 0.8 });
    expect(plumeLength(1, 1, LENGTH)).toBeLessThanOrEqual(0.6 * LENGTH + 1e-9);
    expect(plumeLength(1, 0, LENGTH)).toBeLessThan(plumeLength(1, 1, LENGTH));
    expect(plumeLength(0, 0, LENGTH)).toBe(0);
  });

  it('a hero plume’s look is capped, and a plume longer than the cap at full boost is cut to it', () => {
    const look = capPlume({ color: '#5cbcff', core: '#eef8ff', width: 0.034, life: 0.45, length: 0.36 });
    expect(look.length * MAX_STRETCH).toBeCloseTo(0.6 * LENGTH, 9);
    expect(look.cap).toEqual({ length: 0.6 * LENGTH, peak: 0.8 });
    // (a short one stays as it was)
    expect(capPlume({ length: 0.01 }).length).toBe(0.01);
  });

  it('the trail holds the cap: no longer than it at any stretch, and no brighter boosting', () => {
    const look = capPlume({ width: 0.034, life: 0.45, length: 0.36 });
    const trail = createTrail(look);
    trail.setColors('#5cbcff', '#eef8ff');
    const nozzle = new THREE.Vector3();
    const camera = new THREE.Vector3(0, 0.6, 2.4);
    const peakOf = () => {
      const u = trail.mesh.children[0].material.uniforms;
      const c = u.uColor.value.clone().add(u.uCore.value);
      return 0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b;
    };
    let t = 0;
    const run = (stretch) => {
      for (let i = 0; i < 60; i++) {
        t += 1 / 60;
        nozzle.z -= 2 / 60;
        camera.z -= 2 / 60;
        trail.update(1 / 60, t, nozzle, 1, camera, stretch);
      }
    };
    run(1);
    const cruise = peakOf();
    run(3);
    const pos = trail.mesh.children[0].geometry.attributes.position.array;
    let far = 0;
    for (let i = 0; i < pos.length / 6; i++) far = Math.max(far, Math.abs((pos[i * 6 + 2] + pos[i * 6 + 5]) / 2 - nozzle.z));
    expect(far).toBeLessThanOrEqual(0.6 * LENGTH + 1e-6);
    expect(peakOf()).toBeLessThanOrEqual(0.8 + 1e-6);
    expect(peakOf()).toBeLessThanOrEqual(cruise + 1e-6);
    trail.dispose();
  });

  it('an engine’s glow at full throttle is no brighter than 0.8, whatever its colour; only the burn is over it', () => {
    const scene = new THREE.Scene();
    const engines = createEngines({ air: 1, clock: settled(), parent: scene });
    const ship = new THREE.Group();
    scene.add(ship);
    const h = engines.add('falcon', ship, { list: [{ at: [0, 0, 0], r: 0.035, colour: '#ffffff' }] });
    const peak = (o) => {
      engines.set(h, o);
      settle(engines, 0);
      const c = new THREE.Color();
      engines.mesh.getColorAt(0, c);
      return enginePeak([c.r, c.g, c.b]);
    };
    const full = peak({ throttle: 1, boost: 0 });
    expect(full).toBeLessThanOrEqual(0.8 + 1e-6);
    // (idle, dimmer than that: the throttle still shows)
    expect(peak({ throttle: 0, boost: 0 })).toBeLessThan(full);
    // boosting, the burn: over the bloom's threshold, never past its own cap
    const burning = peak({ throttle: 1, boost: 1 });
    expect(burning).toBeGreaterThan(1);
    expect(burning).toBeLessThanOrEqual(glowCap(1) + 1e-6);
    engines.dispose();
  });
});

describe('the Engine burn: boosting, the engines roar', () => {
  it('reaches further, burns hotter and is let brighter the more it boosts, and not at all unboosted', () => {
    expect(burnReach(0)).toBe(1);
    expect(burnReach(1)).toBe(1 + BURN.reach);
    expect(burnReach(2)).toBe(burnReach(1));
    // (a flame three quarters of its ship at the full of it, shorter than the ship: the owner's
    // word on 2.55 of a ship was “a bit to long”, and on 1.53, “when it’s super long it looks weird”)
    expect(FLAME_CAP * burnReach(1)).toBeGreaterThan(0.6);
    expect(FLAME_CAP * burnReach(1)).toBeLessThan(0.8);
    expect(glowCap(0)).toBe(ENGINE_CAP.luminance);
    expect(glowCap(1)).toBeCloseTo(ENGINE_CAP.luminance * (1 + BURN.glow), 9);
    expect(burnHeat(1, 0)).toBeCloseTo(burn(1, 0) / 1.5, 9);
    expect(burnHeat(1, 1)).toBeGreaterThan(1.4);
    expect(burnHeat(0.5, 0.5)).toBeLessThan(burnHeat(1, 1));
  });
  it('a boosting jet is wider and hotter; a band’s sections keep their width, so the sheet stays one light', () => {
    const flameOf = (engines, i) => {
      const m = new THREE.Matrix4();
      engines.flames.getMatrixAt(i, m);
      const s = new THREE.Vector3();
      m.decompose(new THREE.Vector3(), new THREE.Quaternion(), s);
      return { s };
    };
    const scene = new THREE.Scene();
    const engines = createEngines({ air: 1, clock: settled(), parent: scene });
    const ship = new THREE.Group();
    scene.add(ship);
    const jet = engines.add('tie', ship, { list: [{ at: [0, 0, -0.5], r: 0.02, colour: '#ff8a6a' }], size: { z: 1 } });
    const band = engines.add('falcon', ship, { list: HERO_ENGINES.falcon.slice(0, 2), size: { z: 1 } });
    const at = (boost) => {
      for (const h of [jet, band]) engines.set(h, { throttle: 1, boost });
      settle(engines, 0);
      return [0, 1].map((i) => ({ ...flameOf(engines, i), heat: engines.flames.geometry.attributes.aBurn.getX(i) }));
    };
    const [jetCruise, bandCruise] = at(0);
    const [jetBurn, bandBurn] = at(1);
    expect(jetBurn.s.x).toBeCloseTo(jetCruise.s.x * (1 + BURN.wide), 9);
    expect(bandBurn.s.x).toBeCloseTo(bandCruise.s.x, 9);
    expect(jetBurn.heat).toBeCloseTo(burnHeat(1, 1), 6); // (a float32 on the GPU side)
    expect(jetBurn.heat).toBeGreaterThan(jetCruise.heat);
    engines.dispose();
  });
});

describe('the exhaust in the air round it (exhaustSpec.js)', () => {
  const flameOf = (engines, i) => {
    const m = new THREE.Matrix4();
    engines.flames.getMatrixAt(i, m);
    const s = new THREE.Vector3();
    m.decompose(new THREE.Vector3(), new THREE.Quaternion(), s);
    return { s };
  };
  const rv = (air) => {
    const scene = new THREE.Scene();
    const engines = createEngines({ air, clock: settled(), parent: scene });
    const ship = new THREE.Group();
    scene.add(ship);
    const h = engines.add('rv', ship, { list: [{ at: [0, 0, 0], r: 0.01, colour: '#ffb060' }], size: { z: 1 } });
    engines.set(h, { throttle: 1, boost: 1 });
    engines.update(0, new THREE.PerspectiveCamera());
    const colour = new THREE.Color();
    engines.flames.getColorAt(0, colour);
    const glow = new THREE.Color();
    engines.mesh.getColorAt(0, glow);
    const out = { z: flameOf(engines, 0).s.z, x: flameOf(engines, 0).s.x, diamonds: engines.flames.geometry.attributes.aStyle.getZ(0), body: colour.r, glow: glow.r, engines };
    return out;
  };

  it('stands a rocket’s diamonds in air and has none in vacuum, its body there faint and short, its mouth as bright', () => {
    const sea = rv(1);
    const vac = rv(0);
    expect(sea.diamonds).toBeGreaterThan(0);
    expect(vac.diamonds).toBe(0);
    expect(vac.body).toBeLessThan(sea.body * 0.3);
    expect(vac.z).toBeLessThan(sea.z * 0.6);
    expect(vac.x).toBeGreaterThan(sea.x); // (no air to hold it in: it spreads)
    expect(vac.glow).toBeCloseTo(sea.glow, 6);
    sea.engines.dispose();
    vac.engines.dispose();
  });

  it('takes the air it’s told, held to vacuum … sea level, and draws again by it', () => {
    const { engines } = rv(0);
    engines.setAir(5);
    expect(engines.air).toBe(1);
    engines.setAir(Number.NaN);
    expect(engines.air).toBe(0);
    engines.setAir(1);
    engines.update(0, new THREE.PerspectiveCamera());
    expect(engines.flames.geometry.attributes.aStyle.getZ(0)).toBeGreaterThan(0);
    engines.dispose();
  });

  it('spools a big ship’s drive slower than a fighter’s', () => {
    let now = 0;
    const scene = new THREE.Scene();
    const engines = createEngines({ air: 1, clock: () => now, parent: scene });
    const ship = new THREE.Group();
    scene.add(ship);
    const tie = engines.add('tie', ship, { list: [{ at: [0, 0, 0], r: 0.01, colour: '#ff8a6a' }], size: { z: 1 } });
    const sd = engines.add('destroyer', ship, { list: [{ at: [0, 0, 0], r: 0.01, colour: '#9fd8ff' }], size: { z: 1 } });
    for (const h of [tie, sd]) engines.set(h, { throttle: 0 });
    engines.update((now = 0), new THREE.PerspectiveCamera());
    for (const h of [tie, sd]) engines.set(h, { throttle: 1 });
    for (let i = 1; i <= 30; i++) engines.update((now = i / 60), new THREE.PerspectiveCamera());
    expect(tie.now.throttle).toBeGreaterThan(sd.now.throttle * 1.5);
    engines.dispose();
  });
});

describe('every quality level draws the exhaust', () => {
  it('draws the same flames with the fewest samples a weak device takes, never none', () => {
    for (const steps of [1, 4, 8, 18]) {
      const scene = new THREE.Scene();
      const engines = createEngines({ steps, parent: scene, clock: () => 0 });
      const ship = new THREE.Group();
      scene.add(ship);
      const h = engines.add('xwing', ship, { list: HERO_ENGINES.xwing, size: { z: 1 } });
      engines.set(h, { throttle: 1 });
      engines.update(0, new THREE.PerspectiveCamera());
      expect(engines.flames.count, `${steps}`).toBe(HERO_ENGINES.xwing.length);
      expect(engines.count, `${steps}`).toBe(HERO_ENGINES.xwing.length);
      engines.dispose();
    }
  });
});
