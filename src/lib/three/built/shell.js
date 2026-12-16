// The stations’ shared shell: rooms from boxes, doors and windows as
// openings, a hull that wraps whatever rooms were built, a hangar bay’s
// fittings, the field across a mouth, wall panels, name signs and the
// markers over what can be used. The owner’s shared kit (his runner’s
// shell.js, and the floor, decal and sign helpers of his world.js), sum for
// sum, onto the site’s builder and library: every station after Projects is
// built from these. Knows three and no world.
//
// Metres, y up. A room is its inside box { x0, x1, z0, z1, h }. Sides: n the
// z0 face, s z1, w x0, e x1. Walls are T thick and stand outside the box, so
// two rooms that share a door stand 2 T apart.
//
//   T, CLAD, Y0: a wall’s thickness, the hull’s plating over it, the underside of the floor
//   segs(a0, a1, y0, y1, holes) → [[a, b, y0, y1]]: rectangles that cover a wall but for its holes (pure)
//   slab(b, mat, side, B, d0, d1, a0, a1, y0, y1, o?): a slab on one side of a box, d0 … d1 out of its face
//   at(side, B, a, d = 0) → [x, z]: a point `a` along a side, d out of its face (into the room, negative) (pure)
//   faceIn(side) → the turn that faces a +z-facing thing into the room from that side (pure)
//   floor(ctx, Z, mat, x0, x1, z0, z1), decal(Z, tex, w, d, x, z, ry, y, o), sign(ctx, Z, w, h, x, y, z, ry, tex, boost, frame)
//   room(ctx, Z, M, B, o) → B: floor, four walls with their openings, a ceiling (o: open, ceil, cove, coveI,
//     coveIn, skirt, frame, accent, walk, roof); kept on ctx.rooms for hull(); B.y lifts a room onto an upper deck
//     (B.group: the group its pieces stand under)
//   hull(ctx, o) → the outside’s box: plating round every room built, cut for windows and the mouth
//   field(ctx, Z, side, B, h, colour): the energy field across a bay’s mouth
//   bay(ctx, Z, B, o) → { lamps }: a hangar’s trusses, piers, pads (o.pads, largest first), guide line and beacons
//   drawPanel(c, w, h, p); panel(ctx, Z, side, B, a, y, w, h, p, o) → a framed, lit panel on a wall, usable
//   nameSign(ctx, Z, x, y, z, ry, w, h, title, sub, accent): a two-line lit sign
//   departures(ctx, Z, side, B, a, y, accent, o) → the board of the six stations every bay carries
//   markers(ctx): a ring over every usable thing (once every hot() is made)
//   spot(p, t, i, o), point(p, i, o): a room’s lamps for the pool, from plain numbers (pure)
//
// What differs from his, each said where it is: ctx.walk takes his walkable
// rectangles (his runner’s camera; the site’s walker reads the plan); a
// marker is put in the station’s own frame, where whoever stages it has
// turned it; a panel says which words it shows (`p.slot`), so the dock can
// open its card.

import * as THREE from 'three';
import { createBuilder, boxGeo, mesh } from './builder';
import { glow, screenMat } from './library';
import { canvasTex, paintDecal, wrapText, FONT_D, FONT_M } from './signs';
import { seeded } from './paint';
import { hot, TAU } from './hot';

export const T = 0.6,
  CLAD = 0.35,
  Y0 = -1.2;
const SIDES = ['n', 's', 'w', 'e'],
  NS = (s) => s === 'n' || s === 's';

/** Rectangles [a, b, y0, y1] that cover a wall minus its holes ({ a, b, y0, y1 }). */
export function segs(a0, a1, y0, y1, holes) {
  const out = [];
  let c = a0;
  for (const h of holes.slice().sort((p, q) => p.a - q.a)) {
    const a = Math.max(a0, h.a, c),
      b = Math.min(a1, h.b);
    if (b <= a) continue;
    if (a > c) out.push([c, a, y0, y1]);
    if ((h.y0 || 0) > y0) out.push([a, b, y0, Math.min(h.y0, y1)]);
    if (h.y1 < y1) out.push([a, b, Math.max(h.y1, y0), y1]);
    c = b;
  }
  if (c < a1) out.push([c, a1, y0, y1]);
  return out.filter((r) => r[1] - r[0] > 0.01 && r[3] - r[2] > 0.01);
}
/** A slab on one side of a box, from depth d0 to d1 outward of the interior face. */
export function slab(b, mat, side, B, d0, d1, a0, a1, y0, y1, o) {
  if (a1 - a0 < 0.01 || y1 - y0 < 0.01) return;
  if (side === 'n') b.bb(mat, a0, a1, y0, y1, B.z0 - d1, B.z0 - d0, o);
  else if (side === 's') b.bb(mat, a0, a1, y0, y1, B.z1 + d0, B.z1 + d1, o);
  else if (side === 'w') b.bb(mat, B.x0 - d1, B.x0 - d0, y0, y1, a0, a1, o);
  else b.bb(mat, B.x1 + d0, B.x1 + d1, y0, y1, a0, a1, o);
}
/** World [x, z] of a point `a` along a side, `d` outward of the interior face (negative = into the room). */
export function at(side, B, a, d = 0) {
  return side === 'n' ? [a, B.z0 - d] : side === 's' ? [a, B.z1 + d] : side === 'w' ? [B.x0 - d, a] : [B.x1 + d, a];
}
/** Rotation that turns a +z-facing object to face into the room from that side. */
export const faceIn = (side) => (side === 'n' ? 0 : side === 's' ? Math.PI : side === 'w' ? Math.PI / 2 : -Math.PI / 2);

