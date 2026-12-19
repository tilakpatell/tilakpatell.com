import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { RIFT_OVAL, crossingScene, riftLight } from './crossingScene';
import { REVERSION, REVERSION_END, reversionAt } from './reversion';
import { GATE_FRAG } from './crossingGate';
import { RIFT_FRAG } from './crossingRift';
import { COVER_PAST, CROSS_JOIN, END, SEE, cornerOf, crossCovered, eyeAt, frameOf, joinIn, mouthAt, outAt } from './crossing';
import { HOLD_AT, T, clampStart, holdStart } from './timeline';
import { warmFoes } from './crossingBolts';

const make = (look, from = CROSS_JOIN, aspect = 16 / 9) => crossingScene(look, { from, view: new THREE.Vector2(1920, 1080), aspect: () => aspect });
const passOf = (c) => c.objects.find((o) => o.isMesh);

describe('a crossing’s scene', () => {
  it('draws the gates’ picture through the gates, and the show’s through the Rift and home from the Curve', () => {
    expect(passOf(make('gate')).material.fragmentShader).toBe(GATE_FRAG);
    expect(passOf(make('gatehome')).material.fragmentShader).toBe(GATE_FRAG);
    expect(passOf(make('rift')).material.fragmentShader).toBe(RIFT_FRAG);
    expect(passOf(make('rifthome')).material.fragmentShader).toBe(RIFT_FRAG);
  });

  it('draws its picture first, behind hyperspace’s tunnel (-1) and under the traffic and the ship', () => {
    const pass = passOf(make('gate'));
    expect(pass.renderOrder).toBe(-2);
    expect(pass.material.depthTest).toBe(false);
  });

  it('lights them by the map’s key and the portal’s own light, dark till the ride gives it a level', () => {
    const c = make('rift');
    const lights = c.objects.filter((o) => o.isLight);
    expect(lights.map((l) => l.type)).toEqual(['DirectionalLight', 'DirectionalLight', 'DirectionalLight']);
    expect(c.key).toBe(lights[0]);
    expect(`#${c.key.color.getHexString()}`).toBe('#fff8f0');
    expect(c.rim).toEqual([0.72, 1, 0.42]);
    expect(lights.slice(1).map((l) => l.intensity)).toEqual([0, 0]);
    // inside the flume: both of them on, green, the mouth’s from ahead
    c.update(T.jump + 900, 3);
    c.update(T.jump + 1400, 3.5);
    const [, ahead, round] = lights;
    for (const l of [ahead, round]) {
      expect(l.intensity).toBeGreaterThan(0);
      expect(l.color.g).toBeGreaterThan(l.color.r);
      expect(l.color.g).toBeGreaterThan(l.color.b);
    }
    expect(ahead.position.z).toBeLessThan(0);
    c.dispose();
    for (const l of lights) expect(l.parent).toBeNull();
  });

  it('gives the ride ship the portal’s light in its own scene, and takes it back', () => {
    const c = make('rifthome');
    const scene = new THREE.Scene();
    const holder = new THREE.Object3D();
    scene.add(holder);
    c.aim(() => null, { scene, holder });
    const mine = scene.children.filter((o) => o.isLight);
    expect(mine).toHaveLength(2);
    for (const l of mine) expect(l.target).toBe(holder);
    c.update(T.jump + 900, 3);
    c.update(T.jump + 1400, 3.5);
    expect(mine[0].intensity).toBeGreaterThan(0);
    c.dispose();
    expect(scene.children.filter((o) => o.isLight)).toHaveLength(0);
    // (a Star Wars gate keeps its own: hyperspace’s walls, rideShip.js’s)
    const g = make('gate');
    const other = new THREE.Scene();
    g.aim(() => null, { scene: other, holder: new THREE.Object3D() });
    expect(other.children.filter((o) => o.isLight)).toHaveLength(0);
    g.dispose();
  });

  it('brings the portal’s light up as it swells, all round inside, hot as the exit rushes up, and none once through', () => {
    expect(riftLight(0)).toMatchObject({ mouth: { level: 0 }, wall: { level: 0 } });
    const pulled = riftLight(1, { pull: 1 });
    expect(pulled.mouth.level).toBeGreaterThan(0.5);
    expect(pulled.wall.level).toBe(0);
    const inside = riftLight(4, { pull: 1, inside: 3 });
    expect(inside.wall.level).toBeGreaterThan(0.3);
    expect(inside.mouth.dir[2]).toBeLessThan(0);
    const rushing = riftLight(8, { pull: 1, inside: 7, out: 0.5 });
    expect(rushing.mouth.level).toBeGreaterThan(inside.mouth.level);
    expect(rushing.mouth.colour[0]).toBeGreaterThan(inside.mouth.colour[0]); // (paler: toward the chartreuse)
    const through = riftLight(9, { pull: 1, inside: 8, out: 1 });
    expect(through.mouth.level).toBe(0);
    expect(through.wall.level).toBe(0);
    for (const l of [pulled, inside, rushing]) for (const k of ['mouth', 'wall']) expect(l[k].colour[1]).toBeGreaterThan(l[k].colour[0]);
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

  it('keeps the Rift at cruise until its attackers finish even when the destination is ready immediately', async () => {
    await warmFoes('rift', async () => ({ buildTraffic: () => ({ group: new THREE.Group(), update() {}, dispose() {} }) }));
    const c = make('rift');
    c.aim(() => ({ shown: 1, x: 0, y: 0, half: [0.1, 0.05] }));
    let start = -CROSS_JOIN;
    let previous = 0;
    let clock = 0;
    let t = CROSS_JOIN;
    c.update(t, clock);
    // A busy destination draws 10 frames a second and stalls for two seconds mid-volley.
    // The scene clock advances by at most 50 ms a frame. No wall timer owns this hold.
    for (let i = 1; i <= 200 && t < T.tunnel; i++) {
      const now = previous + (i === 50 ? 2000 : 100);
      start = holdStart(now, clampStart(start, previous, now), c.holding);
      t = now - start;
      clock += 0.05;
      c.update(t, clock);
      if (i === 50) expect(t).toBe(HOLD_AT);
      previous = now;
    }
    expect(clock).toBeGreaterThan(4);
    expect(t).toBeGreaterThanOrEqual(T.tunnel);
    expect(c.holding).toBe(false);
    c.dispose();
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

  it('takes up the source face’s time, spin and lighting without resetting a long map visit', () => {
    const t = 3601.5;
    const portal = { t, seed: 4, spin: 1802, surge: 0.4, arc: 0.7, bolt: 0.3, burp: 0.5 };
    const c = crossingScene('rift', { from: CROSS_JOIN, view: new THREE.Vector2(1920, 1080), aspect: () => 16 / 9, portal });
    const u = passOf(c).material.uniforms;
    c.update(CROSS_JOIN, 0);
    expect(u.uFaceTime.value).toBe(t);
    expect(u.uFaceSeed.value).toBe(4);
    expect(u.uFaceSpin.value).toBe(1802);
    expect(u.uFaceEffect.value.toArray()).toEqual([0.5, 0.4, 0.7, 0.3]);
    c.update(CROSS_JOIN + 250, 0.25);
    expect(u.uFaceTime.value).toBe(t + 0.25);
    expect(u.uFaceSpin.value).toBeGreaterThan(1802);
    expect(u.uFaceEffect.value.z).toBe(0); // the original lightning strike has ended
    c.dispose();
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
  it('opens the Rift’s mouth going in on the map’s own portal where it shows, an upright oval where it’s handed none', () => {
    // (the map's Rift turned to the camera, lopsided: as wide as 1.3 half-heights, 1.24 times as high, a little up and left)
    const frame = { at: [-0.1, 0.05], x: [1.3, 0], y: [0, 1.612] };
    const c = crossingScene('rift', { from: CROSS_JOIN, view: new THREE.Vector2(1920, 1080), aspect: () => 16 / 9, portal: { frame } });
    const u = passOf(c).material.uniforms;
    c.update(CROSS_JOIN, 0);
    const m = frameOf('rift', frame);
    expect(u.uShot.value).toBeCloseTo(1.3, 9);
    expect(u.uMouth.value).toBeCloseTo(1.3, 9);
    expect([u.uEye.value.x, u.uEye.value.y]).toEqual(frame.at);
    expect([u.uFrameX.value.x, u.uFrameX.value.y, u.uFrameY.value.x, u.uFrameY.value.y]).toEqual([...m.inv]);
    // (its lip, |q| 1 in the shader, is the map's: out along its x by 1.3 and its y by 1.612)
    const q = ([x, y]) => Math.hypot(u.uFrameX.value.x * x + u.uFrameX.value.y * y, u.uFrameY.value.x * x + u.uFrameY.value.y * y) / u.uMouth.value;
    expect(q([1.3, 0])).toBeCloseTo(1, 9);
    expect(q([0, 1.612])).toBeCloseTo(1, 9);
    // (handed none, or played from its start: the oval as it always was)
    for (const o of [{ from: CROSS_JOIN }, { from: 0, portal: { frame } }]) {
      const v = passOf(crossingScene('rift', { ...o, view: new THREE.Vector2(1920, 1080), aspect: () => 16 / 9 })).material.uniforms;
      expect([v.uFrameX.value.x, v.uFrameX.value.y, v.uFrameY.value.x, v.uFrameY.value.y]).toEqual([...RIFT_OVAL]);
    }
  });
  it('shows the map’s own goo through its own, dived into, till the gulp, and covers the page only once it’s its own', () => {
    // (the map's camera dived into its Rift, universe/portalShot.js's DIVE: its lip 1.3 of the corner out)
    const lip = cornerOf(16 / 9) * 1.3;
    const frame = { at: [0, -0.1], x: [lip, 0], y: [0, lip * 1.24] };
    const c = crossingScene('rift', { from: CROSS_JOIN, view: new THREE.Vector2(1920, 1080), aspect: () => 16 / 9, portal: { frame } });
    const u = passOf(c).material.uniforms;
    for (const t of [CROSS_JOIN, CROSS_JOIN + 200, T.jump]) {
      c.update(t, (t - CROSS_JOIN) / 1000);
      expect(u.uSee.value, String(t)).toBe(1);
      expect(c.covered(t), String(t)).toBe(false); // (it's the page's own goo you see: the page mustn't change)
    }
    c.update(T.jump + SEE / 2, 0.8);
    expect(u.uSee.value).toBeGreaterThan(0);
    expect(u.uSee.value).toBeLessThan(1);
    // (all its own before the flash, where the page changes under it)
    expect(T.jump + SEE).toBeLessThan(T.flash);
    c.update(T.flash, 0.9);
    expect(u.uSee.value).toBe(0);
    expect(c.covered(T.flash)).toBe(true);
    // (the map's portal not yet past the corners at the join, as before the dive, or played from its start: none)
    for (const o of [{ from: CROSS_JOIN, portal: { frame: { at: [0, 0], x: [1.3, 0], y: [0, 1.6] } } }, { from: 0, portal: { frame } }, { from: CROSS_JOIN }]) {
      const v = crossingScene('rift', { ...o, view: new THREE.Vector2(1920, 1080), aspect: () => 16 / 9 });
      v.update(T.jump - 100, 0.5);
      expect(passOf(v).material.uniforms.uSee.value).toBe(0);
    }
    expect(1.3).toBeGreaterThan(COVER_PAST);
  });

  it('rides hyperspace’s own tunnel inside the Star Wars gates, hides pass at 98% tunnel, and switches to blue tunnel lighting', () => {
    for (const look of ['gate', 'gatehome']) {
      const c = make(look);
      expect(c.hyper).toBe(true);
      expect(c.rim[2]).toBeGreaterThan(c.rim[0]); // blue tunnel rim, not warm peach
      expect(c.hyperAt(T.drift)).toBe(0);
      expect(c.hyperAt(T.flash)).toBe(1);
      c.update(T.jump, 0.7);
      expect(passOf(c).visible).toBe(true);
      // drives key & wall lights from blue tunnel lighting once inside
      const lights = c.objects.filter((o) => o.isLight);
      expect(lights).toHaveLength(3);
      expect(c.key.position.z).toBeLessThan(0);
      expect(c.key.color.b).toBeGreaterThanOrEqual(c.key.color.r);
      c.update(T.jump + 60, 0.8);
      expect(passOf(c).visible).toBe(false); // hidden immediately once tunnel >= 0.98
      c.update(T.tunnel, 2);
      expect(passOf(c).visible).toBe(false);
      c.dispose();
    }
    for (const look of ['rift', 'rifthome']) expect(make(look).hyperAt(T.flash)).toBe(0);
  });

  it('drops out of hyperspace into the galaxy as its way out begins, under one quick flash', () => {
    const c = make('gate');
    const holders = c.objects.filter((o) => o.isObject3D && !o.isMesh && !o.isLight);
    expect(c.end).toBe(REVERSION_END);
    expect(c.reversion(T.tunnel - 1)).toBeNull(); // (the tunnel as ever till then)
    expect(c.shipAt(T.tunnel - 1)).toBeNull();
    expect(c.reversion(T.tunnel + 100)).toEqual(reversionAt(100));
    // (covered till the tunnel lifts, under the flash; the ride ship held and jolted, then gone onto the page’s own)
    expect(c.covered(T.tunnel)).toBe(true);
    expect(c.covered(T.tunnel + REVERSION.cover[0] + REVERSION.cover[1])).toBe(false);
    expect(c.shipAt(T.tunnel + REVERSION.lurch / 2)).toEqual({ fade: 1, lurch: 1 });
    expect(c.shipAt(T.tunnel + REVERSION.ship[0] + REVERSION.ship[1]).fade).toBe(0);
    // (the lurch shakes the view)
    c.update(T.tunnel + REVERSION.lurch / 2, 4);
    expect(c.shake()).toBeCloseTo(REVERSION.shake, 6);
    // (and the traffic and the foes stay in hyperspace, gone with it behind the flash)
    c.update(T.tunnel + REVERSION.flash[0] + REVERSION.flash[1], 4.2);
    for (const h of holders) expect(h.visible).toBe(false);
    c.dispose();
    // the other three open their way out as ever
    const home = make('gatehome');
    expect([home.end, home.reversion(T.tunnel), home.shipAt(T.tunnel)]).toEqual([END, null, null]);
    expect(home.covered(T.tunnel)).toBe(false);
  });
});
