import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { ZOOM_STEPS, createFrame, hudZoom } from './frame.js';
import { AMBER, ARC, ARC_STROKES, GLOW, HIT_R, QUADS, RETICLE_QUADS, RING, SIDE_INK, TRACK, WARN, arcQuads, cornerQuads, createSightLayer, markQuads, markSize, pipQuads, reticleQuads, ringQuads, tickQuads } from './sightLayer.js';

const css = readFileSync(new URL('./flight.css', import.meta.url), 'utf8');
const jsx = readFileSync(new URL('./FlightHud.jsx', import.meta.url), 'utf8');
// (a quad's four corners, as [x, y] pairs, for the first n quads)
const corners = (q, n) => Array.from({ length: n * 4 }, (_, i) => [q[i * 3], q[i * 3 + 1]]);

describe('the pick’s mark in the scene', () => {
  it('is the size the sheet draws it: the hull with four units a side, eighteen at least, arms a fifth of it', () => {
    // (the sheet's own rule, so the two cannot part)
    expect(css).toContain('--side: max(calc(var(--sight-u) * 18), calc(var(--r) + var(--sight-u) * 8))');
    expect(css).toContain('--arm: clamp(calc(var(--sight-u) * 5), calc(var(--side) / 5), calc(var(--sight-u) * 14))');
    expect(css).toContain('--sight-line: calc(var(--sight-u) * 1.5)');
    expect([[0, 1], [36, 1], [200, 1], [36, 2]].map(([r, u]) => markSize(r, u)).map((m) => [m.side, m.arm, m.line])).toEqual([[18, 5, 1.5], [44, 8.8, 1.5], [208, 14, 1.5], [52, 10.4, 3]]);
  });
  it('is eight quads, two arms a corner, inside the mark’s box and a line wide', () => {
    const q = cornerQuads(44, 8.8, 1.5, new Float32Array(8 * 12));
    expect(QUADS).toBe(4 * ARC);
    const xs = [...q].filter((_, i) => i % 3 === 0);
    const ys = [...q].filter((_, i) => i % 3 === 1);
    expect([Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)]).toEqual([-22, 22, -22, 22]);
    // (each quad: one side an arm long, the other the line's width)
    for (let i = 0; i < 8; i++) {
      const o = i * 12;
      const w = Math.abs(q[o + 3] - q[o]);
      const h = Math.abs(q[o + 10] - q[o + 1]);
      expect([Math.min(w, h), Math.max(w, h)].map((v) => +v.toFixed(3))).toEqual([1.5, 8.8]);
    }
    // (nothing at the middle: the target is seen through it)
    expect([...xs].every((x) => Math.abs(x) >= 22 - 8.8 - 1e-6) || [...ys].every((y) => Math.abs(y) >= 22 - 8.8 - 1e-6)).toBe(true);
  });
  const setUp = (o = {}) => {
    const parent = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(60, 16 / 9, 0.1, 1000);
    camera.position.set(5, 2, 10);
    camera.updateMatrixWorld(true);
    const layer = createSightLayer({ parent, camera, coarse: false, zoom: () => 1, ...o });
    const frame = Object.assign(createFrame(), { on: true, rect: { x: 0, y: 0, w: 1600, h: 900 }, h: 900, tanHalf: Math.tan(Math.PI / 6) });
    Object.assign(frame.lock, { on: true, side: 'foe', x: 800, y: 450, z: 40, r: 36 });
    return { parent, camera, layer, frame };
  };
  it('stands just in front of the target, where the record has it on the canvas, a pixel there a pixel on the screen', () => {
    const { camera, layer, frame } = setUp();
    layer.place(frame);
    expect([frame.layered, layer.mesh.visible]).toEqual([true, true]);
    const at = new THREE.Vector3().setFromMatrixPosition(layer.mesh.matrix);
    // (the middle of the view, 40 in front less the mark's half size there: 22 px, 1.129 of the world's units)
    expect(at.toArray().map((v) => +v.toFixed(3))).toEqual([5, 2, +(-30 + 22 * ((2 * 40 * Math.tan(Math.PI / 6)) / 900)).toFixed(3)]);
    // a point 22 px right of the middle and 22 up, through the camera, is 22 px from the middle on the canvas
    Object.assign(frame.lock, { x: 1000, y: 300 });
    layer.place(frame);
    const p = new THREE.Vector3(22, 22, 0).applyMatrix4(layer.mesh.matrix).project(camera);
    expect([((p.x + 1) / 2) * 1600, ((1 - p.y) / 2) * 900].map((v) => +v.toFixed(2))).toEqual([1022, 278]);
  });
  it('is placed in its parent’s frame, so a turned parent leaves it where the camera sees it', () => {
    const { camera, frame } = setUp();
    const scene = new THREE.Scene();
    const map = new THREE.Group();
    map.rotation.y = 0.8;
    map.position.set(3, -1, 7);
    scene.add(map);
    const layer = createSightLayer({ parent: map, camera, coarse: false, zoom: () => 1 });
    Object.assign(frame.lock, { x: 1000, y: 300 });
    layer.place(frame);
    scene.updateMatrixWorld(true);
    const p = new THREE.Vector3(22, 22, 0).applyMatrix4(layer.mesh.matrixWorld).project(camera);
    expect([((p.x + 1) / 2) * 1600, ((1 - p.y) / 2) * 900].map((v) => +v.toFixed(2))).toEqual([1022, 278]);
  });
  it('follows a lens that is off the middle of the view, and stands in front of the target by its half size', () => {
    const { camera, layer, frame } = setUp();
    camera.setViewOffset(1600, 900, 0, 120, 1600, 900); // (the view's middle 120 px below the lens's)
    camera.updateProjectionMatrix();
    Object.assign(frame.lock, { x: 700, y: 520 });
    layer.place(frame);
    const mid = new THREE.Vector3().applyMatrix4(layer.mesh.matrix);
    const p = mid.clone().project(camera);
    expect([((p.x + 1) / 2) * 1600, ((1 - p.y) / 2) * 900].map((v) => +v.toFixed(2))).toEqual([700, 520]);
    // (44 px across at 40 deep, the view 900 tall through 60°: half of it is 22 px, 1.129 of the world's units nearer)
    const depth = -mid.applyMatrix4(camera.matrixWorldInverse).z;
    expect(+depth.toFixed(3)).toBe(+(40 - 22 * ((2 * 40 * Math.tan(Math.PI / 6)) / 900)).toFixed(3));
  });
  it('tells its side by shape as the sheet does: a friend’s corners rounded, a neutral’s four flat ticks', () => {
    const size = markSize(36, 1);
    const at = (kind) => {
      const q = new Float32Array(QUADS * 12);
      const n = markQuads(size.side, kind, size, q);
      const pts = [];
      for (let i = 0; i < n * 4; i++) pts.push([q[i * 3], q[i * 3 + 1]]);
      return { n, pts, rest: [...q.slice(n * 12)].every((v) => v === 0) };
    };
    const h = size.side / 2;
    const foe = at('foe');
    expect([foe.n, foe.rest]).toEqual([8, true]);
    // (a friend: a quarter ring a corner, every point the arc's radius from its middle, the line's width about it)
    const friend = at('friend');
    expect([friend.n, friend.rest]).toEqual([4 * ARC, true]);
    const r = size.arm - size.line / 2;
    for (const [x, y] of friend.pts) {
      const d = Math.hypot(Math.abs(x) - (h - size.arm), Math.abs(y) - (h - size.arm));
      expect(Math.abs(d - r)).toBeLessThanOrEqual(size.line / 2 + 1e-4);
    }
    // (a neutral: four ticks at the middles of the sides, none in a corner)
    const neutral = at('neutral');
    expect([neutral.n, neutral.rest]).toEqual([4, true]);
    for (const [x, y] of neutral.pts) expect(Math.min(Math.abs(x), Math.abs(y))).toBeLessThanOrEqual(size.arm / 2 + size.line);
    expect(css).toContain('--hud-friend: #6dff9a');
    expect(css).toContain('--hud-neutral: #c9d2dc');
    expect(SIDE_INK).toEqual({ foe: 0xffffff, friend: 0x6dff9a, neutral: 0xc9d2dc });
  });
  it('draws the pick on the screen only, whatever its side, in its side’s ink: one off the screen or behind stays the overlay’s', () => {
    const { layer, frame } = setUp();
    const at = (o) => (Object.assign(frame.lock, { side: 'foe', x: 800, y: 450, z: 40, on: true }, o), layer.place(frame), [frame.layered, layer.mesh.visible, layer.mesh.material.color.getHex()]);
    expect([at({}), at({ side: 'friend' }), at({ side: 'neutral' }), at({ x: 1700 }), at({ z: -3 }), at({ on: false })]).toEqual([[true, true, 0xffffff], [true, true, 0x6dff9a], [true, true, 0xc9d2dc], [false, false, 0xc9d2dc], [false, false, 0xc9d2dc], [false, false, 0xc9d2dc]]); // (hidden: its ink left as it was)
  });
  it('rewrites its corners only when the mark’s size changes, and grows with the HUD’s scale', () => {
    let zoom = 1;
    const { layer, frame } = setUp({ zoom: () => zoom });
    const pos = layer.mesh.geometry.attributes.position;
    layer.place(frame);
    const v = pos.version;
    Object.assign(frame.lock, { x: 820 });
    layer.place(frame);
    expect(pos.version).toBe(v);
    zoom = 2;
    layer.place(frame);
    expect(pos.version).toBeGreaterThan(v);
    expect(Math.max(...pos.array)).toBe(26); // (a side of 52 at twice the unit)
  });
  it('draws none on foot, and is put away with the overlay', () => {
    const { layer, frame } = setUp();
    frame.foot = true;
    layer.place(frame);
    expect([frame.layered, layer.mesh.visible]).toEqual([false, false]);
    frame.foot = false;
    layer.place(frame);
    layer.hide();
    expect(layer.mesh.visible).toBe(false);
  });
  it('draws the lead pip as the sheet does: two half rings of five units, pushed apart by (1 − q) × 6 units', () => {
    expect(css).toContain('translate: calc((1 - var(--q)) * var(--sight-u) * -6) 0');
    expect(css).toContain('width: calc(var(--sight-u) * 5)');
    const span = (q, u) => {
      const p = pipQuads(q, u);
      const xs = [...p].filter((_, i) => i % 3 === 0);
      return [Math.min(...xs), Math.max(...xs)].map((v) => +v.toFixed(3)); // (six strokes a half ring: chords a hair inside the circle, within 2%)
    };
    // (closed, the two make one ring 10 units across; open, each moves 6 units out)
    const near = (got, want) => got.forEach((v, i) => expect(Math.abs(v - want[i]) / Math.abs(want[i])).toBeLessThan(0.02));
    near(span(1, 1), [-5, 5]);
    near(span(0, 1), [-11, 11]);
    near(span(0.5, 2), [-16, 16]);
    // (nothing at the middle: the lead is seen through it)
    const p = pipQuads(1, 1);
    for (let i = 0; i < p.length; i += 3) expect(Math.hypot(p[i], p[i + 1])).toBeGreaterThan(3);
  });
  it('stands the pip at the lead’s own depth and place, and puts it away with the lead', () => {
    const { camera, layer, frame } = setUp();
    Object.assign(frame.lead, { on: true, x: 900, y: 400, z: 35, eased: 0.5 });
    layer.place(frame);
    expect([frame.pipLayered, layer.pip.visible]).toEqual([true, true]);
    const mid = new THREE.Vector3().applyMatrix4(layer.pip.matrix);
    const p = mid.clone().project(camera);
    expect([((p.x + 1) / 2) * 1600, ((1 - p.y) / 2) * 900].map((v) => +v.toFixed(2))).toEqual([900, 400]);
    expect(+(-mid.applyMatrix4(camera.matrixWorldInverse).z).toFixed(3)).toBe(35);
    frame.lead.on = false;
    layer.place(frame);
    expect([frame.pipLayered, layer.pip.visible]).toEqual([false, false]);
  });
  it('draws the missile ring’s arc from the top, clockwise, as far round as the lock has come', () => {
    expect(css).toContain('inset: calc(var(--sight-u) * -5)');
    const q = new Float32Array(RING * 12);
    expect([0, 0.25, 0.4, 1].map((k) => ringQuads(10, 1.5, k, q))).toEqual([0, RING / 4, Math.ceil(RING * 0.4), RING]);
    // (a quarter: from the top round to the right, never past it, every point the ring's radius out)
    const n = ringQuads(10, 1.5, 0.25, q);
    const pts = [];
    for (let i = 0; i < n * 4; i++) pts.push([q[i * 3], q[i * 3 + 1]]);
    for (const [x, y] of pts) {
      expect(x).toBeGreaterThanOrEqual(-0.76);
      expect(y).toBeGreaterThanOrEqual(-0.76);
      expect(Math.abs(Math.hypot(x, y) - 10)).toBeLessThanOrEqual(0.76);
    }
    expect([...q.slice(n * 12)].every((v) => v === 0)).toBe(true);
  });
  it('rings the mark while a missile locks, round it five units out; once locked, whole in the accent, over the film’s white', () => {
    const { layer, frame } = setUp();
    frame.accent = '#ff6a52';
    Object.assign(frame.lock, { missile: 'acquiring', acq: 0.5 });
    layer.place(frame);
    expect([frame.ringLayered, layer.ring.visible, layer.track.visible, layer.track.material.opacity]).toEqual([true, true, true, TRACK]);
    // (the mark 44 across at the unit: the ring's middle 22 + 5 − 0.75 out)
    const p = layer.ring.geometry.attributes.position.array;
    expect(+Math.hypot(p[0] + p[3], p[1] + p[4]).toFixed(2) / 2).toBeCloseTo(26.25, 1);
    expect(layer.ring.material.color.getHex()).toBe(0xffffff);
    Object.assign(frame.lock, { missile: 'locked', acq: 1 });
    layer.place(frame);
    expect([layer.ring.visible, layer.track.visible]).toEqual([true, false]);
    const c = layer.ring.material.color;
    const want = new THREE.Color('#ff6a52').multiplyScalar(GLOW);
    expect([c.r, c.g, c.b].map((v) => +v.toFixed(4))).toEqual([want.r, want.g, want.b].map((v) => +v.toFixed(4)));
    expect(Math.max(c.r, c.g, c.b)).toBeGreaterThan(1);
    Object.assign(frame.lock, { missile: 'none' });
    layer.place(frame);
    expect([frame.ringLayered, layer.ring.visible, layer.track.visible]).toEqual([false, false, false]);
  });
  it('draws no ring where the mark is not drawn in the scene', () => {
    const { layer, frame } = setUp();
    Object.assign(frame.lock, { missile: 'acquiring', acq: 0.5, x: 1700 });
    layer.place(frame);
    expect([frame.ringLayered, layer.ring.visible]).toEqual([false, false]);
  });
  it('draws the reticle as the svg does: four arcs open on the axes and a dot; now, a whole ring at 9 with four ticks in', () => {
    // (the svg's own numbers, so the two cannot part)
    expect(jsx).toContain('<circle className="sight-ring" r="13" pathLength="360" />');
    expect(css).toContain('stroke-dasharray: 62 28');
    expect(css).toContain('stroke-dashoffset: -14');
    expect(css).toContain('transform: scale(0.6923)');
    const rest = new Float32Array(RETICLE_QUADS * 12);
    const n = reticleQuads(false, 1, rest);
    expect(n).toBe(4 * ARC + 1);
    // (every arc's point the ring's radius out, within half a line, and none on an axis: the gaps are there)
    for (const [x, y] of corners(rest, 4 * ARC)) {
      expect(Math.abs(Math.hypot(x, y) - 13)).toBeLessThanOrEqual(0.76);
      const deg = ((Math.atan2(Math.abs(y), Math.abs(x)) * 180) / Math.PI);
      expect(deg).toBeGreaterThan(10);
      expect(deg).toBeLessThan(80);
    }
    const now = new Float32Array(RETICLE_QUADS * 12);
    expect(reticleQuads(true, 1, now)).toBe(RING + 4);
    for (const [x, y] of corners(now, RING)) expect(Math.abs(Math.hypot(x, y) - 9)).toBeLessThanOrEqual(0.76);
    // (the four ticks: from the ring in to 6 units, on the axes)
    for (const [x, y] of corners(now.slice(RING * 12), 4)) {
      expect(Math.min(Math.abs(x), Math.abs(y))).toBeLessThanOrEqual(0.76);
      expect(Math.hypot(x, y)).toBeGreaterThanOrEqual(5.9);
    }
    // (twice the unit, twice the size)
    const big = new Float32Array(RETICLE_QUADS * 12);
    reticleQuads(true, 2, big);
    expect(Math.max(...big)).toBeCloseTo(2 * Math.max(...now), 4);
  });
  it('draws a hit’s, a weak spot’s and a kill’s ticks from the svg’s own paths', () => {
    const paths = (c) => [...new RegExp(`className="${c}" d="([^"]+)"`).exec(jsx)[1].matchAll(/M(-?[\d.]+)[ ,]?(-?[\d.]+)([lvh])(-?[\d.]+)[ ,]?(-?[\d.]+)?/g)];
    expect([['hit', 'sight-hit', 4], ['crit', 'sight-crit', 8], ['kill', 'sight-kill', 8]].map(([k, c, n]) => [tickQuads(k, 1), paths(c).length, n])).toEqual([[4, 4, 4], [8, 8, 8], [8, 8, 8]]);
    // (a hit's first tick: from (10.6, 10.6) out to (14.1, 14.1) in the svg, y down; here y up)
    const q = new Float32Array(8 * 12);
    tickQuads('hit', 1, q);
    const xs = [q[0], q[3], q[6], q[9]];
    const ys = [q[1], q[4], q[7], q[10]];
    expect([Math.min(...xs), Math.max(...xs)].map((v) => Math.round(v * 10) / 10)).toEqual([10.1, 14.6]);
    expect(Math.max(...ys)).toBeLessThan(0);
    expect(tickQuads('none', 1, q)).toBe(0);
  });
  it('stands the reticle at the guns’ meeting point, in the ink at rest and the accent when a shot will land, its ticks while a hit is', () => {
    const { camera, layer, frame } = setUp();
    frame.accent = '#ff6a52';
    Object.assign(frame.reticle, { on: true, x: 800, y: 300, z: 6, hot: false });
    layer.place(frame);
    expect([frame.reticleLayered, layer.reticle.visible, layer.ticks.visible, layer.reticle.material.color.getHex()]).toEqual([true, true, false, 0xffffff]);
    const mid = new THREE.Vector3().applyMatrix4(layer.reticle.matrix);
    const p = mid.clone().project(camera);
    expect([((p.x + 1) / 2) * 1600, ((1 - p.y) / 2) * 900].map((v) => +v.toFixed(2))).toEqual([800, 300]);
    expect(+(-mid.applyMatrix4(camera.matrixWorldInverse).z).toFixed(3)).toBe(6);
    Object.assign(frame.reticle, { hot: true, hit: true, crit: true });
    layer.place(frame);
    expect([layer.reticle.material.color.getHexString(), layer.ticks.visible, layer.ticks.material.color.getHex()]).toEqual(['ff6a52', true, AMBER]);
    Object.assign(frame.reticle, { kill: true });
    layer.place(frame);
    expect(layer.ticks.material.color.getHex()).toBe(0xffffff);
    Object.assign(frame.reticle, { on: false });
    layer.place(frame);
    expect([frame.reticleLayered, layer.reticle.visible, layer.ticks.visible]).toEqual([false, false, false]);
  });
  it('draws the hit arc as the sheet does: seventy degrees at the layout’s 66 px, twice the line, fading to both ends', () => {
    expect(css).toContain('width: 132px');
    expect(css).toContain('background: conic-gradient(from calc(var(--a, 0rad) - 35deg), transparent 0deg, var(--sight-warn) 14deg 56deg, transparent 70deg)');
    expect(css).toContain('--sight-warn: #ff4632');
    expect([HIT_R, WARN]).toEqual([66, 0xff4632]);
    const q = new Float32Array(ARC_STROKES * 12);
    const alpha = new Float32Array(ARC_STROKES * 4);
    arcQuads(0, 1.5, q, alpha); // (from ahead: centred on the top)
    const pts = corners(q, ARC_STROKES);
    for (const [x, y] of pts) {
      expect(Math.abs(Math.hypot(x, y) - (HIT_R - 1.5))).toBeLessThanOrEqual(1.51);
      expect(Math.abs((Math.atan2(x, y) * 180) / Math.PI)).toBeLessThanOrEqual(35.1);
    }
    // (nothing at either end, whole at its middle)
    expect([alpha[0], alpha[alpha.length - 1], Math.max(...alpha)]).toEqual([0, 0, 1]);
    // (turned to a hit from the left: centred on the left)
    arcQuads(-Math.PI / 2, 1.5, q, alpha);
    const xs = corners(q, ARC_STROKES).map(([x]) => x);
    expect(Math.max(...xs)).toBeLessThan(-30);
  });
  it('draws the arc with the reticle, round it, while the record has a hit, in the red of what is on you', () => {
    const { layer, frame } = setUp();
    Object.assign(frame.reticle, { on: true, x: 800, y: 300, z: 6 });
    Object.assign(frame.arc, { on: true, angle: 1.2 });
    layer.place(frame);
    expect([frame.arcLayered, layer.arc.visible, layer.arc.material.color.getHex(), layer.arc.material.vertexColors]).toEqual([true, true, WARN, true]);
    expect(layer.arc.matrix.equals(layer.reticle.matrix)).toBe(true);
    // (its fade reaches the mesh: the colour attribute's own alpha, nought at the ends and whole at the middle)
    const ca = layer.arc.geometry.attributes.color.array;
    const al = Array.from({ length: ca.length / 4 }, (_, i) => ca[i * 4 + 3]);
    expect([al[0], al[al.length - 1], Math.max(...al)]).toEqual([0, 0, 1]);
    frame.arc.on = false;
    layer.place(frame);
    expect([frame.arcLayered, layer.arc.visible]).toEqual([false, false]);
    // (no reticle in the scene, no arc there either: the overlay's draws it)
    Object.assign(frame.arc, { on: true });
    Object.assign(frame.reticle, { on: false });
    layer.place(frame);
    expect([frame.arcLayered, layer.arc.visible]).toEqual([false, false]);
  });
  it('goes with its scene', () => {
    const { parent, layer } = setUp();
    expect(parent.children).toContain(layer.mesh);
    expect(parent.children).toContain(layer.pip);
    expect(parent.children).toContain(layer.ring);
    expect(parent.children).toContain(layer.reticle);
    expect(parent.children).toContain(layer.arc);
    layer.dispose();
    expect(parent.children).toEqual([]);
  });
});

describe('the HUD’s scale, in the script as on the sheet', () => {
  it('has the sheet’s own steps', () => {
    const steps = [...css.matchAll(/@media \(min-width: (\d+)px\) and \(min-height: (\d+)px\) \{ :root \{ --hud-zoom: ([\d.]+); \} \}/g)].map((m) => m.slice(1).map(Number));
    expect(steps).toEqual(ZOOM_STEPS.map((s) => [...s]));
    expect([[1280, 720], [1920, 1080], [2560, 1440], [3840, 2160], [1024, 1366]].map(([w, h]) => hudZoom(w, h))).toEqual([1, 1, 1.3333, 2, 1]);
  });
});