// ── his world.js’s helpers, which every room uses ──
export function floor(ctx, Z, mat, x0, x1, z0, z1) {
  const w = x1 - x0,
    d = z1 - z0,
    g = new THREE.PlaneGeometry(w, d),
    t = mat.userData.tile || 2,
    uv = g.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, (x0 + uv.getX(i) * w) / t, (z0 + (1 - uv.getY(i)) * d) / t);
  const m = mesh(Z.group, g, mat, (x0 + x1) / 2, 0, (z0 + z1) / 2, { rx: -Math.PI / 2, cast: false, recv: true });
  ctx.floors.push(m);
  return m;
}
export function decal(Z, tex, w, d, x, z, ry = 0, y = 0.006, opts = {}) {
  const m = new THREE.MeshStandardMaterial({ map: tex, transparent: true, roughness: opts.rough ?? 0.62, metalness: 0, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4, opacity: opts.opacity ?? 1 });
  const g = new THREE.PlaneGeometry(w, d);
  g.rotateX(-Math.PI / 2);
  const o = mesh(Z.group, g, m, x, y, z, { ry, cast: false, recv: true });
  o.renderOrder = 2;
  return o;
}
// Self-lit sign on a dark backing plate. ry = 0 faces +z.
export function sign(ctx, Z, w, h, x, y, z, ry, tex, boost = 1.5, frame = true) {
  const g = new THREE.Group();
  g.position.set(x, y, z);
  g.rotation.y = ry;
  Z.group.add(g);
  if (frame) mesh(g, new THREE.BoxGeometry(w + 0.16, h + 0.16, 0.08), ctx.L.blackMetal, 0, 0, -0.05, { cast: false });
  const s = mesh(g, new THREE.PlaneGeometry(w, h), screenMat(tex, boost, { transparent: false, side: THREE.FrontSide }), 0, 0, 0);
  s.material.depthWrite = true;
  return g;
}

/**
 * Build a room: floor, four walls with openings, ceiling. opts:
 *   open: { n|s|w|e: [{ a, b, y0?, y1, kind: 'door' | 'hole' | 'window' | 'mouth', accent? }] }
 *     door: this room builds the lining through both walls; the room beyond declares the same span as 'hole'.
 *   ceil: false to leave the top open (the station builds its own), cove: colour of the perimeter light slot,
 *   skirt: material of the skirting, frame: material of door and window frames, walk: false to keep it out of the walk map.
 */
