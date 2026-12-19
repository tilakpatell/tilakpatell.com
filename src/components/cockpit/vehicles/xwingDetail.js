// The X-wing's cockpit, finer (./xwing.js builds the rest): what a cramped,
// worn fighter's tub is crowded with, within an arm of the seat. The stick
// between your knees (a ribbed gaiter, a shaped grip worn pale where it's
// held, the trigger under its guard, a hat and a button for the thumb), the
// throttle's quadrant on the left console with its T-handle, rows of
// switches on both consoles each in its guard (the dangerous ones under red
// covers) with a placard under every row, bolts on a pitch along the sills
// and round the panel, the screens in bezels behind glass, the footwell
// under the panel with its pedals. Each kind one draw (../greebles.js).
//
//   stickParts(mats) → { pivot, base, grip }: the stick on its pivot (tilt
//     it), the housing it stands in (a geometry, for the merged black), and
//     where a hand holds it in the pivot's space ({ at, axis, back })
//   throttleParts(mats) → { group, lever, grip }: the quadrant and its lever
//     (turn it about x), the hand's hold in the lever's space
//   switches(consoles, mats, { avoid }) → { group, labelAt }: the consoles'
//     switches and guards (consoles: their meshes, planes facing the seat)
//   labels(spots) → Mesh: placards, one draw ([{ at, quat, cell, w }])
//   screenAtlas(cells, { px, ph, fps, glow }) → { mesh(places), tick(t), dispose }
//   bezels(places) → geometry: the screens' frames, for the merged black
//   sheen(places) → Mesh: the glass over the screens, one draw
//   footwell() → geometry: the well under the panel and its pedals
//   mergeConduits(groups) → Group: conduit runs as one tube draw and one clamp draw
//   unify(geos) → geometry: geometries of any make merged (position, normal, uv)

import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { painted, roundedBox, tubeAlong } from '../kit';
import { grain } from '../../../lib/three/grain';

// any geometries merged: each made flat (no index) with a position, a
// normal and a uv, whatever it came with
export function unify(geos) {
  const flat = geos.map((g0) => {
    const g = g0.index ? g0.toNonIndexed() : g0;
    if (!g.attributes.normal) g.computeVertexNormals();
    if (!g.attributes.uv) g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2));
    for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(k)) g.deleteAttribute(k);
    return g;
  });
  const out = mergeGeometries(flat);
  for (const g of new Set([...geos, ...flat])) g.dispose();
  return out;
}

// a lathe from [radius, height] pairs, round where round
const lathe = (pts, segs = 16) => new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(r, y)), segs);

// ── the stick ──
export function stickParts(mats) {
  const pivot = new THREE.Group();
  // the gaiter, ribbed, from the housing up the shaft
  const boot = lathe([
    [0.058, 0],
    [0.055, 0.008],
    [0.046, 0.014],
    [0.049, 0.021],
    [0.038, 0.029],
    [0.041, 0.035],
    [0.03, 0.043],
    [0.032, 0.049],
    [0.021, 0.058],
    [0.022, 0.063],
    [0.012, 0.072],
  ]);
  const shaft = new THREE.CylinderGeometry(0.0105, 0.0125, 0.24, 16).translate(0, 0.17, 0);
  const collar = lathe([
    [0.012, 0.284],
    [0.019, 0.286],
    [0.019, 0.296],
    [0.014, 0.299],
  ]);
  // the grip: a flare under the little finger, a swell for the palm, the head over the forefinger
  const grip = lathe([
    [0.0, 0.296],
    [0.025, 0.298],
    [0.027, 0.305],
    [0.022, 0.316],
    [0.0205, 0.33],
    [0.0215, 0.346],
    [0.0225, 0.36],
    [0.021, 0.372],
    [0.0, 0.374],
  ]);
  const head = roundedBox(0.04, 0.03, 0.052, 0.011, 2).rotateX(0.18).translate(0, 0.386, -0.006);
  // the hat for the thumb, at the head's back, and a button beside it
  const hat = new THREE.CylinderGeometry(0.0055, 0.0065, 0.008, 12).translate(0, 0.404, 0.008);
  const hatCap = new THREE.SphereGeometry(0.0058, 12, 6, 0, Math.PI * 2, 0, Math.PI / 2).translate(0, 0.408, 0.008);
  const button = new THREE.CylinderGeometry(0.0042, 0.0042, 0.005, 12).translate(0.012, 0.402, -0.006);
  // the trigger under the head, and the guard round it
  const trigger = roundedBox(0.009, 0.026, 0.008, 0.003, 1).rotateX(-0.3).translate(0, 0.356, -0.032);
  const guard = tubeAlong(
    [
      [0, 0.381, -0.022],
      [0, 0.379, -0.045],
      [0, 0.356, -0.051],
      [0, 0.335, -0.04],
      [0, 0.33, -0.022],
    ],
    0.0026,
    { segs: 16, radial: 6 },
  );
  pivot.add(new THREE.Mesh(unify([boot]), mats.rubber));
  pivot.add(new THREE.Mesh(unify([shaft, collar]), mats.chrome));
  pivot.add(new THREE.Mesh(unify([grip, head, hat, hatCap, guard]), mats.worn));
  pivot.add(new THREE.Mesh(unify([trigger, button]), mats.red));
  // the housing it stands in, down to the floor: a turned collar on a plinth
  const base = unify([
    lathe([
      [0.0, 0.0],
      [0.074, 0.0],
      [0.074, 0.012],
      [0.066, 0.02],
      [0.062, 0.06],
      [0.06, 0.068],
      [0.0, 0.068],
    ]).translate(0, -0.068, 0),
    roundedBox(0.2, 0.06, 0.24, 0.015, 2).translate(0, -0.26, 0.02),
    new THREE.CylinderGeometry(0.05, 0.075, 0.24, 16).translate(0, -0.18, 0),
  ]);
  // where a hand holds it: the grip's line, forefinger (top) to little finger
  return { pivot, base, grip: { at: new THREE.Vector3(0, 0.336, 0.004), axis: new THREE.Vector3(0, -1, 0), back: new THREE.Vector3(0.3, -0.05, 1).normalize() } };
}

