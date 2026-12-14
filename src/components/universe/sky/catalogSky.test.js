import * as THREE from 'three';
import { readFileSync } from 'node:fs';
import { afterEach, expect, it, vi } from 'vitest';
import { canCatalog, createCatalogSky } from './catalogSky';
import { HEART, vantageAt } from './place';

const home = vantageAt([0, 0, 0]);
const read = (name) => {
  const bytes = readFileSync(new URL('../../../../public/astra/sky/' + name, import.meta.url));
  return bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength);
};
vi.mock('../../../lib/device', () => ({ device: () => ({}) }));
afterEach(() => vi.unstubAllGlobals());

it('registers Sirius and Andromeda to the survey, including the fitted major axis', () => {
  // Independent Galactic longitude/latitude in degrees. Map up is the south
  // Galactic pole in the NASA scan's orientation.
  const coords = (v) => [(360 + THREE.MathUtils.radToDeg(Math.atan2(v.z, v.x))) % 360,
    -THREE.MathUtils.radToDeg(Math.asin(v.y / v.length()))];
  const stars = new Float32Array(read('hyg-high.bin'));
  const sirius = new THREE.Vector3().fromArray(stars);
  const [lon, lat] = coords(sirius);
  expect(lon).toBeCloseTo(227.23, 1);
  expect(lat).toBeCloseTo(-8.89, 1);
  expect(sirius.length()).toBeCloseTo(2.64, 1);
  expect(stars[3] + 5 * Math.log10(sirius.length() / 10)).toBeCloseTo(-1.44, 1);
  const galaxies = new Float32Array(read('ngc-high.bin'));
  const m31 = new THREE.Vector3().fromArray(galaxies);
  const major = new THREE.Vector3().fromArray(galaxies, 3);
  const [l, b] = coords(m31);
  expect(l).toBeCloseTo(121.17, 1);
  expect(b).toBeCloseTo(-21.57, 1);
  expect(major.dot(m31)).toBeCloseTo(0, 7);
  expect(THREE.MathUtils.radToDeg(Math.atan(major.length())) * 120).toBeCloseTo(177.83, 2);
  expect(galaxies[6]).toBeCloseTo(69.66 / 177.83, 5);
  // OpenNGC position angle 35 degrees east of equatorial north at M31.
  const pole = new THREE.Vector3(-.483835, -.455984, .746982);
  const east = new THREE.Vector3().crossVectors(pole, m31).normalize();
  const north = new THREE.Vector3().crossVectors(m31, east).normalize();
  expect(THREE.MathUtils.radToDeg(Math.atan2(major.dot(east), major.dot(north)))).toBeCloseTo(35, 3);
  expect(galaxies[7]).toBe(1); // Sb, an unbarred spiral
  expect(new Float32Array(read('hyg-ultra.bin')).length).toBe(109400 * 7);
  expect(new Float32Array(read('ngc-ultra.bin')).length).toBe(10008 * 9);
});

it('loads each plate only at home, honours the travelled frame and disposes in-flight loads', async () => {
  const open = [];
  const fetch = vi.fn((_url, { signal }) => new Promise((resolve) => open.push({ resolve, signal })));
  vi.stubGlobal('fetch', fetch);
  const sky = createCatalogSky('low');
  sky.update(vantageAt(HEART), 1);
  expect(fetch).not.toHaveBeenCalled();
  expect(sky.update(home, 1)).toBe(0);
  expect(sky.update(home, 1)).toBe(0);
  expect(fetch).toHaveBeenCalledTimes(2);
  open[0].resolve({ ok: true, arrayBuffer: async () => read('hyg-high.bin') });
  await vi.waitFor(() => expect(sky.group.children).toHaveLength(1));
  const stars = sky.group.children[0];
  sky.update(vantageAt([32000, 0, 0]), .5);
  expect(stars.material.uniforms.uEye.value.length()).toBeGreaterThan(0);
  expect(stars.material.uniforms.uRatio.value).toBe(.5);
  sky.update(vantageAt(HEART), 1);
  expect(sky.group.visible).toBe(false);
  const disposed = vi.spyOn(stars.geometry, 'dispose');
  sky.dispose();
  expect(disposed).toHaveBeenCalledOnce();
  expect(open[1].signal.aborted).toBe(true);
  open[1].resolve({ ok: true, arrayBuffer: async () => read('ngc-high.bin') });
  await new Promise((resolve) => setTimeout(resolve));
  expect(sky.group.children).toHaveLength(0);
});

