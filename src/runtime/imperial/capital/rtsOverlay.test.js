import { describe, expect, it } from 'vitest';
import * as T from 'three';
import { POSE, WINGS, fleet, wing } from './fixtures/rts';
import { CRAWL, createRtsOverlay } from './rtsOverlay';
import { createLayout, layOut, MAX_FOES, PICK_PX, pickPlot } from './rtsPlot';
import { createRtsState, issueOrder, selectUnit } from './rtsRules';
import { toShip } from './space';

const RANGE = 9000;
const RADIUS = 0.62;
const k = RADIUS / RANGE;
// the holotable’s projection and scale as #3477’s holoRules.js has them, in their plainest form: handed in, never kept
const projectPoint = (at, pose, { range, radius }) => ({ pos: toShip(pose, at).map((v) => (v * radius) / range) });
const scaleForHull = (metres, { range, radius, small }) => (small ? 0.02 : Math.min(radius * 0.44, Math.max(0.055, (metres / range) * radius * 1.85)));
const COLOURS = { friendly: 0x5de6c8, hostile: 0xff5a4f, imperial: 0x5ec8ff, warning: 0xffb44c };
const close = (a, b) => a.forEach((v, i) => expect(v).toBeCloseTo(b[i], 9));

// a cruiser and a corvette with a fighter off; the bombers sent at the cruiser, the fighters to a waypoint ahead
function plot() {
  const rts = createRtsState({ wings: WINGS });
  const battle = fleet();
  wing(battle, 'bombers', 3, [0, -200, 600]);
  wing(battle, 'fighters', 2, [-900, 0, 0]);
  issueOrder(rts, { type: 'wing-attack', wingId: 'bombers', targetId: 'moncal-1' }, { battle });
  issueOrder(rts, { type: 'wing-move', wingId: 'fighters', at: [0, 0, -3000] }, { battle });
  return { rts, battle };
}
const lay = (rts, battle, layout = createLayout()) => layOut(layout, { rts, battle, shipPose: POSE, project: projectPoint, scaleForHull, range: RANGE, radius: RADIUS });
// a ray straight down onto the table from above a point of it
const down = (x, z) => ({ origin: [x, 1, z], dir: [0, -1, 0] });

describe('the plot laid out on the table', () => {
  it('puts each enemy capital, each wing’s lead and each order’s end where the holotable projects them', () => {
    const { rts, battle } = plot();
    const l = lay(rts, battle);
    // (the fighter is point defence’s, and the plot’s spheres are for ships)
    expect(l.nFoes).toBe(2);
    expect(l.foes.slice(0, 2).map((f) => f.id)).toEqual(['moncal-1', 'corvette-2']);
    close(l.foes[0].pos, [5000 * k, 0, 0]);
    expect([l.foes[0].hull, l.foes[0].shields]).toEqual([1, 1]);
    expect(l.nWings).toBe(2);
    const [fighters, bombers] = l.wings;
    expect([fighters.id, fighters.order, bombers.id, bombers.order]).toEqual(['fighters', 'move', 'bombers', 'attack']);
    close(bombers.pos, [0, -200 * k, 600 * k]);
    close(bombers.end, l.foes[0].pos);
    close(fighters.end, [0, 0, -3000 * k]);
    expect(l.selected.on).toBe(false);
    expect(l.broadside).toBe(false);
    expect(l.grid).toMatchObject({ y: 0, radius: RADIUS, perMetre: k });
  });

  it('follows the selection and the broadside, and a ship’s shares as she is hurt', () => {
    const { rts, battle } = plot();
    selectUnit(rts, { type: 'foe', id: 'corvette-2' });
    battle.foes[0].hull = 150;
    battle.foes[0].shields = 0;
    const l = lay(rts, battle);
    expect(l.selected).toMatchObject({ on: true, kind: 'foe', id: 'corvette-2', r: l.foes[1].r });
    close(l.selected.pos, l.foes[1].pos);
    expect([l.foes[0].hull, l.foes[0].shields]).toEqual([0.25, 0]);
    selectUnit(rts, { type: 'flagship' });
    expect(lay(rts, battle).broadside).toBe(true);
    selectUnit(rts, null);
    issueOrder(rts, { type: 'maneuver', mode: 'broadside' });
    expect(lay(rts, battle)).toMatchObject({ broadside: true, selected: { on: false } });
  });

  it('is written in place: the same slots and arrays every frame', () => {
    const { rts, battle } = plot();
    const l = lay(rts, battle);
    const slot = l.foes[0], pos = slot.pos, opts = l.opts;
    battle.foes[0].at = [6000, 0, 0];
    lay(rts, battle, l);
    expect([l.foes[0], l.foes[0].pos, l.opts]).toEqual([slot, pos, opts]);
    expect(l.foes[0]).toBe(slot);
    expect(l.foes[0].pos).toBe(pos);
    close(pos, [6000 * k, 0, 0]);
    expect(l.foes).toHaveLength(MAX_FOES);
  });
});

