// Live 3D tactical battle hologram for the Star Destroyer’s on-map Command Deck
// (Briefing room holotable, destroyer.js & compartmentPlan.js).
//
// Projects the real-time Universe map space around the Star Destroyer (nearby
// planets and stations, active hostile fighters and capital ships, allied TIE
// escorts, live dogfight laser bolts and the Star Destroyer’s own heading and
// shield integrity) into a crisp holographic display above the holotable.
//
// Uses zero ShaderMaterials (additive MeshBasicMaterial, procedural CanvasTexture
// scanlines, LineSegments and InstancedMesh) so glsl-sites stays unchanged and
// all geometries use smooth >= 16-segment curves (zero faceted geometry).

import * as THREE from 'three';
import { conj, fromAngles, rotate } from '../../../lib/flight/orient';
import { DECK } from './destroyer';
import { fittings } from './compartmentPlan';

export const HOLO_RADIUS = 0.56;
export const HOLO_DECK_Y = 1.03;
export const HOLO_CENTER_Y = 1.46;
export const HOLO_HEIGHT_HALF = 0.24;
export const HOLO_RANGE = 115;
export const HOLO_MAX_BODIES = 12;
export const HOLO_MAX_HOSTILES = 24;
export const HOLO_MAX_ALLIES = 12;
export const HOLO_MAX_BOLTS = 24;

// Compute the exact world coordinates of the Briefing room’s holotable pedestal
// and a clear standing vantage point right in front of it facing the projection.
export function briefingHoloAnchor(deck = DECK) {
  const room = deck?.rooms?.find((r) => r.id === 'briefing');
  if (!room) return { room: 'briefing', x: 15.743, y: HOLO_DECK_Y, z: 6.1345, standX: 15.743, standZ: 4.65, standYaw: Math.PI };
  const table = fittings(room).find((f) => f.kind === 'holotable') ?? { x: 0, z: -1.15 };
  const angle = ((room.turn ?? 0) * Math.PI) / 2;
  const c = Math.cos(angle);
  const s = Math.sin(angle);
  const x = room.x + table.x * c + table.z * s;
  const z = room.z - table.x * s + table.z * c;
  // Stand on the doorway side (+z_local from the table) facing toward the table (−z_local).
  const standLocalX = table.x;
  const standLocalZ = table.z + 1.48;
  const standX = room.x + standLocalX * c + standLocalZ * s;
  const standZ = room.z - standLocalX * s + standLocalZ * c;
  // Walker faces (−sin(yaw), −cos(yaw)); facing toward the table from stand point:
  const standYaw = Math.atan2(-(x - standX), -(z - standZ));
  return { room: room.id, x, y: HOLO_DECK_Y, z, standX, standZ, standYaw };
}

const posOf = (v) => (Array.isArray(v) ? v : v && Number.isFinite(v.x) ? [v.x, v.y ?? 0, v.z ?? 0] : null);

