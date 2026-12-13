import { readFileSync, readdirSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { PHONE, createPhonePicker } from './phone';
import { HOME_RADIUS } from './layout';
import { SOLIDS, ceilingAt } from './ship';
import { DEEP, PLACES, WONDERS } from './deep';
import { UNIVERSES } from './universes';
import { DESTINATIONS } from './nav';

const at = (path) => new URL(`../../../${path}`, import.meta.url);
// every .js and .jsx under src, by path
const sources = (dir = 'src') =>
  readdirSync(at(dir), { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? sources(`${dir}/${e.name}`) : /\.jsx?$/.test(e.name) && !e.name.includes('.test.') ? [[`${dir}/${e.name}`, readFileSync(at(`${dir}/${e.name}`), 'utf8')]] : []));

describe('the phone just outside the home system', () => {
  const [x, y, z] = PHONE.at;
  const half = PHONE.scale * 1.15; // half its height

  it('floats clear of the home system, every solid and the ceiling, where the ship can reach it', () => {
    const distance = Math.hypot(x, z);
    expect(distance).toBeGreaterThan(HOME_RADIUS + half);
    expect(distance + half).toBeLessThan(DEEP.open);
    expect(y + half + 2).toBeLessThan(ceilingAt(x, z));
    for (const s of SOLIDS) expect(Math.hypot(x - s.at[0], y - s.at[1], z - s.at[2]), s.id).toBeGreaterThan(s.reach + half + PHONE.reach);
  });

  it('is off every way out to the worlds and the wonders, so no trip goes through it', () => {
    // (the straight line from the home system's middle out to each, past its edge)
    for (const p of PLACES.filter((q) => q.kind !== 'station')) {
      const len = Math.hypot(p.at[0], p.at[2]);
      const [ux, uz] = [p.at[0] / len, p.at[2] / len];
      const along = Math.max(0, Math.min(len, x * ux + z * uz));
      const off = Math.hypot(x - ux * along, z - uz * along);
      expect(off, p.id).toBeGreaterThan(PHONE.touch + half);
    }
  });

  it('is on no list: not a universe, a wonder or anywhere to fly to', () => {
    const ids = [...UNIVERSES.map((u) => u.id), ...WONDERS.map((w) => w.id), ...DESTINATIONS.map((d) => d.id)];
    expect(ids).not.toContain('phone');
    expect(UNIVERSES.some((u) => u.to === '/dickansh')).toBe(false);
  });

  it('keeps where it leads to out of everything but its own few files', () => {
    const allowed = /^src\/(components\/dickansh\/|pages\/Dickansh\.jsx$|App\.jsx$|components\/universe\/online\/whereKey\.js$|components\/universe\/phone\.js$|pages\/Universe\.jsx$)/;
    const telling = sources().filter(([path, code]) => /dickansh/i.test(code) && !allowed.test(path)).map(([path]) => path);
    expect(telling).toEqual([]);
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
