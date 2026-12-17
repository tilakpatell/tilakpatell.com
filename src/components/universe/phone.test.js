import { readFileSync, readdirSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { PHONE, createPhonePicker } from './phone';
import * as vaultFile from './vault';
import { HOME_RADIUS, sectorOf } from './layout';
import { SHIP, SOLIDS, ceilingAt, parkAt } from './ship';
import { DEEP, PLACES, wonderById } from './deep';
import { MAW } from './maw';
import { UNIVERSES } from './universes';
import { DESTINATIONS } from './nav';
import { regionAt } from './regions';
import { HOME_KEEP, KEEP_OUTS, keepGap } from '../expanse/shared/gen';

const { BAND } = vaultFile;

const at = (path) => new URL(`../../../${path}`, import.meta.url);
// every .js and .jsx under src, by path
const sources = (dir = 'src') =>
  readdirSync(at(dir), { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? sources(`${dir}/${e.name}`) : /\.jsx?$/.test(e.name) && !e.name.includes('.test.') ? [[`${dir}/${e.name}`, readFileSync(at(`${dir}/${e.name}`), 'utf8')]] : []));

describe('the phone in the Vault, a short flight out of the home system', () => {
  const [x, y, z] = PHONE.at;
  const out = Math.hypot(x, z);
  const vault = wonderById(PHONE.id);
  const reach = PLACES.find((p) => p.id === PHONE.id).reach;
  const keep = 3 * reach; // (what the generator keeps clear round it: expanse/gen/keepOuts.js's PLACE_KEEP)

  it('is not near home: 2,924 past the home system’s edge, the gap it was laid with, where the drive is open and the ceiling lifted', () => {
    // (it floated 990 out, a third of a reach past the belt, till 2026-12-13: beside the stations, the first loose
    // thing a new pilot met. Laid five of the home system's radius out; when the ring grew with the stations,
    // 2026-12-17, it kept its gap past the edge)
    expect(out).toBeGreaterThan(3 * 990);
    expect(out - HOME_RADIUS).toBeCloseTo(2924, 0);
    expect(out - PHONE.reach).toBeGreaterThan(DEEP.open + DEEP.ramp);
    expect(ceilingAt(x, z)).toBeCloseTo(DEEP.ceiling, 6);
    expect(Math.abs(y) + PHONE.reach).toBeLessThan(DEEP.ceiling);
  });

  it('is not far from home either: a quarter of a minute on the drive from the home system’s edge, and seen from all of it', () => {
    // (it was laid 34,500 out the same day, two minutes on the drive, and nobody found it)
    expect((out - HOME_RADIUS) / SHIP.pulse).toBeLessThan(15);
    expect(out).toBeLessThan(6 * HOME_RADIUS);
    // (its skin is drawn from the far side of the home system, and as far again: twice as far again till the
    // system grew, 2026-12-17, which would be past half the map's far plane)
    expect(PHONE.far).toBeGreaterThan((out + HOME_RADIUS) * 2);
    expect(PHONE.far).toBeLessThan(45000 / 2);
    // (and from the home sun the skin itself is more than a few pixels of a 720 px view, 34 degrees tall: it is
    // what the place is found by, now that no beacon stands over it)
    expect(((2 * PHONE.skin) / out) * (720 / ((34 * Math.PI) / 180))).toBeGreaterThan(4);
  });

  it('stands under no beacon: nothing of it reaches past its own hoops (the owner, 2026-12-14)', () => {
    expect(vaultFile.BEACON).toBeUndefined();
    const vault = vaultFile.createVault({ r: PHONE.skin });
    vault.update(0, true);
    // (every drawn part's own shape ends within the band's reach of the skin, lamps and all)
    const reach = PHONE.skin + BAND.off + BAND.tube + BAND.lamp;
    let parts = 0;
    vault.group.traverse((o) => {
      if (!o.isMesh) return;
      parts++;
      o.geometry.computeBoundingSphere();
      expect(o.geometry.boundingSphere.radius, o.name || o.type).toBeLessThanOrEqual(reach + 1e-6);
    });
    expect(parts).toBeGreaterThan(2);
    vault.dispose();
  });

  it('is in the Core’s own space, and unmakes nothing: all of its keep-out is inside the one the generator keeps round home', () => {
    expect(sectorOf(x, y, z)).toBe('main');
    const own = KEEP_OUTS.filter((k) => k.id === PHONE.id);
    expect(own).toEqual([{ id: PHONE.id, at: [x, y, z], r: keep }]);
    // (nothing is generated within HOME_KEEP of home, so a keep-out inside it clears nothing more;
    // expanse/shared/links.test.js's digests stand as main made them)
    expect(Math.hypot(x, y, z) + keep).toBeLessThan(HOME_KEEP);
    // (and clear of every other hand-made place's, where it stands or the band it sweeps going round its star)
    for (const k of KEEP_OUTS.filter((o) => o.id !== PHONE.id && o.id !== 'home')) expect(keepGap(k, PHONE.at), k.id).toBeGreaterThan(keep + 2000);
  });

  it('is off every way out to the worlds and the wonders, so no trip goes through it', () => {
    // (the straight line from the home system's middle out to each, past its edge: a thousand and more clear of
    // it, with its reach to spare; the nearest way, Glacia's, is twenty degrees off)
    // (Earth is the middle itself: there is no way out to it)
    for (const p of PLACES.filter((q) => q.kind !== 'station' && q.id !== PHONE.id && q.id !== 'travel')) {
      const len = Math.hypot(p.at[0], p.at[2]);
      const [ux, uz] = [p.at[0] / len, p.at[2] / len];
      const along = Math.max(0, Math.min(len, x * ux + z * uz));
      const off = Math.hypot(x - ux * along, z - uz * along);
      expect(off, p.id).toBeGreaterThan(reach + 800);
    }
  });

  it('stands well clear of every other solid, and of the Maw’s pull wherever it roams', () => {
    for (const s of SOLIDS.filter((o) => o.id !== PHONE.id)) expect(Math.hypot(x - s.at[0], y - s.at[1], z - s.at[2]), s.id).toBeGreaterThan(s.reach + PHONE.reach + 2000);
    expect(Math.hypot(x - MAW.at[0], y - MAW.at[1], z - MAW.at[2])).toBeGreaterThan(MAW.reach + 25000);
  });

  it('is a wonder, solid as a world is, and a place to go; in no region, and with no page of its own', () => {
    expect(vault).toMatchObject({ kind: 'vault', name: 'The Vault' });
    expect(PHONE.at).toBe(vault.at);
    expect(SOLIDS.find((s) => s.id === PHONE.id)).toMatchObject({ r: PHONE.skin, deep: true });
    expect(DESTINATIONS.find((d) => d.id === PHONE.id)).toMatchObject({ kind: 'wonder', type: 'Sealed pocket', to: null, sector: 'main' });
    expect(regionAt(x, y, z)).toBeNull();
    expect(UNIVERSES.map((u) => u.id)).not.toContain(PHONE.id);
    expect(UNIVERSES.some((u) => u.to === '/dickansh')).toBe(false);
  });

  it('hangs the handset inside the skin, with room to turn and to bob', () => {
    // (the handset in its case, as galaxyPhone.js builds it: 1.08 wide and 2.21 tall for a scale of 1, and its glow
    // out to 1.7 of that; it bobs 1.6 either way)
    const corner = PHONE.scale * Math.hypot(1.08 / 2, 2.21 / 2) + 1.6;
    expect(corner).toBeLessThan(PHONE.skin * 0.6);
    expect(PHONE.scale * 1.7 + 1.6).toBeLessThan(PHONE.skin);
  });

  it('asks a ship parked at the Vault for its key, from whichever side it came', () => {
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      const park = parkAt(PHONE.id, [x + Math.cos(a) * 9000, z + Math.sin(a) * 9000]);
      const d = Math.hypot(park.x - x, park.y - y, park.z - z);
      expect(d, `from ${i}`).toBeLessThan(PHONE.reach);
      // (and parked is not flown into it: the key is asked for, the lock does not open by itself)
      expect(d, `from ${i}`).toBeGreaterThan(PHONE.touch);
    }
  });

  it('asks before a ship meets the skin, and again once it has backed off', () => {
    expect(PHONE.touch).toBeGreaterThan(PHONE.skin + SHIP.radius + 10);
    // (scene.js un-asks at 0.6 of the reach)
    expect(PHONE.reach * 0.6).toBeGreaterThan(PHONE.touch);
    // (and what is drawn of it, the hoops and their lamps, is inside where it asks)
    expect(PHONE.skin + BAND.off + BAND.tube + BAND.lamp).toBeLessThan(PHONE.touch);
  });

  it('draws its hoops and the handset only from where they can be made out, and all of it from the park', () => {
    // (a band is 2 × BAND.tube thick: under a pixel of that 720 px view past `show`)
    expect(((2 * BAND.tube) / PHONE.show) * (720 / ((34 * Math.PI) / 180))).toBeLessThan(2.5);
    expect(PHONE.show).toBeGreaterThan(PHONE.reach * 3);
    expect(PHONE.show).toBeLessThan(PHONE.far);
  });

  it('keeps where it leads to out of everything but its own few files', () => {
    const allowed = /^src\/(components\/dickansh\/|pages\/Dickansh\.jsx$|App\.jsx$|components\/universe\/online\/whereKey\.js$|components\/universe\/phone\.js$|pages\/Universe\.jsx$)/;
    const telling = sources().filter(([path, code]) => /dickansh/i.test(code) && !allowed.test(path)).map(([path]) => path);
    expect(telling).toEqual([]);
  });

  it('says only that it is sealed: the Vault’s words on the map name no one and nowhere', () => {
    const d = DESTINATIONS.find((q) => q.id === PHONE.id);
    expect(d.about).toMatch(/sealed/i);
    expect(d.about).toMatch(/password/i);
  });
});

