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

// View-dependent Fresnel matcap texture used with MeshMatcapMaterial + AdditiveBlending so every
// ship hull and instanced fighter gets authentic glowing rim edges with a clean translucent core.
export function makeFresnelMatcapTex() {
  return makeCanvasTex(256, 256, (c, w, h) => {
    const cx = w / 2;
    const cy = h / 2;
    const R = w * 0.5;
    c.fillStyle = '#242c34';
    c.fillRect(0, 0, w, h);

    // Base radial Fresnel ramp: translucent dark core rising sharply at grazing silhouette angles.
    const g = c.createRadialGradient(cx, cy, R * 0.04, cx, cy, R);
    g.addColorStop(0.0, 'rgb(36, 44, 52)');
    g.addColorStop(0.4, 'rgb(48, 60, 70)');
    g.addColorStop(0.68, 'rgb(96, 114, 128)');
    g.addColorStop(0.84, 'rgb(184, 206, 220)');
    g.addColorStop(0.95, 'rgb(245, 252, 255)');
    g.addColorStop(1.0, 'rgb(255, 255, 255)');
    c.fillStyle = g;
    c.beginPath();
    c.arc(cx, cy, R, 0, Math.PI * 2);
    c.fill();

    // Subtle upper-dorsal key bevel so stepped terraces read crisply inside the silhouette.
    const key = c.createRadialGradient(cx - R * 0.24, cy - R * 0.34, 2, cx - R * 0.24, cy - R * 0.34, R * 0.62);
    key.addColorStop(0, 'rgba(255, 255, 255, 0.28)');
    key.addColorStop(0.55, 'rgba(210, 235, 255, 0.08)');
    key.addColorStop(1, 'rgba(255, 255, 255, 0)');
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
    g.addColorStop(0, 'rgba(130, 224, 255, 0.56)');
    g.addColorStop(0.35, 'rgba(94, 200, 255, 0.2)');
    g.addColorStop(0.85, 'rgba(94, 200, 255, 0.05)');
    g.addColorStop(1, 'rgba(94, 200, 255, 0)');
    c.fillStyle = g;
    c.fillRect(0, 0, w, h);
    c.fillStyle = 'rgba(195, 242, 255, 0.16)';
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
    g.addColorStop(0, 'rgba(186, 240, 255, 0.92)');
    g.addColorStop(0.18, 'rgba(96, 204, 255, 0.45)');
    g.addColorStop(0.55, 'rgba(38, 128, 198, 0.14)');
    g.addColorStop(1, 'rgba(12, 46, 84, 0)');
    c.fillStyle = g;
    c.beginPath();
    c.arc(cx, cy, R, 0, Math.PI * 2);
    c.fill();
    for (const [share, alpha] of [[0.3, 0.36], [0.62, 0.28], [0.92, 0.44]]) {
      c.strokeStyle = `rgba(130, 220, 255, ${alpha})`;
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
    rad.addColorStop(0, 'rgba(96, 206, 255, 0.14)');
    rad.addColorStop(0.45, 'rgba(54, 152, 224, 0.06)');
    rad.addColorStop(1, 'rgba(30, 104, 174, 0)');
    c.fillStyle = rad;
    c.beginPath();
    c.arc(cx, cy, R, 0, Math.PI * 2);
    c.fill();

    // Port and starboard heavy turbolaser broadside firing-arc wedges.
    c.fillStyle = 'rgba(94, 200, 255, 0.05)';
    for (const start of [-0.52, Math.PI - 0.52]) {
      c.beginPath();
      c.moveTo(cx, cy);
      c.arc(cx, cy, R * 0.96, start, start + 1.04);
      c.closePath();
      c.fill();
    }

    // Concentric tactical range rings.
    for (const [share, alpha, lw, dash] of [
      [0.24, 0.28, 1.5, [6, 8]],
      [0.46, 0.36, 1.5, []],
      [0.7, 0.44, 2, []],
      [0.95, 0.72, 2.5, []],
      [0.99, 0.38, 1.5, []],
    ]) {
      c.save();
      c.setLineDash(dash);
      c.strokeStyle = `rgba(128, 220, 255, ${alpha})`;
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
      c.strokeStyle = cardinal ? 'rgba(170, 234, 255, 0.62)' : major ? 'rgba(96, 204, 255, 0.24)' : 'rgba(96, 204, 255, 0.34)';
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
    c.fillStyle = 'rgba(182, 240, 255, 0.72)';
    for (const [deg, label] of [[0, '000'], [90, '090'], [180, '180'], [270, '270']]) {
      const a = (deg - 90) * (Math.PI / 180);
      const tr = R * 0.84;
      c.fillText(label, cx + Math.cos(a) * tr, cy + Math.sin(a) * tr);
    }

    // Bow heading chevron at 000° (top of texture maps to −Z on the rotated plane).
    c.fillStyle = 'rgba(200, 246, 255, 0.9)';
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

// High-detail Imperial-II Star Destroyer fallback silhouette (1,600 m proportions, −Z bow).
function makeWedgeGeo() {
  // Primary dagger hull with true beam (0.606), notched aft edge, dorsal ridge and ventral keel.
  const v = [
    [0, 0.0, -0.5], // 0: razor bow
    [-0.303, 0.008, 0.45], // 1: port stern wingtip
    [0.303, 0.008, 0.45], // 2: starboard stern wingtip
    [-0.303, -0.022, 0.45], // 3: port lower stern
    [0.303, -0.022, 0.45], // 4: starboard lower stern
    [0, 0.056, 0.43], // 5: dorsal centreline ridge aft
    [0, -0.068, 0.16], // 6: ventral reactor keel peak
    [0, -0.036, 0.47], // 7: stern engine lower notch
    [-0.14, 0.014, 0.49], // 8: port engine flange
    [0.14, 0.014, 0.49], // 9: starboard engine flange
    [0, -0.004, -0.5], // 10: lower bow
  ];
  const faces = [
    [0, 1, 5], [0, 5, 2], [1, 8, 5], [5, 9, 2], [8, 9, 5],
    [10, 6, 3], [10, 4, 6], [6, 7, 3], [6, 4, 7],
    [0, 10, 3], [0, 3, 1], [0, 2, 4], [0, 4, 10],
    [1, 3, 7], [1, 7, 8], [2, 9, 7], [2, 7, 4], [8, 7, 9],
  ];
  const hullPts = [];
  for (const [a, b, c] of faces) hullPts.push(...v[a], ...v[b], ...v[c]);
  const hull = new T.BufferGeometry();
  hull.setAttribute('position', new T.Float32BufferAttribute(hullPts, 3));

  const parts = [
    hull,
    // Three stepped terraced superstructure decks matching Imperial-II profile.
    makeBoxTrapezoid(0.05, 0.175, 0.024, 0.044, 0.56).translate(0, 0.042, 0.14),
    makeBoxTrapezoid(0.04, 0.125, 0.022, 0.038, 0.37).translate(0, 0.078, 0.21),
    makeBoxTrapezoid(0.036, 0.088, 0.022, 0.03, 0.22).translate(0, 0.106, 0.275),
    // Tapered bridge tower neck + wide angled command module + forward viewport brow.
    makeBoxTrapezoid(0.026, 0.036, 0.09, 0.105, 0.085).translate(0, 0.155, 0.32),
    makeBoxTrapezoid(0.096, 0.086, 0.038, 0.032, 0.068).translate(0, 0.212, 0.322),
    part(new T.BoxGeometry(0.11, 0.012, 0.032), 0, 0.226, 0.296),
    // Twin ISD-72x deflector shield generator globes + central tractor/comms spine.
    part(new T.SphereGeometry(0.022, 16, 12), -0.056, 0.246, 0.322),
    part(new T.SphereGeometry(0.022, 16, 12), 0.056, 0.246, 0.322),
    part(new T.CylinderGeometry(0.004, 0.009, 0.048, 8), 0, 0.252, 0.335),
    // Ventral solar ionization reactor dome.
    part(new T.SphereGeometry(0.046, 16, 12), 0, -0.052, 0.12, 1.0, 0.62, 1.1),
    // Stern engine bank: 3 large main thruster bells + 4 auxiliary cones.
    part(new T.CylinderGeometry(0.034, 0.028, 0.055, 16).rotateX(Math.PI / 2), 0, 0.005, 0.495),
    part(new T.CylinderGeometry(0.034, 0.028, 0.055, 16).rotateX(Math.PI / 2), -0.118, 0.005, 0.47),
    part(new T.CylinderGeometry(0.034, 0.028, 0.055, 16).rotateX(Math.PI / 2), 0.118, 0.005, 0.47),
    part(new T.CylinderGeometry(0.018, 0.014, 0.04, 12).rotateX(Math.PI / 2), -0.06, 0.026, 0.48),
    part(new T.CylinderGeometry(0.018, 0.014, 0.04, 12).rotateX(Math.PI / 2), 0.06, 0.026, 0.48),
    part(new T.CylinderGeometry(0.018, 0.014, 0.04, 12).rotateX(Math.PI / 2), -0.06, -0.018, 0.48),
    part(new T.CylinderGeometry(0.018, 0.014, 0.04, 12).rotateX(Math.PI / 2), 0.06, -0.018, 0.48),
  ];
  return mergeGeos(parts);
}

// Sculpted lofted Mon Calamari MC80 Liberty cruiser (NO overlapping sphere peanut!).
function makeCruiserGeo() {
  const hull = loftHull([
    [-0.49, 0.024, 0.016, 0.0, 0.0],
    [-0.42, 0.072, 0.036, 0.002, 0.05],
    [-0.28, 0.125, 0.054, 0.004, 0.08],
    [-0.1, 0.155, 0.068, 0.006, 0.08],
    [0.08, 0.172, 0.072, 0.008, 0.06],
    [0.24, 0.162, 0.064, 0.006, 0.05],
    [0.39, 0.136, 0.052, 0.002, 0.04],
    [0.48, 0.105, 0.042, 0.0, 0.02],
  ], 24);

  const wingL = loftHull([
    [-0.08, 0.022, 0.012, 0.0, 0],
    [0.05, 0.078, 0.022, 0.0, 0],
    [0.18, 0.086, 0.024, 0.0, 0],
    [0.29, 0.042, 0.016, 0.0, 0],
  ], 14).translate(-0.185, 0.0, 0.0);
  const wingR = loftHull([
    [-0.08, 0.022, 0.012, 0.0, 0],
    [0.05, 0.078, 0.022, 0.0, 0],
    [0.18, 0.086, 0.024, 0.0, 0],
    [0.29, 0.042, 0.016, 0.0, 0],
  ], 14).translate(0.185, 0.0, 0.0);

  // Iconic sculpted command fin + dorsal sensor blisters + aft thruster bank.
  const fin = makeBoxTrapezoid(0.01, 0.018, 0.028, 0.075, 0.19).translate(0, 0.082, 0.24);
  const podL = part(new T.CylinderGeometry(0.026, 0.02, 0.26, 12).rotateX(Math.PI / 2), -0.22, 0.005, 0.16);
  const podR = part(new T.CylinderGeometry(0.026, 0.02, 0.26, 12).rotateX(Math.PI / 2), 0.22, 0.005, 0.16);
  const engines = [
    part(new T.CylinderGeometry(0.026, 0.022, 0.055, 14).rotateX(Math.PI / 2), 0, 0.0, 0.49),
    part(new T.CylinderGeometry(0.02, 0.017, 0.05, 12).rotateX(Math.PI / 2), -0.068, 0.002, 0.48),
    part(new T.CylinderGeometry(0.02, 0.017, 0.05, 12).rotateX(Math.PI / 2), 0.068, 0.002, 0.48),
    part(new T.CylinderGeometry(0.013, 0.011, 0.04, 10).rotateX(Math.PI / 2), -0.115, 0.004, 0.465),
    part(new T.CylinderGeometry(0.013, 0.011, 0.04, 10).rotateX(Math.PI / 2), 0.115, 0.004, 0.465),
  ];
  return mergeGeos([hull, wingL, wingR, fin, podL, podR, ...engines]);
}

function makeFrigateGeo() {
  const prow = makeBoxTrapezoid(0.052, 0.082, 0.22, 0.28, 0.3).translate(0, -0.015, -0.34);
  const prowKeel = makeBoxTrapezoid(0.028, 0.042, 0.14, 0.18, 0.18).translate(0, -0.18, -0.33);
  const bridge = part(new T.BoxGeometry(0.092, 0.06, 0.18), 0, 0.14, -0.26);
  const spar = part(new T.BoxGeometry(0.036, 0.044, 0.44), 0, 0.03, 0.02);
  const conduit = part(new T.BoxGeometry(0.058, 0.022, 0.36), 0, 0.058, 0.01);
  const docking = part(new T.BoxGeometry(0.062, 0.052, 0.12), 0, -0.015, 0.08);
  const engines = makeBoxTrapezoid(0.085, 0.11, 0.14, 0.16, 0.24).translate(0, 0.015, 0.37);
  const radL = part(new T.BoxGeometry(0.018, 0.21, 0.16), -0.095, 0.02, 0.38);
  const radR = part(new T.BoxGeometry(0.018, 0.21, 0.16), 0.095, 0.02, 0.38);
  return mergeGeos([prow, prowKeel, bridge, spar, conduit, docking, engines, radL, radR]);
}

function makeCorvetteGeo() {
  const hammer = part(new T.CylinderGeometry(0.085, 0.085, 0.31, 18).rotateZ(Math.PI / 2), 0, 0, -0.4);
  const capL = part(new T.SphereGeometry(0.085, 14, 10), -0.155, 0, -0.4);
  const capR = part(new T.SphereGeometry(0.085, 14, 10), 0.155, 0, -0.4);
  const neck = part(new T.CylinderGeometry(0.065, 0.085, 0.22, 16).rotateX(Math.PI / 2), 0, 0, -0.25);
  const body = part(new T.CylinderGeometry(0.082, 0.092, 0.44, 16).rotateX(Math.PI / 2), 0, 0, 0.06);
  const turretTop = part(new T.CylinderGeometry(0.028, 0.036, 0.04, 10), 0, 0.096, -0.04);
  const turretBot = part(new T.CylinderGeometry(0.036, 0.028, 0.04, 10), 0, -0.096, -0.04);
  const engineBlock = makeBoxTrapezoid(0.11, 0.165, 0.11, 0.125, 0.22).translate(0, 0, 0.37);
  const nozzles = [];
  for (const nx of [-0.11, -0.055, 0, 0.055, 0.11]) {
    for (const ny of [-0.032, 0.032]) {
      nozzles.push(part(new T.CylinderGeometry(0.021, 0.018, 0.045, 10).rotateX(Math.PI / 2), nx, ny, 0.485));
    }
  }
  return mergeGeos([hammer, capL, capR, neck, body, turretTop, turretBot, engineBlock, ...nozzles]);
}

function makeRingGeo() {
  const core = part(new T.SphereGeometry(0.145, 18, 12), 0, 0.02, 0);
  const ring = part(new T.TorusGeometry(0.39, 0.072, 12, 32, Math.PI * 1.66).rotateX(Math.PI / 2).rotateY(Math.PI * 0.67), 0, 0, 0);
  const armL = part(new T.BoxGeometry(0.24, 0.04, 0.06), -0.19, 0, 0);
  const armR = part(new T.BoxGeometry(0.24, 0.04, 0.06), 0.19, 0, 0);
  return mergeGeos([core, ring, armL, armR]);
}

function makeCarrierGeo() {
  const spine = makeBoxTrapezoid(0.075, 0.105, 0.095, 0.13, 0.92).translate(0, 0, 0.02);
  const fin = makeBoxTrapezoid(0.016, 0.028, 0.11, 0.21, 0.26).translate(0, 0.145, 0.25);
  const prowL = part(new T.BoxGeometry(0.058, 0.062, 0.34), -0.075, 0, -0.32);
  const prowR = part(new T.BoxGeometry(0.058, 0.062, 0.34), 0.075, 0, -0.32);
  return mergeGeos([spine, fin, prowL, prowR]);
}

// Distinct, unmistakable fighter fallback silhouettes (all unit length along −Z bow).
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
  const g = new T.ExtrudeGeometry(shape, { depth: thick, bevelEnabled: false });
  g.translate(0, 0, -thick * 0.5).rotateY(Math.PI / 2).translate(x, 0, 0);
  return g;
}

function makeTieGeo() {
  const hub = part(new T.SphereGeometry(0.24, 16, 12), 0, 0, 0);
  const wingL = makeHexPanel(-0.46, 0.96, 0.98, 0.048);
  const wingR = makeHexPanel(0.46, 0.96, 0.98, 0.048);
  const spar = part(new T.CylinderGeometry(0.058, 0.058, 0.9, 10).rotateZ(Math.PI / 2), 0, 0, 0);
  const twin = part(new T.BoxGeometry(0.18, 0.09, 0.14), 0, 0, 0.21);
  return mergeGeos([hub, wingL, wingR, spar, twin]);
}

function makeInterceptorGeo() {
  const hub = part(new T.SphereGeometry(0.2, 14, 10), 0, 0, 0.05);
  const spar = part(new T.CylinderGeometry(0.045, 0.045, 0.86, 10).rotateZ(Math.PI / 2), 0, 0, 0.05);
  const foils = [hub, spar];
  for (const s of [-1, 1]) {
    foils.push(
      new T.BoxGeometry(0.04, 0.38, 0.84).rotateZ(s * 0.32).translate(s * 0.42, 0.16, 0.0),
      new T.BoxGeometry(0.04, 0.38, 0.84).rotateZ(-s * 0.32).translate(s * 0.42, -0.16, 0.0),
      part(new T.CylinderGeometry(0.015, 0.015, 0.42, 6).rotateX(Math.PI / 2), s * 0.48, 0.29, -0.34),
      part(new T.CylinderGeometry(0.015, 0.015, 0.42, 6).rotateX(Math.PI / 2), s * 0.48, -0.29, -0.34),
    );
  }
  return mergeGeos(foils);
}

function makeTieBomberGeo() {
  const podL = part(new T.CylinderGeometry(0.16, 0.16, 0.62, 14).rotateX(Math.PI / 2), -0.19, 0, 0);
  const podR = part(new T.CylinderGeometry(0.16, 0.16, 0.62, 14).rotateX(Math.PI / 2), 0.19, 0, 0);
  const bridge = part(new T.BoxGeometry(0.92, 0.09, 0.2), 0, 0, 0.02);
  const wingL = makeHexPanel(-0.54, 0.66, 0.82, 0.045);
  const wingR = makeHexPanel(0.54, 0.66, 0.82, 0.045);
  return mergeGeos([podL, podR, bridge, wingL, wingR]);
}

function makeTieAdvancedGeo() {
  const hub = part(new T.SphereGeometry(0.22, 14, 10), 0, 0, 0, 1.0, 0.88, 1.15);
  const tail = part(new T.BoxGeometry(0.26, 0.12, 0.34), 0, 0, 0.24);
  const spar = part(new T.CylinderGeometry(0.052, 0.052, 0.92, 10).rotateZ(Math.PI / 2), 0, 0, 0);
  const parts = [hub, tail, spar];
  for (const s of [-1, 1]) {
    parts.push(
      new T.BoxGeometry(0.046, 0.36, 0.82).rotateZ(s * 0.42).translate(s * 0.46, 0.15, 0.02),
      new T.BoxGeometry(0.046, 0.36, 0.82).rotateZ(-s * 0.42).translate(s * 0.46, -0.15, 0.02),
    );
  }
  return mergeGeos(parts);
}

function makeTieDefenderGeo() {
  const hub = part(new T.SphereGeometry(0.18, 14, 10), 0, 0, 0);
  const list = [hub];
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2 + Math.PI / 2;
    list.push(
      new T.BoxGeometry(0.48, 0.05, 0.12).rotateZ(a).translate(Math.cos(a) * 0.24, Math.sin(a) * 0.24, 0),
      makeHexPanel(0, 0.46, 0.72, 0.04).rotateZ(a).translate(Math.cos(a) * 0.48, Math.sin(a) * 0.48, 0),
    );
  }
  return mergeGeos(list);
}

function makeTieStrikerGeo() {
  const pod = part(new T.SphereGeometry(0.15, 14, 10), 0, 0, 0.06, 1, 0.72, 1.5);
  const wingL = makeBoxTrapezoid(0.03, 0.18, 0.028, 0.032, 0.96).translate(-0.34, 0, 0.02);
  const wingR = makeBoxTrapezoid(0.03, 0.18, 0.028, 0.032, 0.96).translate(0.34, 0, 0.02);
  return mergeGeos([pod, wingL, wingR]);
}

// Unmistakable T-65 Rebel X-wing: tapered nose, canopy, astromech, 4 splayed S-foils, 4 engines, 4 cannons.
function makeXWingGeo() {
  const nose = makeBoxTrapezoid(0.042, 0.105, 0.048, 0.115, 0.96).translate(0, 0, -0.02);
  const canopy = part(new T.BoxGeometry(0.078, 0.062, 0.24), 0, 0.065, 0.14);
  const droid = part(new T.SphereGeometry(0.032, 10, 8), 0, 0.072, 0.27);
  const list = [nose, canopy, droid];
  for (const sx of [-1, 1]) {
    for (const sy of [-1, 1]) {
      const ang = sx * sy * 0.3;
      const wing = new T.BoxGeometry(0.44, 0.026, 0.24).rotateZ(ang).translate(sx * 0.26, sy * 0.095, 0.24);
      const engine = part(new T.CylinderGeometry(0.042, 0.038, 0.24, 10).rotateX(Math.PI / 2), sx * 0.13, sy * 0.058, 0.26);
      const cannon = part(new T.CylinderGeometry(0.011, 0.014, 0.56, 6).rotateX(Math.PI / 2), sx * 0.45, sy * 0.16, 0.02);
      list.push(wing, engine, cannon);
    }
  }
  return mergeGeos(list);
}

function makeYWingGeo() {
  const cab = makeBoxTrapezoid(0.08, 0.12, 0.09, 0.11, 0.36).translate(0, 0, -0.32);
  const neck = part(new T.BoxGeometry(0.09, 0.065, 0.34), 0, 0, -0.02);
  const cross = part(new T.BoxGeometry(0.46, 0.045, 0.08), 0, 0, 0.06);
  const engL = part(new T.CylinderGeometry(0.06, 0.054, 0.58, 12).rotateX(Math.PI / 2), -0.22, 0, 0.2);
  const engR = part(new T.CylinderGeometry(0.06, 0.054, 0.58, 12).rotateX(Math.PI / 2), 0.22, 0, 0.2);
  return mergeGeos([cab, neck, cross, engL, engR]);
}

function makeAWingGeo() {
  const body = makeBoxTrapezoid(0.09, 0.32, 0.075, 0.12, 0.88).translate(0, 0, -0.04);
  const canopy = part(new T.SphereGeometry(0.085, 12, 8), 0, 0.06, 0.06, 0.72, 0.62, 1.8);
  const finL = part(new T.BoxGeometry(0.032, 0.22, 0.3), -0.27, 0.05, 0.28);
  const finR = part(new T.BoxGeometry(0.032, 0.22, 0.3), 0.27, 0.05, 0.28);
  return mergeGeos([body, canopy, finL, finR]);
}

function makeBWingGeo() {
  const spar = part(new T.BoxGeometry(0.08, 0.94, 0.16), 0, 0, 0);
  const cross = part(new T.BoxGeometry(0.56, 0.06, 0.16), 0, 0.14, 0.02);
  const pod = part(new T.CylinderGeometry(0.08, 0.08, 0.44, 12).rotateX(Math.PI / 2), 0, 0.32, -0.14);
  return mergeGeos([spar, cross, pod]);
}

function makeUWingGeo() {
  const body = makeBoxTrapezoid(0.11, 0.18, 0.08, 0.1, 0.66).translate(0, 0, -0.02);
  const wingL = makeBoxTrapezoid(0.07, 0.14, 0.024, 0.028, 0.64).rotateY(0.14).translate(-0.24, 0, 0.08);
  const wingR = makeBoxTrapezoid(0.07, 0.14, 0.024, 0.028, 0.64).rotateY(-0.14).translate(0.24, 0, 0.08);
  return mergeGeos([body, wingL, wingR]);
}

function makeFalconGeo() {
  const saucer = part(new T.CylinderGeometry(0.36, 0.36, 0.095, 24), 0, 0, 0.06);
  const mandL = makeBoxTrapezoid(0.065, 0.115, 0.065, 0.08, 0.46).translate(-0.125, 0, -0.27);
  const mandR = makeBoxTrapezoid(0.065, 0.115, 0.065, 0.08, 0.46).translate(0.125, 0, -0.27);
  const cockpit = part(new T.CylinderGeometry(0.048, 0.056, 0.28, 12).rotateX(Math.PI / 2), 0.36, 0.02, -0.06);
  const arm = part(new T.BoxGeometry(0.22, 0.05, 0.1), 0.26, 0.01, -0.02);
  const dish = part(new T.CylinderGeometry(0.06, 0.04, 0.03, 12), -0.14, 0.068, -0.08);
  return mergeGeos([saucer, mandL, mandR, cockpit, arm, dish]);
}

function makeShuttleGeo() {
  const body = makeBoxTrapezoid(0.08, 0.18, 0.12, 0.18, 0.64).translate(0, 0, 0.06);
  const nose = makeBoxTrapezoid(0.075, 0.095, 0.075, 0.12, 0.32).translate(0, -0.03, -0.34);
  const dorsalFin = part(new T.BoxGeometry(0.032, 0.56, 0.38), 0, 0.34, 0.08);
  const wingL = new T.BoxGeometry(0.03, 0.58, 0.34).rotateZ(0.88).translate(-0.28, -0.16, 0.08);
  const wingR = new T.BoxGeometry(0.03, 0.58, 0.34).rotateZ(-0.88).translate(0.28, -0.16, 0.08);
  return mergeGeos([body, nose, dorsalFin, wingL, wingR]);
}

export function makeFighterShapes() {
  return {
    tie: makeTieGeo(),
    interceptor: makeInterceptorGeo(),
    tiebomber: makeTieBomberGeo(),
    tieadvanced: makeTieAdvancedGeo(),
    tiedefender: makeTieDefenderGeo(),
    tiestriker: makeTieStrikerGeo(),
    xwing: makeXWingGeo(),
    ywing: makeYWingGeo(),
    awing: makeAWingGeo(),
    bwing: makeBWingGeo(),
    uwing: makeUWingGeo(),
    falcon: makeFalconGeo(),
    shuttle: makeShuttleGeo(),
  };
}

export function makeFighterGeo() {
  return makeTieGeo();
}

export function makeHullShapes() {
  return {
    wedge: makeWedgeGeo(),
    cruiser: makeCruiserGeo(),
    frigate: makeFrigateGeo(),
    corvette: makeCorvetteGeo(),
    ring: makeRingGeo(),
    carrier: makeCarrierGeo(),
  };
}
