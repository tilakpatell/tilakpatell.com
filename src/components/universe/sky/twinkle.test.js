import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { FAR_STARS, brightness, realAt, starK } from '../farStars';
import { LANDMARK_IDS } from '../landmarks';
import { RING_CLEAR, TWINKLE, createTwinkle, goAt, leaveAt, lightNow, lightOf, lockAt, pingAt, ringAt, twinkleLook } from './twinkle';

const world = FAR_STARS.find((p) => !p.station && !LANDMARK_IDS.has(p.id));
const station = FAR_STARS.find((p) => p.station);
const len = (v) => Math.hypot(...v);

describe('a highlighted light twinkles, the galaxy’s way', () => {
  it('is as big and as bright as a named beacon at its brightest, and big enough to fill its ring however faint', () => {
    // (galaxy/skyBeacons.js: a named one is at most 25 pixels, its glow 3.5)
    expect(twinkleLook(0)).toEqual({ size: 15, gain: 1.6 });
    expect(twinkleLook(1)).toEqual({ size: 25, gain: 3.5 });
    expect(twinkleLook(0.5)).toEqual({ size: 20, gain: 2.55 });
    expect(twinkleLook(7)).toEqual(twinkleLook(1));
    expect(twinkleLook(-1)).toEqual(twinkleLook(0));
    expect(twinkleLook(NaN)).toEqual(twinkleLook(0));
  });

  it('closes its ring as the galaxy’s name does: in from 1.6 times over a quarter of a second, shown over a fifth', () => {
    const { from, close, show } = TWINKLE.ring;
    expect(ringAt(0, 0).scale).toBeCloseTo(from);
    expect(ringAt(0, 0).alpha).toBe(0);
    expect(ringAt(show, 0).alpha).toBe(1);
    expect(ringAt(close, 0).scale).toBe(1);
    expect(ringAt(10, 0).scale).toBe(1);
    // (closing all the way, never past)
    let was = Infinity;
    for (let a = 0; a <= close; a += close / 20) {
      const s = ringAt(a, 0).scale;
      expect(s).toBeLessThanOrEqual(was);
      expect(s).toBeGreaterThanOrEqual(1);
      was = s;
    }
  });

  it('beats its ring’s glow every 1.3 seconds, and holds it at the middle, there at once, for reduced motion', () => {
    const { beat } = TWINKLE.ring;
    expect(ringAt(1, 0).beat).toBeCloseTo(0);
    expect(ringAt(1, beat / 2).beat).toBeCloseTo(1);
    expect(ringAt(1, beat).beat).toBeCloseTo(0);
    expect(ringAt(1, beat * 7.25).beat).toBeCloseTo(0.5);
    expect(ringAt(0, 0.4, false)).toEqual({ scale: 1, alpha: 1, beat: 0.5 });
  });

  it('finds a hand-made world by its id, its place and colour its own, and never a station, home or a landmark', () => {
    const l = lightOf(world.id);
    expect(l).toMatchObject({ id: world.id, at: world.at, color: world.color, reach: world.reach });
    expect(l.at).not.toBe(world.at);
    expect(lightOf(station.id)).toBe(null);
    expect(lightOf('home')).toBe(null);
    for (const id of LANDMARK_IDS) expect(lightOf(id, { lists: [[{ id, at: [1, 2, 3] }]] })).toBe(null);
    expect(lightOf(null)).toBe(null);
  });

  it('finds a generated light in the aim’s lists and keeps its place, whatever the list is written over with', () => {
    const sys = { id: 'E:3,1:2', at: [90000, 10, -4000], reach: 300, gen: true, color: '#ffcc88' };
    const sky = { id: 'E:9,9:0', at: [1e6, 0, 0], gen: true, sky: true, seen: 0.7 };
    const lists = [[{ id: 'x', at: [0, 0, 0] }, sys], [sky]];
    const a = lightOf(sys.id, { lists });
    expect(a).toEqual({ id: sys.id, at: [90000, 10, -4000], color: '#ffcc88', tint: null, reach: 300, seen: null });
    sys.at[0] = 5;
    expect(a.at[0]).toBe(90000);
    // (a star of the sky: no reach, its brightness from the book, and its tint the book's, linear)
    expect(lightOf(sky.id, { lists, tint: (id) => (id === sky.id ? [0.9, 0.8, 0.5] : null) })).toEqual({ id: sky.id, at: [1e6, 0, 0], color: null, tint: [0.9, 0.8, 0.5], reach: null, seen: 0.7 });
    // (a galaxy beats on its own: galaxyField.js)
    expect(lightOf('G:1', { lists: [[{ id: 'G:1', galaxy: 'g1', at: [1, 1, 1], gen: true, sky: true, seen: 1 }]] })).toBe(null);
  });

  it('asks the places for one in no list (a jump the nav map started), and is none where nothing knows it', () => {
    const mark = (id) => (id === 'E:1,0:4:2' ? { at: [5, 6, 7], reach: 80, name: 'Somewhere' } : null);
    expect(lightOf('E:1,0:4:2', { lists: [[]], mark })).toEqual({ id: 'E:1,0:4:2', at: [5, 6, 7], color: null, tint: null, reach: 80, seen: null });
    expect(lightOf('E:0,0:0', { lists: [[]], mark })).toBe(null);
  });

  it('is worked out from the camera every frame: the way to it, how bright, and how much of a star it still is', () => {
    const real = realAt({ reach: 100 });
    const far = { id: 'a', at: [0, 0, -real * 3], reach: 100, seen: null };
    const now = lightNow(far, [0, 0, 0]);
    expect(now.dir).toEqual([0, 0, -1]);
    expect(now.bright).toBeCloseTo(brightness(real * 3, real));
    expect(now.k).toBe(1);
    // (handed over to the real thing as farStars.js hands it: nothing of it once it's real)
    const near = lightNow({ ...far, at: [0, 0, -real * 0.9] }, [0, 0, 0]);
    expect(near.k).toBeCloseTo(starK(real * 0.9, real));
    expect(lightNow({ ...far, at: [0, 0, -real * 0.5] }, [0, 0, 0]).k).toBe(0);
    // (a star of the sky is a star all the way: its brightness the book's)
    const sky = lightNow({ id: 's', at: [3e5, 4e5, 0], reach: null, seen: 0.6 }, [0, 0, 0]);
    expect(sky).toEqual({ dir: [0.6, 0.8, 0], bright: 0.6, k: 1 });
    expect(lightNow({ id: 's', at: [1, 0, 0], reach: null, seen: 3 }, [0, 0, 0]).bright).toBe(1);
    expect(lightNow(null, [0, 0, 0])).toBe(null);
    expect(lightNow({ ...far, at: [0, 0, 0] }, [0, 0, 0])).toBe(null);
  });
});