describe('picking the phone', () => {
  const size = { w: 1280, h: 720 };
  const camera = new THREE.PerspectiveCamera(34, size.w / size.h, 0.1, 10000);
  const group = new THREE.Group();
  const body = new THREE.Mesh(new THREE.BoxGeometry(1, 2, 0.2));
  group.add(body);
  group.scale.setScalar(PHONE.scale);
  const pick = createPhonePicker(group, [body]);

  it('ignores an offscreen phone whose top crosses behind the eye', () => {
    camera.rotation.x = -0.46;
    camera.updateMatrixWorld();
    group.position.copy(new THREE.Vector3(-400, 0, -22.5).applyMatrix4(camera.matrixWorld));
    expect(pick(267, 246, size, camera)).toBe(false);
    expect(pick(640, 360, size, camera)).toBe(false);
  });

  it('picks the handset when close and keeps a small target at a distance', () => {
    camera.rotation.x = 0;
    camera.updateMatrixWorld();
    group.position.set(0, 0, -200);
    expect(pick(740, 500, size, camera)).toBe(true);
    expect(pick(820, 500, size, camera)).toBe(false);
    group.position.z = -5000;
    expect(pick(660, 360, size, camera)).toBe(true);
    expect(pick(670, 360, size, camera)).toBe(false);
    group.position.z = 200;
    expect(pick(640, 360, size, camera)).toBe(false);
  });
});
