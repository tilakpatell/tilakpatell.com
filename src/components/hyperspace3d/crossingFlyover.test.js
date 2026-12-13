import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { FLYOVER, HEART, crossingFlyover, dip, dipTo, flyoverAt, markAt, wayTo } from './crossingFlyover';
import { SYSTEM_MARKS } from '../galaxy/shared/gateway';
import { T } from './timeline';
import { expectEmerge, takeEmerge } from '../../lib/emerge';

const fly = FLYOVER.fly / 1000;
const ways = ['tatooine', 'hoth', 'coruscant', 'kamino', 'yavin'].map((id) => [id, markAt(id), wayTo(markAt(id))]);

describe('the flyover’s way', () => {
  it.each(ways)('to %s starts high over the disc and is at the system as the white peaks', (_, mark, way) => {
    expect(flyoverAt(0, way).at[1]).toBeGreaterThan(250);
    const end = flyoverAt(fly, way).at;
    expect(Math.hypot(end[0] - mark[0], end[2] - mark[2])).toBeLessThan(1e-6);
  });

  it.each(ways)('to %s never goes under the disc, nor through its empty heart once down on it', (_, mark, way) => {
    for (let s = 0; s <= fly; s += 0.02) {
      const { at } = flyoverAt(s, way);
      expect(at[1]).toBeGreaterThan(0.5);
      if (at[1] < 40) expect(Math.hypot(at[0], at[2])).toBeGreaterThan(HEART * 0.85);
    }
  });

  it.each(ways)('to %s skims slowly, then blasts off at the system', (_, mark, way) => {
    const skim = flyoverAt(2.4, way).speed;
    const blast = flyoverAt(fly - 0.1, way).speed;
    expect(blast).toBeGreaterThan(1.8 * skim);
    expect(flyoverAt(0.3, way).speed).toBeGreaterThan(skim); // (the dive is fast too)
  });

  it('banks one way while it sweeps round the arms, and not too far', () => {
    const [, , way] = ways[0];
    const banks = [];
    for (let s = 1.9; s <= 3.6; s += 0.1) banks.push(flyoverAt(s, way).bank);
    expect(banks.every((b) => Math.sign(b) === Math.sign(banks[0]))).toBe(true);
    expect(Math.max(...banks.map(Math.abs))).toBeGreaterThan(0.1);
    for (let s = 0; s <= fly; s += 0.05) expect(Math.abs(flyoverAt(s, way).bank)).toBeLessThanOrEqual(0.62);
  });

  it.each(Object.keys(SYSTEM_MARKS))('to %s turns one way only, all the way, its bank never flipping', (id) => {
    const way = wayTo(markAt(id));
    const banks = [];
    for (let s = 0; s <= fly; s += 0.05) banks.push(flyoverAt(s, way).bank);
    const sign = Math.sign(banks.reduce((a, b) => a + b, 0));
    expect(banks.every((b) => b * sign > -1e-3)).toBe(true);
  });

  it.each(Object.keys(SYSTEM_MARKS))('to %s keeps out past the heart’s clear middle, bent in or not', (id) => {
    const way = wayTo(markAt(id));
    for (let s = 0; s <= fly; s += 0.02) {
      const { at } = flyoverAt(s, way);
      expect(Math.hypot(at[0], at[2])).toBeGreaterThan(HEART);
    }
  });

  it('bends in over the arms half way round, nothing at either end, and only as far as is safe', () => {
    expect(dip(0)).toBe(0);
    expect(dip(1)).toBe(0);
    expect(dip(0.5)).toBe(1);
    for (let x = -0.5; x <= 1.5; x += 0.01) {
      expect(dip(x)).toBeGreaterThanOrEqual(0);
      expect(dip(x)).toBeLessThanOrEqual(1);
    }
    // (out on the Outer Rim it comes in over the arms; by a system near the heart, hardly at all)
    const tatooine = Math.hypot(markAt('tatooine')[0], markAt('tatooine')[2]);
    expect(dipTo(tatooine)).toBeGreaterThan(0.2);
    expect(dipTo(HEART + 7)).toBeLessThan(0.05);
    for (let out = HEART + 5; out < 260; out += 5) expect(out * (1 - dipTo(out))).toBeGreaterThanOrEqual(HEART + 5 - 1e-9);
  });

  it('heads along its way, with no jolt at a key', () => {
    const [, , way] = ways[0];
    for (let s = 0.05; s < fly; s += 0.05) {
      const a = flyoverAt(s, way).ahead;
      const b = flyoverAt(s + 0.01, way).ahead;
      expect(a[0] * b[0] + a[1] * b[1] + a[2] * b[2]).toBeGreaterThan(0.995);
    }
  });
});

