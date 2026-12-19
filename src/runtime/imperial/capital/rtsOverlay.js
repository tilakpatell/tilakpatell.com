// The plot drawn on the holotable: the selection’s bracket, each wing’s order as a dashed line to its target
// or a dotted one to its waypoint’s chevron, the flagship’s broadside arcs, a shield and a hull arc over each
// enemy capital, a mark on each wing’s lead, and an anchor for the hovered thing’s one line of words. Light’s
// own (additive MeshBasicMaterial, LineSegments and one InstancedMesh; no ShaderMaterial) and kept out of the
// room’s baked light. It stands alone on any group: a snapshot of the plot in, a group out (./rtsPlot.js lays
// it out and picks through it; this file only draws).
//
//   createRtsOverlay({ root, colours, radius, volumeY = 0, reduced = null }) → overlay
//     colours: { friendly, hostile, imperial, warning } (#3477’s HOLO_COLOURS, handed in); radius: the volume’s
//     (the plane a waypoint is pressed on); reduced: a bool or () → bool (less motion: the dashes stand still)
//   overlay.group, overlay.anchor (an Object3D at the hovered thing, for the kit’s line of words)
//   overlay.update(dt, { rts, battle, shipPose, projectPoint, scaleForHull, range }) → bool   true when it
//     repainted (a frame with nothing changed and nothing moving writes nothing); allocates nothing of its own
//   overlay.pick(raycaster, { pointerNdc, camera, height }) → { kind, id, worldAt, at, shipAt } | null
//     height: the canvas’s height in pixels (a pick is PICK_PX of radius at least)
//   overlay.hover(pick | null)   the anchor put on what is under the pointer, or hidden
//   overlay.dispose()   every geometry and material freed, the group taken off its parent

import * as T from 'three';
import { createLayout, layOut, MAX_FOES, MAX_WINGS, pickPlot } from './rtsPlot';

// a dash crawls along an order’s line at CRAWL lengths of its pattern a second (well under three flashes a second)
export const CRAWL = 0.5;
export const DASHES = 14;
export const ARC_SEGMENTS = 16;
// how far round a full shield or hull arc reaches over a ship, and the broadside’s arc either side of each beam
const BAR_SPAN = Math.PI * 1.5;
const BEAM_HALF = Math.PI / 6;
const BRACKET = { arcs: 4, span: Math.PI / 3.6, segments: 6 };

const additive = (o) => ({ transparent: true, depthWrite: false, blending: T.AdditiveBlending, ...o });

function lines(capacity, material, name) {
  const geometry = new T.BufferGeometry();
  const position = new T.BufferAttribute(new Float32Array(capacity * 3), 3).setUsage(T.DynamicDrawUsage);
  geometry.setAttribute('position', position);
  if (material.vertexColors) geometry.setAttribute('color', new T.BufferAttribute(new Float32Array(capacity * 3), 3).setUsage(T.DynamicDrawUsage));
  geometry.setDrawRange(0, 0);
  const seg = new T.LineSegments(geometry, material);
  seg.name = name;
  seg.frustumCulled = false;
  return seg;
}

// the selection’s bracket: four arcs round a unit ring with a tick in from each, on the table’s plane
function bracketGeometry() {
  const pts = [];
  for (let a = 0; a < BRACKET.arcs; a++) {
    const mid = Math.PI / 4 + (a * Math.PI) / 2;
    for (let i = 0; i < BRACKET.segments; i++) {
      const u0 = mid - BRACKET.span / 2 + (BRACKET.span * i) / BRACKET.segments, u1 = u0 + BRACKET.span / BRACKET.segments;
      pts.push(Math.cos(u0), 0, Math.sin(u0), Math.cos(u1), 0, Math.sin(u1));
    }
    pts.push(Math.cos(mid), 0, Math.sin(mid), Math.cos(mid) * 0.78, 0, Math.sin(mid) * 0.78);
  }
  return new T.BufferGeometry().setAttribute('position', new T.Float32BufferAttribute(pts, 3));
}

// the two broadside arcs, a unit long: each beam’s wedge, its two edges and its arc
function arcsGeometry() {
  const pts = [];
  for (const beam of [0, Math.PI]) {
    const a0 = beam - BEAM_HALF, a1 = beam + BEAM_HALF;
    pts.push(0, 0, 0, Math.cos(a0), 0, Math.sin(a0), 0, 0, 0, Math.cos(a1), 0, Math.sin(a1));
    for (let i = 0; i < 12; i++) {
      const u0 = a0 + ((a1 - a0) * i) / 12, u1 = a0 + ((a1 - a0) * (i + 1)) / 12;
      pts.push(Math.cos(u0), 0, Math.sin(u0), Math.cos(u1), 0, Math.sin(u1));
    }
  }
  return new T.BufferGeometry().setAttribute('position', new T.Float32BufferAttribute(pts, 3));
}