export function room(ctx, Z0, M, B, o = {}) {
  // (a room on an upper deck: B.y is its floor, its pieces under a group lifted to it)
  let Z = Z0;
  if (B.y) {
    const g = new THREE.Group();
    g.position.y = B.y;
    Z0.group.add(g);
    Z = { name: Z0.name, group: g };
  }
  const L = ctx.L,
    b = createBuilder(Z.group),
    H = B.h,
    open = o.open || {},
    fr = o.frame || L.brushedDark;
  const walk = ctx.walk ?? (ctx.walk = []);
  floor(ctx, Z, M.floor, B.x0, B.x1, B.z0, B.z1);
  for (const side of SIDES) {
    const ns = NS(side),
      a0 = ns ? B.x0 - T : B.z0,
      a1 = ns ? B.x1 + T : B.z1,
      holes = open[side] || [];
    for (const [a, e, ya, yb] of segs(a0, a1, 0, H, holes)) slab(b, M.wall, side, B, 0, T, a, e, ya, yb);
    if (o.skirt)
      for (const [a, e] of segs(
        ns ? B.x0 : B.z0,
        ns ? B.x1 : B.z1,
        0,
        0.14,
        holes.filter((h) => !(h.y0 > 0)).map((h) => ({ a: h.a, b: h.b, y0: 0, y1: 9 })),
      ))
        slab(b, o.skirt, side, B, -0.03, 0, a, e, 0, 0.14);
    for (const h of holes) {
      const y0 = h.y0 || 0,
        w = h.b - h.a;
      if (h.kind === 'door') {
        // lining through this wall and the neighbour's, a threshold, a lit header
        slab(b, fr, side, B, -0.06, 2 * T + 0.06, h.a - 0.14, h.a, 0, h.y1 + 0.14);
        slab(b, fr, side, B, -0.06, 2 * T + 0.06, h.b, h.b + 0.14, 0, h.y1 + 0.14);
        slab(b, fr, side, B, -0.06, 2 * T + 0.06, h.a, h.b, h.y1, h.y1 + 0.14);
        slab(b, L.brushedDark, side, B, 0, 2 * T, h.a, h.b, -0.12, 0.002, { cast: false });
        const ac = glow(h.accent ?? o.accent ?? 0xffe2b0, 3.2);
        slab(b, ac, side, B, 0.2, 2 * T - 0.2, h.a + 0.25, h.b - 0.25, h.y1 - 0.012, h.y1 + 0.002);
        for (const d of [-0.08, 2 * T + 0.05]) slab(b, ac, side, B, d, d + 0.03, h.a + 0.3, h.b - 0.3, h.y1 + 0.2, h.y1 + 0.24);
        if (o.walk !== false) {
          const [xa, za] = at(side, B, h.a + 0.45, -1),
            [xb, zb] = at(side, B, h.b - 0.45, 2 * T + 1);
          walk.push([Math.min(xa, xb), Math.max(xa, xb), Math.min(za, zb), Math.max(za, zb)]);
        }
      } else if (h.kind === 'window') {
        slab(b, fr, side, B, -0.05, T + 0.05, h.a - 0.12, h.b + 0.12, y0 - 0.12, y0);
        slab(b, fr, side, B, -0.05, T + 0.05, h.a - 0.12, h.b + 0.12, h.y1, h.y1 + 0.12);
        const n = Math.max(1, Math.round(w / (h.pitch || 4)));
        for (let k = 0; k <= n; k++) {
          const a = h.a + (w * k) / n;
          slab(b, fr, side, B, 0.05, T - 0.05, a - 0.07, a + 0.07, y0, h.y1);
        }
        const [gx, gz] = at(side, B, (h.a + h.b) / 2, T / 2),
          gl = mesh(Z.group, new THREE.PlaneGeometry(w, h.y1 - y0), L.glass, gx, (y0 + h.y1) / 2, gz, { ry: faceIn(side), cast: false, recv: false });
        ctx.noAO.push(gl);
      }
    }
  }
  if (o.ceil !== false) b.bb(M.ceil, B.x0 - T, B.x1 + T, H, H + T, B.z0 - T, B.z1 + T);
  if (o.cove) {
    const g = glow(o.cove, o.coveI ?? 4.5),
      m = o.coveIn ?? 1.4,
      cx = (B.x0 + B.x1) / 2,
      cz = (B.z0 + B.z1) / 2,
      w = B.x1 - B.x0 - 2 * m,
      d = B.z1 - B.z0 - 2 * m;
    for (const s of [-1, 1]) {
      b.box(g, w, 0.05, 0.16, cx, H - 0.03, cz + (s * d) / 2);
      b.box(g, 0.16, 0.05, d, cx + (s * w) / 2, H - 0.03, cz);
    }
  }
  b.finish();
  if (o.walk !== false) walk.push([B.x0 + 0.7, B.x1 - 0.7, B.z0 + 0.7, B.z1 - 0.7]);
  B.open = open;
  (ctx.rooms || (ctx.rooms = [])).push({ Z: Z0, B, open, roof: o.roof !== false });
  B.group = Z.group;
  return B;
}

