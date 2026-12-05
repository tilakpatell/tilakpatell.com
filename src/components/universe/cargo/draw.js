// Loose cargo drawn (drift.js's pieces): a chunk of ore, a shard of ice, a
// canister with a lit band (two materials, so two draws), a rare's crystal, each kind one InstancedMesh of
// at most DRIFT.max, and a glint for every piece, so a spill reads from a
// distance where a chunk the size of a fifth of the ship is under a pixel.
// A piece drawn in by the tractor glints brighter, a faint beam from the ship
// to it (one line draw for all of them). Nothing is drawn, and no
// draw is made, while nothing is loose: each mesh is hidden at a count of 0.
// Made once, warmed once (the scene's prepare), written each frame there are
// pieces.
//
// createDriftDraw(group, { prepare }) → { update(pieces, t, ship), warm(prepare), draws() → meshes shown, dispose() }
//   ship: { x, y, z } or null (the beams start there)

import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { rock } from '../../../lib/three/rock';
import { hot } from '../../../lib/three/canvasTexture';
import { PALETTE } from '../palette';
import { DRIFT } from './drift';

const KINDS = ['ore', 'ice', 'can', 'rare'];
// (the glints: just over the bloom's 1.7, so a spill twinkles without flaring; a drawn-in piece hotter)
const GLINT = { ore: hot(PALETTE.sun.hex, 1.9), ice: hot(PALETTE.engine.hex, 2), can: hot(PALETTE.sun.hex, 2.1), rare: hot(PALETTE.nebula.hex, 3.2) };
const HELD = 1.5;
const BEAM = hot(PALETTE.engine.hex, 0.9);