describe('a pick through the plot', () => {
  const perPx = (d) => d * 0.001;

  it('finds the ship or the wing under the ray, the best centred first', () => {
    const { rts, battle } = plot();
    const l = lay(rts, battle);
    expect(pickPlot(down(l.foes[0].pos[0], 0), l, { perPx })).toMatchObject({ kind: 'foe', id: 'moncal-1', shipAt: null });
    expect(pickPlot(down(0, 0), l, { perPx })).toMatchObject({ kind: 'flagship', id: 'flagship' });
    const b = l.wings[1].pos;
    expect(pickPlot(down(b[0], b[2]), l, { perPx })).toMatchObject({ kind: 'wing', id: 'bombers' });
  });

  it('gives a small craft a target of PICK_PX pixels of radius at least, and no more', () => {
    const { rts, battle } = plot();
    const l = lay(rts, battle);
    const lead = l.wings[0].pos;
    // (a far view, four millimetres of the table a pixel: the craft’s own sphere is smaller than PICK_PX there,
    // so 20 px off the lead is on it and 24 px is not)
    const far = (d) => d * 0.004;
    const px = far(1 - lead[1]);
    expect(l.wings[0].r).toBeLessThan(PICK_PX * px);
    expect(pickPlot(down(lead[0] - 20 * px, lead[2]), l, { perPx: far })).toMatchObject({ kind: 'wing', id: 'fighters' });
    expect(pickPlot(down(lead[0] - (PICK_PX + 2) * px, lead[2]), l, { perPx: far })?.kind).not.toBe('wing');
  });

  it('meets the table’s plane where nothing is: the point in the ship’s own metres', () => {
    const { rts, battle } = plot();
    const l = lay(rts, battle);
    const hit = pickPlot(down(-0.2, -0.3), l, { perPx });
    expect(hit.kind).toBe('grid');
    close(hit.at, [-0.2, 0, -0.3]);
    close(hit.shipAt, [-0.2 / k, 0, -0.3 / k]);
    // (off the table’s edge, or looking away from it: nothing)
    expect(pickPlot(down(0.7, 0), l, { perPx })).toBe(null);
    expect(pickPlot({ origin: [0, 1, 0], dir: [0, 1, 0] }, l, { perPx })).toBe(null);
  });
});

