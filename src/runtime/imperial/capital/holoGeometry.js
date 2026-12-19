// Procedural hologram CanvasTextures (scanlines, emitter cone, tactical bearing grid) and
// unit-length 3D ship silhouette BufferGeometries for ./holoTable.js. Zero ShaderMaterial calls.

import * as T from 'three';

function makeCanvasTex(w, h, paint, { repeat = false } = {}) {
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
  tex.colorSpace = T.SRGBColorSpace;
  if (repeat) {
    tex.wrapS = T.RepeatWrapping;
    tex.wrapT = T.RepeatWrapping;
  }
  return tex;
}

export function makeScanlineTex() {
  return makeCanvasTex(128, 256, (c, w, h) => {
    c.clearRect(0, 0, w, h);
    for (let y = 0; y < h; y++) {
      const scan = y % 4 < 2 ? 0.92 : 0.34;
      const band = 0.72 + 0.28 * Math.sin((y / h) * Math.PI * 6);
      const a = Math.min(1, scan * band);
      c.fillStyle = `rgba(210, 242, 255, ${a.toFixed(3)})`;
      c.fillRect(0, y, w, 1);
    }
  }, { repeat: true });
}

export function makeConeTex() {
  return makeCanvasTex(256, 256, (c, w, h) => {
    const g = c.createLinearGradient(0, h, 0, 0);
    g.addColorStop(0, 'rgba(130, 224, 255, 0.75)');
    g.addColorStop(0.35, 'rgba(94, 200, 255, 0.28)');
    g.addColorStop(0.85, 'rgba(94, 200, 255, 0.08)');
    g.addColorStop(1, 'rgba(94, 200, 255, 0)');
    c.fillStyle = g;
    c.fillRect(0, 0, w, h);
    c.fillStyle = 'rgba(195, 242, 255, 0.22)';
    for (let x = 0; x < w; x += 16) c.fillRect(x, 0, 2, h);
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
    rad.addColorStop(0, 'rgba(110, 212, 255, 0.22)');
    rad.addColorStop(0.45, 'rgba(62, 164, 232, 0.08)');
    rad.addColorStop(1, 'rgba(40, 120, 190, 0)');
    c.fillStyle = rad;
    c.beginPath();
    c.arc(cx, cy, R, 0, Math.PI * 2);
    c.fill();

    // Port and starboard heavy turbolaser broadside firing-arc wedges.
    c.fillStyle = 'rgba(94, 200, 255, 0.055)';
    for (const start of [-0.52, Math.PI - 0.52]) {
      c.beginPath();
      c.moveTo(cx, cy);
      c.arc(cx, cy, R * 0.96, start, start + 1.04);
      c.closePath();
      c.fill();
    }

    // Concentric tactical range rings.
    for (const [share, alpha, lw] of [[0.2, 0.34, 1.5], [0.4, 0.38, 1.5], [0.65, 0.45, 2], [0.95, 0.72, 2.5], [0.99, 0.4, 1.5]]) {
      c.strokeStyle = `rgba(120, 214, 255, ${alpha})`;
      c.lineWidth = lw;
      c.beginPath();
      c.arc(cx, cy, R * share, 0, Math.PI * 2);
      c.stroke();
    }

    // Azimuth spokes every 30° and fine perimeter ticks every 5°.
    for (let deg = 0; deg < 360; deg += 5) {
      const a = (deg - 90) * (Math.PI / 180);
      const major = deg % 30 === 0;
      const cardinal = deg % 90 === 0;
      const r0 = major ? R * 0.2 : R * 0.92;
      const r1 = R * 0.985;
      c.strokeStyle = cardinal ? 'rgba(156, 227, 255, 0.58)' : major ? 'rgba(94, 200, 255, 0.26)' : 'rgba(94, 200, 255, 0.32)';
      c.lineWidth = cardinal ? 2 : 1.2;
      c.beginPath();
      c.moveTo(cx + Math.cos(a) * r0, cy + Math.sin(a) * r0);
      c.lineTo(cx + Math.cos(a) * r1, cy + Math.sin(a) * r1);
      c.stroke();
    }

    // Bow heading chevron at 000° (top of texture maps to −z on the rotated plane).
    c.fillStyle = 'rgba(180, 240, 255, 0.85)';
    c.beginPath();
    c.moveTo(cx, cy - R * 0.99);
    c.lineTo(cx - 12, cy - R * 0.92);
    c.lineTo(cx + 12, cy - R * 0.92);
    c.closePath();
    c.fill();

    c.fillStyle = 'rgba(0, 0, 0, 0.22)';
    for (let y = 0; y < h; y += 6) c.fillRect(0, y, w, 2);
  });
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
    uvs[i * 2 + 1] = positions[i * 3 + 1] * 5.0 + positions[i * 3 + 2] * 0.4 + 0.5;
  }
  out.setAttribute('uv', new T.Float32BufferAttribute(uvs, 2));
  out.computeVertexNormals();
  return out;
}

