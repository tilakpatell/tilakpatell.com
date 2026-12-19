// Real-time 3D volumetric tactical battle hologram on the Star Destroyer command bridge.
// Built with zero custom ShaderMaterial or onBeforeCompile calls so WebGL and WebGPU share
// one path and glsl-sites stays within budget: physical pedestal dressed by ../deckKit.js
// (bridge-metal scan, zero bare metals), real ship GLBs loaded asynchronously via ./holoShips.js
// with accurate high-craft fallback silhouettes from ./holoGeometry.js, Fresnel matcap lighting,
// crisp EdgesGeometry contour wireframes and open wireframe shield envelopes.

import * as T from 'three';
import { HULLS } from '../../../data/hulls';
import { prefersReducedMotion } from '../../../lib/hooks';
import { applyAnisotropy } from '../../../lib/three/webgpuParity';
import { createKit } from '../deckKit';
import { MOUNTS } from './damageRules';
import {
  makeConeTex,
  makeFighterShapes,
  makeFresnelMatcapTex,
  makeGridTex,
  makeHullShapes,
  makeLensTex,
  makeRippleRingGeo,
  makeScanlineTex,
  makeShieldWireGeo,
} from './holoGeometry';
import { DEFAULT_RANGE, HOLO_COLOURS, HOLO_TABLE, tacticalSnapshot } from './holoRules';
import { holoModelSpec, loadHoloShip } from './holoShips';

const MAX_CAPITALS = 12;
const MAX_FIGHTERS = 64;
const MAX_BOLTS = 120;
const MAX_DAMAGE = 8;

const TRACTOR_NORM_Y = MOUNTS.tractor.at[1] / HULLS.destroyer.metres;
const TRACTOR_NORM_Z = MOUNTS.tractor.at[2] / HULLS.destroyer.metres;
const DEFAULT_OWN_OFFSET = [0, 103.07 / HULLS.destroyer.metres, 0];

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

function fighterBaseScale(kind, marked = false) {
  if (kind === 'falcon' || kind === 'freighter') return 0.046;
  if (kind === 'shuttle') return 0.042;
  if (kind === 'ywing' || kind === 'uwing' || kind === 'bwing') return 0.036;
  if (kind === 'tiebomber') return 0.035;
  if (kind === 'interceptor' || kind === 'tieadvanced' || kind === 'tiedefender' || kind === 'tiestriker') return 0.033;
  if (kind === 'xwing' || kind === 'xwing65') return marked ? 0.04 : 0.034;
  return marked ? 0.038 : 0.03;
}

