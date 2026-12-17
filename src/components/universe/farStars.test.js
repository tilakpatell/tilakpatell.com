import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { FAR_STARS, SPECK_LOOK, STATION_REAL, WORLD_HOLD, brightness, createFarStars, realAt, speckLook, starK, twinkleSeed } from './farStars';
import { APPARENT, apparentOf, pxPerRadian } from '../../lib/space/apparent';
import { SHIMMER, shimmerAt } from '../../lib/space/starSky';
import { STAR_PROFILE, starQuad } from '../../lib/three/starLook';
import { MOONS, UNIVERSES } from './universes';
import { OVERVIEW_EDGE, SUN } from './layout';
import { HOME_SPREAD, SUN_SCALE } from './scale';

// a camera at a point, looking down -z, its world matrix up to date
const camAt = (x, y, z) => {
  const c = new THREE.PerspectiveCamera(34, 1, 1, 30000);
  c.position.set(x, y, z);
  c.updateMatrixWorld(true);
  return c;
};
const alphaOf = (stars, i) => stars.points.geometry.attributes.aK.getX(i);

describe('the rules', () => {
  it('is real within twenty reaches, never under 1500', () => {
    expect(realAt({ reach: 100 })).toBe(2000);
    expect(realAt({ reach: 322 })).toBe(6440);
    expect(realAt({ reach: 10 })).toBe(1500);
    expect(realAt({ r: 120 })).toBe(2400); // (no reach: its radius)
  });

  it('crossfades over the last fifth', () => {
    expect(starK(1500, 2000)).toBe(0);
    expect(starK(1600, 2000)).toBe(0);
    expect(starK(2000, 2000)).toBe(1);
    expect(starK(1800, 2000)).toBeCloseTo(0.5, 1);
    expect(starK(1e6, 2000)).toBe(1);
  });

  it('marks a far place for the interface by how near it is, the light itself having no floor', () => {
    // (sky/twinkle.js's ring reads this; the picture is lib/space/apparent.js's)
    expect(brightness(8000, 2000)).toBe(1);
    expect(brightness(40000, 2000)).toBeCloseTo(0.2);
    expect(brightness(1e6, 2000)).toBe(0.12);
  });
});