// ── the throttle: a quadrant on the left console, its lever and T-handle ──
export function throttleParts(mats) {
  const group = new THREE.Group();
  const housing = unify([
    roundedBox(0.054, 0.034, 0.2, 0.009, 2).translate(0, -0.008, 0),
    // the slot's lips either side of the lever's way
    new THREE.BoxGeometry(0.008, 0.004, 0.17).translate(-0.011, 0.0105, 0),
    new THREE.BoxGeometry(0.008, 0.004, 0.17).translate(0.011, 0.0105, 0),
  ]);
  group.add(new THREE.Mesh(housing, mats.frame));
  const slot = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.002, 0.16).translate(0, 0.0095, 0), mats.black);
  group.add(slot);
  const lever = new THREE.Group();
  lever.position.y = 0.006;
  const arm = unify([new THREE.CylinderGeometry(0.0052, 0.0062, 0.08, 12).translate(0, 0.04, 0), new THREE.SphereGeometry(0.0085, 12, 8).translate(0, 0.004, 0)]);
  lever.add(new THREE.Mesh(arm, mats.chrome));
  // the T-handle, across, worn where the palm sits; capped at each end
  const bar = unify([
    new THREE.CylinderGeometry(0.0135, 0.0135, 0.07, 16).rotateZ(Math.PI / 2).translate(-0.01, 0.086, 0),
    new THREE.SphereGeometry(0.0145, 16, 8).scale(0.55, 1, 1).translate(-0.046, 0.086, 0),
    new THREE.SphereGeometry(0.0145, 16, 8).scale(0.55, 1, 1).translate(0.026, 0.086, 0),
  ]);
  lever.add(new THREE.Mesh(bar, mats.worn));
  // the boost button under the thumb, on the inboard end
  const button = new THREE.Mesh(new THREE.CylinderGeometry(0.005, 0.005, 0.006, 12).rotateZ(Math.PI / 2).translate(0.034, 0.086, 0), mats.red);
  lever.add(button);
  group.add(lever);
  // the hand's hold: across the bar, forefinger inboard, the wrist behind and above
  return { group, lever, grip: { at: new THREE.Vector3(-0.012, 0.086, 0.002), axis: new THREE.Vector3(-1, 0, 0), back: new THREE.Vector3(0, 0.45, 1).normalize() } };
}

// ── switches in guards on the side consoles ──
const toggleGeo = () => unify([new THREE.CylinderGeometry(0.0014, 0.0017, 0.016, 6).translate(0, 0.008, 0), new THREE.SphereGeometry(0.0026, 6, 3).translate(0, 0.016, 0)]);
const guardGeo = () =>
  unify([
    new THREE.CylinderGeometry(0.0046, 0.0046, 0.003, 6).translate(0, 0.0015, 0),
    new THREE.BoxGeometry(0.0016, 0.013, 0.017).translate(-0.0068, 0.0065, 0),
    new THREE.BoxGeometry(0.0016, 0.013, 0.017).translate(0.0068, 0.0065, 0),
  ]);
