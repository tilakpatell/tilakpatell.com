// The cruiser's cockpit, finer (./cruiser.js builds the rest, and its node
// twin builds this the same way): still the show's look, flat colours and
// dark lines, only more of the right shapes. On the dash: seams between its
// panels, bolts round its edge, a bank of toggles each under a flip-up guard
// with a lamp over it and a label under it, three big push buttons on
// Morty's side, a strip of lamps along the lip that blink by turns, a round
// scope in a pod over the wheel and a pod of gauges beside it (both reading
// the flight, ten times a second at most), the squiggle screen framed, and
// a sheen on all their glass. Between the seats a pedestal with the
// throttle on it, a T-handle that goes forward with the speed and past the
// stop into the boost; a cradle on the dash for the portal gun while you
// fly. On the wheel, grip wraps worn pale where hands go and a button on
// the hub. Through the glass, panel lines and vents on the hood, bolts round
// the cabin's rim, chrome rings round the headlamps. With `rich`, the seats'
// tuck-and-roll and piping, and conduit clamped along the tub's walls.
//
// Each kind is one draw however many there are: everything that stands
// still is merged by material (the small coloured things on one material by
// their vertex colours), and what moves (the throttle, the wheel's wraps) is
// one shape each. The small things take a thin ink line of their own (with
// `rich`).
//
//   cruiserDetail({ ship, M, cel, basic, kit, ink, dash, hood, wheel, rich })
//     → { materials, lever, dock, update(t, s) }
//   dash: { DASH, onDash }, hood: { HOOD, onHood } (./cruiser.js's)
//   lever.handle(P, A, back): where the throttle's grip is now (ship space)
//   dock: where the gun lies while you fly
//   update(t, { throttle, boost, turn, climb, roll, reduced })

import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

const FINE = 0.0042; // the small things' ink, metres
// the throttle: its pivot, length, and its angle forward at full back, at
// the cruise and the boost's extra
export const LEVER = { at: [0.02, 0.78, -0.16], len: 0.26, back: -0.22, cruise: 0.38, boost: 0.2 };
// the wheel: its hub’s height and how far ahead (across, it’s before the
// driver’s eye), how far it leans back from upright, where round its rim
// (from three o’clock) the left hand holds it, and its column’s length. Held
// at nine on a wheel this upright, the rim across the palm (cruiserHands.js’s
// slanted grip), a forearm reaching from the shoulder with the elbow hanging
// below it comes in along the hand, so the wrist holds it straight
// (cruiserHands.js’s squareElbow); this high, the wheel’s top half and the
// hands are over the HUD’s middle; the column reaches the dash. The wraps
// are worn where the hands go, there and opposite.
export const WHEEL = { y: 1.06, z: -0.22, lean: 0.3, hold: Math.PI, column: 0.62 };

// the show's colours for the small things
const C = {
  red: 0xe0453a,
  yellow: 0xf2d14a,
  blue: 0x4a8fe0,
  green: 0x6fd36a,
  orange: 0xf0a238,
  pale: 0xe9e4d4,
  steel: 0xb3bcc2,
  grey: 0x7d868d,
  dark: 0x34343e,
  worn: 0x8a8590,
};
const LAMPS = [0xff5a4a, 0x8cff6a, 0xffc23a, 0x5ad8ff];

// Geometry gathered by kind, merged into one mesh a kind at the end.
function gather() {
  const kinds = new Map();
  const o = new THREE.Object3D();
  return {
    // `geo` placed by { at, look, rot, scale } (look: a point its +z turns to), coloured `color` if given
    add(kind, geo, { at = [0, 0, 0], look = null, rot = null, scale = null, color = null, uv = false } = {}) {
      o.position.set(...at);
      o.quaternion.identity();
      o.scale.set(1, 1, 1);
      if (look) o.lookAt(...look);
      if (rot) o.rotateX(rot[0]).rotateY(rot[1]).rotateZ(rot[2]);
      if (scale) o.scale.set(...scale);
      o.updateMatrix();
      let g = geo.index ? geo.toNonIndexed() : geo;
      if (g !== geo) geo.dispose();
      g.applyMatrix4(o.matrix);
      for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal' && !(uv && k === 'uv')) g.deleteAttribute(k);
      g.clearGroups();
      if (color != null) {
        const c = new THREE.Color(color);
        const a = new Float32Array(g.attributes.position.count * 3);
        for (let i = 0; i < a.length; i += 3) a.set([c.r, c.g, c.b], i);
        g.setAttribute('color', new THREE.BufferAttribute(a, 3));
      }
      if (!kinds.has(kind)) kinds.set(kind, []);
      kinds.get(kind).push(g);
      return g;
    },
    // one mesh a kind, in the order the kinds were first used
    meshes(mats) {
      const out = [];
      for (const [kind, geos] of kinds) {
        const geo = mergeGeometries(geos);
        for (const g of geos) g.dispose();
        out.push(Object.assign(new THREE.Mesh(geo, mats[kind]), { name: `cruiser-${kind}` }));
      }
      return out;
    },
  };
}