/** Hull cladding round every room that `room()` built: plating on each face that is not against another room, cut for windows and the bay mouth. */
export function hull(ctx, o = {}) {
  const { L } = ctx,
    G = ctx.zones.ext.group,
    b = createBuilder(G),
    P = o.plate || L.plating,
    D = o.dark || L.platingDark,
    R = seeded(o.seed || 77),
    rooms = ctx.rooms,
    port = glow(o.port ?? 0xffe1b0, 2.6);
  const ext = { x0: 1e9, x1: -1e9, z0: 1e9, z1: -1e9, y1: 0 },
    O = T + CLAD;
  for (const r of rooms) {
    const B = r.B,
      by = B.y || 0, // (a room on an upper deck is clad from the keel up)
      top = by + B.h + O;
    ext.x0 = Math.min(ext.x0, B.x0 - O);
    ext.x1 = Math.max(ext.x1, B.x1 + O);
    ext.z0 = Math.min(ext.z0, B.z0 - O);
    ext.z1 = Math.max(ext.z1, B.z1 + O);
    ext.y1 = Math.max(ext.y1, top);
    for (const side of SIDES) {
      const ns = NS(side),
        a0 = (ns ? B.x0 : B.z0) - O,
        a1 = (ns ? B.x1 : B.z1) + O;
      const holes = (r.open[side] || []).filter((h) => h.kind === 'window' || h.kind === 'mouth').map((h) => ({ a: h.a, b: h.b, y0: by + (h.y0 || 0), y1: by + h.y1, own: h }));
      for (const n of rooms) {
        if (n === r) continue;
        const N = n.B;
        const face = side === 'n' ? B.z0 - N.z1 : side === 's' ? N.z0 - B.z1 : side === 'w' ? B.x0 - N.x1 : N.x0 - B.x1;
        if (face < -0.01 || face > 2 * T + 0.15) continue;
        const na = (ns ? N.x0 : N.z0) - O,
          nb = (ns ? N.x1 : N.z1) + O;
        if (nb <= a0 || na >= a1) continue;
        holes.push({ a: na, b: nb, y0: Y0 - 1, y1: (N.y || 0) + N.h + O });
      }
      holes.sort((p, q) => p.a - q.a);
      const flat = []; // neighbours may overlap one another: merge by taking the tallest cover
      for (const h of holes) {
        const l = flat[flat.length - 1];
        if (l && h.a < l.b - 0.01) {
          if (h.own || l.own) {
            if (h.b > l.b) flat.push({ ...h, a: l.b });
          } else {
            l.y1 = Math.max(l.y1, h.y1);
            l.b = Math.max(l.b, h.b);
          }
        } else flat.push({ ...h });
      }
      for (const [a, e, ya, yb] of segs(a0, a1, Y0, top, flat)) {
        slab(b, P, side, B, T, O, a, e, ya, yb);
        if (o.ports !== false && e - a > 5 && yb - ya > 4)
          for (let y = ya + 2.4; y < yb - 1.2; y += 3.6)
            for (let q = a + 1.8; q < e - 1.8; q += 3) if (R() < (o.portP ?? 0.28)) slab(b, port, side, B, O, O + 0.03, q - 0.55, q + 0.55, y, y + 0.5, { cast: false });
        if (o.ribs !== false && e - a > 9) for (let q = a + 4.5; q < e - 2; q += 9) slab(b, D, side, B, O, O + 0.4, q - 0.3, q + 0.3, ya, yb);
      }
      for (const h of r.open[side] || []) {
        const y0 = by + (h.y0 || 0);
        if (h.kind === 'window') {
          slab(b, D, side, B, O, O + 0.3, h.a - 0.5, h.b + 0.5, y0 - 0.5, y0 - 0.1);
          slab(b, D, side, B, O, O + 0.3, h.a - 0.5, h.b + 0.5, by + h.y1 + 0.1, by + h.y1 + 0.5);
        }
        if (h.kind === 'mouth') {
          for (const q of [h.a - 1.6, h.b + 0.1]) slab(b, D, side, B, O, O + 0.8, q, q + 1.5, Y0, h.y1 + 1.6);
          slab(b, D, side, B, O, O + 0.8, h.a - 0.9, h.b + 0.9, h.y1 + 0.6, h.y1 + 2.2);
          for (let y = 1; y < h.y1; y += 2.2) for (const q of [h.a - 0.85, h.b + 0.85]) slab(b, glow(0xbfe8ff, 5), side, B, O + 0.8, O + 0.86, q - 0.08, q + 0.08, y, y + 0.7, { cast: false });
          for (let q = h.a + 1; q <= h.b - 1; q += 3) slab(b, glow(o.accent ?? 0xffb454, 5), side, B, O + 0.8, O + 0.86, q - 0.35, q + 0.35, h.y1 + 1.3, h.y1 + 1.46, { cast: false });
          slab(b, D, side, B, O, O + 6, h.a - 1.5, h.b + 1.5, -1.6, -0.02); // apron under the mouth
        }
      }
    }
    if (r.roof) {
      b.bb(P, B.x0 - O, B.x1 + O, by + B.h + T, top, B.z0 - O, B.z1 + O);
      const n = Math.round((((B.x1 - B.x0) * (B.z1 - B.z0)) / 36) * (o.greeble ?? 1));
      for (let i = 0; i < n; i++) {
        const w = 1 + R() * 3.2,
          d = 1 + R() * 3.2,
          h = 0.18 + R() * 0.7,
          x = B.x0 + w / 2 + R() * (B.x1 - B.x0 - w),
          z = B.z0 + d / 2 + R() * (B.z1 - B.z0 - d),
          t = R();
        if (o.keepOff && o.keepOff(x, z, r)) continue;
        if (t < 0.13) b.cyl(L.foil, 0.5 + R() * 0.5, 1.6 + R() * 2.2, x, top + 0.65, z, { rz: Math.PI / 2, ry: R() < 0.5 ? 0 : Math.PI / 2, seg: 16 });
        else if (t < 0.2) {
          b.cyl(D, 0.35, 1.2 + R(), x, top + 0.6, z, { seg: 12 });
          b.geo(L.steel, new THREE.SphereGeometry(0.38, 16, 12), x, top + 1.3, z);
        } else b.box(t < 0.6 ? P : D, w, h, d, x, top + h / 2, z);
      }
    }
    b.bb(D, B.x0 - O, B.x1 + O, -1.6, Y0, B.z0 - O, B.z1 + O);
  }
  b.finish();
  return ext;
}