// a red cover, shut over its switch, on two cheeks
const coverGeo = () =>
  unify([
    roundedBox(0.016, 0.005, 0.024, 0.0018, 1).translate(0, 0.016, 0),
    new THREE.BoxGeometry(0.0015, 0.014, 0.02).translate(-0.0075, 0.008, 0),
    new THREE.BoxGeometry(0.0015, 0.014, 0.02).translate(0.0075, 0.008, 0),
  ]);

// on a plane's face: its point at (u, v), lifted, and its turn with +y out
const onPlane = (mesh, u, v, lift = 0) => new THREE.Vector3(u, v, lift).applyMatrix4(mesh.matrixWorld);
const outOf = (mesh) => {
  const q = mesh.getWorldQuaternion(new THREE.Quaternion());
  // the plane's +z (out of its face) made the switch's +y, its +x kept along the row
  return q.multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), Math.PI / 2));
};

export function switches(consoles, mats, { avoid = null } = {}) {
  const group = new THREE.Group();
  const togs = [];
  const guards = [];
  const covers = [];
  const labelAt = [];
  const flip = new THREE.Quaternion();
  const e = new THREE.Euler();
  const one = new THREE.Vector3(1, 1, 1);
  let s = 0;
  for (const [c, con] of consoles.entries()) {
    con.updateWorldMatrix(true, false);
    const q = outOf(con);
    const free = (p) => !avoid || p.distanceTo(avoid) > 0.085;
    // two rows of guarded toggles down the console's lower half, a placard under each
    for (const [v, n, u0, u1] of [
      [-0.022, 9, -0.25, 0.25],
      [-0.052, 7, -0.22, 0.22],
    ]) {
      let placed = 0;
      for (let i = 0; i < n; i++) {
        const u = u0 + ((u1 - u0) * i) / (n - 1);
        const at = onPlane(con, u, v, 0.0005);
        if (!free(at)) continue;
        const red = (i + c) % 4 === 1 && v > -0.03;
        const m = new THREE.Matrix4().compose(at, q, one);
        (red ? covers : guards).push(m);
        if (!red) {
          flip.setFromEuler(e.set((s++ * 7) % 3 === 0 ? -0.4 : 0.4, 0, 0));
          togs.push(new THREE.Matrix4().compose(at, q.clone().multiply(flip), one));
        } else guards.push(m);
        placed++;
      }
      if (placed) labelAt.push({ at: onPlane(con, (u0 + u1) / 2 + (c ? 0.02 : -0.02), v - 0.017, 0.0008), quat: con.getWorldQuaternion(new THREE.Quaternion()), cell: (labelAt.length * 3) % 8, w: 0.05 });
    }
  }
  const inst = (geo, mat, list) => {
    const m = new THREE.InstancedMesh(geo, mat, Math.max(1, list.length));
    list.forEach((x, i) => m.setMatrixAt(i, x));
    m.count = list.length;
    m.instanceMatrix.needsUpdate = true;
    m.computeBoundingSphere();
    group.add(m);
    return m;
  };
  inst(toggleGeo(), mats.chrome, togs);
  inst(guardGeo(), mats.black, guards);
  inst(coverGeo(), mats.red, covers);
  return { group, labelAt };
}

// ── placards: short words on dark plates, one atlas, one draw ──
const WORDS = ['PWR', 'S-FOIL', 'DEFL', 'COMM', 'LASER', 'TORP', 'NAV', 'ENG'];
function labelAtlas() {
  return painted(512, 128, (g, w, h) => {
    const cw = w / 4;
    const chh = h / 2;
    WORDS.forEach((word, i) => {
      const x = (i % 4) * cw;
      const y = Math.floor(i / 4) * chh;
      g.fillStyle = '#1b1c1f';
      g.fillRect(x, y, cw, chh);
      g.strokeStyle = 'rgba(220,214,196,0.7)';
      g.lineWidth = 3;
      g.strokeRect(x + 5, y + 5, cw - 10, chh - 10);
      g.fillStyle = '#e4dcc6';
      g.font = `bold ${Math.round(chh * 0.46)}px monospace`;
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.fillText(word, x + cw / 2, y + chh / 2 + 2);
      // (a thumb's worth of wear on some)
      if (i % 3 === 1) {
        g.fillStyle = 'rgba(60,58,52,0.55)';
        g.beginPath();
        g.ellipse(x + cw * 0.7, y + chh * 0.6, cw * 0.16, chh * 0.24, 0.4, 0, Math.PI * 2);
        g.fill();
      }
    });
  });
}

