import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { LANDMARKS, LANDMARK_IDS, NEBULAE, createLandmarks, drawnAngle, landK, pxAcross, quadAxes } from './landmarks';
import { SUN } from './layout';
import { TRACE } from './holeTrace';
import { checkDesc } from './nebula/rules';
import { RESERVED } from './__fixtures__/glsl';
import { FAR_STARS } from './farStars';
import { WONDERS, binaryAt } from './deep';

const deg = (d) => (d * Math.PI) / 180;
const camAt = (x, y, z) => {
  const c = new THREE.PerspectiveCamera(34, 1, 1, 30000);
  c.position.set(x, y, z);
  c.updateMatrixWorld(true);
  return c;
};
const byId = (id) => LANDMARKS.find((l) => l.id === id);
const at = (lm) => lm.mesh.geometry.attributes;

describe('the rules', () => {
  it('lists the big things', () => {
    expect([...LANDMARK_IDS].sort()).toEqual(['chorus', 'cradle', 'curvesun', 'ember', 'halcyon', 'lantern', 'maw', 'schism', 'sun', 'twins', 'veil', 'vesper']);
  });

  it('leaves the far stars to everything else', () => {
    for (const p of FAR_STARS) expect(LANDMARK_IDS.has(p.id), p.id).toBe(false);
  });

  it('draws a row with a least size at least that big, then the true size', () => {
    const least = deg(4);
    expect(drawnAngle(500, 100000, least)).toBeCloseTo(least);
    expect(drawnAngle(500, 5000, least)).toBeCloseTo(2 * Math.atan(500 / 5000));
  });

  it('holds no star, hole or pulsar at a least size: each is its true angle from anywhere', () => {
    for (const l of LANDMARKS.filter((x) => x.kind !== 'nebula')) {
      expect(l.least, l.id).toBe(0);
      for (const d of [l.r * 3, 40000, 250000]) expect(drawnAngle(l.r, d, l.least), l.id).toBeCloseTo(2 * Math.atan(l.r / d), 12);
    }
  });

  it('counts pixels by the lens and screen, keeping faint stars as points down to the light cut', () => {
    // (the map's 34 degree lens on a 1080 px screen: a degree is 31 px or so)
    const p11 = 1 / Math.tan(deg(17));
    expect(pxAcross(deg(1), p11, 1080)).toBeCloseTo(Math.tan(deg(0.5)) * p11 * 1080, 9);
    expect(pxAcross(deg(1), p11, 1080)).toBeGreaterThan(30);
    expect(pxAcross(deg(1), p11, 2160)).toBeCloseTo(2 * pxAcross(deg(1), p11, 1080), 9);
    const lm = createLandmarks(new THREE.Group(), { skyFar: 24000 });
    const ember = WONDERS.find((w) => w.id === 'ember');
    const i = LANDMARKS.findIndex((l) => l.id === 'ember');
    const cam = (d) => camAt(ember.at[0] + d, ember.at[1], ember.at[2]);
    lm.update(cam(1e7));
    expect(at(lm).aK.getX(i)).toBe(0);
    lm.update(cam(30000));
    expect(at(lm).aK.getX(i)).toBe(1);
    expect(at(lm).aImage.getX(i)).toBeLessThan(0.68);
    expect(at(lm).aImage.getZ(i)).toBeGreaterThan(0);
    lm.update(camAt(0, 0, 0));
    const sun = LANDMARKS.findIndex((l) => l.id === 'sun');
    expect(at(lm).aImage.getX(sun)).toBeCloseTo(pxAcross(deg(0.533), p11, 1080), 1);
    expect(at(lm).aImage.getX(sun)).toBeLessThan(pxAcross(drawnAngle(SUN.r, Math.hypot(...SUN.at), 0), p11, 1080));
    expect(at(lm).aK.getX(sun)).toBe(1);
    lm.update(camAt(0, 0, 0), 0, { sunResolved: true });
    expect(at(lm).aK.getX(sun)).toBe(0);
    expect(lm.kOf('sun')).toBe(0);
    lm.dispose();
  });

  it('hands over where the true size meets the least', () => {
    const maw = WONDERS.find((w) => w.id === 'maw');
    expect(byId('maw').real * 0.8).toBeGreaterThanOrEqual(TRACE.far * maw.r);
    expect(byId('maw').real * 1.2).toBeLessThan(20000);
    expect(byId('veil').real).toBeCloseTo(700 / Math.tan(deg(7)), -1);
    expect(byId('cradle').real).toBeCloseTo(600 / Math.tan(deg(7)), -1);
    expect(byId('ember').real).toBe(180 * 40);
    expect(byId('lantern').real).toBeCloseTo(168 * 20, 0);
    for (const l of LANDMARKS.filter((x) => x.kind === 'nebula')) expect(drawnAngle(l.r, l.real, l.least), l.id).toBeCloseTo(l.least, 6);
  });

  it('crossfades over a fifth either side', () => {
    expect(landK(0.79 * 1e4, 1e4)).toBe(0);
    expect(landK(1.21 * 1e4, 1e4)).toBe(1);
    expect(landK(1e4, 1e4)).toBeCloseTo(0.5);
  });

  it('puts the Twins in two parts', () => {
    const parts = LANDMARKS.filter((l) => l.group === 'twins');
    expect(parts.map((l) => l.part)).toEqual([0, 1]);
    const w = WONDERS.find((x) => x.id === 'twins');
    expect(parts[1].colors[0]).toBe(w.pair.color);
  });

  it('keeps the curve\'s sun to its sector', () => {
    expect(byId('curvesun').sector).toBe('rickmorty');
    expect(byId('maw').sector).toBe('main');
    expect(byId('sun').sector).toBe('main');
  });
});