/** The energy field across a bay mouth. Faces along the side's outward normal. */
export function field(ctx, Z, side, B, h, colour = [0.35, 0.75, 1]) {
  const w = h.b - h.a,
    ht = h.y1 - (h.y0 || 0),
    [x, z] = at(side, B, (h.a + h.b) / 2, T * 0.5);
  const m = new THREE.Mesh(
    new THREE.PlaneGeometry(w, ht),
    new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      uniforms: { uTime: { value: 0 }, uSize: { value: new THREE.Vector2(w, ht) }, uCol: { value: new THREE.Vector3(...colour) } },
      vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 ); }',
      fragmentShader: /* glsl */ `
      uniform float uTime; uniform vec2 uSize; uniform vec3 uCol; varying vec2 vUv;
      float hexd( vec2 p ) { p = abs( p ); return max( dot( p, vec2( 0.5, 0.866 ) ), p.x ); }
      void main() {
        vec2 p = vUv * uSize * 1.1, r = vec2( 1.0, 1.732 ), h = r * 0.5;
        vec2 a = mod( p, r ) - h, bb = mod( p - h, r ) - h; vec2 g = dot( a, a ) < dot( bb, bb ) ? a : bb;
        float edge = smoothstep( 0.44, 0.5, hexd( g ) );
        vec2 e = min( vUv, 1.0 - vUv ); float border = smoothstep( 0.04, 0.0, min( e.x * 2.7, e.y ) );
        float wave = 0.5 + 0.5 * sin( vUv.y * 26.0 - uTime * 1.3 + sin( vUv.x * 9.0 ) );
        float aa = edge * ( 0.004 + 0.012 * wave * wave ) + border * 0.35 + 0.004;
        gl_FragColor = vec4( uCol * aa * 1.6, 1.0 );
      }`,
    }),
  );
  m.position.set(x, (h.y1 + (h.y0 || 0)) / 2, z);
  m.rotation.y = faceIn(side);
  Z.group.add(m);
  ctx.noAO.push(m);
  Z.tick.push((t) => {
    m.material.uniforms.uTime.value = t;
  });
  return m;
}

/**
 * A hangar bay's fittings inside a room already built by room(): roof trusses with light bars, wall piers, the pad,
 * a guide line from the pad to the way in, mouth beacons, the station's sign. opts: { mouth: side, way: side, pad: [x, z], padR, name, sub, accent, truss, pier }.
 */
