// Procedural hologram CanvasTextures (Fresnel matcap, scanlines, emitter cone, tactical bearing
// grid), wireframe shield contours and high-craft unit-length fallback 3D ship silhouettes (−Z bow)
// for ./holoTable.js. Zero ShaderMaterial or onBeforeCompile calls (WebGL and WebGPU share one path).

import * as T from 'three';

function makeCanvasTex(w, h, paint, { repeat = false, srgb = true } = {}) {
  let tex;
  const canvas = typeof document !== 'undefined' ? document.createElement('canvas') : null;
  const ctx = canvas ? canvas.getContext('2d') : null;
  if (canvas && ctx) {
    canvas.width = w;
    canvas.height = h;
    paint(ctx, w, h);
    tex = new T.CanvasTexture(canvas);
  } else {
    const data = new Uint8Array(4 * 4 * 4).fill(255);
    tex = new T.DataTexture(data, 4, 4);
    tex.needsUpdate = true;
  }
  tex.colorSpace = srgb ? T.SRGBColorSpace : T.NoColorSpace;
  if (repeat) {
    tex.wrapS = T.RepeatWrapping;
    tex.wrapT = T.RepeatWrapping;
  }
  return tex;
}

// View-dependent Fresnel matcap used with MeshMatcapMaterial + NormalBlending so every ship hull
// renders with a deep translucent core, directional bevel relief and crisp rim edges without blowout.
export function makeFresnelMatcapTex() {
  return makeCanvasTex(256, 256, (c, w, h) => {
    const cx = w / 2;
    const cy = h / 2;
    const R = w * 0.5;
    c.fillStyle = '#0e1e2c';
    c.fillRect(0, 0, w, h);

    // Base radial Fresnel ramp: dark translucent glass core rising sharply only at grazing angles.
    const g = c.createRadialGradient(cx, cy, R * 0.04, cx, cy, R);
    g.addColorStop(0.0, 'rgb(14, 30, 44)');
    g.addColorStop(0.45, 'rgb(24, 52, 72)');
    g.addColorStop(0.74, 'rgb(78, 134, 168)');
    g.addColorStop(0.92, 'rgb(154, 210, 240)');
    g.addColorStop(1.0, 'rgb(186, 232, 255)');
    c.fillStyle = g;
    c.beginPath();
    c.arc(cx, cy, R, 0, Math.PI * 2);
    c.fill();

    // Subtle top-left directional bevel key so terraced decks, globes and trenches read in 3D relief.
    const key = c.createRadialGradient(cx - R * 0.26, cy - R * 0.34, 2, cx - R * 0.26, cy - R * 0.34, R * 0.62);
    key.addColorStop(0, 'rgba(190, 235, 255, 0.20)');
    key.addColorStop(0.55, 'rgba(150, 205, 240, 0.07)');
    key.addColorStop(1, 'rgba(150, 205, 240, 0)');
    c.fillStyle = key;
    c.beginPath();
    c.arc(cx, cy, R, 0, Math.PI * 2);
    c.fill();
  });
}

export function makeScanlineTex() {
  return makeCanvasTex(128, 256, (c, w, h) => {
    c.clearRect(0, 0, w, h);
    for (let y = 0; y < h; y++) {
      const fine = y % 4 === 0 ? 0.96 : y % 4 === 1 ? 0.42 : 0.08;
      const band = 0.6 + 0.4 * Math.sin((y / h) * Math.PI * 4);
      const a = Math.min(1, fine * band);
      c.fillStyle = `rgba(215, 245, 255, ${a.toFixed(3)})`;
      c.fillRect(0, y, w, 1);
    }
  }, { repeat: true });
}

export function makeConeTex() {
  return makeCanvasTex(256, 256, (c, w, h) => {
    const g = c.createLinearGradient(0, h, 0, 0);
    g.addColorStop(0, 'rgba(116, 210, 255, 0.36)');
    g.addColorStop(0.35, 'rgba(84, 186, 245, 0.13)');
    g.addColorStop(0.85, 'rgba(84, 186, 245, 0.03)');
    g.addColorStop(1, 'rgba(84, 186, 245, 0)');
    c.fillStyle = g;
    c.fillRect(0, 0, w, h);
    c.fillStyle = 'rgba(168, 228, 255, 0.10)';
    for (let x = 0; x < w; x += 16) c.fillRect(x, 0, 1.5, h);
    c.fillStyle = 'rgba(0, 0, 0, 0.28)';
    for (let y = 0; y < h; y += 6) c.fillRect(0, y, w, 2);
  }, { repeat: true });
}

