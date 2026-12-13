// The gauge of what's at a station, stood on the station itself rather
// than on the screen: a little painted meter at the side of the work,
// leant back to be read from over it or from across the kitchen. A
// browning (pale, golden, burnt), a time running on, or a level filling, its
// band to stop in green with a star, the fill's mark beside it; the frame
// flashes red once it's past the band (burning, run over).
//
// createStationMeters(anchors) → { update(gauges, t), dispose }. anchors:
//   ./house.js's station anchors; gauges: kind → a station's gauge(), ./stations/free.js ({ kind,
//   value, target, inBand }) or null for none.

import * as THREE from 'three';
import { STATIONS } from './plan';

const TALL = 0.3;
const WIDE = 0.06;
const LEAN = -0.95; // (back, toward the eye over the work)
// (where on the top: to the cook's left, behind the bins (./spots.js binsAt, out all day at the
// left front), in the close-up's view and clear of the main ticket)
const SIDE = -0.42;
const BACK = 0.1;
const INK = 0x3b1d10;
const RAMP = [
  [0, [0.96, 0.9, 0.72]],
  [0.45, [0.93, 0.68, 0.24]],
  [0.7, [0.72, 0.38, 0.12]],
  [1, [0.2, 0.1, 0.05]],
];
const FILLS = { level: new THREE.Color(0x2f9edc), time: new THREE.Color(0xf28a1c) };

function brown(v, out) {
  for (let i = 1; i < RAMP.length; i++) {
    const [b, cb] = RAMP[i];
    const [a, ca] = RAMP[i - 1];
    if (v <= b || i === RAMP.length - 1) {
      const k = Math.min(1, Math.max(0, (v - a) / (b - a)));
      return out.setRGB(ca[0] + (cb[0] - ca[0]) * k, ca[1] + (cb[1] - ca[1]) * k, ca[2] + (cb[2] - ca[2]) * k, THREE.SRGBColorSpace);
    }
  }
  return out;
}

function starShape(r = 0.022) {
  const s = new THREE.Shape();
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2 + Math.PI / 2;
    const d = i % 2 ? r * 0.45 : r;
    const x = Math.cos(a) * d;
    const y = Math.sin(a) * d;
    if (i) s.lineTo(x, y);
    else s.moveTo(x, y);
  }
  return new THREE.ShapeGeometry(s);
}

function makeMeter() {
  const mat = (color) => new THREE.MeshBasicMaterial({ color, toneMapped: false });
  const group = new THREE.Group();
  const tilt = new THREE.Group();
  tilt.rotation.x = LEAN;
  group.add(tilt);
  const frame = new THREE.Mesh(new THREE.BoxGeometry(WIDE + 0.05, TALL + 0.05, 0.02), mat(INK));
  frame.position.y = TALL / 2 + 0.03;
  const track = new THREE.Mesh(new THREE.PlaneGeometry(WIDE, TALL), mat(0xfff8e7));
  track.position.set(0, TALL / 2 + 0.03, 0.011);
  const band = new THREE.Mesh(new THREE.PlaneGeometry(WIDE, 1), mat(0x7ed957));
  band.position.z = 0.012;
  const star = new THREE.Mesh(starShape(), mat(0xffcd32));
  star.position.z = 0.016;
  const fill = new THREE.Mesh(new THREE.PlaneGeometry(WIDE * 0.55, 1), mat(0xffffff));
  fill.position.z = 0.014;
  const mark = new THREE.Mesh(new THREE.ConeGeometry(0.018, 0.04, 3), mat(INK));
  mark.rotation.z = -Math.PI / 2;
  mark.position.set(-WIDE / 2 - 0.04, 0, 0.012);
  // (its foot on the top)
  const foot = new THREE.Mesh(new THREE.BoxGeometry(WIDE + 0.09, 0.02, 0.09), mat(INK));
  foot.position.y = 0.01;
  tilt.add(frame, track, band, star, fill, mark);
  group.add(foot);
  return { group, frame, band, star, fill, mark };
}

export function createStationMeters(anchors) {
  const meters = {};
  const colour = new THREE.Color();
  for (const [kind, anchor] of Object.entries(anchors)) {
    const s = STATIONS[kind];
    if (!s) continue;
    const m = makeMeter();
    const cx = (s.box[0] + s.box[1]) / 2;
    const cz = (s.box[2] + s.box[3]) / 2;
    const dx = cx - s.stand[0];
    const dz = cz - s.stand[1];
    const d = Math.hypot(dx, dz) || 1;
    const fx = dx / d;
    const fz = dz / d;
    // (the cook's right, as they face the work)
    const rx = -fz;
    const rz = fx;
    m.group.position.set(rx * SIDE + fx * BACK, 0, rz * SIDE + fz * BACK);
    m.group.rotation.y = Math.atan2(-fx, -fz);
    m.group.visible = false;
    m.group.name = `meter-${kind}`;
    anchor.add(m.group);
    meters[kind] = m;
  }
  return {
    update(gauges = {}, t = 0) {
      for (const [kind, m] of Object.entries(meters)) {
        const g = gauges[kind] ?? null;
        m.group.visible = Boolean(g);
        if (!g) continue;
        const v = Math.max(0, Math.min(1, g.value));
        const foot = 0.03;
        m.fill.scale.y = Math.max(0.001, v * TALL);
        m.fill.position.y = foot + (v * TALL) / 2;
        m.fill.material.color.copy(g.kind === 'brown' ? brown(v, colour) : FILLS[g.kind] ?? FILLS.time);
        m.mark.position.y = foot + v * TALL;
        const tg = g.target;
        m.band.visible = m.star.visible = Boolean(tg);
        if (tg) {
          m.band.scale.y = Math.max(0.004, (tg[1] - tg[0]) * TALL);
          m.band.position.y = foot + ((tg[0] + tg[1]) / 2) * TALL;
          m.star.position.set(WIDE / 2 + 0.035, m.band.position.y, 0.016);
          m.star.scale.setScalar(g.inBand ? 1.25 + Math.sin(t * 8) * 0.15 : 1);
        }
        // (past the band: the frame flashes red)
        const over = tg && v > tg[1];
        m.frame.material.color.setHex(over && Math.sin(t * 14) > 0 ? 0xe2412f : INK);
      }
    },
    dispose() {
      for (const m of Object.values(meters)) {
        m.group.removeFromParent();
        m.group.traverse((o) => {
          o.geometry?.dispose();
          o.material?.dispose();
        });
      }
    },
  };
}