describe('the twinkle, drawn', () => {
  const light = { id: 'E:2,2:1', at: [0, 0, -1e5], color: '#88aaff', tint: null, reach: 200, seen: null };

  it('draws nothing with no light, and one point along the way to it with one', () => {
    const tw = createTwinkle();
    const u = tw.points.material.uniforms;
    expect(tw.points.visible).toBe(false);
    tw.update([0, 0, 0], light, 1 / 60);
    expect(tw.points.visible).toBe(true);
    expect(tw.points.geometry.attributes.position.count).toBe(1);
    expect(u.uDir.value.toArray()).toEqual([0, 0, -1]);
    expect(u.uK.value).toBe(1);
    const look = twinkleLook(brightness(1e5, realAt(light)));
    expect(u.uSize.value).toBeCloseTo(look.size);
    // (its glow the light’s colour a quarter of the way to white, times the gain; its ring the colour alone)
    const ring = new THREE.Color('#88aaff').lerp(new THREE.Color('#ffffff'), TWINKLE.white);
    expect(u.uRing.value.r).toBeCloseTo(ring.r);
    expect(u.uColor.value.b).toBeCloseTo(ring.b * look.gain);
    tw.update([0, 0, 0], null, 1 / 60);
    expect(tw.points.visible).toBe(false);
    tw.dispose();
  });

  it('closes its ring again for each new light, and not for the same one held', () => {
    const tw = createTwinkle();
    const u = tw.points.material.uniforms;
    tw.update([0, 0, 0], light, 0);
    expect(u.uScale.value).toBeCloseTo(TWINKLE.ring.from);
    tw.update([0, 0, 0], light, 1);
    expect(u.uScale.value).toBe(1);
    tw.update([0, 0, 0], { ...light, id: 'E:2,2:2' }, 0.01);
    expect(u.uScale.value).toBeGreaterThan(1.5);
    tw.update([0, 0, 0], null, 0.01);
    tw.update([0, 0, 0], { ...light, id: 'E:2,2:2' }, 0.01);
    expect(u.uScale.value).toBeGreaterThan(1.5);
    tw.dispose();
  });

  it('holds still for reduced motion, takes the frame’s ratio, and hides where the light is the real thing', () => {
    const tw = createTwinkle();
    const u = tw.points.material.uniforms;
    tw.update([0, 0, 0], light, 0, { t: 3, live: false });
    expect([u.uLive.value, u.uScale.value, u.uAlpha.value, u.uBeat.value]).toEqual([0, 1, 1, 0.5]);
    tw.update([0, 0, 0], light, 0.1, { t: 3.1, live: true });
    expect(u.uLive.value).toBe(1);
    expect(u.uTime.value).toBe(3.1);
    tw.setRatio(2);
    expect(u.uDpr.value).toBe(2);
    tw.update([0, 0, 0], { ...light, at: [0, 0, -10] }, 0.1);
    expect(tw.points.visible).toBe(false);
    tw.dispose();
  });

  it('is drawn after the sky’s stars and galaxies, adding its light, behind anything solid', () => {
    const tw = createTwinkle();
    const m = tw.points.material;
    expect(tw.points.renderOrder).toBeGreaterThan(-19);
    expect(m.blending).toBe(THREE.AdditiveBlending);
    expect([m.transparent, m.depthTest, m.depthWrite]).toEqual([true, true, false]);
    expect(tw.points.frustumCulled).toBe(false);
    expect(len(u0(tw))).toBeCloseTo(1);
    tw.dispose();
  });
});

