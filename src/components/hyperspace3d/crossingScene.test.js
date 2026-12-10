import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { crossingScene } from './crossingScene';
import { FLYOVER } from './crossingFlyover';
import { GATE_FRAG } from './crossingGate';
import { RIFT_FRAG } from './crossingRift';
import { CROSS_JOIN, END, crossCovered, eyeAt, frameOf, joinIn, mouthAt, outAt } from './crossing';
import { T } from './timeline';

const make = (look, from = CROSS_JOIN, aspect = 16 / 9) => crossingScene(look, { from, view: new THREE.Vector2(1920, 1080), aspect: () => aspect });
const passOf = (c) => c.objects.find((o) => o.isMesh);

describe('a crossing’s scene', () => {
  it('draws the gates’ picture through the gates, and the show’s through the Rift and home from the Curve', () => {
    expect(passOf(make('gate')).material.fragmentShader).toBe(GATE_FRAG);
    expect(passOf(make('gatehome')).material.fragmentShader).toBe(GATE_FRAG);
    expect(passOf(make('rift')).material.fragmentShader).toBe(RIFT_FRAG);
    expect(passOf(make('rifthome')).material.fragmentShader).toBe(RIFT_FRAG);
  });

  it('draws its picture first, under the traffic and the ship', () => {
    const pass = passOf(make('gate'));
    expect(pass.renderOrder).toBeLessThan(0);
    expect(pass.material.depthTest).toBe(false);
  });

  it('lights them as the map does: its key, its fill and its ambient, and a rim from the portal', () => {
    const c = make('rift');
    const lights = c.objects.filter((o) => o.isLight);
    expect(lights.map((l) => l.type)).toEqual(['DirectionalLight', 'DirectionalLight', 'AmbientLight', 'DirectionalLight']);
    expect(`#${lights[0].color.getHexString()}`).toBe('#fff8f0');
    expect(lights[0].intensity).toBe(2.35);
    c.dispose();
    for (const l of lights) expect(l.parent).toBeNull();
  });

  it('runs its picture on the jump’s timeline (crossing.js’s numbers)', () => {
    const c = make('gate');
    const u = passOf(c).material.uniforms;
    c.update(900, 0.5);
    expect(u.uMouth.value).toBeCloseTo(mouthAt(900, 16 / 9, 'gate'), 9);
    expect([u.uEye.value.x, u.uEye.value.y]).toEqual(eyeAt(900, 'gate', 16 / 9, CROSS_JOIN));
    expect(u.uJoin.value).toBeCloseTo(joinIn(900, CROSS_JOIN), 9);
    expect(u.uIn.value).toBe(-1); // (not inside yet)
    c.update(T.jump, 0.8);
    c.update(T.tunnel + 300, 2.3);
    expect(u.uIn.value).toBeCloseTo(1.5, 9); // (its own seconds inside, on through a hold)
    expect(u.uOut.value).toBeCloseTo(outAt(T.tunnel + 300), 9);
    expect(u.uHome.value).toBe(0);
    expect(passOf(make('rifthome')).material.uniforms.uHome.value).toBe(1);
  });

  it('covers the page from the mouth past the corners till the way out, and not after', () => {
    const c = make('gatehome', 0, 4 / 3);
    expect(c.covered(T.drift)).toBe(false);
    expect(c.covered(T.jump)).toBe(true);
    expect(c.covered(T.tunnel - 1)).toBe(true);
    expect(c.covered(T.tunnel)).toBe(false);
    expect(c.covered(END)).toBe(false);
  });

  it('brings the ship up with the overlay where the map framed it, or in at its place where nothing did', () => {
    expect(make('rift').shipAmount(CROSS_JOIN)).toBe(0);
    expect(make('rift').shipAmount(CROSS_JOIN + 1000)).toBe(1);
    expect(make('rifthome', 0).shipAmount(0)).toBe(0);
    expect(make('rifthome', 0).shipAmount(T.drift)).toBe(1);
  });

  it('swirls on from the page’s own portal where it hands its clock over, a whole turn of it at most', () => {
    const at = (look, portal, clock) => {
      const c = crossingScene(look, { from: CROSS_JOIN, view: new THREE.Vector2(1920, 1080), aspect: () => 16 / 9, portal });
      c.update(CROSS_JOIN, clock);
      return passOf(c).material.uniforms.uTime.value;
    };
    expect(at('rifthome', { t: 3.25 }, 0)).toBeCloseTo(3.25, 9);
    expect(at('rifthome', { t: 3.25 }, 0.5)).toBeCloseTo(3.75, 9);
    // (an hour in the Curve, a whole number of turns left out: the swirl’s the same)
    const hour = 3600 + 1.5;
    expect(Math.cos(5 * at('rifthome', { t: hour }, 0))).toBeCloseTo(Math.cos(5 * hour), 6);
    expect(at('rifthome', { t: hour }, 0)).toBeLessThan(2 * Math.PI);
    expect(at('gate', undefined, 0.5)).toBe(0.5);
  });

  it('takes the page’s portal up where it shows, in its own frame, where it joins the page', () => {
    const frame = { at: [0.02, 0.22], x: [1.8, 0], y: [0, -1.6] };
    const c = crossingScene('rifthome', { from: CROSS_JOIN, view: new THREE.Vector2(1920, 1080), aspect: () => 16 / 9, portal: { t: 1, frame } });
    const u = passOf(c).material.uniforms;
    c.update(CROSS_JOIN, 0);
    const m = frameOf('rifthome', frame);
    expect(u.uMouth.value).toBeCloseTo(1.6, 9);
    expect(u.uShot.value).toBeCloseTo(1.6, 9);
    expect([u.uEye.value.x, u.uEye.value.y]).toEqual(frame.at);
    expect([u.uFrameX.value.x, u.uFrameX.value.y, u.uFrameY.value.x, u.uFrameY.value.y]).toEqual([...m.inv]);
    expect(c.covered(T.jump - 1)).toBe(crossCovered(T.jump - 1, 16 / 9, m, CROSS_JOIN));
    // (played from its start, it opens in the middle, round)
    const own = crossingScene('rifthome', { from: 0, view: new THREE.Vector2(1920, 1080), aspect: () => 16 / 9, portal: { t: 1, frame } });
    const v = passOf(own).material.uniforms;
    own.update(T.drift, 0);
    expect([v.uEye.value.x, v.uEye.value.y]).toEqual([0, 0]);
    expect([v.uFrameX.value.x, v.uFrameY.value.y]).toEqual([1, 1]);
    expect(v.uMouth.value).toBeCloseTo(mouthAt(T.drift, 16 / 9, 'rifthome'), 9);
  });
  it('rides hyperspace’s own tunnel inside the Star Wars gates, and only there', () => {
    for (const look of ['gate', 'gatehome']) {
      const c = make(look);
      expect(c.hyper).toBe(true);
      expect(c.hyperAt(T.drift)).toBe(0);
      expect(c.hyperAt(T.flash)).toBe(1);
      c.update(T.tunnel, 2);
      expect(passOf(c).visible).toBe(false); // (the gate’s own picture gone under it)
      c.dispose();
    }
    for (const look of ['rift', 'rifthome']) expect(make(look).hyperAt(T.flash)).toBe(0);
  });

  it('flies over the galaxy into it, out of the gate’s tunnel, and tells the page as the white peaks', () => {
    const c = make('gate');
    expect(c.emergesLate).toBe(true);
    expect(c.scenes).toHaveLength(1);
    expect(c.end).toBeGreaterThan(T.tunnel + FLYOVER.fly);
    expect(c.below(T.tunnel)).not.toBeNull();
    expect(c.covered(T.tunnel + 2000)).toBe(true); // (the galaxy flown over hides the page whole)
    expect(c.emerged(T.tunnel + FLYOVER.fly - 1)).toBe(false);
    expect(c.emerged(T.tunnel + FLYOVER.fly)).toBe(true);
    expect(c.covered(T.tunnel + FLYOVER.fly)).toBe(false);
    expect(c.whiteAt(T.tunnel + FLYOVER.fly)).toBeCloseTo(1, 6);
    c.dispose();
    // the other three tell it as their tunnel opens
    const home = make('gatehome');
    expect([home.emergesLate, home.end, home.below(T.tunnel), home.emerged(T.tunnel), home.whiteAt(T.tunnel)]).toEqual([false, END, null, true, 0]);
    expect(home.shipAt(T.tunnel)).toBeNull();
  });
});
