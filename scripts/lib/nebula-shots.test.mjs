import sharp from 'sharp';
import * as THREE from 'three';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { hideAround, measureNebulae, showAround } from './nebula-shots.mjs';

afterEach(() => vi.unstubAllGlobals());

// A universe page as lane 1's measures see one, run in Node, 640 × 360 with a focal length of 360 px: the view held
// (state.held.view: the camera `dist` behind its target, along its quaternion's −z), a frame placing the camera there,
// and a shot drawing the Veil's cloud, an ellipse 4,000 by 2,000 in its own plane (times `size`), bright in its middle
// and fading to its rim, over a black sky. `rides`: the cloud a picture riding the camera instead, the same ellipse
// fixed in the frame's middle. In the nebula, the fog over the top `fog` of the frame. `far`: the veil-side pose that
// far off, not 8,000. `stuck`: a view the roll's turn doesn't take (its quaternion's multiply does nothing). `lags`: the
// share of the camera's move since its pose that the cloud keeps up with across its plane (none: a place, still).
// `late`: a sky that is not all there when a pose is held, a glow behind everything that takes that many frames after
// the pose to arrive (none: a black sky from the start). The Cradle (deep.js's, its gas `cloud` units round it): from
// inside, the frame lit evenly, the brighter the deeper the eye is, and by `jump` more once it is past 0.1 of the way in
// (a renderer that hands over there); from outside, a cloud of 0.7 of that radius in the plane square to the view.
// `round`: every cloud's outline a plain ellipse (or circle); by default lobed, as gas is, the same area.
const W = 640;
const H = 360;
const F = 360;
const LOBES = Math.sqrt(1 + 0.5 * (0.25 ** 2 + 0.12 ** 2)); // (the lobes' mean square: the area kept)
const lobe = (u, v, round) => (round ? 1 : (1 + 0.25 * Math.sin(3 * Math.atan2(v, u)) + 0.12 * Math.sin(5 * Math.atan2(v, u) + 1)) / LOBES);
function nebulaPage({ rides = false, fog = 1, size = 1, far = 8000, stuck = false, lags = 0, late = 0, jump = 0, round = false, veil: even = false } = {}) {
  const camera = new THREE.PerspectiveCamera((2 * Math.atan(H / 2 / F) * 180) / Math.PI, W / H, 1, 1e7);
  const veil = new THREE.Object3D();
  veil.name = 'deep-veil';
  veil.position.set(20000, 1500, -40000);
  veil.updateMatrixWorld();
  const cradle = new THREE.Object3D();
  cradle.name = 'deep-cradle';
  cradle.position.set(-300000, 0, 0);
  cradle.updateMatrixWorld();
  const CLOUD = 6000; // (deep.js's Cradle's gas)
  // (the renderer's group: which cloud holds a point and how deep, the Cradle's gas a ball of 0.7 of its radius)
  const nebulae = new THREE.Group();
  nebulae.name = 'nebulae';
  nebulae.userData.inside = (p) => {
    const d = cradle.position.distanceTo(new THREE.Vector3(...p)) / (0.7 * CLOUD);
    return d < 1 ? { id: 'cradle', depth: 1 - d * d } : null;
  };
  const view = { target: new THREE.Vector3(), quat: new THREE.Quaternion(), dist: 8000 };
  if (stuck) view.quat.multiply = () => view.quat;
  let pose = null;
  let eye = null; // (the camera where its pose put it)
  const POSES = {
    'veil-side': () => view.target.copy(veil.position), // (face on, 8,000 off)
    'in-nebula': () => view.target.copy(veil.position).add(new THREE.Vector3(0, 0, 8000)), // (the camera at its middle)
  };
  let since = 0; // (frames since the pose)
  const frame = () => {
    since++;
    const fwd = new THREE.Vector3(0, 0, -1).applyQuaternion(view.quat);
    camera.position.copy(view.target).addScaledVector(fwd, -view.dist);
    camera.quaternion.copy(view.quat);
    camera.updateMatrixWorld();
    eye ??= camera.position.clone();
  };
  const cloudAt = (x, y) => {
    let u;
    let v;
    if (rides) {
      u = ((x - W / 2) * 8000) / F;
      v = ((H / 2 - y) * 8000) / F;
    } else {
      // (the pixel's ray through the camera onto the Veil's plane)
      const dir = new THREE.Vector3((x + 0.5 - W / 2) / F, (H / 2 - y - 0.5) / F, -1).applyQuaternion(camera.quaternion);
      const t = (veil.position.z - camera.position.z) / dir.z;
      if (!(t > 0)) return 0;
      u = camera.position.x + dir.x * t - veil.position.x - lags * (camera.position.x - eye.x);
      v = camera.position.y + dir.y * t - veil.position.y - lags * (camera.position.y - eye.y);
    }
    const r2 = ((u / (4000 * size)) ** 2 + (v / (2000 * size)) ** 2) / lobe(u / 2, v, round) ** 2;
    return r2 < 1 ? 160 * (1 - r2) : 0;
  };
  // (whether the camera looks at a place, within 10°)
  const facing = (o) => new THREE.Vector3(0, 0, -1).applyQuaternion(camera.quaternion).dot(o.position.clone().sub(camera.position).normalize()) > Math.cos((10 * Math.PI) / 180);
  const cradleAt = (x, y) => {
    const dir = new THREE.Vector3((x + 0.5 - W / 2) / F, (H / 2 - y - 0.5) / F, -1).applyQuaternion(camera.quaternion);
    const fwd = new THREE.Vector3(0, 0, -1).applyQuaternion(camera.quaternion);
    const to = cradle.position.clone().sub(camera.position);
    const hit = dir.multiplyScalar(to.dot(fwd) / dir.dot(fwd)).sub(to);
    const right = new THREE.Vector3(1, 0, 0).applyQuaternion(camera.quaternion);
    const up = new THREE.Vector3(0, 1, 0).applyQuaternion(camera.quaternion);
    const [u, v] = [hit.dot(right), hit.dot(up)];
    const r2 = (u * u + v * v) / (0.7 * CLOUD * lobe(u, v, round)) ** 2;
    return r2 < 1 ? 160 * (1 - r2) : 0;
  };
  const shot = () => {
    const d = Buffer.alloc(W * H * 4);
    for (let y = 0; y < H; y++)
      for (let x = 0; x < W; x++) {
        const i = (y * W + x) * 4;
        const deep = 1 - camera.position.distanceTo(cradle.position) / CLOUD;
        // (its gas in threads with dark voids between, as thin gas is: none in half the frame, at most 1.4 of its light;
        // `veil`: even at the heart, every pixel lit)
        const threads = even && deep > 0.5 ? 1 : 1.4 * Math.max(0, Math.sin(x / 9) * Math.sin(y / 7));
        const lit = !nebulae.visible ? 0 : pose === 'in-nebula' ? (y < fog * H ? 40 : 0) : deep > -0.1 ? Math.min(255, (40 + 200 * Math.max(0, deep) + (deep > 0.1 ? jump : 0)) * threads) : facing(cradle) ? cradleAt(x, y) : cloudAt(x, y);
        const sky = late ? 80 * Math.min(1, since / late) : 0;
        d[i] = d[i + 1] = d[i + 2] = Math.round(Math.max(lit, sky * (1 - lit / 160)));
        d[i + 3] = 255;
      }
    return sharp(d, { raw: { width: W, height: H, channels: 4 } }).png().toBuffer();
  };
  const win = {
    innerWidth: W,
    innerHeight: H,
    __universe: () => ({
      pose: (name) => {
        pose = name;
        since = 0;
        eye = null;
        view.quat.identity();
        view.dist = name === 'veil-side' ? far : 8000;
        POSES[name]();
      },
      frames: async () => frame(),
    }),
    __universeDebug: { scene: { getObjectByName: (n) => ({ nebulae, 'deep-veil': veil, 'deep-cradle': cradle })[n] ?? null }, camera, THREE, state: { held: { view } }, post: { grain: () => {} } },
  };
  return {
    shots: 0,
    evaluate: async (fn, arg) => {
      vi.stubGlobal('window', win);
      return fn(arg);
    },
    async screenshot() {
      this.shots++;
      return shot();
    },
  };
}