const u0 = (tw) => tw.points.material.uniforms.uDir.value.toArray();

describe('the highlight’s motion: landing, let go, a jump coming round and going', () => {
  it('sends a ripple out of the light as the aim lands, past the ring and gone in half a second; none held still', () => {
    const { to, time } = TWINKLE.ping;
    expect(pingAt(0)).toEqual({ scale: 1, alpha: 1 });
    let was = pingAt(0);
    for (let a = time / 10; a < time; a += time / 10) {
      const p = pingAt(a);
      expect(p.scale).toBeGreaterThan(was.scale);
      expect(p.alpha).toBeLessThan(was.alpha);
      was = p;
    }
    expect(was.scale).toBeLessThanOrEqual(to);
    expect(pingAt(time).alpha).toBe(0);
    expect(pingAt(0.1, false).alpha).toBe(0);
    expect(pingAt(-1).alpha).toBe(0);
  });

  it('fades one let go where it was, opening out a little; gone at once held still', () => {
    const { grow, fade } = TWINKLE.leave;
    expect(leaveAt(0)).toEqual({ scale: 1, alpha: 1 });
    expect(leaveAt(fade / 2).alpha).toBeCloseTo(0.5);
    expect(leaveAt(fade)).toEqual({ scale: grow, alpha: 0 });
    expect(leaveAt(0.01, false).alpha).toBe(0);
  });

  it('tightens a jump’s ring as it comes round, quickens its beat, and holds the whole ring strong once locked', () => {
    const { tight, rest, arc, quick } = TWINKLE.lock;
    expect(lockAt(0)).toEqual({ scale: 1, rest, arc, quick: 1 });
    expect(lockAt(1)).toEqual({ scale: tight, rest: 1, arc, quick });
    expect(lockAt(0.5).scale).toBeCloseTo(1 - (1 - tight) / 2);
    expect(lockAt(0.5).rest).toBe(rest);
    expect(lockAt(7)).toEqual(lockAt(1));
    expect(lockAt(NaN)).toEqual(lockAt(0));
    expect(arc).toBeGreaterThan(1);
    expect(rest).toBeLessThan(1);
  });

  it('flares the light as its jump goes and closes the ring into it, then is gone; held still, there till then', () => {
    const { time, grow, gain } = TWINKLE.go;
    expect(goAt(0)).toEqual({ size: 1, gain: 1, scale: 1, alpha: 1, k: 1 });
    const top = goAt(time * 0.4);
    expect(top.size).toBeCloseTo(grow);
    expect(top.gain).toBeCloseTo(gain);
    expect(goAt(time * 0.7).scale).toBeLessThan(0.3);
    expect(goAt(time * 0.99).k).toBeLessThan(0.05);
    expect(goAt(time).k).toBe(0);
    expect(goAt(time * 0.5, false)).toEqual({ size: 1, gain: 1, scale: 1, alpha: 1, k: 1 });
    expect(goAt(time, false).k).toBe(0);
  });

  it('keeps a name clear of the whole ring and its glow', () => {
    expect(RING_CLEAR).toBeGreaterThanOrEqual(TWINKLE.ring.r + TWINKLE.ring.line);
    expect(RING_CLEAR).toBeLessThan(TWINKLE.ring.r * 2);
  });
});

