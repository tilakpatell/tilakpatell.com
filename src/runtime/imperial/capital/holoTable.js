// Real-time 3D volumetric tactical battle hologram on the Star Destroyer command bridge.
// Built with zero custom ShaderMaterial or onBeforeCompile calls so WebGL and WebGPU share
// one path and glsl-sites stays within budget: physical pedestal dressed by ../deckKit.js
// (bridge-metal scan, zero bare metals) and additive layered scanline / rim-edge geometry.

import * as T from 'three';
import { prefersReducedMotion } from '../../../lib/hooks';
import { createKit } from '../deckKit';
import { makeConeTex, makeFighterGeo, makeGridTex, makeHullShapes, makeLensTex, makeScanlineTex } from './holoGeometry';
import { DEFAULT_RANGE, HOLO_COLOURS, HOLO_TABLE, tacticalSnapshot } from './holoRules';

const MAX_CAPITALS = 12;
const MAX_FIGHTERS = 64;
const MAX_BOLTS = 120;
const MAX_DAMAGE = 8;

// Build the dressed Imperial-II pedestal grounded on the bridge deck (zero bare metals).
function buildPedestal(root, scan) {
  const kit = createKit({ scan, floors: [0] });
  const k = kit.m;
  const cyanLit = kit.lit(0.25, 1.45, 2.65);
  const whiteLit = kit.lit(2.2, 3.0, 4.2);
  const amberLit = kit.lit(2.4, 1.05, 0.24);

  // Weighted base plinth on y = 0.
  kit.box(k.black, 0, 0.045, 0, 1.22, 0.09, 1.22, { shape: 'round' });
  kit.box(k.gun, 0, 0.105, 0, 1.08, 0.045, 1.08, { shape: 'round' });
  kit.box(k.trim, 0, 0.132, 0, 0.96, 0.016, 0.96, { shape: 'round' });

  // Central support shaft + 8 radial buttress ribs with vertical illuminated trim.
  kit.box(k.dark, 0, 0.44, 0, 0.56, 0.62, 0.56, { shape: 'round' });
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    kit.frame(0, 0, 0, a, () => {
      kit.box(k.gun, 0, 0.42, 0.34, 0.095, 0.58, 0.22, { shape: 'soft' });
      kit.box(k.black, 0, 0.42, 0.455, 0.055, 0.46, 0.02);
      kit.box(cyanLit, 0, 0.42, 0.468, 0.018, 0.38, 0.012);
    });
  }

  // Cantilevered circular tactical rim (r = 0.70 m, tabletop height y = 0.88 m).
  kit.box(k.dark, 0, 0.77, 0, 1.32, 0.11, 1.32, { shape: 'round' });
  kit.box(k.gun, 0, 0.845, 0, 1.4, 0.068, 1.4, { shape: 'round' });
  // Sunken optical basin inside the rim.
  kit.box(k.black, 0, 0.865, 0, 1.04, 0.042, 1.04, { shape: 'round' });

  // Eight perimeter console bezels tilted toward operators around the table.
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 + Math.PI / 8;
    kit.frame(0, 0.855, 0, a, () => {
      kit.frame(0, 0, 0.61, 0, () => {
        kit.box(k.black, 0, 0.012, 0, 0.36, 0.025, 0.14, { shape: 'soft' });
        for (let j = -2; j <= 2; j++) {
          const tell = j === 0 ? cyanLit : j === -2 ? amberLit : whiteLit;
          kit.box(tell, j * 0.056, 0.026, 0.018, 0.032, 0.008, 0.024);
        }
      }, 0.22);
    });
  }

  const meshes = kit.build(root);
  return { kit, meshes };
}