export function makeLensTex() {
  return makeCanvasTex(512, 512, (c, w, h) => {
    const cx = w / 2;
    const cy = h / 2;
    const R = w * 0.49;
    c.clearRect(0, 0, w, h);
    const g = c.createRadialGradient(cx, cy, 4, cx, cy, R);
    g.addColorStop(0, 'rgba(132, 214, 255, 0.52)');
    g.addColorStop(0.18, 'rgba(76, 182, 242, 0.28)');
    g.addColorStop(0.55, 'rgba(32, 112, 182, 0.09)');
    g.addColorStop(1, 'rgba(12, 46, 84, 0)');
    c.fillStyle = g;
    c.beginPath();
    c.arc(cx, cy, R, 0, Math.PI * 2);
    c.fill();
    for (const [share, alpha] of [[0.3, 0.24], [0.62, 0.2], [0.92, 0.3]]) {
      c.strokeStyle = `rgba(116, 206, 250, ${alpha})`;
      c.lineWidth = 2;
      c.beginPath();
      c.arc(cx, cy, R * share, 0, Math.PI * 2);
      c.stroke();
    }
  });
}

export function makeGridTex() {
  return makeCanvasTex(1024, 1024, (c, w, h) => {
    c.clearRect(0, 0, w, h);
    const cx = w / 2;
    const cy = h / 2;
    const R = w * 0.48;

    const rad = c.createRadialGradient(cx, cy, 8, cx, cy, R);
    rad.addColorStop(0, 'rgba(76, 184, 242, 0.07)');
    rad.addColorStop(0.45, 'rgba(42, 132, 202, 0.03)');
    rad.addColorStop(1, 'rgba(24, 88, 152, 0)');
    c.fillStyle = rad;
    c.beginPath();
    c.arc(cx, cy, R, 0, Math.PI * 2);
    c.fill();

    // Port and starboard heavy turbolaser broadside firing-arc wedges.
    c.fillStyle = 'rgba(76, 182, 242, 0.035)';
    for (const start of [-0.52, Math.PI - 0.52]) {
      c.beginPath();
      c.moveTo(cx, cy);
      c.arc(cx, cy, R * 0.96, start, start + 1.04);
      c.closePath();
      c.fill();
    }

    // Concentric tactical range rings.
    for (const [share, alpha, lw, dash] of [
      [0.24, 0.2, 1.5, [6, 8]],
      [0.46, 0.26, 1.5, []],
      [0.7, 0.32, 2, []],
      [0.95, 0.54, 2.5, []],
      [0.99, 0.28, 1.5, []],
    ]) {
      c.save();
      c.setLineDash(dash);
      c.strokeStyle = `rgba(110, 202, 248, ${alpha})`;
      c.lineWidth = lw;
      c.beginPath();
      c.arc(cx, cy, R * share, 0, Math.PI * 2);
      c.stroke();
      c.restore();
    }

    // Azimuth spokes every 30° and fine perimeter ticks every 5°.
    for (let deg = 0; deg < 360; deg += 5) {
      const a = (deg - 90) * (Math.PI / 180);
      const major = deg % 30 === 0;
      const cardinal = deg % 90 === 0;
      const r0 = major ? R * 0.24 : deg % 15 === 0 ? R * 0.89 : R * 0.925;
      const r1 = R * 0.985;
      c.strokeStyle = cardinal ? 'rgba(148, 218, 250, 0.48)' : major ? 'rgba(84, 186, 242, 0.18)' : 'rgba(84, 186, 242, 0.26)';
      c.lineWidth = cardinal ? 2 : 1.2;
      c.beginPath();
      c.moveTo(cx + Math.cos(a) * r0, cy + Math.sin(a) * r0);
      c.lineTo(cx + Math.cos(a) * r1, cy + Math.sin(a) * r1);
      c.stroke();
    }

    // Cardinal degree ticks (000 bow aligns with −Z dead ahead out the bridge windows).
    c.font = '600 20px monospace';
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillStyle = 'rgba(156, 224, 255, 0.56)';
    for (const [deg, label] of [[0, '000'], [90, '090'], [180, '180'], [270, '270']]) {
      const a = (deg - 90) * (Math.PI / 180);
      const tr = R * 0.84;
      c.fillText(label, cx + Math.cos(a) * tr, cy + Math.sin(a) * tr);
    }

    // Bow heading chevron at 000° (top of texture maps to −Z on the rotated plane).
    c.fillStyle = 'rgba(170, 232, 255, 0.72)';
    c.beginPath();
    c.moveTo(cx, cy - R * 0.995);
    c.lineTo(cx - 13, cy - R * 0.915);
    c.lineTo(cx + 13, cy - R * 0.915);
    c.closePath();
    c.fill();

    c.fillStyle = 'rgba(0, 0, 0, 0.18)';
    for (let y = 0; y < h; y += 6) c.fillRect(0, y, w, 2);
  });
}

