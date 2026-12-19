import * as THREE from 'three';
import { describe, expect, it, vi } from 'vitest';
import { BROKEN_SHIPS, BROKEN_TRIM, brokenUrl, createWreckage, trimUrls } from './wreckage';
import { LIVE, WRECKAGE } from './wreckagePlan';

const model = () => {
  const g = new THREE.Group();
  g.add(new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.5, 0.3), new THREE.MeshStandardMaterial({ color: 0x222222 })));
  return g;
};
const flush = () => new Promise((r) => setTimeout(r, 0));
// a port wing as breakup.js's pieceOf gives it
const wing = (id = 'wing-port') => ({ id, kind: 'wing', pos: [10, 0, 0], vel: [2, 0, 0], spin: [0, 1, 0], mass: 4, collider: { shape: 'cuboid', size: [4, 0.4, 3] } });

const coloredBox = () => {
  const geo = new THREE.BoxGeometry(1, 1, 1);
  const count = geo.attributes.position.count;
  geo.setAttribute('color', new THREE.BufferAttribute(new Float32Array(count * 4).fill(0.8), 4));
  return geo;
};

// A synthetic broken TIE scene matching fracture_pack.mjs’s exact node & material extras layout.
function brokenTieScene({ includeHalves = true, includePylon = true } = {}) {
  const scene = new THREE.Group();
  const root = new THREE.Group();
  root.name = 'tie_broken';
  root.userData.fracture = {
    kind: 'tie',
    cut: includePylon ? 'hq' : 'lo',
    unit: { mid: [0, 0, 0], length: 6.18 },
    metres: 7.24,
    kg: 4000,
  };
  scene.add(root);

  const wingSlot = new THREE.MeshStandardMaterial({ color: 0x808084, roughness: 0.6, metalness: 0.3 });
  wingSlot.name = 'M_TieFighter_Wings';
  wingSlot.userData.shipMaterial = 'M_TieFighter_Wings';

  const bodySlot = new THREE.MeshStandardMaterial({ color: 0x808084, roughness: 0.6, metalness: 0.3 });
  bodySlot.name = 'M_TieFighter_Body';
  bodySlot.userData.shipMaterial = 'M_TieFighter_Body';

  const trimSlot = new THREE.MeshStandardMaterial({ color: 0x59595c, roughness: 0.6, metalness: 0.6 });
  trimSlot.name = 'interior';
  trimSlot.userData.trim = BROKEN_TRIM;

  const addPiece = (id, outerSlot, unitColliderSize) => {
    const piece = new THREE.Group();
    piece.name = `piece_${id}`;
    piece.position.set(2.5, 0, 0); // file-frame collider centre (stripped when cloned)
    piece.userData = { part: id, collider: { at: [0.452, 0, 0], size: unitColliderSize } };
    const outer = new THREE.Mesh(coloredBox(), outerSlot);
    outer.name = `part_${id}`;
    const torn = new THREE.Mesh(coloredBox(), trimSlot);
    torn.name = `part_${id}_torn`;
    const phys = new THREE.Group();
    phys.name = `part_${id}_physical_dynamic`;
    phys.userData.mass = 809.6;
    const cuboid = new THREE.Group();
    cuboid.name = 'cuboid';
    phys.add(cuboid);
    piece.add(outer, torn, phys);
    root.add(piece);
  };

  addPiece('wing-port', wingSlot, [0.076, 1.146, 1]);
  if (includePylon) addPiece('pylon-port', bodySlot, [0.321, 0.224, 0.145]);
  if (includeHalves) {
    addPiece('body-fore', bodySlot, [0.322, 0.352, 0.1745]);
    addPiece('body-aft', bodySlot, [0.322, 0.352, 0.1745]);
  }
  return scene;
}