describe('the plot drawn on the holotable', () => {
  const mount = (opts = {}) => {
    const root = new T.Group();
    root.position.set(2.55, 0, -6);
    return { root, overlay: createRtsOverlay({ root, colours: COLOURS, radius: RADIUS, volumeY: 1.24, ...opts }) };
  };
  const frame = (overlay, rts, battle, dt = 1 / 60) => overlay.update(dt, { rts, battle, shipPose: POSE, projectPoint, scaleForHull, range: RANGE });

  it('stands on the table out of the baked light, light’s own, and with no shader of its own', () => {
    const { root, overlay } = mount();
    expect(overlay.group.parent).toBe(root);
    expect(overlay.group.userData).toMatchObject({ roomLightExclude: true, noLightmap: true });
    expect(overlay.group.position.y).toBe(1.24);
    const kinds = new Set();
    overlay.group.traverse((o) => {
      if (o.material) kinds.add(o.material.type);
      if (o.isLight) kinds.add('light');
    });
    expect([...kinds].sort()).toEqual(['LineBasicMaterial', 'MeshBasicMaterial']);
    overlay.group.traverse((o) => o.material && expect(o.material.blending).toBe(T.AdditiveBlending));
  });

  it('draws the selection, the orders, the arcs and each wing’s mark from the plot', () => {
    const { overlay } = mount();
    const { rts, battle } = plot();
    selectUnit(rts, { type: 'foe', id: 'moncal-1' });
    expect(frame(overlay, rts, battle)).toBe(true);
    const by = (name) => overlay.group.getObjectByName(name);
    expect(by('plot-selection').visible).toBe(true);
    close(by('plot-selection').position.toArray(), overlay.layout.foes[0].pos);
    expect(by('plot-broadside-arcs').visible).toBe(false);
    expect(by('plot-wing-marks').count).toBe(2);
    // (two wings’ dashes and the waypoint’s chevron; two arcs of a ship’s over each capital)
    const [dashes, bars] = ['plot-orders', 'plot-bars'].map((n) => by(n).geometry.drawRange.count);
    expect(dashes).toBe(2 * 14 * 2 + 4);
    expect(bars).toBe(2 * 2 * 16 * 2);
    issueOrder(rts, { type: 'maneuver', mode: 'broadside' });
    frame(overlay, rts, battle);
    expect(by('plot-broadside-arcs').visible).toBe(true);
  });

  it('writes nothing when nothing has changed, makes nothing a frame, and keeps its dashes still under less motion', () => {
    const { overlay } = mount({ reduced: true });
    const { rts, battle } = plot();
    frame(overlay, rts, battle);
    const lines = overlay.group.getObjectByName('plot-orders');
    const array = lines.geometry.attributes.position.array;
    const before = [...array.slice(0, 6)];
    expect(frame(overlay, rts, battle)).toBe(false);
    battle.time += 1;
    expect(frame(overlay, rts, battle, 0.5)).toBe(true);
    expect(lines.geometry.attributes.position.array).toBe(array);
    expect([...array.slice(0, 6)]).toEqual(before);
  });

  it('crawls its dashes slowly where motion is allowed', () => {
    const { overlay } = mount();
    const { rts, battle } = plot();
    frame(overlay, rts, battle);
    const array = overlay.group.getObjectByName('plot-orders').geometry.attributes.position.array;
    const before = array[0];
    expect(frame(overlay, rts, battle, 0.1)).toBe(true);
    expect(array[0]).not.toBe(before);
    // (each dash passes a point fewer than three times a second)
    expect(CRAWL).toBeLessThan(3);
  });

  it('is picked through the camera, and hands back where in the world the thing stands', () => {
    const { root, overlay } = mount();
    const { rts, battle } = plot();
    frame(overlay, rts, battle);
    const foe = overlay.layout.foes[0].pos;
    const at = new T.Vector3(2.55 + foe[0], 1.24 + foe[1], -6 + foe[2]);
    const camera = new T.PerspectiveCamera(50, 16 / 9, 0.01, 10);
    camera.position.set(at.x, at.y + 0.6, at.z + 0.2);
    camera.lookAt(at);
    camera.updateMatrixWorld();
    root.updateMatrixWorld(true);
    const hit = overlay.pick(new T.Raycaster(), { pointerNdc: { x: 0, y: 0 }, camera, height: 1080 });
    expect(hit).toMatchObject({ kind: 'foe', id: 'moncal-1' });
    close(hit.worldAt, at.toArray());
    overlay.hover(hit);
    expect(overlay.anchor.visible).toBe(true);
    overlay.hover(null);
    expect(overlay.anchor.visible).toBe(false);
  });

  it('frees every geometry and material it made, and leaves the table', () => {
    const { root, overlay } = mount();
    const made = new Set();
    overlay.group.traverse((o) => {
      if (o.geometry) made.add(o.geometry);
      if (o.material) made.add(o.material);
    });
    const freed = new Set();
    for (const x of made) x.addEventListener('dispose', () => freed.add(x));
    overlay.dispose();
    expect(freed.size).toBe(made.size);
    expect(root.children).not.toContain(overlay.group);
  });
});