// Clean open wireframe ellipsoid shield contour (equator, latitude bands and two meridians) so
// the real 3D warship inside stays razor crisp without a milky opaque SphereGeometry fogging it.
export function makeShieldWireGeo(rx = 0.34, ry = 0.19, rz = 0.54) {
  const verts = [];
  const pushEllipse = (segs, sample) => {
    for (let i = 0; i < segs; i++) {
      const a0 = (i / segs) * Math.PI * 2;
      const a1 = ((i + 1) / segs) * Math.PI * 2;
      const p0 = sample(a0);
      const p1 = sample(a1);
      verts.push(p0[0], p0[1], p0[2], p1[0], p1[1], p1[2]);
    }
  };
  // Equatorial contour.
  pushEllipse(48, (a) => [Math.cos(a) * rx, 0, Math.sin(a) * rz]);
  // Upper and lower latitude rings.
  for (const s of [-0.5, 0.5]) {
    const k = Math.sqrt(1 - s * s);
    pushEllipse(36, (a) => [Math.cos(a) * rx * k, s * ry, Math.sin(a) * rz * k]);
  }
  // Fore-aft dorsal-ventral meridian and athwartship meridian.
  pushEllipse(40, (a) => [0, Math.sin(a) * ry, Math.cos(a) * rz]);
  pushEllipse(32, (a) => [Math.cos(a) * rx, Math.sin(a) * ry, 0]);

  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(verts, 3));
  return g;
}

// Single crisp equatorial hit-ripple ring for shield impacts.
export function makeRippleRingGeo(rx = 0.36, rz = 0.56, segs = 48) {
  const verts = [];
  for (let i = 0; i < segs; i++) {
    const a0 = (i / segs) * Math.PI * 2;
    const a1 = ((i + 1) / segs) * Math.PI * 2;
    verts.push(Math.cos(a0) * rx, 0, Math.sin(a0) * rz, Math.cos(a1) * rx, 0, Math.sin(a1) * rz);
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(verts, 3));
  return g;
}

function mergeGeos(list) {
  const positions = [];
  for (const g of list) {
    const nonIdx = g.index ? g.toNonIndexed() : g;
    const pos = nonIdx.getAttribute('position');
    for (let i = 0; i < pos.count; i++) positions.push(pos.getX(i), pos.getY(i), pos.getZ(i));
    if (nonIdx !== g) nonIdx.dispose();
    g.dispose();
  }
  const out = new T.BufferGeometry();
  out.setAttribute('position', new T.Float32BufferAttribute(positions, 3));
  const uvs = new Float32Array((positions.length / 3) * 2);
  for (let i = 0; i < positions.length / 3; i++) {
    uvs[i * 2] = positions[i * 3] * 1.4 + 0.5;
    uvs[i * 2 + 1] = positions[i * 3 + 1] * 4.5 + positions[i * 3 + 2] * 0.35 + 0.5;
  }
  out.setAttribute('uv', new T.Float32BufferAttribute(uvs, 2));
  out.computeVertexNormals();
  out.computeBoundingBox();
  out.computeBoundingSphere();
  return out;
}

const part = (geo, x, y, z, sx = 1, sy = 1, sz = 1) => geo.scale(sx, sy, sz).translate(x, y, z);