export function bay(ctx, Z, B, o) {
  const L = ctx.L,
    b = createBuilder(Z.group),
    acc = o.accent ?? 0xffb454,
    H = B.h,
    cx = (B.x0 + B.x1) / 2,
    cz = (B.z0 + B.z1) / 2,
    W = B.x1 - B.x0,
    Dp = B.z1 - B.z0;
  const truss = o.truss || L.hull,
    pier = o.pier || L.hull,
    lamp = glow(o.lamp ?? 0xfff0dc, 5);
  // trusses across x every ~7 m (or o.pitch), each carrying two light bars; a wide bay carries more bars, not bigger ones
  const n = Math.max(2, Math.round(Dp / (o.pitch || 7))),
    lamps = [],
    bars = Math.max(1, Math.round(W / 36));
  for (let k = 0; k < n; k++) {
    const z = B.z0 + (Dp * (k + 0.5)) / n;
    b.box(truss, W, 0.5, 0.4, cx, H - 0.55, z).box(truss, W, 0.16, 0.7, cx, H - 0.26, z).box(truss, W, 0.16, 0.7, cx, H - 0.86, z);
    for (let x = B.x0 + 2; x < B.x1 - 1; x += 4) b.box(truss, 0.12, 0.7, 0.12, x, H - 0.56, z + 0.2, { rz: (Math.round(x) % 8 ? 1 : -1) * 0.5 });
    for (let q = 0; q < 2 * bars; q++) {
      const x = cx + W * ((q + 0.5) / (2 * bars) - 0.5) * 0.88;
      b.box(L.blackMetal, 5.2, 0.22, 1.5, x, H - 1.06, z).box(lamp, 4.8, 0.04, 1.2, x, H - 1.19, z);
      lamps.push([x, H - 1.2, z]);
    }
  }
  for (const s of [-1, 1])
    for (let k = 0; k <= n; k++) {
      const z = B.z0 + (Dp * k) / n;
      if (k > 0 && k < n) b.box(pier, 0.7, H, 0.9, cx + s * (W / 2 - 0.35), H / 2, z);
    }
  for (const s of [-1, 1]) b.box(L.brushedDark, 0.5, 0.5, Dp, cx + s * (W / 2 - 1), H - 1.6, cz);
  // pads: a painted ring with the bay's name (or the pad's number), lit studs round it. o.pads = [{ id, centre, radius, sub? }], largest first
  const pads = o.pads || [{ id: '01', centre: o.pad, radius: o.padR || 9 }],
    hx = '#' + new THREE.Color(acc).getHexString();
  pads.forEach((Pd, pi) => {
    const [px, pz] = Pd.centre,
      pr = Pd.radius,
      nm = pi ? `PAD ${Pd.id}` : o.name,
      sb = pi ? Pd.sub || `${Math.round(pr / 0.55)} M HULLS AND UNDER` : o.sub;
    const pad = paintDecal(
      1024,
      1024,
      (c, w) => {
        c.translate(w / 2, w / 2);
        c.strokeStyle = hx;
        c.lineWidth = 26;
        c.beginPath();
        c.arc(0, 0, 470, 0, 7);
        c.stroke();
        c.lineWidth = 8;
        c.beginPath();
        c.arc(0, 0, 420, 0, 7);
        c.stroke();
        c.strokeStyle = '#e8e4da';
        c.lineWidth = 10;
        for (let k = 0; k < 4; k++) {
          c.save();
          c.rotate((k * Math.PI) / 2 + Math.PI / 4);
          c.beginPath();
          c.moveTo(0, 300);
          c.lineTo(0, 405);
          c.stroke();
          c.restore();
        }
        c.fillStyle = '#e8e4da';
        c.textAlign = 'center';
        c.textBaseline = 'middle';
        let fs = 150;
        c.font = `700 ${fs}px ${FONT_D}`;
        while (c.measureText(nm.toUpperCase()).width > 730 && fs > 60) {
          fs -= 4;
          c.font = `700 ${fs}px ${FONT_D}`;
        }
        c.fillText(nm.toUpperCase(), 0, -10);
        c.font = `600 46px ${FONT_M}`;
        c.fillStyle = hx;
        c.fillText((sb || 'PAD 01').toUpperCase(), 0, 110);
      },
      0.5,
      (o.seed || 9) + pi,
    );
    decal(Z, pad, pr * 2, pr * 2, px, pz, o.padRy || 0);
    const ns = Math.max(16, Math.round((pr * TAU) / 3));
    for (let k = 0; k < ns; k++) {
      const a = (k * TAU) / ns;
      b.cyl(L.blackMetal, 0.16, 0.04, px + Math.cos(a) * (pr + 0.5), 0.02, pz + Math.sin(a) * (pr + 0.5), { seg: 12 });
      b.cyl(glow(acc, 4), 0.09, 0.02, px + Math.cos(a) * (pr + 0.5), 0.045, pz + Math.sin(a) * (pr + 0.5), { seg: 12, cast: false });
    }
  });
  const [px, pz] = pads[0].centre,
    pr = pads[0].radius;
  // guide line: dashes from the pad's edge to the way in
  const way = ((B.open && B.open[o.way]) || []).find((h) => h.kind === 'door' || h.kind === 'hole'),
    wa = way ? (way.a + way.b) / 2 : cx,
    [wx, wz] = at(o.way, B, wa, -1.2),
    dx = wx - px,
    dz = wz - pz,
    len = Math.hypot(dx, dz),
    ry = Math.atan2(dx, dz);
  for (let d = pr + 1.6; d < len; d += 1.5) b.box(glow(acc, 3), 0.14, 0.012, 0.8, px + (dx / len) * d, 0.008, pz + (dz / len) * d, { ry, cast: false });
  // beacons either side of the mouth, turning
  const mo = ((B.open && B.open[o.mouth]) || []).find((h) => h.kind === 'mouth');
  if (mo)
    for (const a of [mo.a - 0.9, mo.b + 0.9]) {
      const [x, z] = at(o.mouth, B, a, -0.7);
      b.box(L.blackMetal, 0.5, 0.3, 0.5, x, mo.y1 * 0.62, z);
      const m = mesh(Z.group, new THREE.CylinderGeometry(0.16, 0.16, 0.3, 16), new THREE.MeshBasicMaterial({ color: 0xffa030 }), x, mo.y1 * 0.62 + 0.3, z, { cast: false });
      Z.tick.push((t) => {
        const k = 0.5 + 0.5 * Math.sin(t * 3.2 + a);
        m.material.color.setRGB(6 * k + 0.5, 2.4 * k + 0.2, 0.3 * k);
      });
    }
  b.finish();
  return { lamps };
}