// Project real-time Universe space entities into the Star Destroyer’s own frame
// (bow −z, starboard +x, up +y) scaled cleanly into the holotable’s dome.
export function projectTactical({
  ship = null,
  bodies = [],
  hunters = [],
  wingmen = [],
  capitals = [],
  bolts = [],
  shield = 1,
  range = HOLO_RANGE,
} = {}) {
  const safeRange = Number.isFinite(range) && range > 1 ? range : HOLO_RANGE;
  const shieldNorm = Math.max(0, Math.min(1, Number.isFinite(shield) ? shield : 1));
  if (!ship || !Number.isFinite(ship.x) || !Number.isFinite(ship.z)) {
    return {
      ship: { heading: 0, shield: shieldNorm },
      threat: 'calm',
      counts: { hostiles: 0, allies: 0, bodies: 0, capitals: 0 },
      nearestHostile: null,
      blips: [],
      bolts: [],
    };
  }

  const sx = ship.x;
  const sy = ship.y ?? 0;
  const sz = ship.z;
  const invQ = conj(fromAngles(ship.heading || 0, ship.pitch || 0, ship.bank || 0));

  const toLocal = (worldPos) => {
    const p = posOf(worldPos);
    if (!p) return null;
    const rel = rotate(invQ, [p[0] - sx, p[1] - sy, p[2] - sz]);
    const dist = Math.hypot(rel[0], rel[1], rel[2]);
    return { rel, dist };
  };

  const mapPoint = (rel, clampEdge = false) => {
    const horiz = Math.hypot(rel[0], rel[2]);
    const scale = horiz > safeRange && clampEdge ? (safeRange * 0.94) / horiz : 1;
    const nx = ((rel[0] * scale) / safeRange) * HOLO_RADIUS;
    const nz = ((rel[2] * scale) / safeRange) * HOLO_RADIUS;
    const rad = Math.hypot(nx, nz);
    const k = rad > HOLO_RADIUS ? HOLO_RADIUS / rad : 1;
    const ny = Math.max(-HOLO_HEIGHT_HALF, Math.min(HOLO_HEIGHT_HALF, (rel[1] / safeRange) * HOLO_HEIGHT_HALF * 1.4));
    return [nx * k, ny, nz * k];
  };

  const blips = [];
  let nearestHostile = null;

  // Nearby planets and stations (sorted nearest first, distant landmarks clamped softly to perimeter ring).
  const bodyItems = [];
  for (const b of bodies ?? []) {
    const loc = toLocal(b?.at ?? b);
    if (!loc || loc.dist > safeRange * 8) continue;
    bodyItems.push({ b, loc });
  }
  bodyItems.sort((a, b) => a.loc.dist - b.loc.dist);
  for (const { b, loc } of bodyItems.slice(0, HOLO_MAX_BODIES)) {
    const [x, y, z] = mapPoint(loc.rel, true);
    blips.push({
      id: b.id ?? 'body',
      kind: b.kind === 'core' || b.station ? 'station' : 'planet',
      role: 'body',
      x,
      y,
      z,
      size: b.r ? Math.max(0.65, Math.min(1.6, Math.log10(Math.max(1, b.r)) * 0.75)) : 1,
      distance: loc.dist,
    });
  }

  let hostileCount = 0;
  let capitalCount = 0;

  for (const c of capitals ?? []) {
    const loc = toLocal(c?.at ?? c?.pos ?? c);
    if (!loc || loc.dist > safeRange * 3) continue;
    const [x, y, z] = mapPoint(loc.rel, true);
    capitalCount++;
    hostileCount++;
    blips.push({ id: c.id ?? 'capital', kind: c.kind ?? 'corvette', role: 'hostile', capital: true, x, y, z, size: 1.75, distance: loc.dist });
    if (!nearestHostile || loc.dist < nearestHostile.distance) {
      nearestHostile = { distance: loc.dist, bearing: Math.atan2(loc.rel[0], -loc.rel[2]), kind: c.kind ?? 'corvette' };
    }
  }

  for (const h of (hunters ?? []).slice(0, HOLO_MAX_HOSTILES)) {
    const loc = toLocal(h?.at ?? h?.pos ?? h);
    if (!loc || loc.dist > safeRange * 2.5) continue;
    const [x, y, z] = mapPoint(loc.rel, true);
    hostileCount++;
    blips.push({
      id: h.id ?? `h:${hostileCount}`,
      kind: h.kind ?? 'xwing',
      role: 'hostile',
      threat: h.threat ?? 0,
      x,
      y,
      z,
      size: h.threat > 0.5 ? 1.25 : 0.95,
      distance: loc.dist,
    });
    if (!nearestHostile || loc.dist < nearestHostile.distance) {
      nearestHostile = { distance: loc.dist, bearing: Math.atan2(loc.rel[0], -loc.rel[2]), kind: h.kind ?? 'xwing' };
    }
  }

  let allyCount = 0;
  for (const w of (wingmen ?? []).slice(0, HOLO_MAX_ALLIES)) {
    if (w?.alive === false) continue;
    const loc = toLocal(w?.pos ?? w?.at ?? w);
    if (!loc || loc.dist > safeRange * 2.5) continue;
    const [x, y, z] = mapPoint(loc.rel, true);
    allyCount++;
    blips.push({
      id: w.id ?? `a:${allyCount}`,
      kind: w.kind ?? 'tie',
      role: 'ally',
      x,
      y,
      z,
      size: 0.9,
      distance: loc.dist,
    });
  }

  const projectedBolts = [];
  for (const b of bolts ?? []) {
    if (projectedBolts.length >= HOLO_MAX_BOLTS) break;
    const loc = toLocal(b?.at ?? b);
    if (!loc || loc.dist > safeRange * 1.4) continue;
    const [x, y, z] = mapPoint(loc.rel, false);
    const vel = posOf(b?.vel);
    let dx = 0;
    let dy = 0;
    let dz = -0.04;
    if (vel) {
      const rv = rotate(invQ, vel);
      const len = Math.hypot(rv[0], rv[1], rv[2]) || 1;
      dx = (rv[0] / len) * 0.055;
      dy = (rv[1] / len) * 0.055;
      dz = (rv[2] / len) * 0.055;
    }
    projectedBolts.push({ x0: x, y0: y, z0: z, x1: x + dx, y1: y + dy, z1: z + dz, friendly: Boolean(b?.friendly) });
  }

  const threat = hostileCount > 0 && (projectedBolts.length > 0 || (nearestHostile && nearestHostile.distance < safeRange * 0.75))
    ? 'combat'
    : hostileCount > 0
      ? 'alert'
      : 'calm';

  return {
    ship: { heading: ship.heading || 0, shield: shieldNorm },
    threat,
    counts: { hostiles: hostileCount, allies: allyCount, bodies: bodyItems.slice(0, HOLO_MAX_BODIES).length, capitals: capitalCount },
    nearestHostile,
    blips,
    bolts: projectedBolts,
  };
}