const measured = async (page) => {
  const said = [];
  const kept = [];
  const out = await measureNebulae(page, { width: W, height: H, verdict: (name, ok, detail) => said.push([name, ok, detail]), keep: async (png) => kept.push(png.length) });
  return { out, said, kept };
};

describe('lane 1’s six measures', () => {
  it('pass a cloud that is a place: it moves as it’s projected to, turns with the view, and fills the frame inside', async () => {
    const page = nebulaPage();
    const { out, said, kept } = await measured(page);
    expect(said.map(([name, ok]) => [name, ok])).toEqual([['parallax', true], ['roll', true], ['inside', true], ['edge', true], ['round', true], ['heart', true]]);
    expect(out.parallax.predicted).toBeCloseTo(112.5, 0); // (2,500 to the side at 8,000 off: 2,500 × 360 / 8,000)
    expect(Math.abs(out.parallax.measured - out.parallax.predicted)).toBeLessThan(2);
    expect(Math.abs(out.roll.turn)).toBeCloseTo(30, 0);
    expect(Math.abs(out.roll.cloud - out.roll.turn)).toBeLessThanOrEqual(3);
    expect(out.inside).toEqual({ ok: true, share: 1 });
    expect(kept).toHaveLength(25); // (each measure's shot kept as it's taken: on and off, twice for the parallax, twice for the roll, once inside; eight on the walk in; on and off for each of the two seen whole; the rim, and the heart on and off)
    expect(page.shots).toBe(69); // (and two more each time the view is set, twenty-two times: the sky looked at till it is still, none of them kept)
    // (flying in evenly, each step changes the frame the same: its light's twentieth of 255 a step, times the threads' mean)
    expect(Math.max(...out.edge.steps) - Math.min(...out.edge.steps)).toBeLessThan(0.3);
    expect(out.round.veil).toBeGreaterThan(0.08);
    expect(out.round.cradle).toBeGreaterThan(0.08);
    // (the heart as threaded as the rim: the same contrast)
    expect(out.heart.contrast[1]).toBeCloseTo(out.heart.contrast[0], 1);
  });
  it('let the sky arrive before they shoot: a glow that comes over the frames after a pose is in both of a measure’s shots', async () => {
    // (unsettled, the cloud's shot would have less of the sky behind it than the shot without the cloud, and the
    // difference would be the whole frame, not the cloud)
    const page = nebulaPage({ late: 5 });
    const { out, said, kept } = await measured(page);
    expect(said.map(([name, ok]) => [name, ok])).toEqual([['parallax', true], ['roll', true], ['inside', true], ['edge', true], ['round', true], ['heart', true]]);
    expect(Math.abs(out.parallax.measured - out.parallax.predicted)).toBeLessThan(2);
    expect(kept).toHaveLength(25);
    expect(page.shots).toBeGreaterThan(69);
  });
  it('fail a picture riding the camera, which neither moves nor turns, and a thin fog', async () => {
    const { out, said } = await measured(nebulaPage({ rides: true, fog: 0.3 }));
    expect(said.map(([name, ok]) => [name, ok]).slice(0, 3)).toEqual([['parallax', false], ['roll', false], ['inside', false]]);
    expect(out.parallax.measured).toBeLessThan(1);
    expect(out.roll.cloud).toBe(0);
    expect(out.inside.share).toBeCloseTo(0.3, 2);
  });
  it('fail a parallax off by more than 10 % of the predicted and more than 8 px', async () => {
    // (a cloud keeping up with a fifth of the camera's 2,500: it moves 2,000 × 360 / 8,000 = 90 px of the 112.5)
    const { out } = await measured(nebulaPage({ lags: 0.2 }));
    expect(out.parallax.predicted).toBeCloseTo(112.5, 0);
    expect(out.parallax.measured).toBeCloseTo(90, 0);
    const off = Math.abs(out.parallax.measured - out.parallax.predicted);
    expect(off).toBeGreaterThan(8);
    expect(off).toBeGreaterThan(0.1 * out.parallax.predicted);
    expect(out.parallax.ok).toBe(false);
  });
  it('fail a jump as the eye crosses into the gas: one step changing the frame half again as much as the rest', async () => {
    // (a hand-over of 15 of the gas's light past 0.1 of the way in, on steps of 20: 35, 1.75 times the middle step)
    const { out } = await measured(nebulaPage({ jump: 15 }));
    expect(out.edge.most / out.edge.middle).toBeCloseTo(1.75, 1);
    expect(out.edge.ok).toBe(false);
    // (and a smaller one, 8, a step of 28: 1.4 times, inside what an edge's own change may be)
    expect((await measured(nebulaPage({ jump: 8 }))).out.edge.ok).toBe(true);
  });
  it('fail a nebula whose outline is an ellipse or a circle: the owner’s “circle in the sky”', async () => {
    const { out } = await measured(nebulaPage({ round: true }));
    expect(out.round.veil).toBeLessThan(0.035);
    expect(out.round.cradle).toBeLessThan(0.035);
    expect(out.round.ok).toBe(false);
  });
  it('fail a heart that is an even veil, bright and filling the frame', async () => {
    const { out } = await measured(nebulaPage({ veil: true }));
    expect(out.heart.contrast[1]).toBeLessThan(0.05);
    expect(out.heart.ok).toBe(false);
  });
  it('throw on a shot of the wrong size', async () => {
    await expect(measureNebulae(nebulaPage(), { width: 1280, height: 720 })).rejects.toThrow('a shot of 640 × 360');
  });
});