// A live TIE ship group with real PBR hull & wing materials.
function liveTieShip({ withCastWas = false } = {}) {
  const ship = new THREE.Group();
  const wingMap = new THREE.Texture();
  const wingNormal = new THREE.Texture();
  const wingMat = new THREE.MeshStandardMaterial({
    name: 'M_TieFighter_Wings',
    color: 0x3b424c,
    roughness: 0.45,
    metalness: 0.2,
    map: wingMap,
    normalMap: wingNormal,
  });
  const bodyMat = new THREE.MeshStandardMaterial({
    name: 'M_TieFighter_Body',
    color: 0x6c7582,
    roughness: 0.5,
    metalness: 0.35,
  });
  const wingMesh = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), wingMat);
  if (withCastWas) {
    wingMesh.userData.castWas = wingMat;
    wingMesh.material = new THREE.MeshStandardMaterial({ name: 'scorch_temp', color: 0x111111 });
  }
  const bodyMesh = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), bodyMat);
  ship.add(wingMesh, bodyMesh);
  return { ship, wingMat, bodyMat, wingMap, wingNormal };
}

function fakeTrimMaps() {
  const color = new THREE.Texture();
  const normal = new THREE.Texture();
  const orm = new THREE.Texture();
  vi.spyOn(color, 'dispose');
  vi.spyOn(normal, 'dispose');
  vi.spyOn(orm, 'dispose');
  return { color, normal, orm };
}

describe('broken ship URLs and trim sheet paths', () => {
  it('picks the tier cut for known broken ships and returns null for unknown kinds', () => {
    expect(BROKEN_SHIPS.tie).toBe('/models/broken/tie.glb');
    expect(brokenUrl('tie', 'ultra')).toMatch(/\/models\/broken\/tie\.ultra\.glb$/);
    expect(brokenUrl('tie', 'high')).toMatch(/\/models\/broken\/tie\.hq\.glb$/);
    expect(brokenUrl('tie', 'mid')).toMatch(/\/models\/broken\/tie\.glb$/);
    expect(brokenUrl('tie', 'low')).toMatch(/\/models\/broken\/tie\.lo\.glb$/);
    expect(brokenUrl('xwing', 'high')).toBeNull();
  });

  it('picks 2K interior trim maps above Low and 1K .lo maps on Low', () => {
    const hi = trimUrls(BROKEN_TRIM, 'high');
    expect(hi.color).toMatch(/\/models\/broken\/trim\/interior\.color\.webp$/);
    expect(hi.normal).toMatch(/\/models\/broken\/trim\/interior\.normal\.webp$/);
    expect(hi.orm).toMatch(/\/models\/broken\/trim\/interior\.orm\.webp$/);
    const lo = trimUrls(BROKEN_TRIM, 'low');
    expect(lo.color).toMatch(/\/models\/broken\/trim\/interior\.color\.lo\.webp$/);
    expect(lo.normal).toMatch(/\/models\/broken\/trim\/interior\.normal\.lo\.webp$/);
    expect(lo.orm).toMatch(/\/models\/broken\/trim\/interior\.orm\.lo\.webp$/);
  });
});