describe('drawn', () => {
  const groups = () => {
    const made = {};
    return { made, of: (id) => (made[id] ??= new THREE.Group()) };
  };

  it('keeps the Maw off the distant sky without losing its nearby model or aim range', () => {
    const parent = new THREE.Group();
    const g = groups();
    const lm = createLandmarks(parent, { skyFar: 24000 });
    const maw = WONDERS.find((w) => w.id === 'maw');
    const i = LANDMARKS.findIndex((l) => l.id === 'maw');
    for (const eye of [[0, 0, 0], [maw.at[0] + 42000, maw.at[1], maw.at[2]]]) {
      lm.update(camAt(...eye), 0, { sector: 'main', groups: g.of });
      expect(at(lm).aK.getX(i)).toBe(0);
      expect(lm.kOf('maw')).toBe(1);
      expect(g.made.maw.visible).toBe(false);
    }
    lm.update(camAt(maw.at[0] + byId('maw').real, maw.at[1], maw.at[2]), 0, { groups: g.of });
    expect(at(lm).aK.getX(i)).toBe(0);
    expect(lm.kOf('maw')).toBeCloseTo(0.5);
    expect(g.made.maw.visible).toBe(true);
    lm.update(camAt(maw.at[0] + 3000, maw.at[1], maw.at[2]), 0, { sector: 'main', groups: g.of });
    expect(at(lm).aK.getX(i)).toBe(0);
    expect(g.made.maw.visible).toBe(true);
    lm.update(camAt(maw.at[0] + 42000, maw.at[1], maw.at[2]), 0, { sector: 'main', groups: g.of });
    lm.dispose();
    expect(g.made.maw.visible).toBe(true);
    expect(parent.children).toHaveLength(0);
  });

  it('shows nothing of the other sector', () => {
    const g = groups();
    const lm = createLandmarks(new THREE.Group(), { skyFar: 24000 });
    lm.update(camAt(3000, 0, -52000), 0, { sector: 'rickmorty', groups: g.of }); // (in the Curve, well off its sun)
    const k = (id) => at(lm).aK.getX(LANDMARKS.findIndex((l) => l.id === id));
    expect(k('maw')).toBe(0);
    expect(k('veil')).toBe(0);
    expect(k('curvesun')).toBeGreaterThan(0);
    expect(g.made.maw.visible).toBe(false);
    lm.dispose();
  });

  it('puts each of the Twins where binaryAt has it', () => {
    const lm = createLandmarks(new THREE.Group(), { skyFar: 24000 });
    lm.update(camAt(0, 0, 0), 120, { sector: 'main', groups: () => null });
    const w = WONDERS.find((x) => x.id === 'twins');
    const { a, b } = binaryAt(w, 120);
    const c = at(lm).aCenter;
    LANDMARKS.forEach((l, i) => {
      if (l.group !== 'twins') return;
      const want = l.part === 0 ? a : b;
      const d = Math.hypot(...want);
      expect(c.getX(i) * d / 24000).toBeCloseTo(want[0], 0);
      expect(c.getZ(i) * d / 24000).toBeCloseTo(want[2], 0);
    });
    lm.dispose();
  });
});

describe('its shaders', () => {
  it('names nothing with a reserved word', () => {
    const lm = createLandmarks(new THREE.Group(), { skyFar: 24000 });
    const { vertexShader, fragmentShader } = lm.mesh.material;
    for (const src of [vertexShader, fragmentShader])
      for (const w of RESERVED) expect(src, w).not.toMatch(new RegExp(`\\b(float|int|bool|vec[234]|mat[234])\\s+${w}\\b`));
    lm.dispose();
  });
});

