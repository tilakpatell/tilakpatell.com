import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { SCANS, SCAN_PX, cardBytes, costOf, isScanned, pxPerMetre, repeatOf, scanRepeats, scanUrl, scanUrls, wantScans } from './scanned';
import { SURFACES, createMaps } from './maps';
import { createLibrary } from './library';

const paint = () => ({ colour: { width: 8, height: 8 }, normal: { width: 8, height: 8 }, orm: { width: 8, height: 8 } });
const image = (name) => ({
  name,
  closed: false,
  close() {
    this.closed = true;
  },
});

describe('the scanned surfaces', () => {
  it('each stands in for a painted surface, keeps its layout and lays its scan a whole number of times at its size', () => {
    for (const [name, s] of Object.entries(SCANS)) {
      expect(SURFACES[s.from], name).toBeTruthy();
      // (his layout a whole number of times across the bake's tile)
      expect(Number.isInteger(Math.round((s.tile / s.his) * 1e6) / 1e6), name).toBe(true);
      const n = scanRepeats(s);
      expect(n, name).toBeGreaterThanOrEqual(1);
      // (laid at its size, or within a quarter of it, and the page says so)
      expect(Math.abs(s.tile / n / s.source.metres - 1), name).toBeLessThanOrEqual(0.25);
      expect(s.source.licence).toBe('CC0');
      expect(s.source.native).toBeGreaterThanOrEqual(4096);
      // (a size the source does not state is taken from a thing of known size in it, named)
      if (!s.source.stated) expect(s.source.known, name).toMatch(/\w{8,}/);
    }
  });

  it('a name is scanned only when it is a row', () => {
    expect(isScanned('sDeck')).toBe(true);
    expect(isScanned('deck')).toBe(false);
  });

  it('every level takes the same set, WebP at the house’s model-map sizes, the bake’s own on High and Ultra', () => {
    expect(SCAN_PX).toEqual({ low: 512, mid: 1024, high: 4096, ultra: 4096 });
    expect(scanUrl('sDeck', 'color', 'low', 'https://b.example/')).toBe('https://b.example/station-kit/surfaces/v2/sDeck-color-512.webp');
    expect(scanUrl('sDeck', 'arm', 'ultra', '')).toBe('/station-kit/surfaces/v2/sDeck-arm-4096.webp');
    expect(scanUrls(['sDeck'], 'mid', '')).toEqual(['color', 'normal', 'arm'].map((r) => `/station-kit/surfaces/v2/sDeck-${r}-1024.webp`));
  });

  it('says its texels a metre at each level: a walked floor or wall 512 and up on Ultra', () => {
    expect(pxPerMetre('sDeck', 'ultra')).toBe(1024);
    expect(pxPerMetre('sDeck', 'low')).toBe(128);
    expect(pxPerMetre('sWall', 'ultra')).toBe(1024);
    for (const name of Object.keys(SCANS)) expect(pxPerMetre(name, 'ultra'), name).toBeGreaterThanOrEqual(512);
  });

  it('costs a set on the card its three maps decoded, four bytes a texel, with their mips', () => {
    expect(cardBytes(1024)).toBe(Math.round((1024 * 1024 * 16) / 3));
    const c = costOf(['sDeck'], 'low', { 'sDeck-color-512.webp': 100, 'sDeck-normal-512.webp': 200, 'sDeck-arm-512.webp': 300 });
    expect(c).toEqual({ wire: 600, card: 3 * cardBytes(512) });
  });

  it('wants the sets of the room the eye is in and of its neighbours, so none is first seen painted; frees them once well away; the hangar’s kept', () => {
    const rooms = [
      { min: [0, 0, 0], max: [100, 24, 70], scans: ['sDeck', 'sWall'], keep: true }, // (the hangar)
      { min: [100, 0, 20], max: [130, 6, 30], scans: ['sWalnut'] }, // (through its east door)
      { min: [131, 0, 20], max: [160, 6, 30], scans: ['sLater'] }, // (the room beyond that, a wall between)
    ];
    // (stood at the far end of the hangar, 90 m from its east door: the room beyond the door is wanted already)
    expect(wantScans(rooms, [10, 1.7, 35], [])).toEqual({ fetch: ['sDeck', 'sWall', 'sWalnut'], release: [] });
    // (in that room: its neighbour beyond is wanted, the hangar's kept)
    expect(wantScans(rooms, [115, 1.7, 25], ['sDeck', 'sWall', 'sWalnut'])).toEqual({ fetch: ['sLater'], release: [] });
    // (in the last room: the middle one is its neighbour, kept; back in the hangar's far end, the last is freed)
    expect(wantScans(rooms, [150, 1.7, 25], ['sDeck', 'sWall', 'sWalnut', 'sLater'])).toEqual({ fetch: [], release: [] });
    expect(wantScans(rooms, [10, 1.7, 35], ['sDeck', 'sWall', 'sWalnut', 'sLater'])).toEqual({ fetch: [], release: ['sLater'] });
    // (out in space: the hangar's kept, nothing else wanted)
    expect(wantScans(rooms, [500, 0, 0], ['sDeck', 'sWall', 'sWalnut'])).toEqual({ fetch: [], release: ['sWalnut'] });
  });

  it('a scanned surface is his painted one until its set comes; then the same textures carry the set, at its repeat', async () => {
    const asked = [];
    const decode = (url) => (asked.push(url), Promise.resolve(image(url)));
    const maps = createMaps({ paint, decode, scanLevel: 'low', scanBase: 'https://b.example' });
    const e = maps.of('sDeck');
    const painted = maps.of('deck');
    expect(e).not.toBe(painted);
    expect([e.scanned, e.tile, e.map.source, e.map.colorSpace, e.normalMap.colorSpace]).toEqual([true, 4, painted.map.source, THREE.SRGBColorSpace, THREE.NoColorSpace]);
    const L = createLibrary(maps);
    const floor = L.roomSet('sWall', 'sDeck', 0xffffff, { floorTile: 4 }).floor;
    expect([floor.map, floor.userData.tile, L.sDeck.map]).toEqual([e.map, 4, e.map]);
    expect(await maps.want(['sDeck', 'deck'])).toEqual(['sDeck']);
    expect(asked).toEqual(['color', 'normal', 'arm'].map((r) => `https://b.example/station-kit/surfaces/v2/sDeck-${r}-512.webp`));
    // (the same textures, so a material made before, and every room's copy of it, follows)
    expect(floor.map).toBe(e.map);
    expect([e.map.image.name, e.map.flipY, e.map.repeat.x, e.map.colorSpace, e.map.wrapS]).toEqual([asked[0], false, repeatOf(SCANS.sDeck), THREE.SRGBColorSpace, THREE.RepeatWrapping]);
    expect(painted.map.source).not.toBe(e.map.source); // (his own texture untouched)
    expect(maps.held()).toEqual(['sDeck']);
    const images = [e.map.image, e.normalMap.image, e.orm.image];
    maps.release(['sDeck']);
    expect([e.map.source, e.map.flipY, e.map.repeat.x, images.every((i) => i.closed), maps.held()]).toEqual([painted.map.source, true, 1, true, []]);
  });

  it('a set released before it comes is dropped as it comes; one that fails leaves his painted pictures', async () => {
    const lets = [];
    const maps = createMaps({ paint, decode: (url) => new Promise((r) => lets.push(() => r(image(url)))) });
    const going = maps.want(['sWall']);
    expect(maps.held()).toEqual(['sWall']);
    maps.release(['sWall']);
    for (const r of lets) r();
    expect(await going).toEqual([]);
    expect(maps.held()).toEqual([]);
    const failing = createMaps({ paint, decode: () => Promise.reject(new Error('404')) });
    expect(await failing.want(['sWall'])).toEqual([]);
    expect(failing.of('sWall').map.source).toBe(failing.of('wall').map.source);
  });

  it('with no decoder (scans off), a scanned name is his painted surface itself, worn as it always was', async () => {
    const maps = createMaps({ paint });
    expect(await maps.want(['sWalnut'])).toEqual([]);
    expect(maps.of('sWalnut')).toBe(maps.of('planks'));
    const L = createLibrary(maps);
    expect([L.sDeck.userData.wear, L.roomSet('sWall', 'sDeck').floor.userData.wear]).toEqual([undefined, undefined]);
  });
});