const part = (geo, x, y, z, sx = 1, sy = 1, sz = 1) => geo.scale(sx, sy, sz).translate(x, y, z);

function makeWedgeGeo() {
  const hull = new T.BufferGeometry();
  const v = [
    [0, 0.015, -0.5], [-0.305, 0.018, 0.46], [0.305, 0.018, 0.46],
    [0, -0.025, -0.5], [-0.295, -0.048, 0.44], [0.295, -0.048, 0.44],
    [0, 0.068, 0.32], [0, -0.072, 0.22],
  ];
  const faces = [
    [0, 1, 6], [0, 6, 2], [1, 2, 6],
    [3, 7, 4], [3, 5, 7], [4, 7, 5],
    [0, 3, 1], [1, 3, 4], [0, 2, 3], [2, 5, 3],
    [1, 4, 2], [2, 4, 5],
  ];
  const pts = [];
  for (const [a, b, c] of faces) pts.push(...v[a], ...v[b], ...v[c]);
  hull.setAttribute('position', new T.Float32BufferAttribute(pts, 3));

  const tier1 = part(new T.BoxGeometry(0.24, 0.048, 0.36), 0, 0.065, 0.24);
  const tier2 = part(new T.BoxGeometry(0.15, 0.042, 0.22), 0, 0.105, 0.29);
  const neck = part(new T.BoxGeometry(0.052, 0.095, 0.085), 0, 0.165, 0.33);
  const bridge = part(new T.BoxGeometry(0.19, 0.044, 0.062), 0, 0.218, 0.32);
  const globeL = part(new T.SphereGeometry(0.022, 16, 12), -0.056, 0.252, 0.32);
  const globeR = part(new T.SphereGeometry(0.022, 16, 12), 0.056, 0.252, 0.32);
  return mergeGeos([hull, tier1, tier2, neck, bridge, globeL, globeR]);
}

function makeCruiserGeo() {
  const main = part(new T.SphereGeometry(0.5, 20, 14), 0, 0, 0, 0.32, 0.2, 1.0);
  const podL = part(new T.SphereGeometry(0.22, 16, 12), -0.19, 0.01, 0.08, 0.42, 0.22, 1.05);
  const podR = part(new T.SphereGeometry(0.22, 16, 12), 0.19, 0.01, 0.08, 0.42, 0.22, 1.05);
  const fin = part(new T.SphereGeometry(0.16, 16, 12), 0, 0.09, 0.12, 0.3, 0.4, 0.9);
  return mergeGeos([main, podL, podR, fin]);
}

function makeFrigateGeo() {
  const prow = part(new T.BoxGeometry(0.15, 0.28, 0.32), 0, -0.02, -0.32);
  const dorsal = part(new T.BoxGeometry(0.11, 0.14, 0.22), 0, 0.12, -0.26);
  const spar = part(new T.BoxGeometry(0.05, 0.06, 0.42), 0, 0.02, 0.04);
  const engines = part(new T.BoxGeometry(0.22, 0.16, 0.24), 0, 0.01, 0.36);
  return mergeGeos([prow, dorsal, spar, engines]);
}

function makeCorvetteGeo() {
  const hammer = part(new T.CylinderGeometry(0.14, 0.14, 0.34, 16).rotateZ(Math.PI / 2), 0, 0, -0.4);
  const body = part(new T.CylinderGeometry(0.085, 0.095, 0.64, 16).rotateX(Math.PI / 2), 0, 0, -0.04);
  const engines = part(new T.BoxGeometry(0.32, 0.14, 0.22), 0, 0, 0.37);
  return mergeGeos([hammer, body, engines]);
}

function makeRingGeo() {
  const core = part(new T.SphereGeometry(0.16, 16, 12), 0, 0.02, 0);
  const ring = part(new T.TorusGeometry(0.4, 0.09, 12, 24, Math.PI * 1.68).rotateX(Math.PI / 2).rotateY(Math.PI * 0.66), 0, 0, 0);
  return mergeGeos([core, ring]);
}

function makeCarrierGeo() {
  const spine = part(new T.BoxGeometry(0.2, 0.13, 0.96), 0, 0, 0);
  const fin = part(new T.BoxGeometry(0.05, 0.22, 0.26), 0, 0.16, 0.24);
  const prowL = part(new T.BoxGeometry(0.07, 0.09, 0.4), -0.1, 0, -0.28);
  const prowR = part(new T.BoxGeometry(0.07, 0.09, 0.4), 0.1, 0, -0.28);
  return mergeGeos([spine, fin, prowL, prowR]);
}

export function makeFighterGeo() {
  const hub = part(new T.SphereGeometry(0.26, 16, 12), 0, 0, 0);
  const wingL = part(new T.BoxGeometry(0.07, 0.72, 0.68), -0.46, 0, 0.04);
  const wingR = part(new T.BoxGeometry(0.07, 0.72, 0.68), 0.46, 0, 0.04);
  const spar = part(new T.BoxGeometry(0.92, 0.09, 0.12), 0, 0, 0);
  return mergeGeos([hub, wingL, wingR, spar]);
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