export function labels(spots) {
  const map = labelAtlas();
  const geos = spots.map(({ at, quat, cell, w = 0.045 }) => {
    const g = new THREE.PlaneGeometry(w, w / 4);
    const uv = g.attributes.uv;
    const cu = (cell % 4) / 4;
    const cv = 1 - (Math.floor(cell / 4) + 1) / 2;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, cu + uv.getX(i) / 4, cv + uv.getY(i) / 2);
    return g.applyQuaternion(quat).translate(at.x, at.y, at.z);
  });
  const mat = grain(new THREE.MeshStandardMaterial({ map, roughness: 0.75, metalness: 0.1, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }), 'metal', { repeat: 3, strength: 0.35 });
  return new THREE.Mesh(unify(geos), mat);
}

// CRT phosphor glass finish: horizontal scanlines, radial vignette, dark bezel shadow
export function crtFinish(g, w, h) {
  const step = Math.max(2, Math.round(h / 90));
  g.fillStyle = 'rgba(0,0,0,0.34)';
  for (let y = 0; y < h; y += step) g.fillRect(0, y, w, 1);
  const vig = g.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.22, w / 2, h / 2, Math.max(w, h) * 0.72);
  vig.addColorStop(0, 'rgba(0,0,0,0)');
  vig.addColorStop(0.7, 'rgba(0,0,0,0.22)');
  vig.addColorStop(1, 'rgba(0,0,0,0.76)');
  g.fillStyle = vig;
  g.fillRect(0, 0, w, h);
  g.strokeStyle = 'rgba(0,0,0,0.7)';
  g.lineWidth = Math.max(3, Math.round(w * 0.025));
  g.strokeRect(0, 0, w, h);
}

// ── the panel's screens: one canvas for the three, one draw ──
// cells: [{ draw(g, w, h, t), w (metres), h }]; places: [{ at, quat }] a cell each
// the screens' brightness (linear; they are drawn past the film, toneMapped false): under 1, so the brightest trace
// never clips to white, and under where the X-wing's bloom starts (grade.js, its threshold less its knee), so a
// screen reads lit and sharp and only the indicator lamps, hotter, glow
export const SCREEN_GLOW = 0.95;
export function screenAtlas(cells, { px = 512, fps = 20, glow = SCREEN_GLOW } = {}) {
  const cw = Math.floor(px / cells.length);
  const ph = Math.round(cw * Math.max(...cells.map((c) => c.h / c.w)));
  const canvas = document.createElement('canvas');
  canvas.width = px;
  canvas.height = ph;
  const g = canvas.getContext('2d');
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.minFilter = THREE.LinearFilter;
  tex.generateMipmaps = false;
  const hOf = (c) => Math.round((cw * c.h) / c.w);
  const paint = (t) => {
    cells.forEach((c, i) => {
      g.save();
      g.translate(i * cw, 0);
      g.beginPath();
      g.rect(0, 0, cw, hOf(c));
      g.clip();
      c.draw(g, cw, hOf(c), t);
      crtFinish(g, cw, hOf(c));
      g.restore();
    });
    tex.needsUpdate = true;
  };
  paint(0);
  const mat = new THREE.MeshBasicMaterial({ map: tex, toneMapped: false, color: new THREE.Color(glow, glow, glow) });
  let last = -1;
  return {
    mesh(places) {
      const geos = cells.map((c, i) => {
        const p = new THREE.PlaneGeometry(c.w, c.h);
        const uv = p.attributes.uv;
        for (let k = 0; k < uv.count; k++) uv.setXY(k, (i * cw + uv.getX(k) * cw) / px, 1 - (1 - uv.getY(k)) * (hOf(c) / ph));
        return p.applyQuaternion(places[i].quat).translate(places[i].at.x, places[i].at.y, places[i].at.z);
      });
      return new THREE.Mesh(unify(geos), mat);
    },
    tick(t) {
      const f = Math.floor(t * fps);
      if (f === last) return;
      last = f;
      paint(t);
    },
    dispose() {
      tex.dispose();
      mat.dispose();
    },
  };
}