// (each of them fails a reading too small to judge, though the cloud kept with the view: so the endless check's
// `nebula` step can't pass on a cloud too small to measure, or a view that never turned)
describe('lane 1’s measures, at their floors', () => {
  it('fail a parallax under 100 px predicted, however well the cloud moves', async () => {
    const { out } = await measured(nebulaPage({ far: 10000 }));
    expect(out.parallax.predicted).toBeCloseTo(90, 0); // (2,500 × 360 / 10,000)
    expect(Math.abs(out.parallax.measured - out.parallax.predicted)).toBeLessThan(2);
    expect(out.parallax.ok).toBe(false);
  });
  it('fail a parallax read off a cloud of 50 pixels or fewer', async () => {
    const { out } = await measured(nebulaPage({ size: 0.025 }));
    expect(Math.max(...out.parallax.pixels)).toBeLessThanOrEqual(50);
    expect(Math.min(...out.parallax.pixels)).toBeGreaterThan(0);
    expect(out.parallax.predicted).toBeCloseTo(112.5, 0);
    expect(Math.abs(out.parallax.measured - out.parallax.predicted)).toBeLessThanOrEqual(8);
    expect(out.parallax.ok).toBe(false);
  });
  it('fail a roll read off a cloud of 2,000 pixels or fewer', async () => {
    const { out } = await measured(nebulaPage({ size: 0.7 }));
    expect(out.roll.cloudShare * W * H).toBeLessThanOrEqual(2000);
    expect(Math.abs(out.roll.turn)).toBeCloseTo(30, 0);
    expect(Math.abs(out.roll.cloud - out.roll.turn)).toBeLessThanOrEqual(3);
    expect(out.roll.ok).toBe(false);
  });
  it('fail a roll where the view never turned 30°, though the cloud kept with it', async () => {
    const { out } = await measured(nebulaPage({ stuck: true }));
    expect(Math.abs(out.roll.turn)).toBeLessThan(1);
    expect(Math.abs(out.roll.cloud - out.roll.turn)).toBeLessThanOrEqual(3);
    expect(out.roll.cloudShare * W * H).toBeGreaterThan(2000);
    expect(out.roll.ok).toBe(false);
  });
});

