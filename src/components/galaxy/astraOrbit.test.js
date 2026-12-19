import { readFileSync } from 'node:fs';
import { it, expect, vi } from 'vitest';
import * as T from 'three';
import { buildBody } from './bodies';
import { planetLook } from '../../lib/space/planetLook';
import { ASTRA_MAPS, RELIEF_PX, orbitGrade } from './astraOrbit';

const renderAt = (b, height) => {
  const m = b.group.children[0];
  const c = new T.PerspectiveCamera(60, 1, 0.1, 900);
  c.position.set(0, 0, 120);
  m.onBeforeRender({ getDrawingBufferSize: (v) => v.set(height, height) }, null, c);
};
const row = { id: 'e:3,4:0:3', type: 'forest', radius: 40, seed: '9966647', moons: 2 };

it('resolves survey detail only when the body covers a substantial part of the frame', () => {
  expect(orbitGrade(0)).toBe(0);
  expect(orbitGrade(480)).toBeGreaterThan(.4);
  expect(orbitGrade(1080)).toBe(1);
});

it('wears the orbit shading on every level, each reading the weather and the erosion tile at its own size', async () => {
  expect(orbitGrade(RELIEF_PX)).toBe(0);
  expect(orbitGrade(RELIEF_PX + 40)).toBeGreaterThan(0);
  const high = buildBody(planetLook(row), { tier: 'high', load: async () => new T.Texture() });
  const shader = high.group.children[0].material.fragmentShader;
  high.dispose();
  for (const tier of ['low', 'mid', 'high', 'ultra']) {
    const load = vi.fn(async () => new T.Texture());
    const b = buildBody(planetLook(row), { tier, load });
    const mat = b.group.children[0].material;
    // (one program for every level: a weaker chip's picture is made by the same code)
    expect(mat.fragmentShader, tier).toBe(shader);
    renderAt(b, 60); // (a far disc asks for nothing)
    expect(load, tier).not.toHaveBeenCalled();
    renderAt(b, 1800);
    const asked = load.mock.calls.map(([url]) => url);
    expect(asked, tier).toEqual([`/astra/${ASTRA_MAPS[tier].weather}.webp`, `/astra/${ASTRA_MAPS[tier].relief}.webp`]);
    await vi.waitFor(() => expect(mat.uniforms.uRockField.value, tier).toBeTruthy());
    expect(mat.uniforms.uWeatherVolume.value.wrapT, tier).toBe(T.ClampToEdgeWrapping);
    b.update(1, null, .05);
    // (the cloud column's samples are the level's: astraShell.js reads uAstraDetail.w)
    expect(mat.uniforms.uAstraDetail.value.w, tier).toBe(tier === 'high' || tier === 'ultra' ? 1 : 0);
    b.dispose();
  }
  expect(ASTRA_MAPS.low).toEqual({ weather: 'weather-sm', relief: 'relief-xs' });
  expect(ASTRA_MAPS.mid).toEqual({ weather: 'weather-sm', relief: 'relief-sm' });
});

it('installs the same orbital field for seeded pocket planets and keeps painted surfaces untouched', async () => {
  const base = buildBody('hoth', { tier: 'ultra' });
  expect(base.group.children[0].material.fragmentShader).not.toContain('astraSun');
  base.dispose();
  const textures = [], load = vi.fn(async () => {
    const t = new T.Texture();
    vi.spyOn(t, 'dispose');
    textures.push(t);
    return t;
  });
  for (const type of ['forest', 'lava', 'desert', 'ocean', 'ice', 'rock', 'ringed', 'gas']) {
    const look = planetLook({ ...row, type });
    const b = buildBody(look, { tier: 'ultra', load });
    const mat = b.group.children[0].material;
    expect(mat.fragmentShader).toContain('astraSun');
    expect(mat.uniforms.uAstraWorld.value.x).toBe(look.astra.seed);
    renderAt(b, 1900);
    await Promise.resolve();
    b.update(1, null, .05);
    b.dispose();
  }
  expect(load.mock.calls.some(([url]) => url.endsWith('/weather.webp'))).toBe(true);
});

it('shares a wrapped relief map until the last visible planet releases it', async () => {
  const t = new T.Texture();
  const dispose = vi.spyOn(t, 'dispose');
  const load = vi.fn(async () => t);
  const look = planetLook({ ...row, type: 'rock' });
  const a = buildBody(look, { tier: 'high', load });
  const b = buildBody(look, { tier: 'high', load });
  renderAt(a, 1800);
  renderAt(b, 1900);
  await vi.waitFor(() => expect(b.group.children[0].material.uniforms.uRockField.value).toBe(t));
  expect(t.wrapS).toBe(T.RepeatWrapping);
  expect(t.wrapT).toBe(T.RepeatWrapping);
  expect(load.mock.calls.filter(([url]) => url.endsWith('relief.webp'))).toHaveLength(1);
  a.dispose();
  await Promise.resolve();
  expect(dispose).not.toHaveBeenCalled();
  b.dispose();
  await Promise.resolve();
  expect(dispose).toHaveBeenCalledOnce();
});