// ── wall panels ──
/** Draw the standard information panel: kicker, title, optional sub, chips, lines, foot. */
export function drawPanel(c, w, h, p) {
  const ac = p.accent || '#ffd27a',
    dark = p.light ? '#f3efe6' : '#070a0e',
    ink = p.light ? '#16181c' : '#f2f6fa',
    soft = p.light ? '#4b4f57' : '#c6d2de',
    m = Math.round(w * 0.055);
  c.fillStyle = dark;
  c.fillRect(0, 0, w, h);
  c.fillStyle = ac;
  c.fillRect(0, 0, w, Math.max(8, h * 0.012));
  let y = m + 44;
  c.textBaseline = 'alphabetic';
  c.textAlign = 'left';
  let size = Math.round(w * (p.big || 0.082));
  c.font = `700 ${size}px ${FONT_D}`;
  while (c.measureText(p.title).width > w - 2 * m && size > 30) {
    size -= 3;
    c.font = `700 ${size}px ${FONT_D}`;
  }
  if (p.kicker) {
    c.fillStyle = ac;
    c.font = `500 ${Math.round(w * 0.028)}px ${FONT_M}`;
    c.fillText(p.kicker.toUpperCase(), m, y);
    y += Math.round(Math.max(w * 0.085, size * 0.8 + w * 0.022));
  }
  c.font = `700 ${size}px ${FONT_D}`;
  c.fillStyle = ink;
  c.fillText(p.title, m, y);
  y += Math.round(size * 0.62);
  if (p.sub) {
    c.fillStyle = ac;
    c.font = `600 ${Math.round(w * 0.036)}px ${FONT_D}`;
    y = wrapText(c, p.sub, m, y + 12, w - 2 * m, Math.round(w * 0.046)) + 8;
  }
  if (p.chips && p.chips.length) {
    const cs = p.chip || 0.027;
    c.font = `500 ${Math.round(w * cs)}px ${FONT_M}`;
    let x = m;
    const ch = Math.round(w * cs * 1.7);
    y += 14;
    for (const s of p.chips) {
      const tw = c.measureText(s).width + 26;
      if (x + tw > w - m) {
        x = m;
        y += ch + 10;
      }
      c.strokeStyle = ac;
      c.globalAlpha = 0.7;
      c.lineWidth = 2;
      c.strokeRect(x, y, tw, ch);
      c.globalAlpha = 1;
      c.fillStyle = soft;
      c.fillText(s, x + 13, y + ch * 0.7);
      x += tw + 10;
    }
    y += ch + 30;
  }
  y += 26;
  c.font = `500 ${Math.round(w * (p.body || 0.034))}px ${FONT_D}`;
  const lh = Math.round(w * (p.body || 0.034) * 1.32);
  for (const l of p.lines || []) {
    if (p.bullets !== false) {
      c.fillStyle = ac;
      c.fillRect(m, y - lh * 0.48, 11, 11);
    }
    c.fillStyle = soft;
    y = wrapText(c, l, m + (p.bullets !== false ? 30 : 0), y, w - 2 * m - 30, lh) + Math.round(lh * 0.45);
  }
  if (p.foot) {
    c.fillStyle = ac;
    c.globalAlpha = 0.85;
    c.font = `500 ${Math.round(w * 0.024)}px ${FONT_M}`;
    c.fillText(p.foot, m, h - m * 0.7);
    c.globalAlpha = 1;
  }
}
/**
 * A framed, back-lit information panel on a wall, usable: E opens its card in the HUD.
 * `p` is the drawPanel info plus { card: { kicker, title, sub, stack, lines, links } } for the HUD, and on the site
 * `slot`: which of the station’s words (places/homeWords.js) its card is, so the dock opens that card.
 */
export function panel(ctx, Z, side, B, a, y, w, h, p, o = {}) {
  const L = ctx.L,
    [x, z] = at(side, B, a, -0.05),
    g = new THREE.Group();
  g.position.set(x, y, z);
  g.rotation.y = faceIn(side);
  Z.group.add(g);
  const cw = o.res || 1024,
    ch = Math.round((cw * h) / w),
    tex = o.tex || canvasTex(cw, ch, (c) => drawPanel(c, cw, ch, p));
  mesh(g, boxGeo(w + 0.16, h + 0.16, 0.09), o.frame || L.blackMetal, 0, 0, 0, { cast: false });
  mesh(g, new THREE.BoxGeometry(w + 0.16, 0.03, 0.03), glow(p.accent || 0xffd27a, 3), 0, -h / 2 - 0.1, 0.05, { cast: false });
  const s = mesh(g, new THREE.PlaneGeometry(w, h), screenMat(tex, o.boost ?? 1.2, { transparent: false, side: THREE.FrontSide }), 0, 0, 0.05);
  s.material.depthWrite = true;
  if (p.card !== false || o.fn) {
    const card = p.card || { kicker: p.kicker || '', title: p.title, sub: p.sub, stack: p.chips || [], lines: p.lines || [] };
    const it = hot(ctx, Z.name, g, [w, h, 0.5], [0, 0, 0.2], o.label || `Read: ${p.title}`, () => (o.fn ? o.fn() : ctx.act.card({ accent: p.accent || '#ffd27a', stack: [], lines: [], ...card })), o.range || 8, [0, h / 2 + 0.32, 0.1]);
    if (p.slot) it.userData.hot.slot = p.slot;
  }
  return g;
}
/** A hanging or wall sign: two lines, lit. */
export function nameSign(ctx, Z, x, y, z, ry, w, h, title, sub, accent = '#ffd27a') {
  const tex = canvasTex(1024, Math.round((1024 * h) / w), (c, cw, ch) => {
    c.fillStyle = '#06090d';
    c.fillRect(0, 0, cw, ch);
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    let size = Math.round(ch * (sub ? 0.46 : 0.6));
    c.font = `700 ${size}px ${FONT_D}`;
    while (c.measureText(title.toUpperCase()).width > cw * 0.9 && size > 20) {
      size -= 2;
      c.font = `700 ${size}px ${FONT_D}`;
    }
    c.fillStyle = accent;
    c.fillText(title.toUpperCase(), cw / 2, ch * (sub ? 0.4 : 0.52));
    if (sub) {
      c.fillStyle = '#d6dde6';
      c.font = `500 ${Math.round(ch * 0.17)}px ${FONT_M}`;
      c.fillText(sub, cw / 2, ch * 0.78);
    }
  });
  return sign(ctx, Z, w, h, x, y, z, ry, tex, 1.4);
}