export function createHoloTable({ room, watch, fight, reduced = null, loadShip = null } = {}) {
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
  const lensMat = track(new T.MeshBasicMaterial({ map: lensTex, color: HOLO_COLOURS.imperialRim, transparent: true, opacity: 0.24, blending: T.AdditiveBlending, depthWrite: false }));
  const lens = new T.Mesh(track(new T.CircleGeometry(0.45, 36)).rotateX(-Math.PI / 2), lensMat);
  lens.position.y = HOLO_TABLE.deckY + 0.008;
  lens.renderOrder = -2;
  root.add(lens);

  const ringMat = track(new T.MeshBasicMaterial({ color: HOLO_COLOURS.imperial, transparent: true, opacity: 0.2, blending: T.AdditiveBlending, depthWrite: false }));
  for (const r of [0.22, 0.36, 0.49]) {
    const torus = new T.Mesh(track(new T.TorusGeometry(r, 0.005, 12, 48)).rotateX(Math.PI / 2), ringMat);
    torus.position.y = HOLO_TABLE.deckY + 0.012;
    torus.renderOrder = -2;
    root.add(torus);
  }

  // Fixture-tagged projector light so the hologram softly illuminates the table rim and nearby officers.
  const emitterLight = new T.PointLight(HOLO_COLOURS.imperial, 0.9, 4.4, 2);
  emitterLight.position.set(0, HOLO_TABLE.deckY + 0.16, 0);
  emitterLight.userData.fixture = 'holo-table';
  root.add(emitterLight);

  // 2. Volumetric hologram projection group centred at HOLO_TABLE.volumeY.
  const holo = new T.Group();
  holo.position.y = HOLO_TABLE.volumeY;
  root.add(holo);

  const fresnelTex = track(makeFresnelMatcapTex());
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
    opacity: 0.09,
    blending: T.AdditiveBlending,
    depthWrite: false,
    side: T.DoubleSide,
  }));
  const cone = new T.Mesh(coneGeo, coneMat);
  cone.position.y = -coneH * 0.5 + 0.02;
  cone.renderOrder = -2;
  holo.add(cone);

  // Polar datum grid disc.
  const gridMat = track(new T.MeshBasicMaterial({
    map: gridTex,
    color: HOLO_COLOURS.imperialRim,
    transparent: true,
    opacity: 0.4,
    blending: T.AdditiveBlending,
    depthWrite: false,
    side: T.DoubleSide,
  }));
  const gridDisc = new T.Mesh(track(new T.CircleGeometry(HOLO_TABLE.volumeRadius, 48)).rotateX(-Math.PI / 2), gridMat);
  gridDisc.renderOrder = -1;
  holo.add(gridDisc);

  // Gentle vertical scan-sweep ring rising through the projection volume.
  const sweepMat = track(new T.MeshBasicMaterial({
    color: HOLO_COLOURS.imperialRim,
    transparent: true,
    opacity: 0.12,
    blending: T.AdditiveBlending,
    depthWrite: false,
    side: T.DoubleSide,
  }));
  const sweepRing = new T.Mesh(track(new T.RingGeometry(HOLO_TABLE.volumeRadius * 0.94, HOLO_TABLE.volumeRadius * 0.99, 48)).rotateX(-Math.PI / 2), sweepMat);
  sweepRing.renderOrder = 0;
  holo.add(sweepRing);

  // Shared high-detail fallback silhouettes and edge wireframes (local, disposed on unmount).
  const shapes = makeHullShapes();
  for (const g of Object.values(shapes)) track(g);
  const edgeGeos = Object.fromEntries(Object.entries(shapes).map(([k, g]) => [k, track(new T.EdgesGeometry(g, k === 'cruiser' ? 36 : k === 'wedge' ? 34 : 30))]));

  const fighterShapes = makeFighterShapes();
  for (const g of Object.values(fighterShapes)) track(g);
  const fighterEdgeGeos = Object.fromEntries(Object.entries(fighterShapes).map(([k, g]) => [k, track(new T.EdgesGeometry(g, 30))]));

  // Cached real-GLB hologram geometry registry (owned by ./holoShips.js cache unless injected via loadShip).
  const loadedModels = new Map();
  const injectedOwned = [];
  const requestedKinds = new Set();
  let disposed = false;

  // Open wireframe ellipsoid contour shell (replaces milky opaque SphereGeometry shield bubble).
  const shieldWireGeo = track(makeShieldWireGeo(1, 1, 1));
  const rippleGeo = track(makeRippleRingGeo(1, 1, 48));

  // 3. Centrepiece Star Destroyer model + subtle scanline overlay + crisp contour edges + wireframe shield.
  const ownGroup = new T.Group();
  ownGroup.userData.holoRole = 'own-capital';
  holo.add(ownGroup);

  const ownBodyMat = track(new T.MeshMatcapMaterial({
    matcap: fresnelTex,
    color: HOLO_COLOURS.imperial,
    transparent: true,
    opacity: 0.68,
    blending: T.NormalBlending,
    depthWrite: true,
    polygonOffset: true,
    polygonOffsetFactor: 1,
    polygonOffsetUnits: 1,
    side: T.FrontSide,
  }));
  const ownScanMat = track(new T.MeshBasicMaterial({
    map: scanTex,
    color: HOLO_COLOURS.imperial,
    transparent: true,
    opacity: 0.08,
    blending: T.NormalBlending,
    depthWrite: false,
    side: T.FrontSide,
  }));
  const ownEdgeMat = track(new T.LineBasicMaterial({
    color: HOLO_COLOURS.imperialRim,
    transparent: true,
    opacity: 0.56,
    blending: T.NormalBlending,
    depthWrite: false,
  }));
  const ownMesh = new T.Mesh(shapes.wedge, ownBodyMat);
  ownMesh.userData.holoRole = 'own-body';
  ownMesh.renderOrder = 1;
  const ownScanMesh = new T.Mesh(shapes.wedge, ownScanMat);
  ownScanMesh.renderOrder = 2;
  const ownEdges = new T.LineSegments(edgeGeos.wedge, ownEdgeMat);
  ownEdges.userData.holoRole = 'own-edges';
  ownEdges.renderOrder = 3;
  ownGroup.add(ownMesh, ownScanMesh, ownEdges);

  const ownShieldWireMat = track(new T.LineBasicMaterial({
    color: HOLO_COLOURS.imperialRim,
    transparent: true,
    opacity: 0.18,
    blending: T.NormalBlending,
    depthWrite: false,
  }));
  const ownShieldWire = new T.LineSegments(shieldWireGeo, ownShieldWireMat);
  ownShieldWire.userData.holoRole = 'own-shield';
  ownShieldWire.scale.set(0.35, 0.2, 0.56);
  ownShieldWire.renderOrder = 4;

  const ownShieldRippleMat = track(new T.LineBasicMaterial({
    color: HOLO_COLOURS.player,
    transparent: true,
    opacity: 0,
    blending: T.NormalBlending,
    depthWrite: false,
  }));
  const ownShieldRipple = new T.LineSegments(rippleGeo, ownShieldRippleMat);
  ownShieldRipple.visible = false;
  ownShieldRipple.renderOrder = 4;
  ownGroup.add(ownShieldWire, ownShieldRipple);

  let ownOffset = DEFAULT_OWN_OFFSET;

  // Broadside & Ion Barrage tactical firing-arc highlights (inner radius clears the enlarged flagship beam).
  const arcGeo = track(new T.RingGeometry(0.19, HOLO_TABLE.volumeRadius * 0.94, 24, 1, -0.52, 1.04)).rotateX(-Math.PI / 2);
  const arcMat = track(new T.MeshBasicMaterial({
    color: HOLO_COLOURS.boltEmpire,
    transparent: true,
    opacity: 0.14,
    blending: T.AdditiveBlending,
    depthWrite: false,
    side: T.DoubleSide,
  }));
  const broadsideArc = new T.Mesh(arcGeo, arcMat);
  broadsideArc.visible = false;
  broadsideArc.renderOrder = -1;
  holo.add(broadsideArc);

  // Damaged/offline subsystem warning beacons hugging the Star Destroyer’s real hull zones.
  const dmgGeo = track(new T.OctahedronGeometry(0.015, 0)); // faceted: tactical warning beacon diamond
  const dmgMat = track(new T.MeshBasicMaterial({ color: HOLO_COLOURS.warning, transparent: true, opacity: 0.88, blending: T.NormalBlending, depthWrite: false }));
  const dmgPips = Array.from({ length: MAX_DAMAGE }, () => {
    const m = new T.Mesh(dmgGeo, dmgMat);
    m.visible = false;
    m.renderOrder = 4;
    ownGroup.add(m);
    return m;
  });

  // 4. Pooled enemy capital ship silhouettes (real GLBs when loaded, crisp fallbacks on frame 0).
  const foeBodyMat = track(new T.MeshMatcapMaterial({
    matcap: fresnelTex,
    color: HOLO_COLOURS.hostile,
    transparent: true,
    opacity: 0.74,
    blending: T.NormalBlending,
    depthWrite: true,
    polygonOffset: true,
    polygonOffsetFactor: 1,
    polygonOffsetUnits: 1,
    side: T.FrontSide,
  }));
  const foeScanMat = track(new T.MeshBasicMaterial({
    map: scanTex,
    color: HOLO_COLOURS.hostile,
    transparent: true,
    opacity: 0.08,
    blending: T.NormalBlending,
    depthWrite: false,
    side: T.FrontSide,
  }));
  const foeEdgeMat = track(new T.LineBasicMaterial({
    color: HOLO_COLOURS.hostileRim,
    transparent: true,
    opacity: 0.58,
    blending: T.NormalBlending,
    depthWrite: false,
  }));
  const foeSelEdgeMat = track(new T.LineBasicMaterial({
    color: HOLO_COLOURS.warning,
    transparent: true,
    opacity: 0.86,
    blending: T.NormalBlending,
    depthWrite: false,
  }));

  const foePool = Array.from({ length: MAX_CAPITALS }, () => {
    const g = new T.Group();
    g.visible = false;
    g.userData.holoRole = 'foe-capital';
    const body = new T.Mesh(shapes.cruiser, foeBodyMat);
    body.renderOrder = 1;
    const scanOverlay = new T.Mesh(shapes.cruiser, foeScanMat);
    scanOverlay.renderOrder = 2;
    const edges = new T.LineSegments(edgeGeos.cruiser, foeEdgeMat);
    edges.renderOrder = 3;
    const shieldMat = track(new T.LineBasicMaterial({
      color: HOLO_COLOURS.ion,
      transparent: true,
      opacity: 0.16,
      blending: T.NormalBlending,
      depthWrite: false,
    }));
    const shield = new T.LineSegments(shieldWireGeo, shieldMat);
    shield.userData.holoRole = 'foe-shield';
    shield.scale.set(0.24, 0.12, 0.54);
    shield.renderOrder = 4;
    g.add(body, scanOverlay, edges, shield);
    holo.add(g);
    return { g, body, scanOverlay, edges, shield, shieldMat, modelKey: 'cruiser' };
  });

  // 5. Target lock reticle, subsystem marker, bearing line and tractor beam tether.
  const lockGroup = new T.Group();
  lockGroup.visible = false;
  const lockMat = track(new T.MeshBasicMaterial({
    color: HOLO_COLOURS.warning,
    transparent: true,
    opacity: 0.82,
    blending: T.NormalBlending,
    depthWrite: false,
    side: T.DoubleSide,
  }));
  const lockOuter = new T.Mesh(track(new T.RingGeometry(0.058, 0.068, 28)).rotateX(-Math.PI / 2), lockMat);
  const lockInner = new T.Mesh(track(new T.RingGeometry(0.038, 0.044, 24, 1, 0, Math.PI * 1.4)).rotateX(-Math.PI / 2), lockMat);
  const partPip = new T.Mesh(track(new T.SphereGeometry(0.012, 16, 12)), lockMat);
  partPip.position.y = 0.045;
  lockOuter.renderOrder = 4;
  lockInner.renderOrder = 4;
  partPip.renderOrder = 4;
  lockGroup.add(lockOuter, lockInner, partPip);
  holo.add(lockGroup);

  const bearingPos = new Float32Array(6);
  const bearingGeo = track(new T.BufferGeometry());
  bearingGeo.setAttribute('position', new T.BufferAttribute(bearingPos, 3));
  const bearingMat = track(new T.LineBasicMaterial({ color: HOLO_COLOURS.warning, transparent: true, opacity: 0.6, blending: T.NormalBlending, depthWrite: false }));
  const bearingLine = new T.LineSegments(bearingGeo, bearingMat);
  bearingLine.visible = false;
  holo.add(bearingLine);

  const tractorPos = new Float32Array(6);
  const tractorGeo = track(new T.BufferGeometry());
  tractorGeo.setAttribute('position', new T.BufferAttribute(tractorPos, 3));
  const tractorMat = track(new T.LineBasicMaterial({ color: HOLO_COLOURS.player, transparent: true, opacity: 0.78, blending: T.NormalBlending, depthWrite: false }));
  const tractorLine = new T.LineSegments(tractorGeo, tractorMat);
  tractorLine.visible = false;
  holo.add(tractorLine);

  // Batched vertical elevation drop-stalks from contacts down to the datum plane (1 draw call).
  const MAX_STALKS = MAX_CAPITALS + MAX_FIGHTERS * 2 + 1;
  const stalkPos = new Float32Array(MAX_STALKS * 6);
  const stalkCol = new Float32Array(MAX_STALKS * 6);
  const stalkGeo = track(new T.BufferGeometry());
  stalkGeo.setAttribute('position', new T.BufferAttribute(stalkPos, 3));
  stalkGeo.setAttribute('color', new T.BufferAttribute(stalkCol, 3));
  stalkGeo.setDrawRange(0, 0);
  const stalkMat = track(new T.LineBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.28, blending: T.NormalBlending, depthWrite: false }));
  const stalks = new T.LineSegments(stalkGeo, stalkMat);
  stalks.frustumCulled = false;
  holo.add(stalks);

  // 6. Per-faction, per-class instanced fighter pools (distinct TIEs vs Rebel X-wings vs Y-wings vs Falcon/Shuttle).
  const friendlyMat = track(new T.MeshMatcapMaterial({
    matcap: fresnelTex,
    color: HOLO_COLOURS.friendly,
    transparent: true,
    opacity: 0.68,
    blending: T.NormalBlending,
    depthWrite: true,
    polygonOffset: true,
    polygonOffsetFactor: 1,
    polygonOffsetUnits: 1,
    side: T.FrontSide,
  }));
  const enemyFighterMat = track(new T.MeshMatcapMaterial({
    matcap: fresnelTex,
    color: HOLO_COLOURS.hostile,
    transparent: true,
    opacity: 0.68,
    blending: T.NormalBlending,
    depthWrite: true,
    polygonOffset: true,
    polygonOffsetFactor: 1,
    polygonOffsetUnits: 1,
    side: T.FrontSide,
  }));
  const playerMat = track(new T.MeshMatcapMaterial({
    matcap: fresnelTex,
    color: HOLO_COLOURS.player,
    transparent: true,
    opacity: 0.76,
    blending: T.NormalBlending,
    depthWrite: true,
    polygonOffset: true,
    polygonOffsetFactor: 1,
    polygonOffsetUnits: 1,
    side: T.FrontSide,
  }));
  const playerEdgeMat = track(new T.LineBasicMaterial({
    color: 0xffe49c,
    transparent: true,
    opacity: 0.78,
    blending: T.NormalBlending,
    depthWrite: false,
  }));
  const playerRingMat = track(new T.LineBasicMaterial({
    color: HOLO_COLOURS.player,
    transparent: true,
    opacity: 0.62,
    blending: T.NormalBlending,
    depthWrite: false,
  }));

  const friendlyPools = new Map();
  const enemyPools = new Map();

  function resolveFighterAssets(kind, shape) {
    const glb = loadedModels.get(kind) ?? loadedModels.get(shape);
    if (glb) return { geometry: glb.geometry, edges: glb.edges, key: `glb:${kind}` };
    const fallbackKey = fighterShapes[shape] ? shape : 'tie';
    return { geometry: fighterShapes[fallbackKey], edges: fighterEdgeGeos[fallbackKey], key: `fb:${fallbackKey}` };
  }

  function ensurePool(map, faction, key, geo) {
    let slot = map.get(key);
    if (!slot) {
      const mat = faction === 'friendly' ? friendlyMat : enemyFighterMat;
      const inst = new T.InstancedMesh(geo, mat, MAX_FIGHTERS);
      inst.count = 0;
      inst.frustumCulled = false;
      inst.renderOrder = 1;
      inst.userData.holoRole = faction === 'friendly' ? 'friendly-fighters' : 'enemy-fighters';
      inst.userData.holoKind = key;
      holo.add(inst);
      slot = { inst, count: 0, prevCount: 0 };
      map.set(key, slot);
    } else if (slot.inst.geometry !== geo) {
      slot.inst.geometry = geo;
    }
    return slot;
  }

  // Distinct player craft mesh + razor edge outline + pulsing beacon halo.
  const playerGroup = new T.Group();
  playerGroup.visible = false;
  playerGroup.userData.holoRole = 'player-craft';
  const playerMesh = new T.Mesh(fighterShapes.tieadvanced, playerMat);
  playerMesh.renderOrder = 1;
  const playerEdges = new T.LineSegments(fighterEdgeGeos.tieadvanced, playerEdgeMat);
  playerEdges.renderOrder = 3;
  const playerHalo = new T.LineSegments(rippleGeo, playerRingMat);
  playerHalo.scale.set(0.85, 1, 0.85);
  playerHalo.renderOrder = 4;
  playerGroup.add(playerMesh, playerEdges, playerHalo);
  holo.add(playerGroup);
  let playerModelKey = 'fb:tieadvanced';

  // 7. Single dynamic LineSegments for live laser & ion bolt tracers.
  const boltPos = new Float32Array(MAX_BOLTS * 6);
  const boltCol = new Float32Array(MAX_BOLTS * 6);
  const boltGeo = track(new T.BufferGeometry());
  boltGeo.setAttribute('position', new T.BufferAttribute(boltPos, 3));
  boltGeo.setAttribute('color', new T.BufferAttribute(boltCol, 3));
  boltGeo.setDrawRange(0, 0);
  const boltMat = track(new T.LineBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.78, blending: T.AdditiveBlending, depthWrite: false }));
  const boltLines = new T.LineSegments(boltGeo, boltMat);
  boltLines.frustumCulled = false;
  boltLines.renderOrder = 4;
  holo.add(boltLines);

  // Raise anisotropic filtering on pedestal PBR textures and hologram plates for Cycles parity.
  applyAnisotropy(root, 16);

  function applyLoadedOwnModel(entry) {
    if (!entry || disposed) return;
    ownMesh.geometry = entry.geometry;
    ownScanMesh.geometry = entry.geometry;
    ownEdges.geometry = entry.edges;
    ownOffset = entry.centerOffset ?? DEFAULT_OWN_OFFSET;
    const [sx, sy, sz] = entry.size;
    ownShieldWire.scale.set(sx * 0.56, sy * 0.62, sz * 0.55);
    ownShieldRipple.scale.set(sx * 0.6, 1, sz * 0.58);
  }

  function requestModel(kind) {
    if (!kind || disposed || requestedKinds.has(kind)) return;
    if (!holoModelSpec(kind) && !loadShip) return;
    requestedKinds.add(kind);
    loadHoloShip(kind, { load: loadShip }).then((entry) => {
      if (!entry) return;
      if (disposed) {
        if (loadShip) {
          entry.geometry?.dispose?.();
          entry.edges?.dispose?.();
        }
        return;
      }
      if (loadShip) injectedOwned.push(entry);
      loadedModels.set(kind, entry);
      if (kind === 'destroyer') applyLoadedOwnModel(entry);
    });
  }

  // Immediately kick off loading the flagship Star Destroyer GLB.
  requestModel('destroyer');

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
  const colPlayer = new T.Color(HOLO_COLOURS.player);

  let range = DEFAULT_RANGE;
  let clock = 0;
  let lastShield = 1;
  let shieldFlash = 0;
  let lastSnap = null;
  let throttleAcc = 0;
  const _holoWorld = new T.Vector3();
  const _camFwd = new T.Vector3();
  const _camPos = new T.Vector3();
  const _toHolo = new T.Vector3();

  function update(dt = 0, opts = null) {
    const throttled = Boolean(opts?.throttled);
    const cam = opts?.camera ?? null;
    const motion = !isReduced();
    if (throttled && lastSnap) {
      throttleAcc += Math.max(0, dt);
      if (throttleAcc < 0.055) return lastSnap;
      if (cam?.getWorldPosition && cam?.getWorldDirection && root.getWorldPosition) {
        cam.getWorldPosition(_camPos);
        cam.getWorldDirection(_camFwd);
        root.getWorldPosition(_holoWorld);
        _toHolo.subVectors(_holoWorld, _camPos);
        if (_toHolo.lengthSq() > 4 && _toHolo.dot(_camFwd) < -0.25 * _toHolo.length()) {
          throttleAcc = 0;
          if (motion) clock += Math.min(Math.max(0, dt), 0.1);
          return lastSnap;
        }
      }
      dt = throttleAcc;
      throttleAcc = 0;
    } else {
      throttleAcc = 0;
    }
    if (motion) clock += Math.min(Math.max(0, dt), 0.1);

    const snap = tacticalSnapshot(watch, fight, { range, maxBolts: MAX_BOLTS });
    lastSnap = snap;

    // Detect fresh shield hits for a crisp wireframe flash + expanding ripple ring.
    if (snap.own.shieldShare < lastShield - 0.002) shieldFlash = 1;
    lastShield = snap.own.shieldShare;
    shieldFlash = Math.max(0, shieldFlash - Math.max(0, dt) * 2.4);

    // Subtle scanline crawl & vertical sweep (frozen cleanly under reduced motion).
    const shimmer = motion ? 0.95 + 0.05 * Math.sin(clock * 10.6) : 1;
    if (motion) {
      scanTex.offset.y = (clock * 0.24) % 1;
      coneTex.offset.y = -(clock * 0.16) % 1;
      const sweepPhase = (clock * 0.32) % 1;
      sweepRing.position.y = (sweepPhase - 0.5) * HOLO_TABLE.volumeHeight;
      sweepMat.opacity = 0.12 * Math.sin(sweepPhase * Math.PI);
    } else {
      scanTex.offset.y = 0;
      coneTex.offset.y = 0;
      sweepRing.position.y = 0;
      sweepMat.opacity = 0.06;
    }

    // Star Destroyer centrepiece + open wireframe shield contour + hit ripple + subsystem markers.
    ownGroup.scale.setScalar(snap.own.length);
    ownBodyMat.opacity = 0.68 * shimmer;
    ownScanMat.opacity = 0.08 * shimmer;
    ownEdgeMat.opacity = 0.56 * shimmer;

    ownShieldWire.visible = snap.own.shieldUp || shieldFlash > 0.04;
    const shieldLevel = snap.own.shieldShare;
    ownShieldWireMat.color.setHex(shieldFlash > 0.25 ? HOLO_COLOURS.player : shieldLevel < 0.3 ? HOLO_COLOURS.warning : HOLO_COLOURS.imperialRim);
    ownShieldWireMat.opacity = snap.own.shieldUp ? Math.min(0.62, 0.1 + shieldLevel * 0.12 + shieldFlash * 0.36) : shieldFlash * 0.28;

    ownShieldRipple.visible = shieldFlash > 0.02;
    if (ownShieldRipple.visible) {
      const grow = 1 + (1 - shieldFlash) * 0.26;
      const loadedOwn = loadedModels.get('destroyer');
      const sx = loadedOwn ? loadedOwn.size[0] : 0.606;
      const sz = loadedOwn ? loadedOwn.size[2] : 1;
      ownShieldRipple.scale.set(sx * 0.6 * grow, 1, sz * 0.58 * grow);
      ownShieldRippleMat.opacity = shieldFlash * 0.72;
    }
    emitterLight.intensity = (0.9 + shieldFlash * 0.45) * shimmer;

    for (let i = 0; i < MAX_DAMAGE; i++) {
      const pip = dmgPips[i];
      const dmg = snap.own.damagedSystems[i];
      if (!dmg) {
        pip.visible = false;
        continue;
      }
      pip.visible = true;
      pip.position.set(dmg.norm[0] - ownOffset[0], dmg.norm[1] - ownOffset[1] + 0.032, dmg.norm[2] - ownOffset[2]);
      const pulse = motion ? 0.75 + 0.45 * Math.abs(Math.sin(clock * (dmg.out ? 7 : 3.5) + i)) : 1;
      pip.scale.setScalar(pulse * (dmg.out ? 1.4 : 0.95));
    }

    // Active Broadside or Ion Barrage firing-arc sector highlight.
    const broad = snap.own.activeAttacks.includes('broadside');
    const ion = snap.own.activeAttacks.includes('ionBarrage');
    broadsideArc.visible = broad || ion;
    if (broadsideArc.visible) {
      arcMat.color.setHex(ion && !broad ? HOLO_COLOURS.ion : HOLO_COLOURS.boltEmpire);
      broadsideArc.rotation.y = snap.own.broadsideSide === 'port' ? Math.PI : 0;
      arcMat.opacity = 0.12 + (motion ? 0.05 * Math.sin(clock * 8) : 0);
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
      stalkCol[o + 3] = col.r * 0.28;
      stalkCol[o + 4] = col.g * 0.28;
      stalkCol[o + 5] = col.b * 0.28;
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
      requestModel(cap.kind);
      slot.g.visible = true;
      const glb = loadedModels.get(cap.kind);
      const nextKey = glb ? `glb:${cap.kind}` : `fb:${cap.shape}`;
      if (slot.modelKey !== nextKey) {
        slot.modelKey = nextKey;
        const bodyGeo = glb ? glb.geometry : (shapes[cap.shape] ?? shapes.cruiser);
        const edgeGeo = glb ? glb.edges : (edgeGeos[cap.shape] ?? edgeGeos.cruiser);
        slot.body.geometry = bodyGeo;
        slot.scanOverlay.geometry = bodyGeo;
        slot.edges.geometry = edgeGeo;
        const [sx, sy, sz] = glb ? glb.size : [0.42, 0.2, 1];
        slot.shield.scale.set(sx * 0.58, sy * 0.66, sz * 0.56);
      }
      slot.g.position.set(cap.pos[0], cap.pos[1], cap.pos[2]);
      slot.g.rotation.y = cap.yaw;
      slot.g.scale.setScalar(cap.length);
      slot.edges.material = cap.selected ? foeSelEdgeMat : foeEdgeMat;
      slot.shield.visible = cap.shieldShare > 0.01;
      slot.shieldMat.opacity = 0.08 + cap.shieldShare * 0.16;
      pushStalk(cap.pos, colFoe);
      if (cap.selected) selectedCap = cap;
      if (cap.held) heldCap = cap;
    }

    // Selected target reticle & bearing vector line.
    if (selectedCap) {
      lockGroup.visible = true;
      lockGroup.position.set(selectedCap.pos[0], selectedCap.pos[1], selectedCap.pos[2]);
      const ringScale = Math.max(0.85, selectedCap.length / 0.11);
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

    // Tractor hold tether originating from the Star Destroyer’s real ventral emitter position.
    if (heldCap) {
      tractorLine.visible = true;
      tractorPos[0] = 0;
      tractorPos[1] = (TRACTOR_NORM_Y - ownOffset[1]) * snap.own.length;
      tractorPos[2] = (TRACTOR_NORM_Z - ownOffset[2]) * snap.own.length;
      tractorPos[3] = heldCap.pos[0];
      tractorPos[4] = heldCap.pos[1];
      tractorPos[5] = heldCap.pos[2];
      tractorGeo.attributes.position.needsUpdate = true;
    } else {
      tractorLine.visible = false;
    }

    // Reset all active fighter pool counters without allocating arrays.
    for (const slot of friendlyPools.values()) slot.count = 0;
    for (const slot of enemyPools.values()) slot.count = 0;

    // Friendly launched squadrons (distinct TIE fighters, interceptors, bombers, shuttles, etc.) + player craft.
    let playerFound = null;
    for (const c of snap.friendlyCraft) {
      requestModel(c.kind);
      if (c.player) {
        playerFound = c;
        continue;
      }
      const shape = c.shape ?? 'tie';
      const assets = resolveFighterAssets(c.kind, shape);
      const pool = ensurePool(friendlyPools, 'friendly', shape, assets.geometry);
      if (pool.count >= MAX_FIGHTERS) continue;
      tmpPos.set(c.pos[0], c.pos[1], c.pos[2]);
      tmpQuat.setFromAxisAngle(upAxis, c.yaw);
      tmpScale.setScalar(fighterBaseScale(c.kind, false));
      tmpMat.compose(tmpPos, tmpQuat, tmpScale);
      pool.inst.setMatrixAt(pool.count++, tmpMat);
      pushStalk(c.pos, colFriend);
    }
    for (const slot of friendlyPools.values()) {
      slot.inst.count = slot.count;
      if (slot.count > 0 || slot.prevCount > 0) {
        slot.inst.instanceMatrix.needsUpdate = true;
        slot.prevCount = slot.count;
      }
    }

    if (playerFound) {
      const assets = resolveFighterAssets(playerFound.kind, playerFound.shape ?? 'tieadvanced');
      if (playerModelKey !== assets.key) {
        playerModelKey = assets.key;
        playerMesh.geometry = assets.geometry;
        playerEdges.geometry = assets.edges;
      }
      playerGroup.visible = true;
      playerGroup.position.set(playerFound.pos[0], playerFound.pos[1], playerFound.pos[2]);
      playerGroup.rotation.y = playerFound.yaw;
      playerGroup.scale.setScalar(0.044);
      const haloPulse = motion ? 0.85 + 0.16 * Math.sin(clock * 6) : 0.92;
      playerHalo.scale.set(haloPulse, 1, haloPulse);
      pushStalk(playerFound.pos, colPlayer);
    } else {
      playerGroup.visible = false;
    }

    // Enemy fighters (distinct Rebel X-wings, Y-wings, A-wings, B-wings, U-wings, Falcon, etc.).
    for (const ef of snap.enemyFighters) {
      requestModel(ef.kind);
      const shape = ef.shape ?? 'xwing';
      const assets = resolveFighterAssets(ef.kind, shape);
      const pool = ensurePool(enemyPools, 'enemy', shape, assets.geometry);
      if (pool.count >= MAX_FIGHTERS) continue;
      tmpPos.set(ef.pos[0], ef.pos[1], ef.pos[2]);
      tmpQuat.setFromAxisAngle(upAxis, ef.yaw);
      tmpScale.setScalar(fighterBaseScale(ef.kind, ef.marked));
      tmpMat.compose(tmpPos, tmpQuat, tmpScale);
      pool.inst.setMatrixAt(pool.count++, tmpMat);
      pushStalk(ef.pos, colFoe);
    }
    for (const slot of enemyPools.values()) {
      slot.inst.count = slot.count;
      if (slot.count > 0 || slot.prevCount > 0) {
        slot.inst.instanceMatrix.needsUpdate = true;
        slot.prevCount = slot.count;
      }
    }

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
    get loadedKinds() { return Array.from(loadedModels.keys()); },
    setRange(r) { if (r > 0) range = r; },
    snapshot: () => lastSnap,
    update,
    dispose() {
      disposed = true;
      root.parent?.remove(root);
      for (const slot of friendlyPools.values()) slot.inst.dispose();
      for (const slot of enemyPools.values()) slot.inst.dispose();
      friendlyPools.clear();
      enemyPools.clear();
      for (const entry of injectedOwned) {
        entry.geometry?.dispose?.();
        entry.edges?.dispose?.();
      }
      injectedOwned.length = 0;
      for (const m of pedestal.meshes) m.dispose?.();
      pedestal.kit.dispose();
      for (const d of disposables) d.dispose?.();
    },
  };
}