export function createHoloTable({ room, watch, fight, reduced = null } = {}) {
  if (!room?.scene) return null;
  const isReduced = () => (typeof reduced === 'function' ? reduced() : Boolean(reduced ?? prefersReducedMotion()));
  const root = new T.Group();
  root.name = 'bridge-tactical-hologram';
  root.userData.noLightmap = true;
  // (a moving prop: the bake's export leaves it out by name, scripts/imperial-room-export.mjs)
  root.userData.roomLightExclude = true;
  root.position.fromArray(HOLO_TABLE.at);
  room.scene.add(root);

  const disposables = [];
  const track = (x) => { disposables.push(x); return x; };

  // 1. Physical pedestal dressed with the bridge’s own scanned metal plate.
  const scan = room.maps?.get?.('bridge-metal') ?? null;
  const pedestal = buildPedestal(root, scan);

  // Concentric emitter rings + soft radial condenser lens on the dark optical basin.
  const lensTex = track(makeLensTex());
  const lensMat = track(new T.MeshBasicMaterial({ map: lensTex, color: HOLO_COLOURS.imperialRim, transparent: true, opacity: 0.44, blending: T.AdditiveBlending, depthWrite: false }));
  const lens = new T.Mesh(track(new T.CircleGeometry(0.45, 36)).rotateX(-Math.PI / 2), lensMat);
  lens.position.y = HOLO_TABLE.deckY + 0.008;
  root.add(lens);

  const ringMat = track(new T.MeshBasicMaterial({ color: HOLO_COLOURS.imperial, transparent: true, opacity: 0.38, blending: T.AdditiveBlending, depthWrite: false }));
  for (const r of [0.22, 0.36, 0.49]) {
    const torus = new T.Mesh(track(new T.TorusGeometry(r, 0.005, 12, 48)).rotateX(Math.PI / 2), ringMat);
    torus.position.y = HOLO_TABLE.deckY + 0.012;
    root.add(torus);
  }

  // Fixture-tagged projector light so the hologram softly illuminates the table rim and nearby officers.
  const emitterLight = new T.PointLight(HOLO_COLOURS.imperial, 1.5, 4.4, 2);
  emitterLight.position.set(0, HOLO_TABLE.deckY + 0.16, 0);
  emitterLight.userData.fixture = 'holo-table';
  root.add(emitterLight);

  // 2. Volumetric hologram projection group centered at HOLO_TABLE.volumeY.
  const holo = new T.Group();
  holo.position.y = HOLO_TABLE.volumeY;
  root.add(holo);

  const scanTex = track(makeScanlineTex());
  const coneTex = track(makeConeTex());
  const gridTex = track(makeGridTex());

  // Projector light cone from basin up to datum plane.
  const coneH = HOLO_TABLE.volumeY - HOLO_TABLE.deckY + 0.04;
  const coneGeo = track(new T.CylinderGeometry(HOLO_TABLE.volumeRadius * 0.96, 0.38, coneH, 48, 1, true));
  const coneMat = track(new T.MeshBasicMaterial({
    map: coneTex,
    color: HOLO_COLOURS.imperial,
    transparent: true,
    opacity: 0.2,
    blending: T.AdditiveBlending,
    depthWrite: false,
    side: T.DoubleSide,
  }));
  const cone = new T.Mesh(coneGeo, coneMat);
  cone.position.y = -coneH * 0.5 + 0.02;
  holo.add(cone);

  // Polar datum grid disc.
  const gridMat = track(new T.MeshBasicMaterial({
    map: gridTex,
    color: HOLO_COLOURS.imperialRim,
    transparent: true,
    opacity: 0.72,
    blending: T.AdditiveBlending,
    depthWrite: false,
    side: T.DoubleSide,
  }));
  const gridDisc = new T.Mesh(track(new T.CircleGeometry(HOLO_TABLE.volumeRadius, 48)).rotateX(-Math.PI / 2), gridMat);
  holo.add(gridDisc);

  // Gentle vertical scan-sweep ring rising through the projection volume.
  const sweepMat = track(new T.MeshBasicMaterial({
    color: HOLO_COLOURS.imperialRim,
    transparent: true,
    opacity: 0.22,
    blending: T.AdditiveBlending,
    depthWrite: false,
    side: T.DoubleSide,
  }));
  const sweepRing = new T.Mesh(track(new T.RingGeometry(HOLO_TABLE.volumeRadius * 0.93, HOLO_TABLE.volumeRadius * 0.99, 48)).rotateX(-Math.PI / 2), sweepMat);
  holo.add(sweepRing);

  // Shared silhouette geometries & edge geometries.
  const shapes = makeHullShapes();
  for (const g of Object.values(shapes)) track(g);
  const edgeGeos = Object.fromEntries(Object.entries(shapes).map(([k, g]) => [k, track(new T.EdgesGeometry(g, 16))]));
  const sphereGeo = track(new T.SphereGeometry(1, 24, 16));
  const shieldCyl = new T.CylinderGeometry(1, 1, 0.01, 32, 1, true);
  const shieldRingGeo = track(new T.EdgesGeometry(shieldCyl, 25));
  shieldCyl.dispose();

  // 3. Centrepiece Star Destroyer silhouette + live shield shell + system damage pips + attack arcs.
  const ownGroup = new T.Group();
  holo.add(ownGroup);
  const ownBodyMat = track(new T.MeshBasicMaterial({
    map: scanTex,
    color: HOLO_COLOURS.imperial,
    transparent: true,
    opacity: 0.36,
    blending: T.AdditiveBlending,
    depthWrite: false,
    side: T.DoubleSide,
  }));
  const ownEdgeMat = track(new T.LineBasicMaterial({
    color: HOLO_COLOURS.imperialRim,
    transparent: true,
    opacity: 0.92,
    blending: T.AdditiveBlending,
    depthWrite: false,
  }));
  const ownMesh = new T.Mesh(shapes.wedge, ownBodyMat);
  const ownEdges = new T.LineSegments(edgeGeos.wedge, ownEdgeMat);
  ownGroup.add(ownMesh, ownEdges);

  // Star Destroyer shield envelope (scales with own length, flashes on hits, vanishes when shields fail).
  const ownShieldMat = track(new T.MeshBasicMaterial({
    map: scanTex,
    color: HOLO_COLOURS.imperialRim,
    transparent: true,
    opacity: 0.16,
    blending: T.AdditiveBlending,
    depthWrite: false,
    side: T.DoubleSide,
  }));
  const ownShield = new T.Mesh(sphereGeo, ownShieldMat);
  ownShield.scale.set(0.38, 0.24, 0.6);
  const ownShieldRingMat = track(new T.LineBasicMaterial({
    color: HOLO_COLOURS.imperialRim,
    transparent: true,
    opacity: 0.42,
    blending: T.AdditiveBlending,
    depthWrite: false,
  }));
  const ownShieldRing = new T.LineSegments(shieldRingGeo, ownShieldRingMat);
  ownShieldRing.scale.set(0.4, 1, 0.62);
  ownGroup.add(ownShield, ownShieldRing);

  // Broadside & Ion Barrage tactical firing-arc highlights.
  const arcGeo = track(new T.RingGeometry(0.11, HOLO_TABLE.volumeRadius * 0.92, 24, 1, -0.52, 1.04)).rotateX(-Math.PI / 2);
  const arcMat = track(new T.MeshBasicMaterial({
    color: HOLO_COLOURS.boltEmpire,
    transparent: true,
    opacity: 0.24,
    blending: T.AdditiveBlending,
    depthWrite: false,
    side: T.DoubleSide,
  }));
  const broadsideArc = new T.Mesh(arcGeo, arcMat);
  broadsideArc.visible = false;
  holo.add(broadsideArc);

  // Damaged/offline system warning pips on the Star Destroyer silhouette.
  const dmgGeo = track(new T.SphereGeometry(0.011, 16, 12));
  const dmgMat = track(new T.MeshBasicMaterial({ color: HOLO_COLOURS.warning, transparent: true, opacity: 0.9, blending: T.AdditiveBlending, depthWrite: false }));
  const dmgPips = Array.from({ length: MAX_DAMAGE }, () => {
    const m = new T.Mesh(dmgGeo, dmgMat);
    m.visible = false;
    ownGroup.add(m);
    return m;
  });

  // 4. Pooled enemy capital ship silhouettes (zero per-frame allocations).
  const foeBodyMat = track(new T.MeshBasicMaterial({
    map: scanTex,
    color: HOLO_COLOURS.hostile,
    transparent: true,
    opacity: 0.46,
    blending: T.AdditiveBlending,
    depthWrite: false,
    side: T.DoubleSide,
  }));
  const foeEdgeMat = track(new T.LineBasicMaterial({
    color: HOLO_COLOURS.hostileRim,
    transparent: true,
    opacity: 0.9,
    blending: T.AdditiveBlending,
    depthWrite: false,
  }));
  const foeSelEdgeMat = track(new T.LineBasicMaterial({
    color: HOLO_COLOURS.warning,
    transparent: true,
    opacity: 1.0,
    blending: T.AdditiveBlending,
    depthWrite: false,
  }));
  const foePool = Array.from({ length: MAX_CAPITALS }, () => {
    const g = new T.Group();
    g.visible = false;
    const body = new T.Mesh(shapes.cruiser, foeBodyMat);
    const edges = new T.LineSegments(edgeGeos.cruiser, foeEdgeMat);
    const shieldMat = track(new T.MeshBasicMaterial({
      color: HOLO_COLOURS.ion,
      transparent: true,
      opacity: 0.16,
      blending: T.AdditiveBlending,
      depthWrite: false,
    }));
    const shield = new T.Mesh(sphereGeo, shieldMat);
    shield.scale.set(0.36, 0.24, 0.58);
    g.add(body, edges, shield);
    holo.add(g);
    return { g, body, edges, shield, shieldMat, shape: 'cruiser' };
  });

  // 5. Target lock reticle, subsystem marker, bearing line and tractor beam tether.
  const lockGroup = new T.Group();
  lockGroup.visible = false;
  const lockMat = track(new T.MeshBasicMaterial({
    color: HOLO_COLOURS.warning,
    transparent: true,
    opacity: 0.88,
    blending: T.AdditiveBlending,
    depthWrite: false,
    side: T.DoubleSide,
  }));
  const lockOuter = new T.Mesh(track(new T.RingGeometry(0.058, 0.068, 24)).rotateX(-Math.PI / 2), lockMat);
  const lockInner = new T.Mesh(track(new T.RingGeometry(0.036, 0.042, 24, 1, 0, Math.PI * 1.4)).rotateX(-Math.PI / 2), lockMat);
  const partPip = new T.Mesh(track(new T.SphereGeometry(0.012, 16, 12)), lockMat);
  partPip.position.y = 0.038;
  lockGroup.add(lockOuter, lockInner, partPip);
  holo.add(lockGroup);

  const bearingPos = new Float32Array(6);
  const bearingGeo = track(new T.BufferGeometry());
  bearingGeo.setAttribute('position', new T.BufferAttribute(bearingPos, 3));
  const bearingMat = track(new T.LineBasicMaterial({ color: HOLO_COLOURS.warning, transparent: true, opacity: 0.72, blending: T.AdditiveBlending, depthWrite: false }));
  const bearingLine = new T.LineSegments(bearingGeo, bearingMat);
  bearingLine.visible = false;
  holo.add(bearingLine);

  const tractorPos = new Float32Array(6);
  const tractorGeo = track(new T.BufferGeometry());
  tractorGeo.setAttribute('position', new T.BufferAttribute(tractorPos, 3));
  const tractorMat = track(new T.LineBasicMaterial({ color: HOLO_COLOURS.player, transparent: true, opacity: 0.9, blending: T.AdditiveBlending, depthWrite: false }));
  const tractorLine = new T.LineSegments(tractorGeo, tractorMat);
  tractorLine.visible = false;
  holo.add(tractorLine);

  // Batched vertical elevation drop-stalks from contacts down to the datum plane (1 draw call).
  const MAX_STALKS = MAX_CAPITALS + MAX_FIGHTERS * 2;
  const stalkPos = new Float32Array(MAX_STALKS * 6);
  const stalkCol = new Float32Array(MAX_STALKS * 6);
  const stalkGeo = track(new T.BufferGeometry());
  stalkGeo.setAttribute('position', new T.BufferAttribute(stalkPos, 3));
  stalkGeo.setAttribute('color', new T.BufferAttribute(stalkCol, 3));
  stalkGeo.setDrawRange(0, 0);
  const stalkMat = track(new T.LineBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.36, blending: T.AdditiveBlending, depthWrite: false }));
  const stalks = new T.LineSegments(stalkGeo, stalkMat);
  stalks.frustumCulled = false;
  holo.add(stalks);

  // 6. Instanced friendly squadrons, enemy fighters and player craft beacon.
  const fighterGeo = track(makeFighterGeo());
  const friendlyMat = track(new T.MeshBasicMaterial({ color: HOLO_COLOURS.friendly, transparent: true, opacity: 0.92, blending: T.AdditiveBlending, depthWrite: false }));
  const enemyFighterMat = track(new T.MeshBasicMaterial({ color: HOLO_COLOURS.hostile, transparent: true, opacity: 0.88, blending: T.AdditiveBlending, depthWrite: false }));
  const playerMat = track(new T.MeshBasicMaterial({ color: HOLO_COLOURS.player, transparent: true, opacity: 0.96, blending: T.AdditiveBlending, depthWrite: false }));
  const friendlyInst = new T.InstancedMesh(fighterGeo, friendlyMat, MAX_FIGHTERS);
  const enemyInst = new T.InstancedMesh(fighterGeo, enemyFighterMat, MAX_FIGHTERS);
  friendlyInst.count = 0;
  enemyInst.count = 0;
  friendlyInst.frustumCulled = false;
  enemyInst.frustumCulled = false;
  const playerMesh = new T.Mesh(fighterGeo, playerMat);
  playerMesh.visible = false;
  holo.add(friendlyInst, enemyInst, playerMesh);

  // 7. Single dynamic LineSegments for live laser & ion bolt tracers.
  const boltPos = new Float32Array(MAX_BOLTS * 6);
  const boltCol = new Float32Array(MAX_BOLTS * 6);
  const boltGeo = track(new T.BufferGeometry());
  boltGeo.setAttribute('position', new T.BufferAttribute(boltPos, 3));
  boltGeo.setAttribute('color', new T.BufferAttribute(boltCol, 3));
  boltGeo.setDrawRange(0, 0);
  const boltMat = track(new T.LineBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.88, blending: T.AdditiveBlending, depthWrite: false }));
  const boltLines = new T.LineSegments(boltGeo, boltMat);
  boltLines.frustumCulled = false;
  holo.add(boltLines);

  const tmpMat = new T.Matrix4();
  const tmpPos = new T.Vector3();
  const tmpQuat = new T.Quaternion();
  const tmpScale = new T.Vector3();
  const upAxis = new T.Vector3(0, 1, 0);
  const colEmpire = new T.Color(HOLO_COLOURS.boltEmpire);
  const colHostile = new T.Color(HOLO_COLOURS.boltHostile);
  const colIon = new T.Color(HOLO_COLOURS.boltIon);
  const colFriend = new T.Color(HOLO_COLOURS.friendly);
  const colFoe = new T.Color(HOLO_COLOURS.hostile);

  let range = DEFAULT_RANGE;
  let clock = 0;
  let lastShield = 1;
  let shieldFlash = 0;
  let lastSnap = null;

  function update(dt = 0) {
    const motion = !isReduced();
    if (motion) clock += Math.min(Math.max(0, dt), 0.1);

    const snap = tacticalSnapshot(watch, fight, { range, maxBolts: MAX_BOLTS });
    lastSnap = snap;

    // Detect fresh shield hits for a crisp holographic ripple flash.
    if (snap.own.shieldShare < lastShield - 0.002) shieldFlash = 1;
    lastShield = snap.own.shieldShare;
    shieldFlash = Math.max(0, shieldFlash - dt * 2.4);

    // Subtle scanline crawl & vertical sweep (frozen cleanly under reduced motion).
    const shimmer = motion ? 0.94 + 0.06 * Math.sin(clock * 11.3) : 1;
    if (motion) {
      scanTex.offset.y = (clock * 0.28) % 1;
      coneTex.offset.y = -(clock * 0.18) % 1;
      const sweepPhase = (clock * 0.34) % 1;
      sweepRing.position.y = (sweepPhase - 0.5) * HOLO_TABLE.volumeHeight;
      sweepMat.opacity = 0.24 * Math.sin(sweepPhase * Math.PI);
    } else {
      sweepRing.position.y = 0;
      sweepMat.opacity = 0.12;
    }

    // Star Destroyer centrepiece + shield envelope + damaged system beacons.
    ownGroup.scale.setScalar(snap.own.length);
    ownBodyMat.opacity = 0.46 * shimmer;
    ownShield.visible = snap.own.shieldUp || shieldFlash > 0.05;
    ownShieldRing.visible = snap.own.shieldUp;
    const shieldAlpha = snap.own.shieldUp ? 0.08 + snap.own.shieldShare * 0.14 + shieldFlash * 0.35 : shieldFlash * 0.3;
    ownShieldMat.opacity = Math.min(0.65, shieldAlpha);
    ownShieldMat.color.setHex(shieldFlash > 0.25 ? HOLO_COLOURS.player : snap.own.shieldShare < 0.3 ? HOLO_COLOURS.warning : HOLO_COLOURS.imperialRim);
    ownShieldRingMat.opacity = snap.own.shieldUp ? 0.2 + snap.own.shieldShare * 0.36 : 0;
    emitterLight.intensity = (1.35 + shieldFlash * 0.6) * shimmer;

    for (let i = 0; i < MAX_DAMAGE; i++) {
      const pip = dmgPips[i];
      const dmg = snap.own.damagedSystems[i];
      if (!dmg) {
        pip.visible = false;
        continue;
      }
      pip.visible = true;
      pip.position.set(dmg.norm[0], dmg.norm[1] + 0.06, dmg.norm[2]);
      const pulse = motion ? 0.75 + 0.45 * Math.abs(Math.sin(clock * (dmg.out ? 7 : 3.5) + i)) : 1;
      pip.scale.setScalar(pulse * (dmg.out ? 1.35 : 0.9));
    }

    // Active Broadside or Ion Barrage firing-arc sector highlight.
    const broad = snap.own.activeAttacks.includes('broadside');
    const ion = snap.own.activeAttacks.includes('ionBarrage');
    broadsideArc.visible = broad || ion;
    if (broadsideArc.visible) {
      arcMat.color.setHex(ion && !broad ? HOLO_COLOURS.ion : HOLO_COLOURS.boltEmpire);
      broadsideArc.rotation.y = snap.own.broadsideSide === 'port' ? Math.PI : 0;
      arcMat.opacity = (0.18 + (motion ? 0.08 * Math.sin(clock * 8) : 0));
    }

    // Update enemy capitals, elevation stalks, target reticle and tractor beam tether.
    let stalkIdx = 0;
    const pushStalk = (p, col) => {
      if (stalkIdx >= MAX_STALKS) return;
      const o = stalkIdx * 6;
      stalkPos[o] = p[0];
      stalkPos[o + 1] = p[1];
      stalkPos[o + 2] = p[2];
      stalkPos[o + 3] = p[0];
      stalkPos[o + 4] = 0;
      stalkPos[o + 5] = p[2];
      stalkCol[o] = col.r;
      stalkCol[o + 1] = col.g;
      stalkCol[o + 2] = col.b;
      stalkCol[o + 3] = col.r * 0.35;
      stalkCol[o + 4] = col.g * 0.35;
      stalkCol[o + 5] = col.b * 0.35;
      stalkIdx++;
    };

    let selectedCap = null;
    let heldCap = null;
    for (let i = 0; i < MAX_CAPITALS; i++) {
      const slot = foePool[i];
      const cap = snap.capitals[i];
      if (!cap) {
        slot.g.visible = false;
        continue;
      }
      slot.g.visible = true;
      if (slot.shape !== cap.shape && shapes[cap.shape]) {
        slot.shape = cap.shape;
        slot.body.geometry = shapes[cap.shape];
        slot.edges.geometry = edgeGeos[cap.shape];
      }
      slot.g.position.set(cap.pos[0], cap.pos[1], cap.pos[2]);
      slot.g.rotation.y = cap.yaw;
      slot.g.scale.setScalar(cap.length);
      slot.edges.material = cap.selected ? foeSelEdgeMat : foeEdgeMat;
      slot.shield.visible = cap.shieldShare > 0.01;
      slot.shieldMat.opacity = 0.07 + cap.shieldShare * 0.18;
      pushStalk(cap.pos, colFoe);
      if (cap.selected) selectedCap = cap;
      if (cap.held) heldCap = cap;
    }

    // Selected target reticle & bearing vector line.
    if (selectedCap) {
      lockGroup.visible = true;
      lockGroup.position.set(selectedCap.pos[0], selectedCap.pos[1], selectedCap.pos[2]);
      const ringScale = Math.max(0.8, selectedCap.length / 0.08);
      lockOuter.scale.setScalar(ringScale);
      lockInner.scale.setScalar(ringScale);
      if (motion) {
        lockOuter.rotation.z = clock * 0.9;
        lockInner.rotation.z = -clock * 1.45;
      }
      partPip.visible = Boolean(selectedCap.targetPart);
      bearingLine.visible = true;
      bearingPos[0] = 0;
      bearingPos[1] = 0;
      bearingPos[2] = 0;
      bearingPos[3] = selectedCap.pos[0];
      bearingPos[4] = selectedCap.pos[1];
      bearingPos[5] = selectedCap.pos[2];
      bearingGeo.attributes.position.needsUpdate = true;
    } else {
      lockGroup.visible = false;
      bearingLine.visible = false;
    }

    // Tractor hold tether line.
    if (heldCap) {
      tractorLine.visible = true;
      tractorPos[0] = 0;
      tractorPos[1] = -0.01;
      tractorPos[2] = -snap.own.length * 0.18;
      tractorPos[3] = heldCap.pos[0];
      tractorPos[4] = heldCap.pos[1];
      tractorPos[5] = heldCap.pos[2];
      tractorGeo.attributes.position.needsUpdate = true;
    } else {
      tractorLine.visible = false;
    }

    // Friendly launched squadrons + player craft.
    let fCount = 0;
    let playerFound = null;
    for (const c of snap.friendlyCraft) {
      if (c.player) {
        playerFound = c;
        continue;
      }
      if (fCount >= MAX_FIGHTERS) break;
      tmpPos.set(c.pos[0], c.pos[1], c.pos[2]);
      tmpQuat.setFromAxisAngle(upAxis, c.yaw);
      const s = c.kind === 'tiebomber' ? 0.024 : c.kind === 'interceptor' ? 0.022 : 0.02;
      tmpScale.setScalar(s);
      tmpMat.compose(tmpPos, tmpQuat, tmpScale);
      friendlyInst.setMatrixAt(fCount++, tmpMat);
      pushStalk(c.pos, colFriend);
    }
    friendlyInst.count = fCount;
    friendlyInst.instanceMatrix.needsUpdate = true;

    if (playerFound) {
      playerMesh.visible = true;
      playerMesh.position.set(playerFound.pos[0], playerFound.pos[1], playerFound.pos[2]);
      playerMesh.rotation.y = playerFound.yaw;
      playerMesh.scale.setScalar(0.028);
      pushStalk(playerFound.pos, colIon);
    } else {
      playerMesh.visible = false;
    }

    // Enemy fighters.
    let eCount = 0;
    for (const ef of snap.enemyFighters) {
      if (eCount >= MAX_FIGHTERS) break;
      tmpPos.set(ef.pos[0], ef.pos[1], ef.pos[2]);
      tmpQuat.setFromAxisAngle(upAxis, ef.yaw);
      tmpScale.setScalar(ef.marked ? 0.025 : 0.019);
      tmpMat.compose(tmpPos, tmpQuat, tmpScale);
      enemyInst.setMatrixAt(eCount++, tmpMat);
      pushStalk(ef.pos, colFoe);
    }
    enemyInst.count = eCount;
    enemyInst.instanceMatrix.needsUpdate = true;

    stalkGeo.setDrawRange(0, stalkIdx * 2);
    stalkGeo.attributes.position.needsUpdate = true;
    stalkGeo.attributes.color.needsUpdate = true;

    // Live bolt tracer streaks in one LineSegments draw.
    const bCount = Math.min(MAX_BOLTS, snap.bolts.length);
    for (let i = 0; i < bCount; i++) {
      const b = snap.bolts[i];
      const o = i * 6;
      boltPos[o] = b.from[0];
      boltPos[o + 1] = b.from[1];
      boltPos[o + 2] = b.from[2];
      boltPos[o + 3] = b.to[0];
      boltPos[o + 4] = b.to[1];
      boltPos[o + 5] = b.to[2];
      const col = b.side === 'ion' ? colIon : b.side === 'empire' ? colEmpire : colHostile;
      boltCol[o] = col.r * 0.4;
      boltCol[o + 1] = col.g * 0.4;
      boltCol[o + 2] = col.b * 0.4;
      boltCol[o + 3] = col.r;
      boltCol[o + 4] = col.g;
      boltCol[o + 5] = col.b;
    }
    boltGeo.setDrawRange(0, bCount * 2);
    boltGeo.attributes.position.needsUpdate = true;
    boltGeo.attributes.color.needsUpdate = true;

    return snap;
  }

  return {
    root,
    holo,
    get range() { return range; },
    setRange(r) { if (r > 0) range = r; },
    snapshot: () => lastSnap,
    update,
    dispose() {
      root.parent?.remove(root);
      friendlyInst.dispose();
      enemyInst.dispose();
      for (const m of pedestal.meshes) m.dispose?.();
      pedestal.kit.dispose();
      for (const d of disposables) d.dispose?.();
    },
  };
}