describe('the page round the canvas', () => {
  // a page's document as the two need it: the head's elements by id, and the map's canvas with its attributes
  function docPage() {
    const head = [];
    const canvas = { attrs: {}, setAttribute: (k, v) => (canvas.attrs[k] = v) };
    const document = {
      head: { append: (el) => head.push(el) },
      createElement: (tag) => {
        const el = { tag, id: '', textContent: '', remove: () => head.splice(head.indexOf(el), 1) };
        return el;
      },
      getElementById: (id) => head.find((el) => el.id === id) ?? null,
    };
    return {
      head,
      canvas,
      evaluate: async (fn, arg) => {
        vi.stubGlobal('window', { __universeDebug: { renderer: { domElement: canvas } } });
        vi.stubGlobal('document', document);
        return fn(arg);
      },
    };
  }
  it('is hidden by a style of its own, the canvas marked to stay seen, and shown again by taking the style away', async () => {
    const page = docPage();
    await hideAround(page);
    expect(page.canvas.attrs).toEqual({ 'data-measured': '' });
    expect(page.head).toHaveLength(1);
    expect(page.head[0]).toMatchObject({ tag: 'style', id: 'nebula-measured' });
    expect(page.head[0].textContent).toBe('body * { visibility: hidden !important; } canvas[data-measured] { visibility: visible !important; }');
    await showAround(page);
    expect(page.head).toEqual([]);
    await expect(showAround(page)).resolves.toBeUndefined(); // (shown twice: nothing left to take away)
  });
});