describe('the places', () => {
  it('lists every world and moon, in its sector, and the stations as stations', () => {
    const by = new Map(FAR_STARS.map((p) => [p.id, p]));
    for (const u of UNIVERSES.filter((x) => x.kind !== 'core')) expect(by.get(u.id)?.sector, u.id).toBe('main');
    for (const m of MOONS) expect(by.get(m.id)?.sector, m.id).toBe('rickmorty');
    for (const u of UNIVERSES.filter((x) => x.kind === 'core')) expect(by.get(u.id)?.station, u.id).toBe(true);
    for (const p of FAR_STARS) {
      expect(p.color, p.id).toMatch(/^#[0-9a-f]{6}$/i);
      expect(p.reach, p.id).toBeGreaterThan(0);
    }
  });
});

describe('drawn', () => {
  const group = () => new THREE.Group();

  it('is a star far off, the real thing near, and hides only what it hid', () => {
    const parent = new THREE.Group();
    const g = group();
    const stars = createFarStars(parent, { places: [{ id: 'a', at: [0, 0, -10000], reach: 100, color: '#88aaff', sector: 'main', group: g }], skyFar: 24000 });
    stars.update(camAt(0, 0, 0), 1 / 60, { sector: 'main' });
    expect(alphaOf(stars, 0)).toBe(1);
    expect(stars.kOf('a')).toBe(1);
    expect(g.visible).toBe(false);
    stars.update(camAt(0, 0, -9000), 1 / 60, { sector: 'main' });
    expect(alphaOf(stars, 0)).toBe(0);
    expect(stars.kOf('a')).toBe(0);
    expect(g.visible).toBe(true);
    stars.update(camAt(0, 0, 0), 1 / 60, { sector: 'main' });
    stars.dispose();
    expect(g.visible).toBe(true);
    expect(parent.children).toHaveLength(0);
  });

  it('holds a world real past where it’s a star, then draws the ball it is, at its true distance, lit from its star', () => {
    // (the owner: “a lot of planets are like blurry or not rendering sometimes”: a world 93 pixels across went to a star)
    const g = group();
    const tones = { a: [0.02, 0.05, 0.3], b: [0.8, 0.3, 0.05], share: 0.25 };
    const stars = createFarStars(new THREE.Group(), { places: [{ id: 'w', at: [0, 0, -10000], reach: 100, color: '#88aaff', sector: 'main', group: g, r: 50, tones, light: [3, 0, 4] }], skyFar: 24000 });
    const A = stars.points.geometry.attributes;
    const round = (xs) => xs.map((v) => Math.round(v * 1e6) / 1e6);
    expect(A.aR.getX(0)).toBe(50);
    expect(round([A.aBall.getX(0), A.aBall.getY(0), A.aBall.getZ(0)])).toEqual(tones.a);
    expect(round([A.aBall2.getX(0), A.aBall2.getY(0), A.aBall2.getZ(0), A.aBall2.getW(0)])).toEqual([...tones.b, tones.share]);
    const real = realAt({ reach: 100 });
    // (past where it's a star, inside the hold: the star's, and still real)
    stars.update(camAt(0, 0, -10000 + real * (WORLD_HOLD - 0.1)), 1 / 60, { sector: 'main' });
    expect(stars.kOf('w')).toBe(1);
    expect(g.visible).toBe(true);
    // (past the hold: the ball alone, written at its true distance, its light's way a unit)
    const d = real * (WORLD_HOLD + 0.1);
    stars.update(camAt(0, 0, -10000 + d), 1 / 60, { sector: 'main' });
    expect(g.visible).toBe(false);
    expect(A.position.getZ(0)).toBeCloseTo(-d, 3);
    expect([A.aLight.getX(0), A.aLight.getY(0), A.aLight.getZ(0)].map((v) => Math.round(v * 1e6) / 1e6)).toEqual([0.6, 0, 0.8]);
    // (and on the sky's sphere again once past the far plane)
    stars.update(camAt(0, 0, 50000), 1 / 60, { sector: 'main' });
    expect(Math.hypot(A.position.getX(0), A.position.getY(0), A.position.getZ(0))).toBeCloseTo(24000, 3);
    stars.dispose();
    expect(g.visible).toBe(true);
  });

  it('draws no ball for a place with no body, nor a station, and hides those where it always did', () => {
    const g = group();
    const stars = createFarStars(new THREE.Group(), { places: [{ id: 'p', at: [0, 0, -10000], reach: 100, color: '#88aaff', sector: 'main', group: g }], skyFar: 24000 });
    const A = stars.points.geometry.attributes;
    expect(A.aR.getX(0)).toBe(0);
    stars.update(camAt(0, 0, -10000 + realAt({ reach: 100 }) * (WORLD_HOLD - 0.1)), 1 / 60, { sector: 'main' });
    expect(g.visible).toBe(false);
    const st = createFarStars(new THREE.Group(), { places: [{ id: 's', at: [SUN.at[0] + 140, 0, SUN.at[2]], reach: 25, color: '#ffffff', sector: 'main', station: true, r: 20, tones: { a: [1, 1, 1], b: [1, 1, 1], share: 0 } }], skyFar: 24000 });
    expect(st.points.geometry.attributes.aR.getX(0)).toBe(0);
  });

  it('hides the other sector: no star, nothing real, its name off', () => {
    const gMain = group();
    const gRm = group();
    const stars = createFarStars(new THREE.Group(), {
      places: [
        { id: 'm', at: [0, 0, -10000], reach: 100, color: '#ffffff', sector: 'main', group: gMain },
        { id: 'r', at: [0, 0, -1000], reach: 100, color: '#7dff9a', sector: 'rickmorty', group: gRm },
      ],
      skyFar: 24000,
    });
    stars.update(camAt(0, 0, 0), 1 / 60, { sector: 'main' });
    expect(alphaOf(stars, 0)).toBe(1);
    expect(alphaOf(stars, 1)).toBe(0);
    expect(gRm.visible).toBe(false);
    expect(stars.kOf('r')).toBe(1);
    // with no sector given (the Expanse's), nothing's filtered
    stars.update(camAt(0, 0, 0), 1 / 60);
    expect(gRm.visible).toBe(true);
    stars.dispose();
  });

  it('folds the stations into home: real near the sun, nothing at all past STATION_REAL of it', () => {
    const g = group();
    const stars = createFarStars(new THREE.Group(), { places: [{ id: 's', at: [SUN.at[0] + 140, 0, SUN.at[2]], reach: 25, color: '#ffffff', sector: 'main', station: true, group: g }], skyFar: 24000 });
    stars.update(camAt(0, 0, 2000), 1 / 60, { sector: 'main' });
    expect(g.visible).toBe(true);
    expect(stars.kOf('s')).toBe(0);
    expect(STATION_REAL).toBeCloseTo((3250 * OVERVIEW_EDGE) / (185 * HOME_SPREAD * SUN_SCALE), 6); // (3,250, out with the edge the overview frames)
    stars.update(camAt(0, 0, 3500), 1 / 60, { sector: 'main' });
    expect(g.visible).toBe(true); // (a tablet held upright's overview, 4,220 off)
    stars.update(camAt(0, 0, STATION_REAL + 300), 1 / 60, { sector: 'main' });
    expect(g.visible).toBe(false);
    expect(alphaOf(stars, 0)).toBe(0);
    expect(stars.kOf('s')).toBe(1);
    stars.dispose();
  });

  it('draws the one in focus as any other: no bigger, no brighter (the owner, 2026-12-15, "Nothing is drawn to be found")', () => {
    const places = [{ id: 'a', at: [0, 0, -10000], reach: 100, color: '#ffffff', sector: 'main' }, { id: 'b', at: [10000, 0, 0], reach: 100, color: '#ffffff', sector: 'main' }];
    const seen = (focus) => {
      const stars = createFarStars(new THREE.Group(), { places, skyFar: 24000 });
      stars.update(camAt(0, 0, 0), 1 / 60, { sector: 'main', focus });
      const g = stars.points.geometry.attributes;
      const out = [0, 1].map((i) => [g.aSize.getX(i), g.aColor.getX(i), g.aColor.getY(i), g.aColor.getZ(i)]);
      expect(g.aFocus).toBeUndefined();
      stars.dispose();
      return out;
    };
    expect(seen('b')).toEqual(seen(null));
  });
});

describe('the twinkle', () => {
  it('draws a far place and a speck as Astra’s point: no glare, no white core, no spikes', () => {
    const stars = createFarStars(new THREE.Group(), { places: [], skyFar: 24000 });
    const m = stars.points.material;
    expect(m.fragmentShader).toContain(STAR_PROFILE);
    // (in its own colour by its light; a place at Astra’s most for a star, the aimed-at one a little brighter)
    expect(m.fragmentShader).toContain('return astraSkyLight(vColor * starProfile(q * vPx * 0.5, vAcross) * vLum * vTw);');
    // (none bigger or brighter for being aimed at)
    expect(m.vertexShader).toContain('float pulse = 1.0;');
    const starOf = m.fragmentShader.slice(m.fragmentShader.indexOf('vec3 starOf'), m.fragmentShader.indexOf('void main()'));
    expect(starOf).not.toMatch(/beaconLight|spikes|glow|core/);
    // (the quad alone is held wide enough for the narrowest core; a disc and a ball are their true size)
    expect(m.vertexShader).toContain(`vDisc > 0.5 || vBall > 0.0 ? size * uDpr * pulse : ${starQuad('vAcross')}`);
    expect(m.vertexShader).toContain('vBeacon = aKind < 0.5 ? 1.0 : 0.0;');
    stars.dispose();
  });

  it('wavers each light in its own time, by the sky’s shimmer, never a disc, and holds still under reduced motion', () => {
    const stars = createFarStars(new THREE.Group(), { places: [{ id: 'a', at: [0, 0, -9000], reach: 10, color: '#ffffff' }], skyFar: 24000 });
    const m = stars.points.material;
    // (lib/space/starSky.js's numbers, as lib/three/starLook.js wavers a star)
    expect(m.vertexShader).toContain(`mix(${SHIMMER.rate[0].toFixed(2)}, ${SHIMMER.rate[1].toFixed(2)}, ta)`);
    expect(m.vertexShader).toContain(`vTw = 1.0 + ${SHIMMER.amp.toFixed(2)} * lean;`);
    expect(m.vertexShader).toContain(`color *= 1.0 + ${SHIMMER.hue.toFixed(2)} * lean * vec3(1.0, 0.0, -1.0);`);
    expect(m.vertexShader).toContain('* uLive * (1.0 - vDisc);');
    expect(m.vertexShader).toContain('float sd = fract(float(gl_VertexID) * 0.6180339 + 0.17);');
    // (each its own: neighbours in the draw seeded apart, so the sky doesn't pulse as one)
    const seeds = [0, 1, 2, 3, 4].map(twinkleSeed);
    expect(new Set(seeds.map((v) => v.toFixed(3))).size).toBe(5);
    // (and by nothing since 2026-12-14: the sky's shimmer is 0, a star in a vacuum being steady)
    expect(SHIMMER.amp).toBe(0);
    expect(shimmerAt(seeds[0], 3).light).toBe(1);
    // (its light within the shimmer's swing)
    for (let t = 0; t < 20; t += 0.7) expect(Math.abs(shimmerAt(seeds[2], t).light - 1)).toBeLessThanOrEqual(SHIMMER.amp + 1e-9);
    stars.update(camAt(0, 0, 0), 1 / 60, {});
    expect(m.uniforms.uLive.value).toBe(1);
    stars.update(camAt(0, 0, 0), 1 / 60, { live: false });
    expect(m.uniforms.uLive.value).toBe(0);
    stars.dispose();
  });
});

describe('on foot', () => {
  it('is never cut by the far plane (on foot it is the landing sky, well short of the stars)', () => {
    const stars = createFarStars(new THREE.Group(), { places: [], skyFar: 24000 });
    expect(stars.points.material.vertexShader).toMatch(/gl_Position\.z = min\(gl_Position\.z, gl_Position\.w \* 0\.999999\)/);
    stars.dispose();
  });
});

describe('a star’s size in the frame’s pixels', () => {
  it('reads the canvas’s height once and again only when it is resized, not on every draw (a read forces the page’s layout)', () => {
    const was = globalThis.ResizeObserver;
    const seen = [];
    globalThis.ResizeObserver = class {
      constructor(fn) {
        this.fn = fn;
        seen.push(this);
      }
      observe() {}
      disconnect() {}
    };
    try {
      let reads = 0;
      let height = 800;
      const domElement = {
        get clientHeight() {
          reads += 1;
          return height;
        },
      };
      let buffer = 1600;
      const renderer = { domElement, getRenderTarget: () => null, getDrawingBufferSize: (v) => v.set(2560, buffer), getPixelRatio: () => 2 };
      const stars = createFarStars(new THREE.Group(), { places: [], skyFar: 24000 });
      const dpr = () => stars.points.material.uniforms.uDpr.value;
      for (let i = 0; i < 10; i++) stars.points.onBeforeRender(renderer);
      expect(dpr()).toBe(2);
      expect(reads).toBe(1);
      // resized: the canvas half as tall on the page, the buffer as it was
      height = 400;
      for (const o of seen) o.fn([]);
      for (let i = 0; i < 10; i++) stars.points.onBeforeRender(renderer);
      expect(dpr()).toBe(4);
      expect(reads).toBe(2);
      // the buffer drawn at another ratio is read from the renderer, as before
      buffer = 800;
      stars.points.onBeforeRender(renderer);
      expect(dpr()).toBe(2);
      stars.dispose();
    } finally {
      globalThis.ResizeObserver = was;
    }
  });
});

describe('the far layer of the endless space', () => {
  const SKY = 24000;
  const make = (opts = {}) => createFarStars(new THREE.Group(), { places: [{ id: 'a', at: [0, 0, -10000], reach: 100, color: '#88aaff' }], skyFar: SKY, slots: 4, slotSize: 8, discs: 3, ...opts });
  const sector = (count, color = [255, 128, 0]) => ({
    centre: [1.2e8, 0, -3e7],
    at: Float32Array.from({ length: count * 3 }, (_, i) => (i % 3 === 0 ? 1000 * (i / 3) : 0)),
    color: Uint8Array.from({ length: count * 3 }, (_, i) => color[i % 3]),
    r: new Float32Array(count).fill(40),
    count,
  });

  it('sits at the camera, its places written from it, where they were on the sky', () => {
    const stars = make();
    const cam = camAt(500, -200, 3000);
    stars.update(cam, 1 / 60);
    expect(stars.points.position.toArray()).toEqual([500, -200, 3000]);
    const p = stars.points.geometry.attributes.position;
    const d = Math.hypot(-500, 200, -13000);
    const want = [500 + (-500 * SKY) / d, -200 + (200 * SKY) / d, 3000 + (-13000 * SKY) / d];
    [p.getX(0) + 500, p.getY(0) - 200, p.getZ(0) + 3000].forEach((v, i) => expect(v).toBeCloseTo(want[i], 2)); // (32 bits at the sky's distance)
    stars.dispose();
  });

  it('is one draw, whatever it holds', () => {
    const parent = new THREE.Group();
    const stars = createFarStars(parent, { places: [], skyFar: SKY, slots: 2, slotSize: 4, discs: 2 });
    stars.update(camAt(0, 0, 0));
    stars.setSlot(0, sector(3));
    stars.showSlots([0]);
    stars.discs.begin();
    stars.discs.push(0, 0, -900, 10, 1, 1, 1, 1, 0, 0, 1);
    stars.discs.end();
    stars.update(camAt(0, 0, 0));
    expect(parent.children).toHaveLength(1);
    expect(parent.children[0]).toBe(stars.points);
    stars.dispose();
  });

  it('uploads a sector into its slot alone, hidden, and flips slots in one call', () => {
    const stars = make();
    const geo = stars.points.geometry;
    geo.attributes.aK.clearUpdateRanges();
    stars.setSlot(3, sector(5));
    expect(stars.points.material.uniforms.uSlot.value[3].w).toBe(0);
    expect(geo.attributes.aK.updateRanges).toEqual([{ start: 1 + 3 * 8, count: 8 }]);
    expect(geo.attributes.aK.array.slice(1 + 3 * 8, 1 + 4 * 8)).toEqual(Float32Array.from([1, 1, 1, 1, 1, 0, 0, 0]));
    expect(geo.attributes.aColor.getX(1 + 3 * 8)).toBe(1);
    stars.setSlot(2, sector(2));
    stars.showSlots([3, 2]);
    stars.update(camAt(0, 0, 0));
    expect([stars.slotShown(2), stars.slotShown(3)]).toEqual([1, 1]);
    stars.showSlots([1]);
    stars.hideSlots([3]);
    stars.update(camAt(0, 0, 0));
    expect([stars.slotShown(1), stars.slotShown(3)]).toEqual([1, 0]);
    stars.dispose();
  });

  it('takes each slot’s centre from the camera in doubles, so a sector 10^8 out is where it is', () => {
    const stars = make();
    stars.setSlot(0, sector(1));
    stars.showSlots([0]);
    stars.update(camAt(1.2e8 - 5000, 3, -3e7 + 7));
    const u = stars.points.material.uniforms.uSlot.value[0];
    expect(u.toArray()).toEqual([5000, -3, -7, 1]);
    stars.dispose();
  });

  it('fades a new place in over the time asked', () => {
    const stars = make();
    stars.setSlot(1, sector(2));
    stars.fadeSlot(1, 0.5);
    stars.update(camAt(0, 0, 0), 0.25);
    expect(stars.slotShown(1)).toBeCloseTo(0.5, 9);
    stars.update(camAt(0, 0, 0), 0.25);
    expect(stars.slotShown(1)).toBe(1);
    stars.dispose();
  });

  it('sorts a generated sun’s point with its disc and clears the slot when reused', () => {
    const stars = make({ places: [], slots: 0 });
    const { aBall } = stars.points.geometry.attributes;
    stars.update(camAt(0, 0, 0));
    const push = (z, near) => stars.discs.push(0, 0, z, 219, 2.2, 2, 1.9, 0, 0, 0, 1, -1, 0, null, near);
    stars.discs.begin();
    push(-4000, 5000);
    push(-16380, 5000);
    stars.discs.end();
    expect(aBall.getX(0)).toBeLessThan(APPARENT.hand[0]);
    expect(aBall.getZ(0)).toBeGreaterThan(0);
    expect(aBall.getX(1)).toBeGreaterThan(100);
    expect(aBall.getZ(1)).toBe(0);
    stars.discs.begin();
    push(-12000, 0);
    stars.discs.end();
    expect(new THREE.Vector3().fromBufferAttribute(aBall, 0).toArray()).toEqual([0, 0, 0]);
    stars.dispose();
  });

  it('draws discs far to near, keeps the nearest past its room, from the camera', () => {
    const stars = make();
    stars.update(camAt(100, 0, 0));
    stars.discs.begin();
    for (const z of [-500, -4000, -2000, -9000, -1000]) stars.discs.push(100, 0, z, 10, 0.5, 0.5, 0.5, 0, 1, 0, 1);
    stars.discs.push(100, 0, -50, 10, 1, 1, 1, 0, 0, 0, 0); // (nothing of it shown: not drawn)
    stars.discs.end();
    const p = stars.points.geometry.attributes.position;
    const at = (i) => p.getZ(1 + 4 * 8 + i);
    expect([at(0), at(1), at(2)]).toEqual([-2000, -1000, -500]);
    expect(p.getX(1 + 4 * 8)).toBe(0); // (100 less the camera's 100)
    expect(stars.discs.count()).toBe(3);
    stars.update(camAt(100, 0, 0));
    expect(stars.points.geometry.drawRange.count).toBe(1 + 4 * 8 + 3);
    stars.dispose();
  });

  it('sorts generated weather with its disc and leaves authored stars and supergiants alone', () => {
    const stars = make();
    stars.update(camAt(0, 0, 0));
    const { aBright, aBall2 } = stars.points.geometry.attributes;
    const base = 1 + 4 * 8;
    const weather = { seed: 12.375, longitude: 0.125, y: -0.375, r: 0.125, bands: -32 };
    const push = (z, rough, deck) => stars.discs.push(0, 0, z, 20, 1, 1, 1, 0, 1, 0, 1, -1, rough, deck);
    stars.discs.begin();
    push(-400, 0, weather);
    push(-500, -0.25);
    stars.discs.end();
    expect(aBright.getX(base)).toBe(-0.25);
    expect(aBright.getX(base + 1)).toBe(-2 - weather.seed);
    expect(new THREE.Vector4().fromBufferAttribute(aBall2, base + 1).toArray()).toEqual([weather.longitude, weather.y, weather.r, weather.bands]);
    const uploads = aBall2.version;
    stars.discs.begin();
    push(-400, 0);
    push(-500, -0.25);
    stars.discs.end();
    expect(aBright.getX(base + 1)).toBe(0);
    expect(aBall2.version).toBe(uploads);
    stars.dispose();
  });

  it('counts a disc that comes from nothing to whole in one frame as a pop', () => {
    const stars = make();
    stars.update(camAt(0, 0, 0));
    const frame = (alpha) => {
      stars.discs.begin();
      stars.discs.push(0, 0, -2000, 40, 1, 1, 1, 0, 0, 0, alpha, 7);
      stars.discs.end();
    };
    frame(0.2);
    frame(0.4);
    expect(stars.pops().count).toBe(0);
    frame(0);
    frame(0.9);
    const pop = stars.pops();
    expect(pop.count).toBe(1);
    expect(pop.px).toBeGreaterThan(30);
    expect(stars.pops().count).toBe(0); // (since last asked)
    stars.dispose();
  });

  it('shows a speck as a star of the old sky does, most faint and a few bright, not as a place', () => {
    // (at the dimmest, where nearly every speck past the far plane is, faint and small whatever its magnitude)
    for (const m of [0, 0.5, 1]) {
      const { lum, px } = speckLook(0.06, m);
      expect(lum).toBeLessThanOrEqual(0.06);
      expect(px).toBeLessThan(APPARENT.wing[0]);
    }
    // (most of a sector's specks fainter than a fifth of the brightest: a magnitude cubed)
    const ms = Array.from({ length: 1000 }, (_, i) => (i + 0.5) / 1000);
    expect(ms.filter((m) => speckLook(1, m).lum < 0.5).length).toBeGreaterThan(600);
    // (a near giant at full strength, eight pixels across)
    expect(speckLook(1, 1)).toEqual({ lum: 1, px: SPECK_LOOK.px[1] });
    expect(speckLook(1, 0).lum).toBe(SPECK_LOOK.least);
    // (and the shader draws it by the same numbers, its light by lum)
    const m = make().points.material;
    expect(m.vertexShader).toContain(`lum = bright * (${SPECK_LOOK.least.toFixed(2)} + ${(1 - SPECK_LOOK.least).toFixed(2)} * m * m * m)`);
    expect(m.vertexShader).toContain(`size = ${SPECK_LOOK.px[0].toFixed(1)} + ${(SPECK_LOOK.px[1] - SPECK_LOOK.px[0]).toFixed(1)} * sqrt(lum)`);
    expect(m.fragmentShader).toContain('* vLum * vTw)');
  });

  it('adds a star’s light and draws a disc over, by premultiplied blending, from the same rules', () => {
    const m = make().points.material;
    expect([m.blending, m.blendSrc, m.blendDst]).toEqual([THREE.CustomBlending, THREE.OneFactor, THREE.OneMinusSrcAlphaFactor]);
    expect(m.vertexShader).toContain('* 20.0'); // (REAL_REACHES)
    expect(m.vertexShader).toContain('uFar * 0.80'); // (the last fifth, FADE)
    expect(m.fragmentShader).toMatch(/vK, 0\.0\);/); // (a star: alpha nought, so it adds)
  });
});