/**
 * The departures board every bay carries: the six stations, and the way to them. ctx.stations: [{ id, name, what,
 * accent, built }] (whoever stages the station gives them: ./stage’s `stations`), ctx.station.id the one docked here.
 * o: { w, frame, slot } (slot: the site’s words its card is, places/homeWords.js’s).
 */
export function departures(ctx, Z, side, B, a, y, accent, o = {}) {
  const rows = (ctx.stations || []).map((s) => [s.name, s.what.split(':')[0], s.id === ctx.station?.id ? 'DOCKED HERE' : s.built ? 'OPEN' : 'BEING BUILT', s.accent]);
  const board = canvasTex(1280, 720, (c, w, h) => {
    c.fillStyle = '#07090c';
    c.fillRect(0, 0, w, h);
    c.fillStyle = accent;
    c.fillRect(0, 0, w, 10);
    c.font = `700 62px ${FONT_D}`;
    c.fillStyle = '#f4efe2';
    c.fillText('DEPARTURES', 50, 96);
    c.font = `500 24px ${FONT_M}`;
    c.fillStyle = accent;
    c.fillText('THE HOME SYSTEM · SIX STATIONS, ONE FOR EACH PAGE', 52, 138);
    rows.forEach((r, i) => {
      const yy = 214 + i * 82;
      c.fillStyle = i % 2 ? '#0d1116' : '#11161d';
      c.fillRect(40, yy - 52, w - 80, 72);
      c.fillStyle = r[3];
      c.fillRect(40, yy - 52, 10, 72);
      c.font = `700 46px ${FONT_D}`;
      c.fillStyle = '#f4efe2';
      c.fillText(r[0].toUpperCase(), 76, yy);
      c.font = `500 24px ${FONT_M}`;
      c.fillStyle = '#aab4c0';
      c.fillText(r[1].toUpperCase(), 470, yy - 6);
      c.textAlign = 'right';
      c.fillStyle = r[2] === 'BEING BUILT' ? '#7d8794' : r[3];
      c.fillText(r[2], w - 64, yy - 6);
      c.textAlign = 'left';
    });
  });
  return panel(ctx, Z, side, B, a, y, o.w || 6.6, (o.w || 6.6) * 0.5625, { title: 'Departures', accent, slot: o.slot }, { tex: board, label: 'Pick a station', fn: () => ctx.act.stations(), range: 22, res: 1280, frame: o.frame });
}

/** Floating ring markers over everything usable. Call once, after every hot() exists. */
export function markers(ctx) {
  const tex = canvasTex(128, 128, (c) => {
    c.clearRect(0, 0, 128, 128);
    c.strokeStyle = '#fff';
    c.lineWidth = 7;
    c.beginPath();
    c.arc(64, 64, 44, 0, 7);
    c.stroke();
    c.fillStyle = '#fff';
    c.beginPath();
    c.arc(64, 64, 15, 0, 7);
    c.fill();
  });
  const v = new THREE.Vector3();
  for (const h of ctx.hots) {
    if (h.userData.hot.marker) continue;
    const m = new THREE.SpriteMaterial({ map: tex, color: 0x9fdcff, transparent: true, depthWrite: false, opacity: 0 }),
      s = new THREE.Sprite(m),
      p = h.geometry.parameters;
    h.updateWorldMatrix(true, false);
    const off = h.userData.hot.markOff;
    if (off) s.position.set(off[0], off[1], off[2]).applyMatrix4(h.matrixWorld);
    else {
      s.position.copy(v.set(0, 0, 0).applyMatrix4(h.matrixWorld));
      s.position.y += Math.min(p.height / 2 + 0.28, 2.4);
    }
    s.scale.setScalar(0.2);
    s.renderOrder = 5;
    // (found in the world; kept where the station is, which whoever stages it may have turned and moved)
    ctx.scene.updateWorldMatrix(true, false);
    ctx.scene.worldToLocal(s.position);
    ctx.scene.add(s);
    ctx.noAO.push(s);
    ctx.noProbe.push(s);
    h.userData.hot.marker = s;
  }
}

/** Light rig entries from plain numbers, so station files stay short. */
export const spot = (p, t, i, o = {}) => ({ p, t, c: o.c ?? 0xfff1de, i, a: o.a ?? 0.7, pen: o.pen ?? 0.8, d: o.d ?? 16 });
export const point = (p, i, o = {}) => ({ p, c: o.c ?? 0xfff1de, i, d: o.d ?? 12 });