function makeBoxTrapezoid(wFront, wBack, hFront, hBack, len) {
  const z0 = -len * 0.5;
  const z1 = len * 0.5;
  const v = [
    [-wFront, hFront * 0.5, z0], [wFront, hFront * 0.5, z0],
    [wBack, hBack * 0.5, z1], [-wBack, hBack * 0.5, z1],
    [-wFront, -hFront * 0.5, z0], [wFront, -hFront * 0.5, z0],
    [wBack, -hBack * 0.5, z1], [-wBack, -hBack * 0.5, z1],
  ];
  const faces = [
    [0, 3, 2], [0, 2, 1],
    [4, 5, 6], [4, 6, 7],
    [0, 1, 5], [0, 5, 4],
    [2, 3, 7], [2, 7, 6],
    [0, 4, 7], [0, 7, 3],
    [1, 2, 6], [1, 6, 5],
  ];
  const pts = [];
  for (const [a, b, c] of faces) pts.push(...v[a], ...v[b], ...v[c]);
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(pts, 3));
  return g;
}

// Loft closed elliptical/shaped cross-sections along Z (nose at −0.5, stern at +0.5).
function loftHull(stations, radialSegs = 20) {
  const ringPts = stations.map(([z, rx, ry, yOff = 0, ridge = 0]) => {
    const ring = [];
    for (let i = 0; i < radialSegs; i++) {
      const a = (i / radialSegs) * Math.PI * 2;
      const ca = Math.cos(a);
      const sa = Math.sin(a);
      const mod = 1 + ridge * Math.cos(a * 4) * (sa > 0 ? 1 : 0.45);
      ring.push([ca * rx * mod, sa * ry * mod + yOff, z]);
    }
    return ring;
  });
  const pts = [];
  for (let s = 0; s < ringPts.length - 1; s++) {
    const r0 = ringPts[s];
    const r1 = ringPts[s + 1];
    for (let i = 0; i < radialSegs; i++) {
      const j = (i + 1) % radialSegs;
      pts.push(...r0[i], ...r1[j], ...r1[i], ...r0[i], ...r0[j], ...r1[j]);
    }
  }
  // Nose and stern caps.
  const f = stations[0];
  const b = stations[stations.length - 1];
  const nose = [0, f[3] ?? 0, f[0] - 0.01];
  const tail = [0, b[3] ?? 0, b[0] + 0.008];
  const first = ringPts[0];
  const last = ringPts[ringPts.length - 1];
  for (let i = 0; i < radialSegs; i++) {
    const j = (i + 1) % radialSegs;
    pts.push(...nose, ...first[j], ...first[i]);
    pts.push(...tail, ...last[i], ...last[j]);
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(pts, 3));
  return g;
}

const HALF_PI = Math.PI / 2;
const box = (w, h, d, x, y, z, rz = 0) => {
  const g = new T.BoxGeometry(w, h, d);
  if (rz) g.rotateZ(rz);
  return g.translate(x, y, z);
};
const cyl = (r1, r2, len, seg, x, y, z, axis = null) => {
  const g = new T.CylinderGeometry(r1, r2, len, seg);
  if (axis === 'x') g.rotateX(HALF_PI);
  else if (axis === 'z') g.rotateZ(HALF_PI);
  return g.translate(x, y, z);
};
const sph = (r, ws, hs, x, y, z, sx = 1, sy = 1, sz = 1) => part(new T.SphereGeometry(r, ws, hs), x, y, z, sx, sy, sz);
const trap = (w0, w1, h0, h1, len, x, y, z, ry = 0) => {
  const g = makeBoxTrapezoid(w0, w1, h0, h1, len);
  if (ry) g.rotateY(ry);
  return g.translate(x, y, z);
};
const pairX = (fn) => [fn(-1), fn(1)];

function makeHexPanel(x, height = 0.86, len = 0.78, thick = 0.045) {
  const shape = new T.Shape();
  shape.moveTo(0, height * 0.5);
  shape.lineTo(len * 0.32, height * 0.5);
  shape.lineTo(len * 0.5, 0);
  shape.lineTo(len * 0.32, -height * 0.5);
  shape.lineTo(-len * 0.32, -height * 0.5);
  shape.lineTo(-len * 0.5, 0);
  shape.lineTo(-len * 0.32, height * 0.5);
  shape.closePath();
  return new T.ExtrudeGeometry(shape, { depth: thick, bevelEnabled: false }).translate(0, 0, -thick * 0.5).rotateY(HALF_PI).translate(x, 0, 0);
}