describe('a far world at its true size', () => {
  const P11 = 1 / Math.tan((17 * Math.PI) / 180);
  const camera = (z) => {
    const c = new THREE.PerspectiveCamera(34, 16 / 9, 0.08, 45000);
    c.position.set(0, 0, z);
    c.updateMatrixWorld(true);
    c.updateProjectionMatrix();
    return c;
  };
  const world = { id: 'w', at: [0, 0, 0], r: 80, color: '#88aaff', tones: { a: [0.5, 0.5, 0.5], b: [0.3, 0.3, 0.3], share: 0.5 }, light: [0, 0, 1] };
  const made = () => createFarStars(new THREE.Group(), { places: [world], skyFar: 24000 });

  it('is sized from its real distance, never from the sky’s sphere, with no least size', () => {
    const stars = made();
    const A = stars.points.geometry.attributes;
    const K = pxPerRadian(P11, 1080);
    for (const d of [15000, 43000, 100000, 250000]) {
      stars.update(camera(d), 1 / 60, {});
      expect(A.aBright.getX(0)).toBeCloseTo(2 * Math.atan(80 / d) * K, 3);
    }
    // (the readings the scale study took: 6.6 px at 43,000 and 1.13 px at 250,000, where it was 10 to 13)
    stars.update(camera(250000), 1 / 60, {});
    expect(A.aBright.getX(0)).toBeCloseTo(1.13, 2);
    // (no jump where it goes from its true place to the sky’s sphere, at 0.95 of the far plane)
    stars.update(camera(42700), 1 / 60, {});
    const before = A.aBright.getX(0);
    stars.update(camera(42800), 1 / 60, {});
    expect(Math.abs(A.aBright.getX(0) - before)).toBeLessThan(0.03);
    stars.dispose();
  });

  it('is a point by its light, and nothing once that is under the cut', () => {
    const K = pxPerRadian(P11, 1080);
    const at = (d) => {
      const stars = made();
      const A = stars.points.geometry.attributes;
      stars.update(camera(d), 1 / 60, {});
      const out = { k: A.aK.getX(0), light: Math.max(A.aColor.getX(0), A.aColor.getY(0), A.aColor.getZ(0)), across: A.aSize.getX(0) };
      stars.dispose();
      return out;
    };
    // (full on: the camera is on its star’s side)
    const law = (d) => apparentOf({ r: 80, d, perRadian: K, brightness: APPARENT.body * 0.4 });
    const near = at(250000);
    expect(near.k).toBe(1);
    expect(near.light).toBeCloseTo(law(250000).peak, 4);
    expect(near.light).toBeLessThan(0.1);
    expect(near.across).toBeCloseTo(law(250000).across, 4);
    // (so far it is under half a pixel and its point under the cut: not drawn at all, on any level)
    expect(law(5e6).shown).toBe(false);
    expect(at(5e6).k).toBe(0);
  });
});

