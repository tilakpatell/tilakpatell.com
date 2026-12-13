import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { FAR_STARS, brightness, realAt, starK } from '../farStars';
import { LANDMARK_IDS } from '../landmarks';
import { RING_CLEAR, TWINKLE, createTwinkle, goAt, leaveAt, lightNow, lightOf, lockAt, pingAt, ringAt, shimmerAt, twinkleLook } from './twinkle';

const world = FAR_STARS.find((p) => !p.station && !LANDMARK_IDS.has(p.id));
const station = FAR_STARS.find((p) => p.station);

describe('a highlighted light twinkles, the galaxy’s way', () => {
  it('is a small star, its rays reaching 5 pixels for the faintest light and 7.5 for the brightest, never massive', () => {
    // (the owner, 2026-12-07: “not blurry and not massive it should be a twinkle”)
    expect(twinkleLook(0)).toEqual({ size: 5, gain: 0.75 });
    expect(twinkleLook(1)).toEqual({ size: 7.5, gain: 1 });
    expect(twinkleLook(0.5)).toEqual({ size: 6.25, gain: 0.875 });
    expect(twinkleLook(7)).toEqual(twinkleLook(1));
    expect(twinkleLook(-1)).toEqual(twinkleLook(0));
    expect(twinkleLook(NaN)).toEqual(twinkleLook(0));
    // (inside its ring at its brightest and flared; the ring a hairline; the whole of it, the ripple at its widest
    // too, inside 26 pixels of the light)
    const { ring, star, ping, go } = TWINKLE;
    expect(star.most * go.grow).toBeLessThan(ring.r * 1.1);
    expect(ring.line).toBeLessThanOrEqual(1.5);
    expect(ring.r * ring.from + ring.line).toBeLessThanOrEqual(26);
    expect(ring.r * ping.to + ring.line).toBeLessThanOrEqual(26);
  });

  it('closes its ring as the galaxy’s name does: in from half again over a quarter of a second, shown over a fifth', () => {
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


describe('the twinkle: a star that scintillates', () => {
  it('swells, turns a few degrees and glints on the clock, never twice the same, held at the middle still', () => {
    const { swell, turn, glint } = TWINKLE.shimmer;
    const seen = new Set();
    for (let t = 0; t < 6; t += 0.05) {
      const s = shimmerAt(t);
      expect(Math.abs(s.scale - 1)).toBeLessThanOrEqual(swell + 1e-9);
      expect(Math.abs(s.turn)).toBeLessThanOrEqual(turn + 1e-9);
      expect(s.glint).toBeGreaterThanOrEqual(1 - glint - 1e-9);
      expect(s.glint).toBeLessThanOrEqual(1 + 1e-9);
      seen.add(s.scale.toFixed(4));
    }
    expect(seen.size).toBeGreaterThan(100);
    expect(shimmerAt(2.7, false)).toEqual({ scale: 1, turn: 0, glint: 1 - glint / 2 });
    expect(shimmerAt(NaN)).toEqual(shimmerAt(0, false));
  });
});

// a document of plain objects: the attributes and styles written, and how many
function fakeDoc(ratio = 2) {
  const writes = { n: 0 };
  const doc = { defaultView: { devicePixelRatio: ratio } };
  const node = (tag) => {
    const attrs = new Map();
    const style = { props: {} };
    style.setProperty = (k, v) => {
      writes.n++;
      style.props[k] = v;
    };
    for (const k of ['transform', 'opacity']) {
      let v = '';
      Object.defineProperty(style, k, {
        get: () => v,
        set: (x) => {
          writes.n++;
          v = x;
        },
      });
    }
    const n = {
      tag,
      children: [],
      parent: null,
      style,
      ownerDocument: doc,
      className: '',
      get firstChild() {
        return n.children[0] ?? null;
      },
      setAttribute: (k, v) => {
        writes.n++;
        attrs.set(k, String(v));
      },
      getAttribute: (k) => attrs.get(k) ?? null,
      toggleAttribute: (k, on) => {
        writes.n++;
        if (on) attrs.set(k, '');
        else attrs.delete(k);
      },
      hasAttribute: (k) => attrs.has(k),
      appendChild(c) {
        c.parent = n;
        n.children.push(c);
        return c;
      },
      insertBefore(c, ref) {
        c.parent = n;
        const i = ref ? n.children.indexOf(ref) : -1;
        if (i < 0) n.children.push(c);
        else n.children.splice(i, 0, c);
        return c;
      },
      remove() {
        if (n.parent) n.parent.children = n.parent.children.filter((c) => c !== n);
        n.parent = null;
      },
    };
    return n;
  };
  doc.createElement = node;
  doc.createElementNS = (ns, tag) => node(tag);
  const box = node('div');
  box.appendChild(node('span')); // (a tag already there)
  return { doc, box, writes };
}
// (the light's place straight onto the canvas: x and y as they are, and in front)
const toScreen = (x, y, z, out) => Object.assign(out, { x, y, z: 1000 });
const frame = () => ({ w: 1280, h: 720 });
const find = (el, cls) => {
  if (el.getAttribute('class') === cls) return el;
  for (const c of el.children) {
    const f = find(c, cls);
    if (f) return f;
  }
  return null;
};
const groupOf = (el, cls) => find(el, cls).parent;

describe('the twinkle, drawn on the page', () => {
  const light = { id: 'E:2,2:1', at: [640.3, 360.6, -1e5], color: '#88aaff', tint: null, reach: 200, seen: null };

  it('draws one small sharp mark, on a whole device pixel, under the tags; none with no light or no layer', () => {
    // (no layer yet: worked out, nothing drawn, nothing thrown)
    const bare = createTwinkle({ toScreen, frame });
    bare.update([0, 0, 0], light, 1 / 60);
    expect(bare.now.on).toBe(true);
    const { box } = fakeDoc(2);
    const tw = createTwinkle({ box: () => box, toScreen, frame });
    tw.update([0, 0, 0], light, 1 / 60, { live: false });
    const [mark, leaving, tag] = box.children;
    expect(tag.tag).toBe('span');
    expect([mark.className, leaving.className]).toEqual(['universe-twinkle', 'universe-twinkle']);
    expect(mark.hasAttribute('data-on')).toBe(true);
    expect(leaving.hasAttribute('data-on')).toBe(false);
    // (its middle on the light, snapped to the screen's half pixel at a ratio of 2: a vector between two is soft)
    expect([tw.now.x, tw.now.y]).toEqual([640.5, 360.5]);
    expect(mark.style.transform).toBe('translate(614.5px, 334.5px)');
    // (its colour the light's a quarter of the way to white)
    const tint = new THREE.Color('#88aaff').lerp(new THREE.Color('#ffffff'), TWINKLE.white);
    expect(mark.style.props['--tw']).toBe(`#${tint.getHexString()}`);
    // (a vector: a 52-pixel box at most, the star its look's size, the ring a hairline round it)
    const svg = mark.children[0];
    expect([svg.getAttribute('width'), svg.getAttribute('height'), svg.getAttribute('viewBox')]).toEqual(['52', '52', '-26 -26 52 52']);
    const look = twinkleLook(brightness(1e5, realAt(light)));
    expect(groupOf(mark, 'universe-twinkle-rays').getAttribute('transform')).toBe(`rotate(0) scale(${Math.round((look.size / 10) * 1000) / 1000})`);
    expect(find(mark, 'universe-twinkle-line').getAttribute('r')).toBe(String(TWINKLE.ring.r));
    tw.update([0, 0, 0], null, 1 / 60);
    expect(mark.hasAttribute('data-on')).toBe(false);
    expect(tw.now.on).toBe(false);
    tw.dispose();
    expect(box.children).toEqual([tag]);
  });

  it('writes only what moved: held still, a frame the same as the last writes nothing', () => {
    const { box, writes } = fakeDoc();
    const tw = createTwinkle({ box: () => box, toScreen, frame });
    tw.update([0, 0, 0], light, 1, { live: false });
    tw.update([0, 0, 0], light, 1, { live: false });
    const n = writes.n;
    tw.update([0, 0, 0], light, 1, { live: false });
    expect(writes.n).toBe(n);
    tw.dispose();
  });

  it('closes its ring again for each new light, and not for the same one held', () => {
    const tw = createTwinkle({ toScreen, frame });
    tw.update([0, 0, 0], light, 0);
    expect(tw.now.ring).toBeCloseTo(TWINKLE.ring.from);
    tw.update([0, 0, 0], light, 1);
    expect(tw.now.ring).toBe(1);
    tw.update([0, 0, 0], { ...light, id: 'E:2,2:2' }, 0.01);
    expect(tw.now.ring).toBeGreaterThan(1.4);
    tw.update([0, 0, 0], null, 0.01);
    tw.update([0, 0, 0], { ...light, id: 'E:2,2:2' }, 0.01);
    expect(tw.now.ring).toBeGreaterThan(1.4);
  });

  it('twinkles on the clock, holds still for reduced motion, and hides where the light is the real thing', () => {
    const tw = createTwinkle({ toScreen, frame });
    tw.update([0, 0, 0], light, 0, { t: 3, live: false });
    expect([tw.now.ring, tw.now.ringAlpha, tw.now.turn, tw.now.glint]).toEqual([1, 1, 0, 1 - TWINKLE.shimmer.glint / 2]);
    const look = twinkleLook(brightness(1e5, realAt(light)));
    const s = shimmerAt(3.1);
    tw.update([0, 0, 0], light, 0.1, { t: 3.1, live: true });
    expect(tw.now.star).toBeCloseTo((look.size / 10) * s.scale);
    expect(tw.now.turn).toBeCloseTo(s.turn);
    tw.update([0, 0, 0], { ...light, at: [640, 360, -10] }, 0.1);
    expect(tw.now.on).toBe(false);
  });

  it('hides behind a world nearer than its light, off the canvas and behind the camera', () => {
    let over = false;
    const behind = (x, y, z, id) => over && id === light.id && x === 640.3 && z === 1000;
    const tw = createTwinkle({ toScreen, frame, behind });
    tw.update([0, 0, 0], light, 0.1);
    expect(tw.now.on).toBe(true);
    over = true;
    tw.update([0, 0, 0], light, 0.1);
    expect(tw.now.on).toBe(false);
    over = false;
    tw.update([0, 0, 0], { ...light, at: [2000, 300, -1e5] }, 0.1);
    expect(tw.now.on).toBe(false);
    const back = createTwinkle({ toScreen: (x, y, z, out) => Object.assign(out, { x: 600, y: 300, z: -5 }), frame });
    back.update([0, 0, 0], light, 0.1);
    expect(back.now.on).toBe(false);
  });
});

describe('the highlight’s motion, drawn', () => {
  const light = { id: 'E:2,2:1', at: [640, 360, -1e5], color: '#88aaff', tint: null, reach: 200, seen: null };
  const other = { ...light, id: 'E:2,2:2', at: [300, 200, -1e5] };

  it('ripples as it lands, the ripple run out by the time the ring has closed and a little more', () => {
    const tw = createTwinkle({ toScreen, frame });
    tw.update([0, 0, 0], light, 0);
    expect(tw.now.pingAlpha).toBeCloseTo(TWINKLE.ping.strength);
    tw.update([0, 0, 0], light, TWINKLE.ping.time);
    expect(tw.now.pingAlpha).toBe(0);
    tw.update([0, 0, 0], light, 0, { live: false });
    expect(tw.now.pingAlpha).toBe(0);
  });

  it('fades the one let go where it was, by a second mark shown only while it fades, and not one its jump took', () => {
    const { box } = fakeDoc(1);
    const tw = createTwinkle({ box: () => box, toScreen, frame });
    const leaving = box.children[1] ?? null;
    tw.update([0, 0, 0], light, 1);
    const [, fading] = box.children;
    expect(leaving).toBe(null);
    expect(fading.hasAttribute('data-on')).toBe(false);
    // (left for another: the new one closes in, the old one fades where it was, opening out)
    tw.update([0, 0, 0], other, 0.02);
    expect(tw.now.on).toBe(true);
    expect(tw.now.leaving).toMatchObject({ on: true, x: 640, y: 360 });
    expect(tw.now.leaving.scale).toBeGreaterThan(1);
    expect(tw.now.leaving.alpha).toBeLessThan(1);
    expect(fading.hasAttribute('data-on')).toBe(true);
    expect(fading.style.transform).toBe('translate(614px, 334px)');
    tw.update([0, 0, 0], other, TWINKLE.leave.fade);
    expect(tw.now.leaving.on).toBe(false);
    expect(fading.hasAttribute('data-on')).toBe(false);
    // (let go for none: hidden at once, and faded beside)
    tw.update([0, 0, 0], null, 0.01);
    expect(tw.now.on).toBe(false);
    expect(tw.now.leaving).toMatchObject({ on: true, x: 300, y: 200 });
    tw.update([0, 0, 0], null, 1);
    expect(tw.now.leaving.on).toBe(false);
    // (held still, nothing fades)
    tw.update([0, 0, 0], light, 1, { live: false });
    tw.update([0, 0, 0], null, 0.01, { live: false });
    expect(tw.now.leaving.on).toBe(false);
    // (taken by its jump: it flares out, and nothing fades after it)
    tw.update([0, 0, 0], light, 1);
    tw.update([0, 0, 0], light, 0.01, { go: true });
    tw.update([0, 0, 0], light, TWINKLE.go.time, { go: true });
    expect(tw.now.on).toBe(false);
    tw.update([0, 0, 0], null, 0.01);
    expect(tw.now.leaving.on).toBe(false);
    tw.dispose();
  });

  it('tightens and fills its ring as a jump comes round onto it, eased, and flares it a little as the jump goes', () => {
    const { box } = fakeDoc(1);
    const tw = createTwinkle({ box: () => box, toScreen, frame });
    const now = tw.now;
    tw.update([0, 0, 0], light, 0);
    tw.update([0, 0, 0], light, 1);
    expect([now.lockOn, now.lock, now.ring]).toEqual([0, 0, 1]);
    const arc = find(box.children[0], 'universe-twinkle-arc');
    expect(arc.getAttribute('opacity')).toBe('0');
    for (let i = 0; i < 60; i++) tw.update([0, 0, 0], light, 1 / 60, { lock: 0.5 });
    expect(now.lockOn).toBeCloseTo(1, 3);
    expect(now.lock).toBeCloseTo(0.5, 3);
    expect(now.ring).toBeCloseTo(lockAt(0.5).scale, 3);
    expect(now.rest).toBe(TWINKLE.lock.rest);
    // (the arc's dash, on a ring of length 1, is how far round it has filled: from the top, clockwise)
    expect(arc.getAttribute('stroke-dasharray')).toBe(`${Math.round(now.lock * 1000) / 1000} 1`);
    expect(arc.getAttribute('transform')).toBe('rotate(-90)');
    expect(arc.getAttribute('pathLength')).toBe('1');
    // (a frame's step in the angle eased, not shown at once)
    tw.update([0, 0, 0], light, 1 / 60, { lock: 1 });
    expect(now.lock).toBeLessThan(0.75);
    for (let i = 0; i < 60; i++) tw.update([0, 0, 0], light, 1 / 60, { lock: 1 });
    expect(now.ring).toBeCloseTo(TWINKLE.lock.tight, 3);
    expect(now.rest).toBe(1);
    // (away: a little bigger, its ring closing into it, then gone; never massive)
    const star = now.star;
    tw.update([0, 0, 0], light, 0, { go: true });
    tw.update([0, 0, 0], light, TWINKLE.go.time * 0.4, { go: true });
    expect(now.star).toBeGreaterThan(star * 1.25);
    expect(now.star * 10).toBeLessThan(TWINKLE.ring.r * 1.2);
    expect(now.ring).toBeLessThan(TWINKLE.lock.tight);
    tw.update([0, 0, 0], light, TWINKLE.go.time, { go: true });
    expect(now.on).toBe(false);
    // (a new light starts clean: no lock, a fresh close)
    tw.update([0, 0, 0], other, 0);
    expect([now.lockOn, now.lock]).toEqual([0, 0]);
    expect(now.ring).toBeCloseTo(TWINKLE.ring.from);
    tw.dispose();
  });

  it('locks at once held still, its twinkle not quickened', () => {
    const tw = createTwinkle({ toScreen, frame });
    tw.update([0, 0, 0], light, 0.1, { t: 2, live: false, lock: 0.6 });
    expect([tw.now.lockOn, tw.now.lock]).toEqual([1, 0.6]);
    expect(tw.now.turn).toBe(0);
  });
});
