// The gate home (homeGate.js), drawn: the hyperspace gate you came in by,
// seen from inside the galaxy. A gold ring, always facing you, a thinner one
// turning against it and eight beacons going round (gateway.js's gate, in
// Home's gold); in its mouth the universe you left, in miniature: the sun in
// the middle, the stations on their ring and every world out round them in
// its own colour (painted once on a canvas from the universe map's own list,
// turning slowly); motes of light drawn in from the rim to the middle, so it
// reads as a way through; and a soft glow and a small star over it, so it's
// found from across the system.
//
// Built-in materials only (no shader of its own), so it draws the same on
// the classic renderer and the node one.
//
// paintUniverse(ctx, size, universes): the miniature, on a 2D context
// createHomeGate({ universes, small, canvasOf }) → { group, place(at), update(t, dt, camera, shown), flash(), dispose() }
//   shown: false hides it (in a jump's tunnel, inside a level's own area)
//   universes: [{ kind: 'core' | 'fandom', swatch }] (the universe map's UNIVERSES)
//   canvasOf(size): a canvas to paint on (the document's; a test hands its own)

import * as THREE from 'three';
import { HOME_GATE } from './homeGate';

const TAU = Math.PI * 2;
const GOLD = [1.0, 0.8, 0.44];
const MOTES = 90;
const MOTES_SMALL = 40;

// a seeded random sequence (rocks.js's)
const rng = (seed) => {
  let a = (seed * 2654435761) >>> 0 || 1;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
};

const glowDot = (ctx, x, y, r, colour, core = '#ffffff') => {
  const g = ctx.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, core);
  g.addColorStop(0.28, colour);
  g.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, TAU);
  ctx.fill();
};

export function paintUniverse(ctx, size, universes = []) {
  const c = size / 2;
  const R = size / 2;
  ctx.clearRect(0, 0, size, size);
  // deep space, going to nothing at the rim (the ring is drawn over its edge)
  const sky = ctx.createRadialGradient(c, c, 0, c, c, R);
  sky.addColorStop(0, 'rgba(26, 20, 44, 1)');
  sky.addColorStop(0.55, 'rgba(8, 10, 26, 1)');
  sky.addColorStop(0.92, 'rgba(3, 4, 10, 0.96)');
  sky.addColorStop(1, 'rgba(3, 4, 10, 0)');
  ctx.fillStyle = sky;
  ctx.beginPath();
  ctx.arc(c, c, R, 0, TAU);
  ctx.fill();
  // its far stars
  const rand = rng(1138);
  for (let i = 0; i < 140; i++) {
    const a = rand() * TAU;
    const d = Math.sqrt(rand()) * R * 0.9;
    ctx.fillStyle = `rgba(255, 244, 224, ${(0.2 + rand() * 0.5).toFixed(2)})`;
    // (round, not a pixel: up close the mouth fills the view and a square would show)
    ctx.beginPath();
    ctx.arc(c + Math.cos(a) * d, c + Math.sin(a) * d, size / 420, 0, TAU);
    ctx.fill();
  }
  // the sun in the middle
  glowDot(ctx, c, c, R * 0.3, 'rgba(255, 190, 96, 0.55)', 'rgba(255, 246, 224, 1)');
  const core = universes.filter((u) => u.kind === 'core');
  const worlds = universes.filter((u) => u.kind !== 'core');
  // the stations on their ring round it
  ctx.strokeStyle = 'rgba(255, 220, 160, 0.3)';
  ctx.lineWidth = Math.max(1, size / 256);
  ctx.beginPath();
  ctx.arc(c, c, R * 0.3, 0, TAU);
  ctx.stroke();
  core.forEach((u, i) => {
    const a = (i / Math.max(1, core.length)) * TAU - Math.PI / 2;
    glowDot(ctx, c + Math.cos(a) * R * 0.3, c + Math.sin(a) * R * 0.3, R * 0.055, u.swatch);
  });
  // and the worlds out round them, each in its own colour, on a golden-angle spiral
  worlds.forEach((u, i) => {
    const a = i * 2.39996;
    const d = R * (0.46 + 0.36 * ((i + 0.5) / Math.max(1, worlds.length)));
    glowDot(ctx, c + Math.cos(a) * d, c + Math.sin(a) * d, R * 0.085, u.swatch);
  });
}

// a soft round glow, for the sprites
function paintGlow(ctx, size) {
  const c = size / 2;
  const g = ctx.createRadialGradient(c, c, 0, c, c, c);
  g.addColorStop(0, 'rgba(255, 255, 255, 1)');
  g.addColorStop(0.25, 'rgba(255, 255, 255, 0.45)');
  g.addColorStop(1, 'rgba(255, 255, 255, 0)');
  ctx.clearRect(0, 0, size, size);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
}

const documentCanvas = (size) => Object.assign(document.createElement('canvas'), { width: size, height: size });