describe('the highlight’s motion, drawn', () => {
  const light = { id: 'E:2,2:1', at: [0, 0, -1e5], color: '#88aaff', tint: null, reach: 200, seen: null };
  const other = { ...light, id: 'E:2,2:2', at: [1e5, 0, 0] };

  it('ripples as it lands, the ripple run out by the time the ring has closed and a little more', () => {
    const tw = createTwinkle();
    const u = tw.points.material.uniforms;
    tw.update([0, 0, 0], light, 0);
    expect(u.uPingA.value).toBeCloseTo(TWINKLE.ping.strength);
    tw.update([0, 0, 0], light, TWINKLE.ping.time);
    expect(u.uPingA.value).toBe(0);
    tw.update([0, 0, 0], light, 0, { live: false });
    expect(u.uPingA.value).toBe(0);
    tw.dispose();
  });

  it('fades the one let go where it was, by a second point drawn only while it fades, and not one its jump took', () => {
    const tw = createTwinkle();
    const lu = tw.leaving.material.uniforms;
    expect(tw.leaving.name).toBe('sky-twinkle-leaving');
    expect(tw.leaving.material.fragmentShader).toBe(tw.points.material.fragmentShader);
    tw.update([0, 0, 0], light, 1);
    expect(tw.leaving.visible).toBe(false);
    // (left for another: the new one closes in, the old one fades where it was)
    tw.update([0, 0, 0], other, 0.02);
    expect(tw.points.visible).toBe(true);
    expect(tw.leaving.visible).toBe(true);
    expect(lu.uDir.value.toArray()).toEqual([0, 0, -1]);
    expect(lu.uScale.value).toBeGreaterThan(1);
    expect(lu.uK.value).toBeLessThan(1);
    tw.update([0, 0, 0], other, TWINKLE.leave.fade);
    expect(tw.leaving.visible).toBe(false);
    // (let go for none: hidden at once, and faded beside)
    tw.update([0, 0, 0], null, 0.01);
    expect(tw.points.visible).toBe(false);
    expect(tw.leaving.visible).toBe(true);
    expect(lu.uDir.value.toArray()).toEqual([1, 0, 0]);
    tw.update([0, 0, 0], null, 1);
    expect(tw.leaving.visible).toBe(false);
    // (held still, nothing fades)
    tw.update([0, 0, 0], light, 1, { live: false });
    tw.update([0, 0, 0], null, 0.01, { live: false });
    expect(tw.leaving.visible).toBe(false);
    // (taken by its jump: it flares out, and nothing fades after it)
    tw.update([0, 0, 0], light, 1);
    tw.update([0, 0, 0], light, 0.01, { go: true });
    tw.update([0, 0, 0], light, TWINKLE.go.time, { go: true });
    expect(tw.points.visible).toBe(false);
    tw.update([0, 0, 0], null, 0.01);
    expect(tw.leaving.visible).toBe(false);
    tw.setRatio(2);
    expect(lu.uDpr.value).toBe(2);
    tw.dispose();
  });

  it('tightens and fills its ring as a jump comes round onto it, eased, and flares it as the jump goes', () => {
    const tw = createTwinkle();
    const u = tw.points.material.uniforms;
    tw.update([0, 0, 0], light, 0);
    tw.update([0, 0, 0], light, 1);
    expect([u.uLockOn.value, u.uLock.value, u.uScale.value]).toEqual([0, 0, 1]);
    for (let i = 0; i < 60; i++) tw.update([0, 0, 0], light, 1 / 60, { lock: 0.5 });
    expect(u.uLockOn.value).toBeCloseTo(1, 3);
    expect(u.uLock.value).toBeCloseTo(0.5, 3);
    expect(u.uScale.value).toBeCloseTo(lockAt(0.5).scale, 3);
    expect(u.uRest.value).toBe(TWINKLE.lock.rest);
    // (a frame's step in the angle eased, not shown at once)
    tw.update([0, 0, 0], light, 1 / 60, { lock: 1 });
    expect(u.uLock.value).toBeLessThan(0.75);
    for (let i = 0; i < 60; i++) tw.update([0, 0, 0], light, 1 / 60, { lock: 1 });
    expect(u.uScale.value).toBeCloseTo(TWINKLE.lock.tight, 3);
    expect(u.uRest.value).toBe(1);
    // (away: bigger, brighter, its ring closing into it, then gone)
    const size = u.uSize.value;
    tw.update([0, 0, 0], light, 0, { go: true });
    tw.update([0, 0, 0], light, TWINKLE.go.time * 0.4, { go: true });
    expect(u.uSize.value).toBeGreaterThan(size * 2);
    expect(u.uScale.value).toBeLessThan(TWINKLE.lock.tight);
    tw.update([0, 0, 0], light, TWINKLE.go.time, { go: true });
    expect(tw.points.visible).toBe(false);
    // (a new light starts clean: no lock, a fresh close)
    tw.update([0, 0, 0], other, 0);
    expect([u.uLockOn.value, u.uLock.value]).toEqual([0, 0]);
    expect(u.uScale.value).toBeCloseTo(TWINKLE.ring.from);
    tw.dispose();
  });

  it('locks at once held still, its beat not quickened', () => {
    const tw = createTwinkle();
    const u = tw.points.material.uniforms;
    tw.update([0, 0, 0], light, 0.1, { t: 2, live: false, lock: 0.6 });
    expect([u.uLockOn.value, u.uLock.value]).toEqual([1, 0.6]);
    expect(u.uBeat.value).toBe(0.5);
    tw.dispose();
  });
});