it('shares Astra turbulence without a download and moves the four giant storms on the scene clock', () => {
  const look = planetLook({ ...row, type: 'gas' });
  const load = vi.fn(async () => new T.Texture());
  const a = buildBody(look, { tier: 'ultra', load });
  const b = buildBody(look, { tier: 'high', load });
  const uniforms = a.group.children[0].material.uniforms;
  renderAt(a, 1900);
  renderAt(b, 1900);
  a.update(1, null, .05);
  const before = [...uniforms.uGiantCells.value];
  const deck = uniforms.uGiantNoise.value;
  const dispose = vi.spyOn(deck, 'dispose');
  expect(deck).toBe(b.group.children[0].material.uniforms.uGiantNoise.value);
  expect(deck.image.width).toBe(512);
  expect(before.filter((_, i) => i % 4 === 3)).toHaveLength(4);
  expect(before.filter((_, i) => i % 4 === 3).every(r => r > .02 && r < .16)).toBe(true);
  a.update(1400, null, .05);
  expect([...uniforms.uGiantCells.value]).not.toEqual(before);
  a.dispose();
  expect(dispose).not.toHaveBeenCalled();
  b.dispose();
  expect(dispose).toHaveBeenCalledOnce();
  expect(load).not.toHaveBeenCalled();
});

it('never replaces a completed close pass with a later 1K or first map', async () => {
  const map = w => ({ width: w, height: 2, rgba: new Uint8Array(w * 8) });
  let sendFine;
  const orbit = { map: Promise.resolve(map(512)), fine: () => new Promise(resolve => { sendFine = resolve; }), ultra: vi.fn(async () => map(4096)) };
  const b = buildBody(planetLook(row), { tier: 'ultra', orbit, load: async () => new T.Texture() });
  renderAt(b, 600);
  expect(orbit.ultra).not.toHaveBeenCalled();
  renderAt(b, 1800);
  renderAt(b, 1800);
  await Promise.resolve();
  sendFine(map(1024));
  await Promise.resolve();
  expect(orbit.ultra).toHaveBeenCalledOnce();
  expect(b.group.children[0].material.uniforms.uSkinColor.value.image.width).toBe(4096);
  b.dispose();
});

it('uses both stellar discs and clears the absent companion when the system changes', () => {
  const b = buildBody(planetLook(row), { tier: 'high', orbit: { map: null } });
  const { uniforms, fragmentShader } = b.surface.material;
  const sun = { dir: new T.Vector3(1, 0, 0), color: new T.Color(1, .6, .3) };
  b.setSuns([{ ...sun, disc: .16 }, { ...sun, disc: .023 }]);
  expect(uniforms.uAstraDisc.value.toArray()).toEqual([.16, .023]);
  b.setSuns([sun]);
  expect(uniforms.uAstraDisc.value.toArray()).toEqual([0, 0]);
  expect(fragmentShader).toContain('uAstraDisc[i]');
  expect(fragmentShader).toContain('astraDiffuse(');
  expect(fragmentShader).toContain('gGloss, gRough');
  expect(fragmentShader).not.toContain('gGloss * skinGgx');
  b.dispose();
});

it('gives generated and painted worlds no 0.018/0.012 night fill, and zeroes NIGHT_LIGHT on generated worlds', () => {
  const made = buildBody(planetLook(row), { tier: 'high' });
  const painted = buildBody('hoth', { tier: 'high' });
  const frag = made.surface.material.fragmentShader;
  expect(frag).toContain('vec3 nightSky = 0. * NIGHT_LIGHT *');
  expect(frag).toContain('col += s.alb * nightSky;');
  expect(frag).not.toMatch(/0\.018 \+ nightSky|0\.012 \+ nightSky|0\.0024|\.155 \* NIGHT_LIGHT/);
  expect(painted.surface.material.fragmentShader).toContain('col += s.alb * nightSky;');
  expect(painted.surface.material.fragmentShader).not.toMatch(/0\.018 \+ nightSky|0\.012 \+ nightSky/);
  made.dispose();
  painted.dispose();
});

it('lights a generated world the same way on every level and leaves painted surfaces alone', () => {
  for (const tier of ['low', 'mid', 'high', 'ultra']) {
    for (const look of ['hoth', planetLook(row)]) {
      const b = buildBody(look, { tier });
      const enhanced = typeof look !== 'string';
      expect(Boolean(b.surface.material.uniforms.uAstraDisc)).toBe(enhanced);
      expect(b.surface.material.fragmentShader.includes('astraDiffuse(')).toBe(enhanced);
      b.dispose();
    }
  }
});

it('lights an Astra world from orbit through the same haze as Astra measures it: 0.03 + 0.6 × the haze (src/astra/aerosol.js)', () => {
  const text = readFileSync(new URL('./astraShell.js', import.meta.url), 'utf8');
  expect(text).toContain('float mie=(.03+.6*uAstraAir.y)*sqrt(max(0.,uAstraRay.g)/.122);');
  expect(text).not.toMatch(/\(\.01\+\.04\*uAstraAir\.y\)/);
});