describe('createWreckage', () => {
  it('draws a piece as its model, flies it, and lets it go when it has faded', async () => {
    const parent = new THREE.Group();
    const load = vi.fn(async () => model());
    const w = createWreckage(parent, { level: 'high', load });
    await flush();
    expect(load).toHaveBeenCalledTimes(6);
    w.add(wing());
    expect(w.count).toBe(1);
    const g = parent.children[0];
    expect(g.children).toHaveLength(1);
    w.update(0.5);
    expect(g.position.x).toBeCloseTo(11, 9);
    // its torn edges glow at first, and light the scene round them
    expect(w.glows()).toHaveLength(1);
    w.update(WRECKAGE.glow);
    expect(w.glows()).toHaveLength(0);
    w.update(WRECKAGE.linger + WRECKAGE.fade);
    expect(w.count).toBe(0);
    expect(parent.children).toHaveLength(0);
    w.dispose();
  });

  it('smokes through the caller’s smoke while it burns, and keeps to the level’s cap', async () => {
    const parent = new THREE.Group();
    const smoke = { feed: vi.fn(), forget: vi.fn() };
    const w = createWreckage(parent, { level: 'low', smoke, load: async () => model() });
    await flush();
    for (let i = 0; i < LIVE.low + 3; i++) w.add(wing(`w${i}`));
    expect(w.count).toBe(LIVE.low);
    w.update(0.1);
    expect(smoke.feed).toHaveBeenCalled();
    expect(smoke.feed.mock.calls[0][3].engines).toBeLessThan(0.25); // (burning, as ./hurtLook.js's hurtOf: a bare number would read as whole)
    expect(smoke.feed.mock.calls[0][3].hull).toBe(true);
    expect(smoke.forget).toHaveBeenCalledWith('wreck:w0');
    w.dispose();
  });

  it('dresses a piece added before its model came, and takes its place from a body', async () => {
    const parent = new THREE.Group();
    let give;
    const w = createWreckage(parent, { load: (name) => (name === 'break-panel-shard' ? new Promise((r) => (give = r)) : Promise.resolve(model())) });
    w.add(wing());
    expect(parent.children[0].children).toHaveLength(0);
    give(model());
    await flush();
    expect(parent.children[0].children).toHaveLength(1);
    w.place('wing-port', [1, 2, 3], [0, 0, 0, 1]);
    w.update(1);
    expect(parent.children[0].position.toArray()).toEqual([1, 2, 3]);
    w.dispose();
  });

  it('leaves a torn root on the ship, and takes it off', async () => {
    const parent = new THREE.Group();
    const ship = new THREE.Group();
    const w = createWreckage(parent, { load: async () => model() });
    await flush();
    const part = { id: 'wing-port', kind: 'wing', box: [0.1, -0.02, -0.2, 0.5, 0.02, 0.1], break: { root: [0.1, 0, -0.05], seam: [1, 0, 0] } };
    const s = w.stub(ship, part, 10);
    expect(s.position.toArray()).toEqual([1, 0, -0.5]);
    expect(ship.children).toHaveLength(1);
    expect(w.stub(ship, { id: 'cockpit' }, 10)).toBeNull();
    w.unstub(ship);
    expect(ship.children).toHaveLength(0);
    w.dispose();
  });

  it('loads and caches a broken TIE GLB, binds shipMaterial and interior trim slots, and maps split halves', async () => {
    const parent = new THREE.Group();
    const trim = fakeTrimMaps();
    const loadBroken = vi.fn(async () => brokenTieScene());
    const loadTrim = vi.fn(async () => trim);
    const { ship, wingMat, wingMap, wingNormal } = liveTieShip({ withCastWas: true });

    const w = createWreckage(parent, { level: 'high', load: async () => model(), loadBroken, loadTrim });
    expect(w.warm('xwing')).toBeNull();
    await w.warm('tie');
    await w.warm('tie'); // cached: never re-fetched
    expect(loadBroken).toHaveBeenCalledTimes(1);
    expect(loadBroken).toHaveBeenCalledWith('tie', 'high');
    expect(loadTrim).toHaveBeenCalledTimes(1);
    expect(loadTrim).toHaveBeenCalledWith(BROKEN_TRIM, 'high');

    // Break off a wing with live ship source (carrying castWas) and explicit ship size
    w.add(wing('wing-port'), { ship: 'tie', source: ship, size: 7.24 });
    const wingGroup = parent.children[0];
    const inner = wingGroup.children[0];
    expect(inner.name).toBe('broken:tie:wing-port');
    expect(inner.scale.x).toBeCloseTo(7.24 / 6.18, 6);
    // Physical collider node is stripped; only outer and torn meshes remain
    expect(inner.children.map((c) => c.name)).toEqual(['part_wing-port', 'part_wing-port_torn']);

    const outerMesh = inner.children[0];
    const tornMesh = inner.children[1];
    // shipMaterial slot cloned from the live TIE’s persistent PBR material (not mutated)
    expect(outerMesh.material).not.toBe(wingMat);
    expect(outerMesh.material.map).toBe(wingMap);
    expect(outerMesh.material.normalMap).toBe(wingNormal);
    expect(outerMesh.material.color.getHex()).toBe(0x3b424c);
    expect(outerMesh.material.vertexColors).toBe(true);
    expect(outerMesh.material.side).toBe(THREE.DoubleSide);
    expect(outerMesh.material.userData.bound).toBe(true);
    expect(wingMat.vertexColors).toBe(false);

    // interior slot bound onto shared trim PBR maps
    expect(tornMesh.material.map).toBe(trim.color);
    expect(tornMesh.material.normalMap).toBe(trim.normal);
    expect(tornMesh.material.aoMap).toBe(trim.orm);
    expect(tornMesh.material.roughnessMap).toBe(trim.orm);
    expect(tornMesh.material.metalnessMap).toBe(trim.orm);
    expect(tornMesh.material.roughness).toBe(1);
    expect(tornMesh.material.metalness).toBe(1);
    expect(tornMesh.material.vertexColors).toBe(true);
    expect(tornMesh.material.side).toBe(THREE.DoubleSide);

    // Split hull half ('fore' → piece_body-fore) works too, and infers scale from collider when size is omitted
    const fore = { id: 'fore', kind: 'fore', pos: [0, 0, 1], vel: [0, 0, 3], spin: [0, 0, 0], mass: 954, collider: { shape: 'cuboid', size: [0.322 * 10, 0.352 * 10, 0.1745 * 10] } };
    w.add(fore, { ship: 'tie', source: ship });
    const foreInner = parent.children[1].children[0];
    expect(foreInner.name).toBe('broken:tie:fore');
    expect(foreInner.scale.x).toBeCloseTo(10 / 6.18, 5);
    expect(loadBroken).toHaveBeenCalledTimes(1);

    w.dispose();
  });

  it('falls back immediately to generic break-* pieces on a frame-0 kill and swaps in the broken TIE once loaded', async () => {
    const parent = new THREE.Group();
    const trim = fakeTrimMaps();
    let giveBroken;
    let giveTrim;
    const loadBroken = vi.fn(() => new Promise((r) => (giveBroken = r)));
    const loadTrim = vi.fn(() => new Promise((r) => (giveTrim = r)));
    const { ship } = liveTieShip();

    const w = createWreckage(parent, { level: 'mid', load: async () => model(), loadBroken, loadTrim });
    await flush(); // generic break-* models are ready; broken TIE is not yet loaded

    w.add(wing('wing-port'), { ship: 'tie', source: ship, size: 7.24 });
    const holder = parent.children[0];
    // Frame 0: procedural break-* fallback is drawn immediately (never empty)
    expect(holder.children).toHaveLength(1);
    expect(holder.children[0].name).not.toBe('broken:tie:wing-port');
    const fallbackMat = holder.children[0].children[0].material;
    const disposeFallback = vi.spyOn(fallbackMat, 'dispose');

    // Broken TIE GLB finishes loading while the piece is still flying
    w.update(0.2);
    giveBroken(brokenTieScene());
    await flush();
    expect(disposeFallback).toHaveBeenCalledTimes(1);
    expect(holder.children).toHaveLength(1);
    expect(holder.children[0].name).toBe('broken:tie:wing-port');
    const tornMesh = holder.children[0].children.find((c) => c.name === 'part_wing-port_torn');
    expect(tornMesh.material.map).toBeNull();

    // Shared trim sheet resolves right after and binds onto the live piece’s interior material
    giveTrim(trim);
    await flush();
    expect(tornMesh.material.map).toBe(trim.color);
    expect(tornMesh.material.normalMap).toBe(trim.normal);
    expect(tornMesh.material.aoMap).toBe(trim.orm);

    w.dispose();
  });

  it('keeps the procedural fallback on Low when a fused piece has no separate node in the broken GLB', async () => {
    const parent = new THREE.Group();
    const trim = fakeTrimMaps();
    const { ship } = liveTieShip();
    const w = createWreckage(parent, {
      level: 'low',
      load: async () => model(),
      loadBroken: async () => brokenTieScene({ includeHalves: false, includePylon: false }),
      loadTrim: async () => trim,
    });
    await w.warm('tie');
    await flush();

    // Low cut has wing-port but no separate pylon-port
    const pylon = { id: 'pylon-port', kind: 'panel', pos: [2, 0, 0], vel: [1, 0, 0], spin: [0, 0, 0], mass: 116, collider: { shape: 'cuboid', size: [2, 1.4, 0.9] } };
    w.add(pylon, { ship: 'tie', source: ship, size: 7.24 });
    expect(parent.children[0].children).toHaveLength(1);
    expect(parent.children[0].children[0].name).not.toBe('broken:tie:pylon-port');

    w.dispose();
  });

  it('disposes per-piece cloned materials on fade without harming live ship or shared trim maps, and disposes shared trim maps on dispose()', async () => {
    const parent = new THREE.Group();
    const trim = fakeTrimMaps();
    const { ship, wingMap, wingNormal } = liveTieShip();
    vi.spyOn(wingMap, 'dispose');
    vi.spyOn(wingNormal, 'dispose');

    const w = createWreckage(parent, {
      level: 'high',
      load: async () => model(),
      loadBroken: async () => brokenTieScene(),
      loadTrim: async () => trim,
    });
    await w.warm('tie');

    w.add(wing('wing-port'), { ship: 'tie', source: ship, size: 7.24 });
    const inner = parent.children[0].children[0];
    const outerDispose = vi.spyOn(inner.children[0].material, 'dispose');
    const tornDispose = vi.spyOn(inner.children[1].material, 'dispose');

    // Piece fades out naturally
    w.update(WRECKAGE.linger + WRECKAGE.fade + 0.1);
    expect(w.count).toBe(0);
    expect(outerDispose).toHaveBeenCalledTimes(1);
    expect(tornDispose).toHaveBeenCalledTimes(1);
    // Shared trim and live ship textures remain intact while the wreckage manager lives
    expect(trim.color.dispose).not.toHaveBeenCalled();
    expect(trim.normal.dispose).not.toHaveBeenCalled();
    expect(trim.orm.dispose).not.toHaveBeenCalled();
    expect(wingMap.dispose).not.toHaveBeenCalled();
    expect(wingNormal.dispose).not.toHaveBeenCalled();

    // Disposing the wreckage manager releases its owned trim textures, never the ship’s
    w.dispose();
    expect(trim.color.dispose).toHaveBeenCalledTimes(1);
    expect(trim.normal.dispose).toHaveBeenCalledTimes(1);
    expect(trim.orm.dispose).toHaveBeenCalledTimes(1);
    expect(wingMap.dispose).not.toHaveBeenCalled();
    expect(wingNormal.dispose).not.toHaveBeenCalled();
  });

  it('disposes trim textures that resolve after dispose() has already been called', async () => {
    const parent = new THREE.Group();
    let giveTrim;
    const trim = fakeTrimMaps();
    const w = createWreckage(parent, {
      level: 'high',
      load: async () => model(),
      loadBroken: async () => brokenTieScene(),
      loadTrim: () => new Promise((r) => (giveTrim = r)),
    });
    w.warm('tie');
    w.dispose();
    giveTrim(trim);
    await flush();
    expect(trim.color.dispose).toHaveBeenCalledTimes(1);
    expect(trim.normal.dispose).toHaveBeenCalledTimes(1);
    expect(trim.orm.dispose).toHaveBeenCalledTimes(1);
  });
});