// Procedural CanvasTexture for the holotable’s radial tactical grid.
function makeGridTexture() {
  if (typeof document === 'undefined') return null;
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  const cx = size / 2;
  const cy = size / 2;
  ctx.clearRect(0, 0, size, size);

  const grad = ctx.createRadialGradient(cx, cy, 4, cx, cy, cx);
  grad.addColorStop(0, 'rgba(140, 200, 236, 0.24)');
  grad.addColorStop(0.65, 'rgba(110, 178, 224, 0.11)');
  grad.addColorStop(1, 'rgba(90, 155, 205, 0)');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.arc(cx, cy, cx - 2, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = 'rgba(154, 214, 246, 0.52)';
  ctx.lineWidth = 1.25;
  for (const f of [0.28, 0.56, 0.84, 0.98]) {
    ctx.beginPath();
    ctx.arc(cx, cy, cx * f - 1, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.strokeStyle = 'rgba(154, 214, 246, 0.28)';
  ctx.lineWidth = 1;
  for (let i = 0; i < 12; i++) {
    const a = (i * Math.PI) / 6;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * 18, cy + Math.sin(a) * 18);
    ctx.lineTo(cx + Math.cos(a) * (cx - 3), cy + Math.sin(a) * (cx - 3));
    ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.needsUpdate = true;
  return tex;
}

// Procedural horizontal scanline texture for the subtle projector light column.
function makeScanlineTexture() {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = 16;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  for (let y = 0; y < 128; y++) {
    const fade = Math.sin((y / 127) * Math.PI);
    const band = y % 4 < 2 ? 0.65 : 0.18;
    const alpha = (fade * band * 0.42).toFixed(3);
    ctx.fillStyle = `rgba(146, 206, 242, ${alpha})`;
    ctx.fillRect(0, y, 16, 1);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.needsUpdate = true;
  return tex;
}

// Build the crisp miniature Star Destroyer hull geometry (nose −z, bridge aft).
function makeDestroyerHoloGeometry() {
  const hull = new Float32Array([
    // Upper deck wedge (bow at z = −0.13, stern corners at z = +0.10, x = ±0.068)
    0, 0.008, -0.13, -0.068, 0.005, 0.1, 0, 0.022, 0.075,
    0, 0.008, -0.13, 0, 0.022, 0.075, 0.068, 0.005, 0.1,
    // Lower keel wedge
    0, 0.008, -0.13, 0, -0.012, 0.08, -0.068, 0.005, 0.1,
    0, 0.008, -0.13, 0.068, 0.005, 0.1, 0, -0.012, 0.08,
    // Stern transom
    -0.068, 0.005, 0.1, 0, -0.012, 0.08, 0, 0.022, 0.075,
    0.068, 0.005, 0.1, 0, 0.022, 0.075, 0, -0.012, 0.08,
  ]);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(hull, 3));
  g.computeVertexNormals();
  return g;
}

const HOLO_ICE = 0x8cc8ec;
const HOLO_AMBER = 0xe4a84c;
const HOLO_HOSTILE = 0xe05044;
const HOLO_ALLY = 0x6ad08e;

// Create the 3D live holographic tactical projection mounted over the Star
// Destroyer’s Briefing room holotable.
export function createCommandHolo({ anchor = briefingHoloAnchor(), tier = 'high' } = {}) {
  const root = new THREE.Group();
  root.name = 'command-holo';
  root.position.set(anchor.x, anchor.y, anchor.z);

  const own = [];
  const keep = (x) => (own.push(x), x);
  const offsetY = HOLO_CENTER_Y - HOLO_DECK_Y;

  // 1. Tactical radial disc sitting right over the holotable lens.
  const gridTex = makeGridTexture();
  if (gridTex) own.push(gridTex);
  const discGeo = keep(new THREE.CircleGeometry(HOLO_RADIUS * 1.02, 48));
  discGeo.rotateX(-Math.PI / 2);
  const discMat = keep(new THREE.MeshBasicMaterial({
    color: HOLO_ICE,
    map: gridTex,
    transparent: true,
    opacity: 0.72,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  }));
  const disc = new THREE.Mesh(discGeo, discMat);
  disc.position.y = 0.015;
  disc.name = 'command-holo-disc';
  root.add(disc);

  // 2. Subtle volumetric scanline cone rising from the table emitter.
  const scanTex = makeScanlineTexture();
  if (scanTex) own.push(scanTex);
  const fieldGeo = keep(new THREE.CylinderGeometry(HOLO_RADIUS * 0.96, HOLO_RADIUS * 0.58, 0.44, 32, 1, true));
  const fieldMat = keep(new THREE.MeshBasicMaterial({
    color: HOLO_ICE,
    map: scanTex,
    transparent: true,
    opacity: tier === 'low' ? 0.14 : 0.2,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  }));
  const field = new THREE.Mesh(fieldGeo, fieldMat);
  field.position.y = 0.24;
  field.name = 'command-holo-field';
  root.add(field);

  // 3. Rotating radar sweep arm.
  const sweepGeo = keep(new THREE.BufferGeometry().setFromPoints([
    new THREE.Vector3(0, 0.022, 0),
    new THREE.Vector3(0, 0.022, -HOLO_RADIUS * 0.98),
  ]));
  const sweepMat = keep(new THREE.LineBasicMaterial({
    color: 0xbce6ff,
    transparent: true,
    opacity: 0.7,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  }));
  const sweep = new THREE.Line(sweepGeo, sweepMat);
  sweep.name = 'command-holo-sweep';
  root.add(sweep);

  // 4. Central Star Destroyer miniature hologram + dynamic shield ring.
  const shipGroup = new THREE.Group();
  shipGroup.position.y = offsetY;
  shipGroup.name = 'command-holo-ship';
  const sdGeo = keep(makeDestroyerHoloGeometry());
  const sdFillMat = keep(new THREE.MeshBasicMaterial({
    color: HOLO_ICE,
    transparent: true,
    opacity: 0.24,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  }));
  const sdFill = new THREE.Mesh(sdGeo, sdFillMat);
  const sdEdgeGeo = keep(new THREE.EdgesGeometry(sdGeo, 12));
  const sdEdgeMat = keep(new THREE.LineBasicMaterial({
    color: 0xdff3ff,
    transparent: true,
    opacity: 0.9,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  }));
  const sdEdge = new THREE.LineSegments(sdEdgeGeo, sdEdgeMat);
  const towerGeo = keep(new THREE.BoxGeometry(0.032, 0.022, 0.016));
  const tower = new THREE.Mesh(towerGeo, sdFillMat);
  tower.position.set(0, 0.032, 0.056);
  const shieldGeo = keep(new THREE.RingGeometry(0.15, 0.165, 48));
  shieldGeo.rotateX(-Math.PI / 2);
  const shieldMat = keep(new THREE.MeshBasicMaterial({
    color: HOLO_ICE,
    transparent: true,
    opacity: 0.65,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  }));
  const shieldRing = new THREE.Mesh(shieldGeo, shieldMat);
  shieldRing.name = 'command-holo-shield';
  shipGroup.add(sdFill, sdEdge, tower, shieldRing);
  root.add(shipGroup);

  // 5. Instanced pools for bodies (planets/stations), hostile fighters & allied TIEs.
  const bodyGeo = keep(new THREE.SphereGeometry(0.03, 16, 12));
  const bodyMat = keep(new THREE.MeshBasicMaterial({
    color: HOLO_AMBER,
    transparent: true,
    opacity: 0.78,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  }));
  const bodiesMesh = new THREE.InstancedMesh(bodyGeo, bodyMat, HOLO_MAX_BODIES);
  bodiesMesh.count = 0;
  bodiesMesh.frustumCulled = false;
  bodiesMesh.name = 'command-holo-bodies';
  root.add(bodiesMesh);

  const hostileGeo = keep(new THREE.CylinderGeometry(0, 0.017, 0.044, 16));
  hostileGeo.rotateX(-Math.PI / 2);
  const hostileMat = keep(new THREE.MeshBasicMaterial({
    color: HOLO_HOSTILE,
    transparent: true,
    opacity: 0.92,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  }));
  const hostilesMesh = new THREE.InstancedMesh(hostileGeo, hostileMat, HOLO_MAX_HOSTILES);
  hostilesMesh.count = 0;
  hostilesMesh.frustumCulled = false;
  hostilesMesh.name = 'command-holo-hostiles';
  root.add(hostilesMesh);

  const allyGeo = keep(new THREE.CylinderGeometry(0.013, 0.013, 0.022, 16));
  const allyMat = keep(new THREE.MeshBasicMaterial({
    color: HOLO_ALLY,
    transparent: true,
    opacity: 0.88,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  }));
  const alliesMesh = new THREE.InstancedMesh(allyGeo, allyMat, HOLO_MAX_ALLIES);
  alliesMesh.count = 0;
  alliesMesh.frustumCulled = false;
  alliesMesh.name = 'command-holo-allies';
  root.add(alliesMesh);

  // 6. Vertical drop-stems connecting blips down to the holotable plane (preallocated).
  const maxStems = HOLO_MAX_BODIES + HOLO_MAX_HOSTILES + HOLO_MAX_ALLIES;
  const stemPos = new Float32Array(maxStems * 6);
  const stemGeo = keep(new THREE.BufferGeometry());
  stemGeo.setAttribute('position', new THREE.BufferAttribute(stemPos, 3));
  stemGeo.setDrawRange(0, 0);
  const stemMat = keep(new THREE.LineBasicMaterial({
    color: HOLO_ICE,
    transparent: true,
    opacity: 0.38,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  }));
  const stems = new THREE.LineSegments(stemGeo, stemMat);
  stems.frustumCulled = false;
  stems.name = 'command-holo-stems';
  root.add(stems);

  // 7. Live dogfight laser bolts projected above the table (preallocated).
  const boltPos = new Float32Array(HOLO_MAX_BOLTS * 6);
  const boltGeo = keep(new THREE.BufferGeometry());
  boltGeo.setAttribute('position', new THREE.BufferAttribute(boltPos, 3));
  boltGeo.setDrawRange(0, 0);
  const boltMat = keep(new THREE.LineBasicMaterial({
    color: 0xff8a7a,
    transparent: true,
    opacity: 0.9,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  }));
  const boltLines = new THREE.LineSegments(boltGeo, boltMat);
  boltLines.frustumCulled = false;
  boltLines.name = 'command-holo-bolts';
  root.add(boltLines);

  const dummy = new THREE.Object3D();
  const colorTmp = new THREE.Color();
  let clock = 0;

  function update(dt = 0, tactical = null) {
    const step = Number.isFinite(dt) && dt > 0 ? Math.min(dt, 0.1) : 0;
    clock += step;

    // Gentle holographic rotation & scanline crawl.
    sweep.rotation.y = -clock * 0.9;
    if (scanTex) scanTex.offset.y = (clock * 0.18) % 1;
    shipGroup.position.y = offsetY + Math.sin(clock * 1.8) * 0.008;

    const shield = tactical?.ship?.shield ?? 1;
    const threat = tactical?.threat ?? 'calm';
    shieldRing.scale.setScalar(0.82 + 0.18 * shield);
    if (shield < 0.35 || threat === 'combat') {
      colorTmp.setHex(HOLO_HOSTILE);
    } else if (shield < 0.7 || threat === 'alert') {
      colorTmp.setHex(HOLO_AMBER);
    } else {
      colorTmp.setHex(HOLO_ICE);
    }
    shieldMat.color.copy(colorTmp);
    shieldMat.opacity = threat === 'combat' ? 0.55 + 0.3 * Math.abs(Math.sin(clock * 5.2)) : 0.62;

    let bodyN = 0;
    let hostileN = 0;
    let allyN = 0;
    let stemN = 0;

    for (const blip of tactical?.blips ?? []) {
      const py = Math.max(0.06, offsetY + blip.y);
      dummy.position.set(blip.x, py, blip.z);
      dummy.rotation.set(0, blip.role === 'hostile' ? Math.atan2(-blip.x, -blip.z) : 0, 0);
      dummy.scale.setScalar(blip.size ?? 1);
      dummy.updateMatrix();

      if (blip.role === 'body' && bodyN < HOLO_MAX_BODIES) {
        bodiesMesh.setMatrixAt(bodyN++, dummy.matrix);
      } else if (blip.role === 'hostile' && hostileN < HOLO_MAX_HOSTILES) {
        hostilesMesh.setMatrixAt(hostileN++, dummy.matrix);
      } else if (blip.role === 'ally' && allyN < HOLO_MAX_ALLIES) {
        alliesMesh.setMatrixAt(allyN++, dummy.matrix);
      } else {
        continue;
      }

      if (stemN < maxStems) {
        const idx = stemN * 6;
        stemPos[idx] = blip.x;
        stemPos[idx + 1] = 0.02;
        stemPos[idx + 2] = blip.z;
        stemPos[idx + 3] = blip.x;
        stemPos[idx + 4] = py;
        stemPos[idx + 5] = blip.z;
        stemN++;
      }
    }

    bodiesMesh.count = bodyN;
    hostilesMesh.count = hostileN;
    alliesMesh.count = allyN;
    if (bodyN > 0) bodiesMesh.instanceMatrix.needsUpdate = true;
    if (hostileN > 0) hostilesMesh.instanceMatrix.needsUpdate = true;
    if (allyN > 0) alliesMesh.instanceMatrix.needsUpdate = true;

    stemGeo.setDrawRange(0, stemN * 2);
    if (stemN > 0) stemGeo.attributes.position.needsUpdate = true;

    let boltN = 0;
    for (const b of tactical?.bolts ?? []) {
      if (boltN >= HOLO_MAX_BOLTS) break;
      const idx = boltN * 6;
      boltPos[idx] = b.x0;
      boltPos[idx + 1] = Math.max(0.05, offsetY + b.y0);
      boltPos[idx + 2] = b.z0;
      boltPos[idx + 3] = b.x1;
      boltPos[idx + 4] = Math.max(0.05, offsetY + b.y1);
      boltPos[idx + 5] = b.z1;
      boltN++;
    }
    boltGeo.setDrawRange(0, boltN * 2);
    if (boltN > 0) boltGeo.attributes.position.needsUpdate = true;
  }

  return {
    root,
    anchor,
    update,
    dispose() {
      root.removeFromParent();
      for (const item of own) item?.dispose?.();
    },
  };
}