// High-detail Imperial-II Star Destroyer fallback silhouette (1,600 m proportions, −Z bow).
function makeWedgeGeo() {
  const v = [
    [0, 0.0, -0.5], [-0.303, 0.008, 0.45], [0.303, 0.008, 0.45], [-0.303, -0.022, 0.45], [0.303, -0.022, 0.45],
    [0, 0.056, 0.43], [0, -0.068, 0.16], [0, -0.036, 0.47], [-0.14, 0.014, 0.49], [0.14, 0.014, 0.49], [0, -0.004, -0.5],
  ];
  const faces = [
    [0, 1, 5], [0, 5, 2], [1, 8, 5], [5, 9, 2], [8, 9, 5], [10, 6, 3], [10, 4, 6], [6, 7, 3], [6, 4, 7],
    [0, 10, 3], [0, 3, 1], [0, 2, 4], [0, 4, 10], [1, 3, 7], [1, 7, 8], [2, 9, 7], [2, 7, 4], [8, 7, 9],
  ];
  const hullPts = [];
  for (const [a, b, c] of faces) hullPts.push(...v[a], ...v[b], ...v[c]);
  const hull = new T.BufferGeometry();
  hull.setAttribute('position', new T.Float32BufferAttribute(hullPts, 3));
  return mergeGeos([
    hull,
    trap(0.05, 0.175, 0.024, 0.044, 0.56, 0, 0.042, 0.14),
    trap(0.04, 0.125, 0.022, 0.038, 0.37, 0, 0.078, 0.21),
    trap(0.036, 0.088, 0.022, 0.03, 0.22, 0, 0.106, 0.275),
    trap(0.026, 0.036, 0.09, 0.105, 0.085, 0, 0.155, 0.32),
    trap(0.096, 0.086, 0.038, 0.032, 0.068, 0, 0.212, 0.322),
    box(0.11, 0.012, 0.032, 0, 0.226, 0.296),
    ...pairX((s) => sph(0.022, 16, 12, s * 0.056, 0.246, 0.322)),
    cyl(0.004, 0.009, 0.048, 8, 0, 0.252, 0.335),
    sph(0.046, 16, 12, 0, -0.052, 0.12, 1.0, 0.62, 1.1),
    cyl(0.034, 0.028, 0.055, 16, 0, 0.005, 0.495, 'x'),
    ...pairX((s) => cyl(0.034, 0.028, 0.055, 16, s * 0.118, 0.005, 0.47, 'x')),
    ...pairX((s) => cyl(0.018, 0.014, 0.04, 12, s * 0.06, 0.026, 0.48, 'x')),
    ...pairX((s) => cyl(0.018, 0.014, 0.04, 12, s * 0.06, -0.018, 0.48, 'x')),
  ]);
}

// Sculpted lofted Mon Calamari MC80 Liberty cruiser.
const CRUISER_HULL = [[-0.49, 0.024, 0.016, 0, 0], [-0.42, 0.072, 0.036, 0.002, 0.05], [-0.28, 0.125, 0.054, 0.004, 0.08], [-0.1, 0.155, 0.068, 0.006, 0.08], [0.08, 0.172, 0.072, 0.008, 0.06], [0.24, 0.162, 0.064, 0.006, 0.05], [0.39, 0.136, 0.052, 0.002, 0.04], [0.48, 0.105, 0.042, 0, 0.02]];
const CRUISER_WING = [[-0.08, 0.022, 0.012, 0, 0], [0.05, 0.078, 0.022, 0, 0], [0.18, 0.086, 0.024, 0, 0], [0.29, 0.042, 0.016, 0, 0]];