export function createRtsOverlay({ root, colours = {}, radius, volumeY = 0, reduced = null } = {}) {
  const tint = (hex) => new T.Color(hex ?? 0xffffff);
  const ink = { friendly: tint(colours.friendly), hostile: tint(colours.hostile), imperial: tint(colours.imperial), warning: tint(colours.warning) };
  const isReduced = () => (typeof reduced === 'function' ? !!reduced() : !!reduced);
  const group = new T.Group();
  group.name = 'bridge-tactical-plot';
  group.userData.roomLightExclude = true;
  group.userData.noLightmap = true;
  group.position.y = volumeY;
  root?.add(group);
  const owned = [];
  const own = (x) => (owned.push(x), x);

  const bracket = new T.LineSegments(own(bracketGeometry()), own(new T.LineBasicMaterial(additive({ color: ink.imperial, opacity: 0.95 }))));
  bracket.name = 'plot-selection';
  bracket.visible = false;
  const arcs = new T.LineSegments(own(arcsGeometry()), own(new T.LineBasicMaterial(additive({ color: ink.imperial, opacity: 0.35 }))));
  arcs.name = 'plot-broadside-arcs';
  arcs.visible = false;
  // (each wing: its dashes, two vertices a dash, and its chevron’s two strokes)
  const perWing = DASHES * 2 + 4;
  const orders = lines(MAX_WINGS * perWing, own(new T.LineBasicMaterial(additive({ vertexColors: true, opacity: 0.85 }))), 'plot-orders');
  const perFoe = 2 * ARC_SEGMENTS * 2;
  const bars = lines(MAX_FOES * perFoe, own(new T.LineBasicMaterial(additive({ vertexColors: true, opacity: 0.8 }))), 'plot-bars');
  own(orders.geometry);
  own(bars.geometry);
  // faceted: the plot’s diamond for a wing’s lead is a symbol on the hologram, not a stand-in for the craft
  const marks = new T.InstancedMesh(own(new T.OctahedronGeometry(1, 0)), own(new T.MeshBasicMaterial(additive({ color: ink.friendly, opacity: 0.7 }))), MAX_WINGS);
  marks.name = 'plot-wing-marks';
  marks.count = 0;
  marks.frustumCulled = false;
  const anchor = new T.Object3D();
  anchor.name = 'plot-hover-anchor';
  anchor.visible = false;
  group.add(bracket, arcs, orders, bars, marks, anchor);

  const layout = createLayout();
  const m4 = new T.Matrix4(), q = new T.Quaternion(), p3 = new T.Vector3(), s3 = new T.Vector3();
  const ndc = new T.Vector2(), inv = new T.Matrix4(), ray = new T.Ray();
  const local = { origin: [0, 0, 0], dir: [0, 0, 0] };
  let clock = 0;
  const last = { time: NaN, selected: undefined, maneuver: null, range: NaN, orders: new Array(MAX_WINGS).fill(undefined), arrived: new Array(MAX_WINGS).fill(false) };

  const put = (arr, i, x, y, z) => ((arr[i * 3] = x), (arr[i * 3 + 1] = y), (arr[i * 3 + 2] = z));
  const paint = (arr, i, c) => ((arr[i * 3] = c.r), (arr[i * 3 + 1] = c.g), (arr[i * 3 + 2] = c.b));

  function writeOrders(phase) {
    const pos = orders.geometry.attributes.position.array, col = orders.geometry.attributes.color.array;
    let v = 0;
    for (let w = 0; w < layout.nWings; w++) {
      const s = layout.wings[w];
      if (!s.hasEnd) continue;
      // (an attack is long dashes, a move short dots: the line’s pattern tells the order before its colour)
      const duty = s.order === 'attack' ? 0.6 : 0.22;
      const c = s.order === 'attack' ? ink.hostile : ink.friendly;
      const [ax, ay, az] = s.pos, [bx, by, bz] = s.end;
      for (let i = 0; i < DASHES; i++) {
        const u0 = Math.min(1, (i + phase) / DASHES), u1 = Math.min(1, (i + phase + duty) / DASHES);
        put(pos, v, ax + (bx - ax) * u0, ay + (by - ay) * u0, az + (bz - az) * u0), paint(col, v++, c);
        put(pos, v, ax + (bx - ax) * u1, ay + (by - ay) * u1, az + (bz - az) * u1), paint(col, v++, c);
      }
      if (s.order !== 'move') continue;
      // the waypoint’s chevron, pointing on along the line
      const dx = bx - ax, dz = bz - az, l = Math.hypot(dx, dz) || 1, k = Math.max(0.012, s.r * 1.4);
      const fx = (dx / l) * k, fz = (dz / l) * k;
      put(pos, v, bx - fx - fz, by, bz - fz + fx), paint(col, v++, c);
      put(pos, v, bx, by, bz), paint(col, v++, c);
      put(pos, v, bx - fx + fz, by, bz - fz - fx), paint(col, v++, c);
      put(pos, v, bx, by, bz), paint(col, v++, c);
    }
    orders.geometry.setDrawRange(0, v);
    orders.geometry.attributes.position.needsUpdate = true;
    orders.geometry.attributes.color.needsUpdate = true;
  }

  function writeBars() {
    const pos = bars.geometry.attributes.position.array, col = bars.geometry.attributes.color.array;
    let v = 0;
    for (let f = 0; f < layout.nFoes; f++) {
      const s = layout.foes[f];
      const y = s.pos[1] + s.r * 1.25;
      for (let k = 0; k < 2; k++) {
        const share = k ? s.hull : s.shields;
        const rr = s.r * (k ? 1.15 : 1.35);
        const c = k ? (share < 0.3 ? ink.warning : ink.hostile) : ink.imperial;
        const a0 = Math.PI / 2 + BAR_SPAN / 2;
        for (let i = 0; i < ARC_SEGMENTS; i++) {
          const u0 = a0 - (BAR_SPAN * share * i) / ARC_SEGMENTS, u1 = a0 - (BAR_SPAN * share * (i + 1)) / ARC_SEGMENTS;
          put(pos, v, s.pos[0] + Math.cos(u0) * rr, y, s.pos[2] - Math.sin(u0) * rr), paint(col, v++, c);
          put(pos, v, s.pos[0] + Math.cos(u1) * rr, y, s.pos[2] - Math.sin(u1) * rr), paint(col, v++, c);
        }
      }
    }
    bars.geometry.setDrawRange(0, v);
    bars.geometry.attributes.position.needsUpdate = true;
    bars.geometry.attributes.color.needsUpdate = true;
  }

  function writeMarks() {
    for (let w = 0; w < layout.nWings; w++) {
      const s = layout.wings[w];
      m4.compose(p3.fromArray(s.pos), q, s3.setScalar(Math.max(0.006, s.r * 0.5)));
      marks.setMatrixAt(w, m4);
    }
    marks.count = layout.nWings;
    marks.instanceMatrix.needsUpdate = true;
  }

  // whether anything the plot shows has changed since the last paint (moving dashes are a change)
  function changed(rts, battle, range, crawling) {
    let any = crawling || battle?.time !== last.time || rts.selected !== last.selected || rts.maneuver !== last.maneuver || range !== last.range;
    let i = 0;
    for (const id in rts.wings) {
      if (i >= MAX_WINGS) break;
      const o = rts.wings[id];
      if (o !== last.orders[i] || !!o?.arrived !== last.arrived[i]) any = true;
      last.orders[i] = o;
      last.arrived[i++] = !!o?.arrived;
    }
    last.time = battle?.time;
    last.selected = rts.selected;
    last.maneuver = rts.maneuver;
    last.range = range;
    return any;
  }

  return {
    group,
    anchor,
    layout,
    update(dt = 0, { rts, battle, shipPose, projectPoint, scaleForHull, range } = {}) {
      if (!rts || !shipPose || !projectPoint || !scaleForHull) return false;
      const still = isReduced();
      if (!still) clock += Math.min(Math.max(0, dt), 0.1);
      let crawling = false;
      if (!still) for (const id in rts.wings) if (rts.wings[id] && rts.wings[id].type !== 'escort') crawling = true;
      if (!changed(rts, battle, range, crawling)) return false;
      layOut(layout, { rts, battle, shipPose, project: projectPoint, scaleForHull, range, radius });
      writeOrders(still ? 0 : (clock * CRAWL) % 1);
      writeBars();
      writeMarks();
      const sel = layout.selected;
      bracket.visible = sel.on;
      if (sel.on) bracket.position.fromArray(sel.pos), bracket.scale.setScalar(Math.max(0.018, sel.r * 1.5));
      arcs.visible = layout.broadside;
      arcs.position.fromArray(layout.flagship.pos);
      arcs.scale.setScalar(radius * 0.8);
      return true;
    },
    pick(raycaster, { pointerNdc, camera, height = 1080 } = {}) {
      if (!raycaster || !camera || !pointerNdc) return null;
      raycaster.setFromCamera(ndc.set(pointerNdc.x, pointerNdc.y), camera);
      group.updateWorldMatrix(true, false);
      ray.copy(raycaster.ray).applyMatrix4(inv.copy(group.matrixWorld).invert());
      ray.direction.normalize();
      ray.origin.toArray(local.origin);
      ray.direction.toArray(local.dir);
      const tan = Math.tan(((camera.fov ?? 50) * Math.PI) / 360);
      const perPx = camera.isOrthographicCamera ? () => (camera.top - camera.bottom) / (camera.zoom || 1) / height : (d) => (2 * d * tan) / height;
      const hit = pickPlot(local, layout, { perPx });
      if (!hit) return null;
      const w = group.localToWorld(new T.Vector3().fromArray(hit.at));
      return { kind: hit.kind, id: hit.id, worldAt: w.toArray(), at: hit.at, shipAt: hit.shipAt };
    },
    hover(hit) {
      anchor.visible = !!hit;
      if (hit) anchor.position.fromArray(hit.at);
    },
    dispose() {
      group.parent?.remove(group);
      marks.dispose();
      for (const x of owned) x.dispose();
      owned.length = 0;
    },
  };
}