describe('crossingFlyover', () => {
  it('is drawn under the tunnel from its way out till the white has it, then lets the page be told', () => {
    const f = crossingFlyover({ to: 'tatooine' });
    expect(f.below(T.tunnel - 200)).toBeNull();
    expect(f.below(T.tunnel)).not.toBeNull();
    expect(f.emerged(T.tunnel + FLYOVER.fly - 1)).toBe(false);
    expect(f.emerged(T.tunnel + FLYOVER.fly)).toBe(true);
    expect(f.below(T.tunnel + FLYOVER.fly)).toBeNull();
    expect(f.whiteAt(T.tunnel + 500)).toBe(0);
    expect(f.whiteAt(T.tunnel + FLYOVER.fly)).toBeCloseTo(1, 6);
    expect(f.whiteAt(f.end)).toBeCloseTo(0, 6);
    f.dispose();
  });

  it('chases the ship: the camera behind it and above, looking down its way', () => {
    const f = crossingFlyover({ to: 'tatooine' });
    const t = T.tunnel + 2400;
    f.update(t);
    const { at, ahead } = flyoverAt(2.4, wayTo(markAt('tatooine')));
    const cam = f.camera.position.toArray();
    const back = cam.map((v, i) => v - at[i]);
    expect(back[0] * ahead[0] + back[1] * ahead[1] + back[2] * ahead[2]).toBeLessThan(0); // (behind it)
    expect(Math.hypot(...back)).toBeLessThan(2);
    f.dispose();
  });

  it('looks at the galaxy’s heart from high over it in the dive, the whole galaxy before it', () => {
    const f = crossingFlyover({ to: 'tatooine' });
    f.camera.aspect = 16 / 9;
    f.camera.updateProjectionMatrix();
    for (const s of [0, 0.25, 0.5]) {
      f.update(T.tunnel + s * 1000);
      f.camera.updateMatrixWorld();
      const heart = new THREE.Vector3(0, 0, 0).project(f.camera);
      expect(Math.abs(heart.x)).toBeLessThan(0.05);
      expect(Math.abs(heart.y)).toBeLessThan(0.05);
      expect(heart.z).toBeLessThan(1);
    }
    // (and comes round to its way, the heart off to the side, once the ship is down over the arms)
    f.update(T.tunnel + 2400);
    f.camera.updateMatrixWorld();
    expect(Math.abs(new THREE.Vector3(0, 0, 0).project(f.camera).x)).toBeGreaterThan(1);
    f.dispose();
  });

  it('flies through the galaxy in depth, its painted gas turned down as the ship comes down among the clouds', () => {
    const f = crossingFlyover({ to: 'tatooine' });
    expect(f.scene.getObjectByName('flyover-depth')).toBeTruthy();
    let gas = null;
    f.scene.traverse((o) => o.isMesh && o.material.uniforms?.uGain && (gas = o.material.uniforms));
    f.update(T.tunnel);
    expect(gas.uGain.value).toBe(1);
    f.update(T.tunnel + 2400);
    expect(gas.uGain.value).toBeCloseTo(0.3, 6);
    f.dispose();
  });

  it('holds the ride ship where the chase view has it, banked, till the white hides it', () => {
    const f = crossingFlyover({ to: 'tatooine' });
    expect(f.shipAt(T.tunnel - 10)).toBeNull();
    expect(f.shipAt(T.tunnel + 100).fade).toBe(1);
    expect(f.shipAt(T.tunnel + FLYOVER.fly).fade).toBe(0);
    f.dispose();
  });

  it('flies to the system the galaxy says it opens on, told under the tunnel', () => {
    const undo = expectEmerge('gate');
    const f = crossingFlyover({});
    takeEmerge('gate').tell('hoth');
    f.update(T.tunnel + FLYOVER.fly);
    const mark = markAt('hoth');
    const { at } = flyoverAt(FLYOVER.fly / 1000, wayTo(mark));
    const cam = f.camera.position.toArray();
    expect(Math.hypot(cam[0] - at[0], cam[2] - at[2])).toBeLessThan(2);
    f.dispose();
    undo();
  });
});