// a screen's bezel: a deep hooded cowling recessing the CRT 20 mm behind the front lip
export function bezels(places) {
  return unify(
    places.flatMap(({ at, quat, w, h }) => {
      const b = 0.011;
      const parts = [
        roundedBox(w + 2 * b, b, 0.03, 0.004, 1).translate(0, (h + b) / 2, 0.011),
        roundedBox(w + 2 * b, b, 0.024, 0.004, 1).translate(0, -(h + b) / 2, 0.008),
        roundedBox(b, h, 0.024, 0.004, 1).translate((w + b) / 2, 0, 0.008),
        roundedBox(b, h, 0.024, 0.004, 1).translate(-(w + b) / 2, 0, 0.008),
        roundedBox(w + 2 * b + 0.006, h + 2 * b + 0.006, 0.014, 0.004, 1).translate(0, 0, -0.01),
      ];
      return parts.map((g) => g.applyQuaternion(quat).translate(at.x, at.y, at.z));
    }),
  );
}

// the glass over each screen: a sheen near the outer bezel lip, in front of the recessed CRT
export function sheen(places) {
  const sheenMap = painted(64, 64, (g, w, h) => {
    const gr = g.createLinearGradient(0, 0, w, h);
    gr.addColorStop(0, 'rgba(255,255,255,0.55)');
    gr.addColorStop(0.35, 'rgba(255,255,255,0.12)');
    gr.addColorStop(0.5, 'rgba(255,255,255,0.0)');
    gr.addColorStop(1, 'rgba(255,255,255,0.06)');
    g.clearRect(0, 0, w, h);
    g.fillStyle = gr;
    g.fillRect(0, 0, w, h);
  });
  const geos = places.map(({ at, quat, w, h }) => new THREE.PlaneGeometry(w, h).translate(0, 0, 0.017).applyQuaternion(quat).translate(at.x, at.y, at.z));
  const mat = new THREE.MeshBasicMaterial({ map: sheenMap, transparent: true, opacity: 0.22, depthWrite: false, toneMapped: false, color: 0xdfe8ff });
  const mesh = new THREE.Mesh(unify(geos), mat);
  mesh.renderOrder = 5;
  return mesh;
}

// ── the footwell under the panel: its walls, its floor running into the
// nose, the rudder pedals on their arms ──
export function footwell() {
  const parts = [];
  for (const sx of [-1, 1]) {
    parts.push(new THREE.BoxGeometry(0.02, 0.56, 0.5).translate(sx * 0.27, 0.33, -0.5));
    // a pedal: its plate tipped back, on an arm from its pivot
    const plate = roundedBox(0.075, 0.12, 0.014, 0.006, 1).rotateX(-0.95).translate(sx * 0.15, 0.13, -0.52);
    const arm = new THREE.BoxGeometry(0.014, 0.014, 0.12).rotateX(-0.4).translate(sx * 0.15, 0.1, -0.6);
    const heel = new THREE.BoxGeometry(0.09, 0.012, 0.05).translate(sx * 0.15, 0.06, -0.44);
    parts.push(plate, arm, heel);
  }
  parts.push(new THREE.BoxGeometry(0.56, 0.6, 0.02).translate(0, 0.33, -0.76));
  parts.push(new THREE.BoxGeometry(0.56, 0.02, 0.54).translate(0, 0.625, -0.5));
  parts.push(new THREE.BoxGeometry(0.56, 0.02, 0.6).translate(0, 0.045, -0.46));
  return unify(parts);
}

// ── conduit runs: every run's tubes one draw, every clamp one ──
export function mergeConduits(groups) {
  const tubes = [];
  const clamps = [];
  let clampGeo = null;
  let clampMat = null;
  let tubeMat = null;
  const m = new THREE.Matrix4();
  for (const grp of groups) {
    for (const o of grp.children) {
      if (o.isInstancedMesh) {
        clampGeo ??= o.geometry;
        clampMat ??= o.material;
        for (let i = 0; i < o.count; i++) {
          o.getMatrixAt(i, m);
          clamps.push(m.clone());
        }
        if (o.geometry !== clampGeo) o.geometry.dispose();
      } else if (o.isMesh) {
        tubeMat ??= o.material;
        tubes.push(o.geometry);
      }
    }
  }
  const group = new THREE.Group();
  group.add(new THREE.Mesh(mergeGeometries(tubes), tubeMat));
  for (const g of tubes) g.dispose();
  // (the clamps are one size, whichever run: the first run's box serves them all)
  const inst = new THREE.InstancedMesh(clampGeo, clampMat, clamps.length);
  clamps.forEach((x, i) => inst.setMatrixAt(i, x));
  inst.instanceMatrix.needsUpdate = true;
  inst.computeBoundingSphere();
  group.add(inst);
  return group;
}
