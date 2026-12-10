import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';
import { LEVER, cruiserDetail } from './cruiserDetail';
import { painted, roundedBox, screen, tubeAlong } from '../kit';

// (the screens and the labels paint on canvases: a stand-in, in Node, that takes every call)
const sizes = [];
beforeAll(() => {
  const ctx = new Proxy({}, { get: (_, k) => (k === 'createLinearGradient' || k === 'createRadialGradient' ? () => ({ addColorStop() {} }) : () => {}), set: () => true });
  vi.stubGlobal('document', {
    createElement: () => {
      const c = { width: 0, height: 0, getContext: () => ctx };
      sizes.push(c);
      return c;
    },
  });
});
afterAll(() => vi.unstubAllGlobals());

const make = (rich = true) => {
  const cel = (color, extra = {}) => new THREE.MeshToonMaterial({ color, ...extra });
  const M = { black: cel(0x2b2b33), chrome: cel(0xdfe5e8), dash: cel(0x6b737a), seat: cel(0x9a6440), seatDark: cel(0x6e4429) };
  const ship = new THREE.Group();
  const wheel = new THREE.Group();
  ship.add(wheel);
  const DASH = { r: 0.98, y: 0.76, h: 0.3, z: 0.12 };
  const onDash = (a, y, inset = 0) => new THREE.Vector3(Math.sin(a) * (DASH.r - inset), y, DASH.z - Math.cos(a) * (DASH.r - inset));
  const HOOD = { y: 0.6, rx: 2.4, ry: 0.42, rz: 2.8 };
  const onHood = (x, t) => {
    const rr = Math.sin(t);
    return new THREE.Vector3(x, HOOD.y + HOOD.ry * Math.cos(t), -Math.sqrt(Math.max(0, rr * rr - (x / HOOD.rx) ** 2)) * HOOD.rz + 0.12);
  };
  const inked = [];
  const ink = (root, width, { skip }) => {
    root.traverse((o) => o.isMesh && !skip(o) && inked.push(o));
    return new THREE.MeshBasicMaterial();
  };
  const basic = (o) => new THREE.MeshBasicMaterial(o);
  const d = cruiserDetail({ ship, M, cel, basic, kit: { painted, roundedBox, screen, tubeAlong }, ink, dash: { DASH, onDash }, hood: { HOOD, onHood }, wheel, rich });
  return { d, ship, wheel, inked, M };
};

describe('the cruiser’s finer things', () => {
  it('draws each kind of still thing once, however many there are', () => {
    const { ship } = make();
    const still = ship.children.filter((o) => o.isMesh && o.name.startsWith('cruiser-'));
    const mats = still.map((o) => o.material);
    expect(new Set(mats).size).toBe(mats.length);
    // (the dark lines, the bolts, the pods, the small coloured things, two sets of lamps, the sheen, the labels, the seats' rolls and piping)
    expect(still.length).toBe(10);
    // and fewer without `rich` (no upholstery)
    expect(make(false).ship.children.filter((o) => o.isMesh && o.name.startsWith('cruiser-')).length).toBe(8);
  });

  it('gives only the small moving and coloured things the thin line', () => {
    const { inked, wheel } = make();
    // (the still ones merged, the throttle and the wheel's wraps)
    expect(inked.map((o) => o.name)).toEqual(['cruiser-paint', 'cruiser-paint', 'cruiser-paint']);
    expect(inked.filter((o) => o.parent === wheel).length).toBe(1);
    // (and none at the lowest level)
    expect(make(false).inked).toEqual([]);
  });

  it('paints no canvas over 512 a side', () => {
    make();
    for (const c of sizes) expect(Math.max(c.width, c.height)).toBeLessThanOrEqual(512);
  });

  it('puts the throttle forward with the speed and past its stop with the boost', () => {
    const { d } = make();
    const at = (s) => {
      d.update(1, s);
      const P = new THREE.Vector3();
      d.lever.handle(P, new THREE.Vector3(), new THREE.Vector3());
      return P;
    };
    const back = at({ throttle: -0.5 });
    const idle = at({ throttle: 0 });
    const cruise = at({ throttle: 1 });
    const boost = at({ throttle: 1, boost: 1 });
    expect(back.z).toBeGreaterThan(idle.z);
    expect(idle.z).toBeGreaterThan(cruise.z);
    expect(cruise.z).toBeGreaterThan(boost.z);
    // the handle stays the lever's length from its pivot
    expect(boost.distanceTo(new THREE.Vector3(...LEVER.at))).toBeCloseTo(LEVER.len, 6);
  });

  it('blinks its lamps by turns, and holds them lit with reduced motion', () => {
    const { ship, d } = make();
    const lamps = ship.children.filter((o) => /lamp/.test(o.name)).map((o) => o.material);
    d.update(0.1, {});
    const a = lamps.map((m) => m.color.r);
    d.update(0.8, {});
    const b = lamps.map((m) => m.color.r);
    expect(a).not.toEqual(b);
    expect(Math.min(...a, ...b)).toBeLessThan(1);
    d.update(0.8, { reduced: true });
    expect(lamps.map((m) => m.color.r)).toEqual([1, 1]);
  });
});