describe('nothing drawn to be found (the owner, 2026-12-15)', () => {
  // "I dont like how the current sky highlights our custom planets ive said to remove that multiple times and make the
  // sky more natural. If we want to go there we will see the name or open the map": every named place far off is its
  // true size and light (lib/space/apparent.js), with no floor, no gain with distance, and nothing for the aim
  it('draws every named place no bigger and no brighter from further off, and the same aimed at or not', () => {
    const named = FAR_STARS.filter((p) => !p.station && p.sector === 'main');
    expect(named.length).toBeGreaterThan(10);
    for (const p of named) {
      const way = [0.6, 0.3, 0.74];
      const from = (d) => p.at.map((v, j) => v - way[j] * d);
      const look = (d) => {
        const stars = createFarStars(new THREE.Group(), { places: [p], skyFar: 24000 });
        const [x, y, z] = from(d);
        const cam = camAt(x, y, z);
        cam.lookAt(...p.at);
        cam.updateMatrixWorld(true);
        stars.update(cam, 1 / 60, { sector: 'main' });
        const g = stars.points.geometry.attributes;
        const out = { size: g.aSize.getX(0), light: Math.max(g.aColor.getX(0), g.aColor.getY(0), g.aColor.getZ(0)), k: g.aK.getX(0) };
        stars.dispose();
        return out;
      };
      const near = look(realAt(p) * 3);
      const far = look(realAt(p) * 12);
      if (far.size > near.size + 1e-9) expect.fail(`${p.id}: bigger from further off (${near.size} → ${far.size})`);
      if (far.k > 0 && near.k > 0 && far.light > near.light + 1e-9) expect.fail(`${p.id}: brighter from further off`);
    }
  });
});