// a frame round a w × h opening, `b` wide, `d` deep, facing +z
function bezel(w, h, b, d) {
  const box = (s, W, H, r) => {
    s.moveTo(-W / 2 + r, -H / 2);
    s.lineTo(W / 2 - r, -H / 2);
    s.quadraticCurveTo(W / 2, -H / 2, W / 2, -H / 2 + r);
    s.lineTo(W / 2, H / 2 - r);
    s.quadraticCurveTo(W / 2, H / 2, W / 2 - r, H / 2);
    s.lineTo(-W / 2 + r, H / 2);
    s.quadraticCurveTo(-W / 2, H / 2, -W / 2, H / 2 - r);
    s.lineTo(-W / 2, -H / 2 + r);
    s.quadraticCurveTo(-W / 2, -H / 2, -W / 2 + r, -H / 2);
    return s;
  };
  const shape = box(new THREE.Shape(), w + 2 * b, h + 2 * b, b);
  shape.holes.push(box(new THREE.Path(), w, h, b * 0.4));
  return new THREE.ExtrudeGeometry(shape, { depth: d, bevelEnabled: true, bevelThickness: 0.003, bevelSize: 0.003, bevelSegments: 2, curveSegments: 4 }).translate(0, 0, -d / 2);
}

// a made-up script for the labels and the screens: a few strokes a glyph
function glyph(g, x, y, s, n) {
  g.beginPath();
  const k = n % 6;
  if (k === 0) g.arc(x + s / 2, y + s / 2, s * 0.38, 0, Math.PI * 2);
  else if (k === 1) (g.moveTo(x, y + s), g.lineTo(x + s / 2, y), g.lineTo(x + s, y + s));
  else if (k === 2) (g.moveTo(x + s / 2, y), g.lineTo(x + s / 2, y + s), g.moveTo(x, y + s / 2), g.lineTo(x + s, y + s / 2));
  else if (k === 3) (g.arc(x + s / 2, y + s, s / 2, Math.PI, 0), g.moveTo(x + s / 2, y), g.lineTo(x + s / 2, y + s * 0.4));
  else if (k === 4) (g.moveTo(x, y), g.lineTo(x + s, y), g.lineTo(x, y + s), g.lineTo(x + s, y + s));
  else (g.arc(x + s / 2, y + s / 2, s * 0.15, 0, Math.PI * 2), g.moveTo(x, y + s), g.lineTo(x + s, y));
  g.stroke();
}
const word = (g, x, y, s, seed, n = 4) => {
  for (let i = 0; i < n; i++) glyph(g, x + i * s * 1.35, y, s, seed * 7 + i * 3 + ((seed + i) % 2));
};

// the labels, one atlas: 4 × 4 plates, each a word or a word of glyphs
const LABELS = ['PWR', 'AUX', 'NAV', 'GRAV', null, null, 'THR', 'BST', null, 'ZAP', null, null, 'FUEL', null, 'DIM', null];
function labelAtlas(painted) {
  return painted(
    256,
    128,
    (g, w, h) => {
      const cw = w / 4;
      const ch = h / 4;
      LABELS.forEach((txt, i) => {
        const x = (i % 4) * cw;
        const y = Math.floor(i / 4) * ch;
        g.fillStyle = '#e9e4d4';
        g.fillRect(x, y, cw, ch);
        g.strokeStyle = g.fillStyle = '#1b1424';
        g.lineWidth = 2;
        g.strokeRect(x + 2, y + 2, cw - 4, ch - 4);
        if (txt) {
          g.font = `bold ${Math.round(ch * 0.55)}px sans-serif`;
          g.textAlign = 'center';
          g.textBaseline = 'middle';
          g.fillText(txt, x + cw / 2, y + ch / 2 + 1);
        } else word(g, x + 10, y + ch * 0.3, ch * 0.38, i);
      });
    },
    { mips: true },
  );
}
// a plane showing atlas plate `i`
function labelPlane(w, h, i) {
  const geo = new THREE.PlaneGeometry(w, h);
  const uv = geo.attributes.uv;
  const u0 = (i % 4) / 4;
  const v1 = 1 - Math.floor(i / 4) / 4;
  for (let k = 0; k < uv.count; k++) uv.setXY(k, u0 + uv.getX(k) / 4, v1 - (1 - uv.getY(k)) / 4);
  return geo;
}