const HULL_BUILDERS = {
  wedge: makeWedgeGeo,
  cruiser: () => mergeGeos([
    loftHull(CRUISER_HULL, 24),
    ...pairX((s) => loftHull(CRUISER_WING, 14).translate(s * 0.185, 0, 0)),
    trap(0.01, 0.018, 0.028, 0.075, 0.19, 0, 0.082, 0.24),
    ...pairX((s) => cyl(0.026, 0.02, 0.26, 12, s * 0.22, 0.005, 0.16, 'x')),
    cyl(0.026, 0.022, 0.055, 14, 0, 0, 0.49, 'x'),
    ...pairX((s) => cyl(0.02, 0.017, 0.05, 12, s * 0.068, 0.002, 0.48, 'x')),
    ...pairX((s) => cyl(0.013, 0.011, 0.04, 10, s * 0.115, 0.004, 0.465, 'x')),
  ]),
  frigate: () => mergeGeos([
    trap(0.052, 0.082, 0.22, 0.28, 0.3, 0, -0.015, -0.34),
    trap(0.028, 0.042, 0.14, 0.18, 0.18, 0, -0.18, -0.33),
    box(0.092, 0.06, 0.18, 0, 0.14, -0.26),
    box(0.036, 0.044, 0.44, 0, 0.03, 0.02),
    box(0.058, 0.022, 0.36, 0, 0.058, 0.01),
    box(0.062, 0.052, 0.12, 0, -0.015, 0.08),
    trap(0.085, 0.11, 0.14, 0.16, 0.24, 0, 0.015, 0.37),
    ...pairX((s) => box(0.018, 0.21, 0.16, s * 0.095, 0.02, 0.38)),
  ]),
  corvette: () => mergeGeos([
    cyl(0.085, 0.085, 0.31, 18, 0, 0, -0.4, 'z'),
    ...pairX((s) => sph(0.085, 14, 10, s * 0.155, 0, -0.4)),
    cyl(0.065, 0.085, 0.22, 16, 0, 0, -0.25, 'x'),
    cyl(0.082, 0.092, 0.44, 16, 0, 0, 0.06, 'x'),
    cyl(0.028, 0.036, 0.04, 10, 0, 0.096, -0.04),
    cyl(0.036, 0.028, 0.04, 10, 0, -0.096, -0.04),
    trap(0.11, 0.165, 0.11, 0.125, 0.22, 0, 0, 0.37),
    ...[-0.11, -0.055, 0, 0.055, 0.11].flatMap((nx) => [-0.032, 0.032].map((ny) => cyl(0.021, 0.018, 0.045, 10, nx, ny, 0.485, 'x'))),
  ]),
  ring: () => mergeGeos([
    sph(0.145, 18, 12, 0, 0.02, 0),
    new T.TorusGeometry(0.39, 0.072, 12, 32, Math.PI * 1.66).rotateX(HALF_PI).rotateY(Math.PI * 0.67),
    ...pairX((s) => box(0.24, 0.04, 0.06, s * 0.19, 0, 0)),
  ]),
  carrier: () => mergeGeos([
    trap(0.075, 0.105, 0.095, 0.13, 0.92, 0, 0, 0.02),
    trap(0.016, 0.028, 0.11, 0.21, 0.26, 0, 0.145, 0.25),
    ...pairX((s) => box(0.058, 0.062, 0.34, s * 0.075, 0, -0.32)),
  ]),
};