export function createHomeGate({ universes = [], small = false, canvasOf = documentCanvas } = {}) {
  const r = HOME_GATE.r;
  const group = new THREE.Group();
  group.name = HOME_GATE.id;
  group.visible = false; // (till it's placed)
  const made = [];
  const keep = (x) => (made.push(x), x);
  const gold = (k) => new THREE.Color(GOLD[0] * k, GOLD[1] * k, GOLD[2] * k);

  // the universe in its mouth
  const mapSize = small ? 256 : 512;
  const mapCanvas = canvasOf(mapSize);
  paintUniverse(mapCanvas.getContext('2d'), mapSize, universes);
  const mapTex = keep(new THREE.CanvasTexture(mapCanvas));
  mapTex.colorSpace = THREE.SRGBColorSpace;
  const mouth = new THREE.Mesh(keep(new THREE.CircleGeometry(r * 0.985, small ? 48 : 96)), keep(new THREE.MeshBasicMaterial({ map: mapTex, transparent: true, depthWrite: false, toneMapped: false })));
  mouth.renderOrder = 1;
  group.add(mouth);

  // the ring, a thinner one turning against it, and the beacons going round
  const ringMat = keep(new THREE.MeshBasicMaterial({ color: gold(1.5), toneMapped: false }));
  const ring = new THREE.Mesh(keep(new THREE.TorusGeometry(r, r * 0.028, 10, small ? 80 : 140)), ringMat);
  group.add(ring);
  const halo = new THREE.Mesh(keep(new THREE.TorusGeometry(r * 1.1, r * 0.009, 6, small ? 80 : 140)), keep(new THREE.MeshBasicMaterial({ color: gold(1.3), toneMapped: false, transparent: true, opacity: 0.8 })));
  group.add(halo);
  const beaconGeo = keep(new THREE.SphereGeometry(r * 0.03, 16, 10));
  const beaconMat = keep(new THREE.MeshBasicMaterial({ color: new THREE.Color(2.2, 1.8, 1.1), toneMapped: false }));
  const beacons = new THREE.Group();
  for (let i = 0; i < 8; i++) {
    const b = new THREE.Mesh(beaconGeo, beaconMat);
    const a = (i / 8) * TAU;
    b.position.set(Math.cos(a) * r * 1.1, Math.sin(a) * r * 1.1, 0);
    beacons.add(b);
  }
  group.add(beacons);

  // the motes drawn in: each on its own bearing, from the rim to the middle and round again
  const n = small ? MOTES_SMALL : MOTES;
  const rand = rng(77);
  const mote = Array.from({ length: n }, () => ({ a: rand() * TAU, k: rand(), v: 0.16 + rand() * 0.3, turn: (rand() - 0.5) * 0.9 }));
  const pos = new Float32Array(n * 3);
  const col = new Float32Array(n * 3);
  const moteGeo = keep(new THREE.BufferGeometry());
  moteGeo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  moteGeo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  const glowSize = 64;
  const glowCanvas = canvasOf(glowSize);
  paintGlow(glowCanvas.getContext('2d'), glowSize);
  const glowTex = keep(new THREE.CanvasTexture(glowCanvas));
  const motes = new THREE.Points(moteGeo, keep(new THREE.PointsMaterial({ size: r * 0.055, map: glowTex, vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false })));
  motes.frustumCulled = false; // (its points move every frame: no bounds to keep)
  motes.renderOrder = 2;
  motes.position.z = r * 0.01;
  group.add(motes);
  const moveMotes = (dt) => {
    for (let i = 0; i < n; i++) {
      const m = mote[i];
      m.k -= m.v * dt;
      if (m.k <= 0) m.k += 1;
      m.a += m.turn * dt;
      const d = m.k * r * 0.95;
      pos[i * 3] = Math.cos(m.a) * d;
      pos[i * 3 + 1] = Math.sin(m.a) * d;
      // (in at the rim, bright through the middle of the way, gone into the sun)
      const b = Math.sin(Math.min(1, m.k * 1.15) * Math.PI) * 1.1;
      col[i * 3] = GOLD[0] * b;
      col[i * 3 + 1] = GOLD[1] * b;
      col[i * 3 + 2] = GOLD[2] * b;
    }
    moteGeo.attributes.position.needsUpdate = true;
    moteGeo.attributes.color.needsUpdate = true;
  };
  moveMotes(0);

  // found from far off: a soft glow round it, and a small star over it that keeps its size on the screen
  const glowMat = keep(new THREE.SpriteMaterial({ map: glowTex, color: gold(0.2), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }));
  const glow = new THREE.Sprite(glowMat);
  glow.scale.setScalar(r * 3.4); // (a halo close round the ring, not a veil over the view)
  glow.renderOrder = 0;
  group.add(glow);
  const starMat = keep(new THREE.SpriteMaterial({ map: glowTex, color: gold(1.6), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false, sizeAttenuation: false }));
  const star = new THREE.Sprite(starMat);
  star.scale.setScalar(0.022);
  group.add(star);

  let lit = 0; // (a flash as you go through: flash())
  let placed = false;
  return {
    group,
    place(at) {
      group.position.set(at[0], at[1], at[2]);
      placed = true;
      lit = 0;
    },
    update(t, dt, camera, shown = true) {
      group.visible = placed && shown;
      if (!group.visible) return;
      const pulse = 0.5 + 0.5 * Math.sin(t * 1.6);
      lit = Math.max(0, lit - dt * 1.2);
      ringMat.color.setRGB(GOLD[0], GOLD[1], GOLD[2]).multiplyScalar(1.3 + pulse * 0.35 + lit * 4);
      glowMat.color.setRGB(GOLD[0], GOLD[1], GOLD[2]).multiplyScalar(0.16 + pulse * 0.06 + lit * 2);
      starMat.color.setRGB(GOLD[0], GOLD[1], GOLD[2]).multiplyScalar(1.3 + pulse * 0.6);
      mouth.rotation.z = t * 0.05;
      halo.rotation.z = -t * 0.3;
      beacons.rotation.z = t * 0.5;
      moveMotes(dt * (1 + lit * 3));
      // facing whoever's looking: it's round from wherever you come at it
      if (camera) group.quaternion.copy(camera.quaternion);
    },
    flash() {
      lit = 1;
    },
    dispose() {
      group.removeFromParent();
      group.clear();
      for (const x of made) x.dispose();
    },
  };
}