// the round scope: rings, a sweep, blips it lights as it passes, glyphs round the rim
function drawScope(g, w, h, t, s) {
  const cx = w / 2;
  const cy = h / 2;
  const R = w / 2 - 6;
  g.fillStyle = '#1b1424';
  g.fillRect(0, 0, w, h);
  g.fillStyle = '#0d2b2a';
  g.beginPath();
  g.arc(cx, cy, R, 0, Math.PI * 2);
  g.fill();
  g.strokeStyle = '#3fbf9a';
  g.lineWidth = 2;
  for (const k of [0.33, 0.66]) (g.beginPath(), g.arc(cx, cy, R * k, 0, Math.PI * 2), g.stroke());
  g.beginPath();
  g.moveTo(cx - R, cy);
  g.lineTo(cx + R, cy);
  g.moveTo(cx, cy - R);
  g.lineTo(cx, cy + R);
  g.stroke();
  // the sweep, turning with the ship as it turns
  const a = t * 2.2 + s.turn * 0.6;
  g.fillStyle = 'rgba(140,255,200,0.25)';
  g.beginPath();
  g.moveTo(cx, cy);
  g.arc(cx, cy, R, a - 0.6, a);
  g.fill();
  g.strokeStyle = '#a8ffd8';
  g.lineWidth = 3;
  g.beginPath();
  g.moveTo(cx, cy);
  g.lineTo(cx + Math.cos(a) * R, cy + Math.sin(a) * R);
  g.stroke();
  // blips, brightest just after the sweep passes
  for (let i = 0; i < 7; i++) {
    const ba = i * 2.39 + 0.7;
    const br = R * (0.25 + ((i * 0.37) % 0.65));
    const since = (((a - ba) % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);
    const k = Math.max(0, 1 - since / 3);
    g.fillStyle = i === 2 ? `rgba(255,120,90,${0.25 + 0.75 * k})` : `rgba(190,255,120,${0.2 + 0.8 * k})`;
    g.beginPath();
    g.arc(cx + Math.cos(ba) * br, cy + Math.sin(ba) * br, 5 + 3 * k, 0, Math.PI * 2);
    g.fill();
  }
  // glyphs round the rim, and the rim's ink
  g.strokeStyle = '#7fe8c4';
  g.lineWidth = 2;
  for (let i = 0; i < 12; i++) {
    const ga = (i / 12) * Math.PI * 2;
    glyph(g, cx + Math.cos(ga) * R * 0.84 - 6, cy + Math.sin(ga) * R * 0.84 - 6, 12, i);
  }
  g.strokeStyle = '#1b1424';
  g.lineWidth = 8;
  g.beginPath();
  g.arc(cx, cy, R, 0, Math.PI * 2);
  g.stroke();
}

// the gauges: the throttle and the boost in bars, the ship's attitude (a
// little saucer, rolled and pitched as it is), a line of glyphs that ticks
function drawGauges(g, w, h, t, s) {
  g.fillStyle = '#10221c';
  g.fillRect(0, 0, w, h);
  const bars = 10;
  const lit = Math.round(((s.throttle + 0.5) / 1.5) * bars);
  for (let i = 0; i < bars; i++) {
    g.fillStyle = i < lit ? (i >= 8 ? '#ffc23a' : '#8cff6a') : '#1f3a30';
    g.fillRect(12, h - 18 - i * 10, 26, 7);
  }
  g.fillStyle = s.boost > 0.02 ? '#ff7a3a' : '#3a2a20';
  g.fillRect(46, h - 18 - 90 * s.boost, 12, Math.max(4, 90 * s.boost));
  // the saucer, on its horizon
  const cx = w * 0.58;
  const cy = h * 0.5 + s.climb * 14;
  g.save();
  g.translate(cx, cy);
  g.rotate(-s.roll * 0.6 - s.turn * 0.25);
  g.strokeStyle = '#3fbf9a';
  g.lineWidth = 2;
  g.beginPath();
  g.moveTo(-60, 0);
  g.lineTo(60, 0);
  g.stroke();
  g.fillStyle = '#c8f4e4';
  g.beginPath();
  g.ellipse(0, 0, 26, 8, 0, 0, Math.PI * 2);
  g.fill();
  g.beginPath();
  g.arc(0, -3, 11, Math.PI, 0);
  g.fill();
  g.restore();
  // glyph readouts down the right, one ticking over
  g.strokeStyle = '#8cff6a';
  g.lineWidth = 2;
  for (let r = 0; r < 4; r++) word(g, w - 76, 14 + r * 26, 11, r * 5 + (r === 1 ? Math.floor(t * 3) % 6 : 0), 4);
  g.strokeStyle = '#1b1424';
  g.lineWidth = 6;
  g.strokeRect(0, 0, w, h);
}

export function cruiserDetail({ ship, M, cel, basic, kit, ink, dash, hood, wheel, rich }) {
  const { DASH, onDash } = dash;
  const { HOOD, onHood } = hood;
  // what the screens read, set each frame
  const state = { throttle: 0, boost: 0, turn: 0, climb: 0, roll: 0 };
  const paint = cel(0xffffff, { vertexColors: true });
  const lampA = basic({ vertexColors: true, toneMapped: false });
  const lampB = basic({ vertexColors: true, toneMapped: false });
  const sheen = basic({ color: 0xffffff, transparent: true, opacity: 0.22, depthWrite: false });
  const label = cel(0xffffff, { map: labelAtlas(kit.painted) });
  const materials = [paint, lampA, lampB, sheen, label];
  const mats = { dark: M.black, bolt: M.chrome, housing: M.dash, paint, lampA, lampB, sheen, label, seat: M.seat, piping: M.seatDark };
  const B = gather();
  const TOP = DASH.y + DASH.h / 2 + 0.006; // the dash's top face
  const centre = (y) => [0, y, DASH.z];

  // ── the dash top: its panels' seams, bolts round its edge ──
  for (const a of [-0.95, -0.55, -0.18, 0.18, 0.55, 0.95]) {
    const p = onDash(a, TOP, 0.125);
    B.add('dark', new THREE.BoxGeometry(0.008, 0.004, 0.23), { at: p.toArray(), look: [0, TOP, DASH.z] });
  }
  const arc = (r, y, a0, a1, n) => Array.from({ length: n + 1 }, (_, i) => onDash(a0 + ((a1 - a0) * i) / n, y, DASH.r - r).toArray());
  B.add('dark', kit.tubeAlong(arc(0.87, TOP, -1.1, 1.1, 40), 0.004, { segs: 80, radial: 4 }));
  // (and the face below the lip: a seam along it, and down it between the panels)
  B.add('dark', kit.tubeAlong(arc(0.973, DASH.y + 0.05, -1.1, 1.1, 40), 0.004, { segs: 80, radial: 4 }));
  for (const a of [-0.8, -0.35, 0.35, 0.8]) B.add('dark', new THREE.BoxGeometry(0.008, DASH.h - 0.02, 0.006), { at: onDash(a, DASH.y, 0.006).toArray(), look: centre(DASH.y) });
  const boltGeo = () => new THREE.SphereGeometry(0.0085, 8, 3, 0, Math.PI * 2, 0, Math.PI / 2);
  for (let a = -1.08; a <= 1.081; a += 0.072) B.add('bolt', boltGeo(), { at: onDash(a, TOP, 0.03).toArray(), scale: [1, 0.55, 1] });

  // ── the scope, in a pod over the wheel, turned up to your eye ──
  const toEye = (at) => [at[0] - 0.1 * (at[0] + 0.36), at[1] + 0.5, at[2] + 1.15];
  const SCOPE = [-0.36, TOP + 0.085, -0.69];
  const podGeo = (w, h, d) => kit.roundedBox(w - 0.0216, h - 0.0216, d, 0.012);
  // (a pod's middle, its face just behind what's set on it at `at`)
  const behind = (at, look, d, dy = 0) => {
    const n = new THREE.Vector3(...look).sub(new THREE.Vector3(...at)).normalize();
    return new THREE.Vector3(...at).addScaledVector(n, -(d / 2 + 0.003)).add(new THREE.Vector3(0, dy, 0)).toArray();
  };
  B.add('housing', podGeo(0.17, 0.16, 0.09), { at: behind(SCOPE, toEye(SCOPE), 0.09, -0.004), look: toEye(SCOPE) });
  B.add('dark', new THREE.TorusGeometry(0.06, 0.009, 10, 40), { at: SCOPE, look: toEye(SCOPE) });
  const scope = kit.screen(0.12, 0.12, (g, w, h, t) => drawScope(g, w, h, t, state), { px: 256, fps: 10, glow: 1.15 });
  scope.mesh.geometry.dispose();
  scope.mesh.geometry = new THREE.CircleGeometry(0.06, 40);
  scope.mesh.position.set(...SCOPE);
  scope.mesh.lookAt(...toEye(SCOPE));
  scope.mesh.translateZ(0.002);
  ship.add(scope.mesh);
  // (a bolt at each of the pod's corners)
  const pod = new THREE.Object3D();
  pod.position.set(...SCOPE);
  pod.lookAt(...toEye(SCOPE));
  for (const sx of [-1, 1]) for (const sy of [-1, 1]) B.add('bolt', boltGeo(), { at: new THREE.Vector3(sx * 0.068, sy * 0.064, 0.006).applyQuaternion(pod.quaternion).add(pod.position).toArray(), look: toEye(SCOPE), rot: [Math.PI / 2, 0, 0], scale: [0.8, 0.5, 0.8] });

  // ── the gauges, in a pod right of the wheel ──
  const GAUGE = [-0.09, TOP + 0.06, -0.72];
  B.add('housing', podGeo(0.2, 0.11, 0.08), { at: behind(GAUGE, toEye(GAUGE), 0.08, -0.004), look: toEye(GAUGE) });
  B.add('dark', bezel(0.16, 0.08, 0.01, 0.012), { at: GAUGE, look: toEye(GAUGE) });
  const gauges = kit.screen(0.16, 0.08, (g, w, h, t) => drawGauges(g, w, h, t, state), { px: 256, fps: 10, glow: 1.2 });
  gauges.mesh.position.set(...GAUGE);
  gauges.mesh.lookAt(...toEye(GAUGE));
  gauges.mesh.translateZ(0.003);
  ship.add(gauges.mesh);

  // (the squiggle screen on the face: framed too)
  const SQUIGGLE = onDash(-0.1, 0.78, 0.012);
  B.add('dark', bezel(0.2, 0.12, 0.012, 0.014), { at: SQUIGGLE.toArray(), look: centre(0.78) });

  // the glass's sheen on all three: two bars across each, as the show paints glass
  const sheenBar = (at, look, w, h, lift) => {
    const o = new THREE.Object3D();
    o.position.set(...at);
    o.lookAt(...look);
    for (const [x, s] of [
      [-0.2, 0.18],
      [0.06, 0.08],
    ]) {
      const p = new THREE.Vector3(x * w, 0, lift).applyQuaternion(o.quaternion).add(o.position);
      B.add('sheen', new THREE.PlaneGeometry(w * s, h * 1.25), { at: p.toArray(), look: new THREE.Vector3(0, 0, 1).applyQuaternion(o.quaternion).add(p).toArray(), rot: [0, 0, -0.5] });
    }
  };
  sheenBar(SCOPE, toEye(SCOPE), 0.1, 0.1, 0.004);
  sheenBar(GAUGE, toEye(GAUGE), 0.16, 0.07, 0.005);
  sheenBar(SQUIGGLE.toArray(), centre(0.78), 0.2, 0.11, 0.004);

  // ── the toggle bank, left of the wheel: guards, lamps, labels ──
  const BANK = [-0.66, TOP + 0.03, -0.42];
  const bank = new THREE.Object3D();
  bank.position.set(...BANK);
  bank.lookAt(...toEye(BANK));
  bank.updateMatrix();
  const onBank = (x, y, z = 0) => new THREE.Vector3(x, y, z).applyMatrix4(bank.matrix).toArray();
  const bankLook = (x, y) => new THREE.Vector3(x, y, 1).applyMatrix4(bank.matrix).toArray();
  B.add('housing', podGeo(0.24, 0.13, 0.05), { at: onBank(0, 0, -0.02), look: bankLook(0, 0) });
  for (let i = 0; i < 4; i++) {
    const x = -0.084 + i * 0.056;
    // the base, the lever (flicked up or down), its tip, and the guard over it, hinged up
    B.add('paint', new THREE.CylinderGeometry(0.011, 0.013, 0.008, 16), { at: onBank(x, -0.005, 0.007), look: bankLook(x, -0.005), rot: [Math.PI / 2, 0, 0], color: C.steel });
    const up = i % 3 === 0 ? -1 : 1;
    B.add('paint', new THREE.CylinderGeometry(0.0032, 0.0042, 0.03, 10).translate(0, 0.015, 0), { at: onBank(x, -0.005, 0.01), look: bankLook(x, -0.005), rot: [Math.PI / 2 - up * 0.5, 0, 0], color: C.steel });
    B.add('paint', new THREE.SphereGeometry(0.0055, 10, 8), { at: onBank(x, -0.005 + up * 0.013, 0.036), color: C.dark });
    B.add('paint', new THREE.BoxGeometry(0.03, 0.004, 0.036).translate(0, 0, 0.018), { at: onBank(x, 0.014, 0.012), look: bankLook(x, 0.014), rot: [-0.9 - (i === 2 ? 0.6 : 0), 0, 0], color: i === 1 ? C.red : C.yellow });
    B.add(i % 2 ? 'lampB' : 'lampA', new THREE.CircleGeometry(0.0075, 14), { at: onBank(x, 0.042, 0.007), look: bankLook(x, 0.042), color: LAMPS[i] });
    B.add('label', labelPlane(0.044, 0.016, i), { at: onBank(x, -0.043, 0.007), look: bankLook(x, -0.043), uv: true });
  }

  // ── three big push buttons on Morty's side, and their labels ──
  const PUSH = [0.5, TOP + 0.02, -0.6];
  const push = new THREE.Object3D();
  push.position.set(...PUSH);
  push.lookAt(0.3, TOP + 0.6, 0.2);
  push.updateMatrix();
  const onPush = (x, y, z = 0) => new THREE.Vector3(x, y, z).applyMatrix4(push.matrix).toArray();
  const pushLook = (x, y) => new THREE.Vector3(x, y, 1).applyMatrix4(push.matrix).toArray();
  B.add('housing', podGeo(0.27, 0.11, 0.04), { at: onPush(0, 0, -0.015), look: pushLook(0, 0) });
  [C.red, C.yellow, C.blue].forEach((col, i) => {
    const x = -0.08 + i * 0.08;
    B.add('paint', new THREE.CylinderGeometry(0.031, 0.031, 0.012, 20), { at: onPush(x, 0.008, 0.008), look: pushLook(x, 0.008), rot: [Math.PI / 2, 0, 0], color: C.steel });
    B.add('paint', new THREE.CylinderGeometry(0.022, 0.025, 0.02, 20), { at: onPush(x, 0.008, 0.02), look: pushLook(x, 0.008), rot: [Math.PI / 2, 0, 0], color: col });
    B.add('label', labelPlane(0.05, 0.016, [9, 12, 14][i]), { at: onPush(x, -0.038, 0.006), look: pushLook(x, -0.038), uv: true });
  });

  // ── lamps along the lip, by turns ──
  for (let i = 0, a = -0.95; a <= 0.951; a += 0.1, i++) {
    const p = onDash(a, TOP, DASH.r - 0.79);
    B.add(i % 2 ? 'lampB' : 'lampA', new THREE.CircleGeometry(0.008, 12), { at: [p.x, TOP + 0.0015, p.z], rot: [-Math.PI / 2, 0, 0], color: LAMPS[(i * 3) % 4] });
    B.add('dark', new THREE.RingGeometry(0.008, 0.012, 14), { at: [p.x, TOP + 0.001, p.z], rot: [-Math.PI / 2, 0, 0] });
  }

  // ── the pedestal between the seats, the throttle's slot and scale on top ──
  const [lx, ly, lz] = LEVER.at;
  B.add('housing', kit.roundedBox(0.15 - 0.0216, ly - 0.0216, 0.32, 0.012), { at: [lx, ly / 2, lz + 0.02] });
  B.add('dark', new THREE.BoxGeometry(0.022, 0.006, 0.2), { at: [lx, ly + 0.004, lz] });
  for (let i = 0; i <= 6; i++) {
    const z = lz + 0.09 - i * 0.03;
    B.add('paint', new THREE.BoxGeometry(0.03, 0.003, 0.005), { at: [lx - 0.042, ly + 0.003, z], color: i >= 5 ? C.orange : C.pale });
  }
  B.add('paint', new THREE.BoxGeometry(0.035, 0.003, 0.05), { at: [lx + 0.042, ly + 0.003, lz - 0.075], color: C.orange });
  B.add('label', labelPlane(0.05, 0.018, 6), { at: [lx + 0.04, ly + 0.004, lz + 0.06], rot: [-Math.PI / 2, 0, -Math.PI / 2], uv: true });
  B.add('label', labelPlane(0.05, 0.018, 7), { at: [lx + 0.04, ly + 0.004, lz - 0.02], rot: [-Math.PI / 2, 0, -Math.PI / 2], uv: true });
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) B.add('bolt', boltGeo(), { at: [lx + sx * 0.058, ly + 0.002, lz + 0.02 + sz * 0.14], scale: [0.8, 0.5, 0.8] });

  // the cradle the gun lies in while you fly, on its side behind the can,
  // along the dash (its top away from you, the grip toward you)
  const DOCK = [0.21, TOP, -0.76];
  for (const dx of [-0.055, 0.05]) B.add('housing', kit.roundedBox(0.03 - 0.0108, 0.03 - 0.0108, 0.08, 0.006), { at: [DOCK[0] + dx, DOCK[1] + 0.012, DOCK[2] + 0.01] });
  const dock = new THREE.Group();
  dock.position.set(DOCK[0], DOCK[1] + 0.04, DOCK[2]);
  dock.rotation.set(0, -Math.PI / 2 + 0.12, Math.PI / 2);
  ship.add(dock);

  // ── through the glass: the hood's panel lines and vents, the rim's bolts, the lamps' rings ──
  const lift = (p, k = 1.004) => [p.x * k, HOOD.y + (p.y - HOOD.y) * k, 0.12 + (p.z - 0.12) * k];
  const hoodLine = (pts, r = 0.007) => B.add('dark', kit.tubeAlong(pts, r, { segs: pts.length * 3, radial: 5 }));
  hoodLine(Array.from({ length: 17 }, (_, i) => lift(onHood(-1.2 + i * 0.15, 1.08))));
  for (const sx of [-1, 1]) hoodLine(Array.from({ length: 9 }, (_, i) => lift(onHood(sx * 0.55, 0.62 + i * 0.07))));
  for (let i = 0; i < 3; i++) {
    const p = onHood(-0.11 + i * 0.11, 0.86);
    const n = new THREE.Vector3((p.x / HOOD.rx ** 2) * 1, (p.y - HOOD.y) / HOOD.ry ** 2, (p.z - 0.12) / HOOD.rz ** 2).normalize();
    B.add('dark', kit.roundedBox(0.2 - 0.0108, 0.05 - 0.0108, 0.014, 0.006), { at: lift(p, 1.002), look: p.clone().add(n).toArray() });
  }
  for (let i = 0; i < 64; i++) {
    const a = (i / 64) * Math.PI * 2;
    B.add('bolt', boltGeo(), { at: [Math.cos(a) * 1.16, 1.03, 0.12 + Math.sin(a) * 1.24], scale: [1.2, 0.6, 1.2] });
  }
  for (const sx of [-1, 1]) {
    const base = onHood(sx * 0.95, 1.3);
    B.add('bolt', new THREE.TorusGeometry(0.118, 0.014, 8, 28), { at: [base.x, base.y + 0.28, base.z - 0.37] });
  }

  // ── the seats' tuck-and-roll and piping, conduit along the walls ──
  if (rich) {
    for (const x of [0.36, -0.36]) {
      const tilt = [-0.18, 0, 0];
      for (let i = 0; i < 4; i++) {
        const dx = -0.15 + i * 0.1;
        B.add('seat', new THREE.CapsuleGeometry(0.034, 0.34, 4, 12), { at: [x + dx, 0.81, 0.638], rot: tilt });
        B.add('seat', new THREE.CapsuleGeometry(0.03, 0.3, 4, 12), { at: [x + dx, 0.51, 0.42], rot: [Math.PI / 2, 0, 0] });
      }
      const edge = (pts) => B.add('piping', kit.tubeAlong(pts, 0.009, { segs: 24, radial: 6 }));
      edge([
        [x - 0.24, 0.5, 0.67],
        [x - 0.245, 0.5, 0.42],
        [x - 0.24, 0.5, 0.17],
      ]);
      edge([
        [x + 0.24, 0.5, 0.67],
        [x + 0.245, 0.5, 0.42],
        [x + 0.24, 0.5, 0.17],
      ]);
      edge([
        [x - 0.24, 0.5, 0.17],
        [x, 0.505, 0.165],
        [x + 0.24, 0.5, 0.17],
      ]);
    }
    for (const sx of [-1, 1]) {
      const run = (k) => Array.from({ length: 13 }, (_, i) => {
        const a = sx * (Math.PI * (0.42 + i * 0.035));
        const r = 1.06 - k * 0.022;
        return [Math.sin(a) * r, 0.74 - k * 0.026, 0.12 - Math.cos(a) * r * 1.07];
      });
      for (let k = 0; k < 3; k++) B.add('paint', kit.tubeAlong(run(k), 0.011, { segs: 36, radial: 8 }), { color: [C.grey, C.dark, C.steel][k] });
      for (let i = 1; i < 12; i += 3) {
        const a = sx * (Math.PI * (0.42 + i * 0.035));
        B.add('paint', new THREE.BoxGeometry(0.03, 0.1, 0.03), { at: [Math.sin(a) * 1.05, 0.715, 0.12 - Math.cos(a) * 1.05 * 1.07], look: [0, 0.715, 0.12], color: C.dark });
      }
    }
  }

  const merged = B.meshes(mats);
  for (const m of merged) {
    m.userData.noInk = !['housing', 'paint', 'seat'].includes(m.name.slice(8));
    m.userData.fine = m.name === 'cruiser-paint';
    if (m.material === sheen) m.renderOrder = 12;
    ship.add(m);
  }

  // ── the throttle: a shaft in its boot, the T-handle worn where it's held ──
  const pivot = new THREE.Group();
  pivot.position.set(lx, ly, lz);
  ship.add(pivot);
  const L = gather();
  L.add('paint', new THREE.CylinderGeometry(0.026, 0.034, 0.04, 16), { at: [0, 0.012, 0], color: C.dark });
  L.add('paint', new THREE.CylinderGeometry(0.0085, 0.0095, LEVER.len, 16), { at: [0, LEVER.len / 2, 0], color: C.steel });
  L.add('paint', new THREE.CylinderGeometry(0.022, 0.022, 0.084, 20), { at: [0, LEVER.len, 0], rot: [0, 0, Math.PI / 2], color: C.dark });
  L.add('paint', new THREE.CylinderGeometry(0.0228, 0.0228, 0.05, 20), { at: [0, LEVER.len, 0], rot: [0, 0, Math.PI / 2], color: C.worn });
  for (const sx of [-1, 1]) L.add('paint', new THREE.SphereGeometry(0.0225, 16, 10), { at: [sx * 0.042, LEVER.len, 0], scale: [0.35, 1, 1], color: sx < 0 ? C.red : C.dark });
  const [lever] = L.meshes({ paint });
  lever.userData.fine = true;
  pivot.add(lever);

  // ── on the wheel: the wraps, worn pale where hands go, a ring and a button on the hub ──
  const W = gather();
  for (const a of [WHEEL.hold, Math.PI - WHEEL.hold]) W.add('paint', new THREE.TorusGeometry(0.17, 0.0262, 12, 14, 0.62), { rot: [0, 0, a - 0.31], color: C.worn });
  W.add('paint', new THREE.TorusGeometry(0.046, 0.007, 10, 28), { at: [0, 0, 0.012], color: C.steel });
  W.add('paint', new THREE.CylinderGeometry(0.024, 0.026, 0.014, 20), { at: [0, 0, 0.026], rot: [Math.PI / 2, 0, 0], color: C.yellow });
  const [wheelDetail] = W.meshes({ paint });
  wheelDetail.userData.fine = true;
  wheel.add(wheelDetail);

  // the small things' own thin ink, before the cockpit's bold one (with
  // `rich`: at the lowest level they go without, three draws fewer)
  if (rich) materials.push(ink(ship, FINE, { skip: (o) => !o.userData.fine }));

  let blink = -1;
  const P0 = new THREE.Vector3(0, LEVER.len, 0);
  const X = new THREE.Vector3(1, 0, 0);
  const BACK = new THREE.Vector3(0, 1, 0.35);
  return {
    materials,
    dock,
    lever: {
      // where the T-handle's grip is now, along it, and the way the back of a hand on it faces
      handle(P, A, back) {
        pivot.updateMatrix();
        P.copy(P0).applyMatrix4(pivot.matrix);
        A.copy(X).applyQuaternion(pivot.quaternion);
        back.copy(BACK).applyQuaternion(pivot.quaternion).normalize();
      },
    },
    update(t, { throttle = 0, boost = 0, turn = 0, climb = 0, roll = 0, reduced = false } = {}) {
      Object.assign(state, { throttle, boost, turn, climb, roll });
      // forward with the speed, past the stop with the boost
      const k = (Math.min(1, Math.max(-0.5, throttle)) + 0.5) / 1.5;
      pivot.rotation.x = -(LEVER.back + (LEVER.cruise - LEVER.back) * k + LEVER.boost * boost);
      scope.tick(t);
      gauges.tick(t);
      // the lamps by turns (held lit with reduced motion)
      const on = reduced ? 2 : Math.floor(t * 1.6) % 2;
      if (on !== blink) {
        blink = on;
        lampA.color.setScalar(on === 0 ? 0.35 : 1);
        lampB.color.setScalar(on === 1 ? 0.35 : 1);
      }
    },
  };
}