// a soft round dot for the glints (a point is a square without one): 32 px, made once
function dot() {
  const c = typeof document !== 'undefined' ? document.createElement('canvas') : null;
  if (!c) return null;
  c.width = c.height = 32;
  const g = c.getContext('2d');
  const r = g.createRadialGradient(16, 16, 0, 16, 16, 16);
  r.addColorStop(0, 'rgba(255,255,255,1)');
  r.addColorStop(0.25, 'rgba(255,255,255,0.65)');
  r.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = r;
  g.fillRect(0, 0, 32, 32);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function geometryOf(kind) {
  if (kind === 'ore') return rock(11);
  if (kind === 'ice') return rock(23).scale(0.7, 1.4, 0.7);
  if (kind === 'rare') return new THREE.OctahedronGeometry(1, 0).scale(0.7, 1.3, 0.7);
  // a canister: a drum, and a band round its middle drawn by a second material that glows
  const drum = new THREE.CylinderGeometry(0.62, 0.62, 1.6, 10, 1);
  const band = new THREE.CylinderGeometry(0.66, 0.66, 0.42, 10, 1, true);
  return mergeGeometries([drum.toNonIndexed(), band.toNonIndexed()], true);
}

function materialOf(kind) {
  if (kind === 'ore') return new THREE.MeshStandardMaterial({ color: PALETTE.grey.hex, roughness: 0.9, metalness: 0.15, flatShading: true, emissive: hot(PALETTE.sun.hex, 0.06) });
  if (kind === 'ice') return new THREE.MeshStandardMaterial({ color: '#cfe3ee', roughness: 0.25, metalness: 0, flatShading: true, emissive: hot(PALETTE.engine.hex, 0.12) });
  if (kind === 'rare') return new THREE.MeshBasicMaterial({ color: hot(PALETTE.nebula.hex, 2.4), toneMapped: false });
  return [
    new THREE.MeshStandardMaterial({ color: PALETTE.bone.hex, roughness: 0.5, metalness: 0.6 }),
    new THREE.MeshBasicMaterial({ color: hot(PALETTE.sun.hex, 1.9), toneMapped: false }),
  ];
}

const m4 = new THREE.Matrix4();
const q = new THREE.Quaternion();
const p = new THREE.Vector3();
const s = new THREE.Vector3();
const axis = new THREE.Vector3();
const col = new THREE.Color();

export function createDriftDraw(group, { prepare = null } = {}) {
  const root = new THREE.Group();
  root.name = 'cargo-drift';
  group.add(root);
  const meshes = {};
  for (const kind of KINDS) {
    const m = new THREE.InstancedMesh(geometryOf(kind), materialOf(kind), DRIFT.max);
    m.name = `cargo-${kind}`;
    m.count = 0;
    m.visible = false;
    m.frustumCulled = false; // (the pieces move: its bounds would be stale)
    root.add(m);
    meshes[kind] = m;
  }
  const glintGeo = new THREE.BufferGeometry();
  const gPos = new Float32Array(DRIFT.max * 3);
  const gCol = new Float32Array(DRIFT.max * 3);
  glintGeo.setAttribute('position', new THREE.BufferAttribute(gPos, 3).setUsage(THREE.DynamicDrawUsage));
  glintGeo.setAttribute('color', new THREE.BufferAttribute(gCol, 3).setUsage(THREE.DynamicDrawUsage));
  const glints = new THREE.Points(glintGeo, new THREE.PointsMaterial({ size: 9, map: dot(), sizeAttenuation: false, vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }));
  glints.name = 'cargo-glints';
  glints.frustumCulled = false;
  glints.visible = false;
  root.add(glints);
  // the tractor's beams: a line from the ship to each piece it's drawing in, brighter at the piece
  const beamGeo = new THREE.BufferGeometry();
  const bPos = new Float32Array(DRIFT.max * 6);
  const bCol = new Float32Array(DRIFT.max * 6);
  beamGeo.setAttribute('position', new THREE.BufferAttribute(bPos, 3).setUsage(THREE.DynamicDrawUsage));
  beamGeo.setAttribute('color', new THREE.BufferAttribute(bCol, 3).setUsage(THREE.DynamicDrawUsage));
  const beams = new THREE.LineSegments(beamGeo, new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }));
  beams.name = 'cargo-beams';
  beams.frustumCulled = false;
  beams.visible = false;
  root.add(beams);
  // (warmed once with something to draw, then hidden again)
  const warm = (prepare) => {
    for (const m of Object.values(meshes)) (m.count = 1), (m.visible = true);
    glintGeo.setDrawRange(0, 1);
    glints.visible = true;
    beamGeo.setDrawRange(0, 2);
    beams.visible = true;
    return Promise.resolve(prepare(root)).finally(() => {
      for (const m of Object.values(meshes)) if (!m.userData.live) (m.count = 0), (m.visible = false);
      if (!glints.userData.live) glints.visible = false;
      if (!beams.userData.live) beams.visible = false;
    });
  };
  if (prepare) warm(prepare);

  const counts = { ore: 0, ice: 0, can: 0, rare: 0 };
  return {
    update(pieces, t, ship = null) {
      for (const k of KINDS) counts[k] = 0;
      let n = 0;
      let b = 0;
      for (const pc of pieces) {
        const m = meshes[pc.kind];
        const i = counts[pc.kind]++;
        const fade = Math.min(1, (pc.life - pc.age) / DRIFT.fade);
        q.setFromAxisAngle(axis.set(pc.axis[0], pc.axis[1], pc.axis[2]), pc.spin * (t + pc.id));
        s.setScalar(pc.size * Math.max(0.05, fade));
        m.setMatrixAt(i, m4.compose(p.set(pc.at[0], pc.at[1], pc.at[2]), q, s));
        gPos.set(pc.at, n * 3);
        col.copy(GLINT[pc.kind]).multiplyScalar(fade * (pc.held ? HELD : 1) * (0.75 + 0.25 * Math.sin(t * 5 + pc.id * 1.7)));
        gCol.set([col.r, col.g, col.b], n * 3);
        n++;
        if (pc.held && ship) {
          bPos.set([ship.x, ship.y, ship.z, pc.at[0], pc.at[1], pc.at[2]], b * 6);
          bCol.set([0, 0, 0, BEAM.r * fade, BEAM.g * fade, BEAM.b * fade], b * 6);
          b++;
        }
      }
      for (const k of KINDS) {
        const m = meshes[k];
        m.userData.live = counts[k] > 0;
        m.count = counts[k];
        m.visible = counts[k] > 0;
        if (m.count) m.instanceMatrix.needsUpdate = true;
      }
      glints.userData.live = n > 0;
      glints.visible = n > 0;
      glintGeo.setDrawRange(0, n);
      beams.userData.live = b > 0;
      beams.visible = b > 0;
      beamGeo.setDrawRange(0, b * 2);
      if (b) {
        beamGeo.attributes.position.needsUpdate = true;
        beamGeo.attributes.color.needsUpdate = true;
      }
      if (n) {
        glintGeo.attributes.position.needsUpdate = true;
        glintGeo.attributes.color.needsUpdate = true;
      }
    },
    warm,
    draws: () => KINDS.reduce((n, k) => n + (meshes[k].visible ? [meshes[k].material].flat().length : 0), 0) + (glints.visible ? 1 : 0) + (beams.visible ? 1 : 0),
    dispose() {
      for (const m of Object.values(meshes)) {
        m.geometry.dispose();
        for (const mat of [m.material].flat()) mat.dispose();
        m.dispose();
      }
      glintGeo.dispose();
      glints.material.map?.dispose();
      glints.material.dispose();
      beamGeo.dispose();
      beams.material.dispose();
      root.removeFromParent();
    },
  };
}