describe('on foot', () => {
  it('is never cut by the far plane (on foot it is the landing sky, well short of the landmarks)', () => {
    const lm = createLandmarks(new THREE.Group(), { skyFar: 24000 });
    expect(lm.mesh.material.vertexShader).toMatch(/gl_Position\.z = min\(gl_Position\.z, gl_Position\.w \* 0\.999999\)/);
    lm.dispose();
  });
});

describe('the nebulae, handed on', () => {
  it('hands its nebulae to the renderer, every one deep space has', () => {
    expect(NEBULAE.map((d) => d.id)).toEqual(WONDERS.filter((w) => w.kind === 'nebula').map((w) => w.id));
    for (const d of NEBULAE) {
      const w = WONDERS.find((x) => x.id === d.id);
      expect(checkDesc(d)).toMatchObject({ at: w.at, r: w.cloud, colors: w.colors });
    }
    expect(NEBULAE.map((d) => d.form)).toEqual(['shell', 'nursery']);
  });
  it('draws only the stellar rows, leaving the Maw and nebulae to their own renderers', () => {
    const lm = createLandmarks(new THREE.Group(), { skyFar: 24000 });
    const stellar = (l) => l.kind === 'star' || l.kind === 'pulsar';
    const drawn = LANDMARKS.filter(stellar).length;
    expect(lm.mesh.geometry.instanceCount).toBe(drawn);
    expect(LANDMARKS.slice(0, drawn).every(stellar)).toBe(true);
    lm.dispose();
  });
  it('never draws a nebula or hides its group, and still says where its name shows', () => {
    const g = {};
    const lm = createLandmarks(new THREE.Group(), { skyFar: 24000 });
    const veil = WONDERS.find((w) => w.id === 'veil');
    const i = LANDMARKS.findIndex((l) => l.id === 'veil');
    for (const off of [30000, 2000]) {
      lm.update(camAt(veil.at[0] + off, veil.at[1], veil.at[2]), 0, { sector: 'main', groups: (id) => (g[id] ??= new THREE.Group()) });
      expect(lm.mesh.geometry.attributes.aK.getX(i)).toBe(0);
      expect(g.veil?.visible ?? true).toBe(true);
    }
    expect(lm.kOf('veil')).toBe(0);
    lm.update(camAt(veil.at[0] + 30000, veil.at[1], veil.at[2]), 0, { sector: 'main', groups: () => null });
    expect(lm.kOf('veil')).toBe(1);
    lm.dispose();
  });
  it('stands upright in the world, not on the screen, even straight overhead', () => {
    for (const d of [[0, 0, -1], [0.6, 0.3, -0.74], [0, 1, 0], [0, -1, 0], [1e-9, 1, 0]]) {
      const l = Math.hypot(...d);
      const dir = d.map((v) => v / l);
      const { right, up } = quadAxes(dir);
      const dot = (a, b) => a.reduce((s, v, k) => s + v * b[k], 0);
      for (const v of [right, up]) { expect(Math.hypot(...v)).toBeCloseTo(1, 9); expect(dot(v, dir)).toBeCloseTo(0, 9); }
      expect(dot(right, up)).toBeCloseTo(0, 9);
      expect(up[1]).toBeGreaterThanOrEqual(0);
    }
    const lm = createLandmarks(new THREE.Group(), { skyFar: 24000 });
    expect(lm.mesh.material.vertexShader).not.toMatch(/mv\.xy\s*\+=/);
    expect(lm.mesh.material.depthTest).toBe(true);
    lm.dispose();
  });
});

describe('its draw', () => {
  const look = (from, to) => {
    const c = new THREE.PerspectiveCamera(34, 16 / 9, 1, 45000);
    c.position.set(...from);
    c.lookAt(...to);
    c.updateMatrixWorld(true);
    return c;
  };
  it('is drawn when a landmark is in view, and skipped when none is (a call saved)', () => {
    const lm = createLandmarks(new THREE.Group(), { skyFar: 24000 });
    const from = [0, 0, 0];
    lm.update(look(from, SUN.at), 0, { sector: 'main', groups: () => null });
    expect(lm.mesh.visible).toBe(true);
    // (straight down from far above the map's plane, the big things all near the horizon behind)
    lm.update(look([from[0], 1e6, from[2]], [from[0], 1e6 + 1, from[2] + 1e-3]), 0, { sector: 'main', groups: () => null });
    expect(lm.mesh.visible).toBe(false);
    lm.dispose();
  });
});