// Distinct fighter fallback silhouettes (all unit length along −Z bow).
const FIGHTER_BUILDERS = {
  tie: () => mergeGeos([sph(0.24, 16, 12, 0, 0, 0), ...pairX((s) => makeHexPanel(s * 0.46, 0.96, 0.98, 0.048)), cyl(0.058, 0.058, 0.9, 10, 0, 0, 0, 'z'), box(0.18, 0.09, 0.14, 0, 0, 0.21)]),
  interceptor: () => mergeGeos([
    sph(0.2, 14, 10, 0, 0, 0.05),
    cyl(0.045, 0.045, 0.86, 10, 0, 0, 0.05, 'z'),
    ...[-1, 1].flatMap((s) => [
      box(0.04, 0.38, 0.84, s * 0.42, 0.16, 0, s * 0.32),
      box(0.04, 0.38, 0.84, s * 0.42, -0.16, 0, -s * 0.32),
      cyl(0.015, 0.015, 0.42, 6, s * 0.48, 0.29, -0.34, 'x'),
      cyl(0.015, 0.015, 0.42, 6, s * 0.48, -0.29, -0.34, 'x'),
    ]),
  ]),
  tiebomber: () => mergeGeos([...pairX((s) => cyl(0.16, 0.16, 0.62, 14, s * 0.19, 0, 0, 'x')), box(0.92, 0.09, 0.2, 0, 0, 0.02), ...pairX((s) => makeHexPanel(s * 0.54, 0.66, 0.82, 0.045))]),
  tieadvanced: () => mergeGeos([
    sph(0.22, 14, 10, 0, 0, 0, 1.0, 0.88, 1.15),
    box(0.26, 0.12, 0.34, 0, 0, 0.24),
    cyl(0.052, 0.052, 0.92, 10, 0, 0, 0, 'z'),
    ...[-1, 1].flatMap((s) => [box(0.046, 0.36, 0.82, s * 0.46, 0.15, 0.02, s * 0.42), box(0.046, 0.36, 0.82, s * 0.46, -0.15, 0.02, -s * 0.42)]),
  ]),
  tiedefender: () => mergeGeos([
    sph(0.18, 14, 10, 0, 0, 0),
    ...[0, 1, 2].flatMap((i) => {
      const a = (i / 3) * Math.PI * 2 + HALF_PI;
      return [box(0.48, 0.05, 0.12, Math.cos(a) * 0.24, Math.sin(a) * 0.24, 0, a), makeHexPanel(0, 0.46, 0.72, 0.04).rotateZ(a).translate(Math.cos(a) * 0.48, Math.sin(a) * 0.48, 0)];
    }),
  ]),
  tiestriker: () => mergeGeos([sph(0.15, 14, 10, 0, 0, 0.06, 1, 0.72, 1.5), ...pairX((s) => trap(0.03, 0.18, 0.028, 0.032, 0.96, s * 0.34, 0, 0.02))]),
  xwing: () => mergeGeos([
    trap(0.042, 0.105, 0.048, 0.115, 0.96, 0, 0, -0.02),
    box(0.078, 0.062, 0.24, 0, 0.065, 0.14),
    sph(0.032, 10, 8, 0, 0.072, 0.27),
    ...[-1, 1].flatMap((sx) =>
      [-1, 1].flatMap((sy) => [
        box(0.44, 0.026, 0.24, sx * 0.26, sy * 0.095, 0.24, sx * sy * 0.3),
        cyl(0.042, 0.038, 0.24, 10, sx * 0.13, sy * 0.058, 0.26, 'x'),
        cyl(0.011, 0.014, 0.56, 6, sx * 0.45, sy * 0.16, 0.02, 'x'),
      ]),
    ),
  ]),
  ywing: () => mergeGeos([trap(0.08, 0.12, 0.09, 0.11, 0.36, 0, 0, -0.32), box(0.09, 0.065, 0.34, 0, 0, -0.02), box(0.46, 0.045, 0.08, 0, 0, 0.06), ...pairX((s) => cyl(0.06, 0.054, 0.58, 12, s * 0.22, 0, 0.2, 'x'))]),
  awing: () => mergeGeos([trap(0.09, 0.32, 0.075, 0.12, 0.88, 0, 0, -0.04), sph(0.085, 12, 8, 0, 0.06, 0.06, 0.72, 0.62, 1.8), ...pairX((s) => box(0.032, 0.22, 0.3, s * 0.27, 0.05, 0.28))]),
  bwing: () => mergeGeos([box(0.08, 0.94, 0.16, 0, 0, 0), box(0.56, 0.06, 0.16, 0, 0.14, 0.02), cyl(0.08, 0.08, 0.44, 12, 0, 0.32, -0.14, 'x')]),
  uwing: () => mergeGeos([trap(0.11, 0.18, 0.08, 0.1, 0.66, 0, 0, -0.02), ...pairX((s) => trap(0.07, 0.14, 0.024, 0.028, 0.64, s * 0.24, 0, 0.08, -s * 0.14))]),
  falcon: () => mergeGeos([cyl(0.36, 0.36, 0.095, 24, 0, 0, 0.06), ...pairX((s) => trap(0.065, 0.115, 0.065, 0.08, 0.46, s * 0.125, 0, -0.27)), cyl(0.048, 0.056, 0.28, 12, 0.36, 0.02, -0.06, 'x'), box(0.22, 0.05, 0.1, 0.26, 0.01, -0.02), cyl(0.06, 0.04, 0.03, 12, -0.14, 0.068, -0.08)]),
  shuttle: () => mergeGeos([trap(0.08, 0.18, 0.12, 0.18, 0.64, 0, 0, 0.06), trap(0.075, 0.095, 0.075, 0.12, 0.32, 0, -0.03, -0.34), box(0.032, 0.56, 0.38, 0, 0.34, 0.08), ...pairX((s) => box(0.03, 0.58, 0.34, s * 0.28, -0.16, 0.08, -s * 0.88))]),
};

const buildMap = (builders) => Object.fromEntries(Object.entries(builders).map(([k, fn]) => [k, fn()]));
export const makeFighterShapes = () => buildMap(FIGHTER_BUILDERS);
export const makeHullShapes = () => buildMap(HULL_BUILDERS);