it('keeps the simulated foreground when HYG fails even if NGC arrives', async () => {
  vi.stubGlobal('fetch', async (url) => url.includes('hyg')
    ? { ok: false }
    : { ok: true, arrayBuffer: async () => read('ngc-high.bin') });
  const sky = createCatalogSky('low');
  expect(sky.update(home, 1)).toBe(0);
  await vi.waitFor(() => expect(sky.group.children).toHaveLength(1));
  expect(sky.update(home, 1)).toBe(0);
  sky.dispose();
});

it('draws Astra’s whole catalogue from Mid up, and keeps a cut on Low and where memory is short', async () => {
  const asked = (level, signals) => {
    const urls = [];
    vi.stubGlobal('fetch', vi.fn((url) => (urls.push(url), new Promise(() => {}))));
    const sky = createCatalogSky(level, signals);
    sky.update(home, 1);
    sky.dispose();
    return urls;
  };
  const all = ['/astra/sky/hyg-ultra.bin', '/astra/sky/ngc-ultra.bin'];
  expect(asked('ultra')).toEqual(all);
  expect(asked('high')).toEqual(all);
  expect(asked('mid')).toEqual(['/astra/sky/hyg-ultra.bin', '/astra/sky/ngc-high.bin']);
  expect(asked('mid', { memory: 8 })).toEqual(['/astra/sky/hyg-ultra.bin', '/astra/sky/ngc-high.bin']);
  expect(asked('mid', { memory: 2 })).toEqual(['/astra/sky/hyg-high.bin', '/astra/sky/ngc-high.bin']);
  expect(asked('low')).toEqual(['/astra/sky/hyg-high.bin', '/astra/sky/ngc-high.bin']);
  for (const level of ['low', 'mid', 'high', 'ultra']) {
    expect(canCatalog(false, level, {})).toBe(true);
    expect(canCatalog(true, level, {})).toBe(false);
    for (const dev of [{ phone: true }, { saveData: true }]) expect(canCatalog(false, level, dev)).toBe(false);
  }
  expect(canCatalog(false, null, {})).toBe(false);
});

it('takes the whole of HYG as one draw, and refuses a plate of the wrong length', async () => {
  vi.stubGlobal('fetch', async (url) => ({ ok: true, arrayBuffer: async () => read(url.includes('hyg') ? 'hyg-ultra.bin' : 'ngc-high.bin') }));
  const sky = createCatalogSky('high'); // (asks for ngc-ultra and is handed the cut: refused)
  sky.update(home, 1);
  await vi.waitFor(() => expect(sky.group.children).toHaveLength(1));
  const stars = sky.group.children[0];
  expect(stars.isPoints).toBe(true);
  expect(stars.geometry.getAttribute('position').count).toBe(109400);
  // (Astra’s, exactly: its amplitude at its gain of .66 by the survey’s, drawn to .021, a sprite of a pixel at
  // least, and its decode over the two Gaussians)
  const { vertexShader: v, fragmentShader: f } = stars.material;
  expect(v).toContain('float amp = min(2.1, flux) * 0.66 * uGain;');
  expect(v).toContain('amp >= 0.021 ?');
  expect(v).toContain('gl_PointSize = max(1.0, natural);');
  expect(v).not.toContain('max(5.0');
  expect(f).toContain('astraSkyLight(vLight * starProfile(');
  expect(f).toContain('.48 * pow(max(image, vec3(0.)), vec3(2.2)) + .009 * image');
  sky.dispose();
});
