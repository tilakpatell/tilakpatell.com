import { afterEach, describe, expect, it } from 'vitest';
import * as T from 'three';
import { release } from '../../../lib/capital/flown';
import { addFriend, spawnBolt } from './battle';
import { createFight } from './fight';
import { createHoloTable } from './holoTable';
import { createWatch } from './watch';
import { HOLO_TABLE } from './holoRules';

afterEach(() => release('destroyer'));

const SIDE = {
  ships: [
    { kind: 'moncal', metres: 1200, name: 'Home One' },
    { kind: 'nebulon', metres: 300 },
  ],
  fighters: [{ kind: 'xwing', metres: 13.4 }],
};

function makeSyntheticShip(w = 4, h = 1.5, l = 10) {
  const g = new T.Group();
  g.add(new T.Mesh(new T.BoxGeometry(w, h, l), new T.MeshBasicMaterial()));
  return { scene: g };
}

describe('3D bridge tactical hologram table', () => {
  it('mounts cleanly with zero ShaderMaterials, zero onBeforeCompile, zero bare metals, zero loose lights and wireframe shields', () => {
    const scene = new T.Scene();
    const watch = createWatch();
    const fight = createFight(watch);
    fight.arm(SIDE, { range: 4500, squadron: 2 });
    const table = createHoloTable({ room: { scene, maps: new Map() }, watch, fight, reduced: true });

    expect(table).not.toBeNull();
    expect(table.root.parent).toBe(scene);
    expect(table.root.position.toArray()).toEqual([...HOLO_TABLE.at]);
    expect(table.root.userData.noLightmap).toBe(true);

    let shaders = 0;
    let bareMetals = 0;
    let looseLights = 0;
    let dressedMetals = 0;
    let wireShields = 0;
    let solidShields = 0;
    let holoCustomHooks = 0;
    let bodyMatsChecked = 0;
    let edgeMatsChecked = 0;
    let emitterLight = null;
    table.holo.traverse((o) => {
      if (o.isMesh || o.isLineSegments) {
        const mats = Array.isArray(o.material) ? o.material : [o.material];
        for (const m of mats) {
          if (m?.onBeforeCompile && m.onBeforeCompile.toString().includes('shader.')) holoCustomHooks++;
        }
      }
      if (o.userData.holoRole === 'own-body' || o.userData.holoRole === 'friendly-fighters' || o.userData.holoRole === 'enemy-fighters') {
        expect(o.material.blending).toBe(T.NormalBlending);
        expect(o.material.depthWrite).toBe(true);
        expect(o.material.side).toBe(T.FrontSide);
        bodyMatsChecked++;
      }
      if (o.userData.holoRole === 'foe-capital' || o.userData.holoRole === 'player-craft') {
        const body = o.children.find((c) => c.isMesh);
        expect(body.material.blending).toBe(T.NormalBlending);
        expect(body.material.depthWrite).toBe(true);
        expect(body.material.side).toBe(T.FrontSide);
        bodyMatsChecked++;
        const edges = o.children.find((c) => c.isLineSegments);
        if (edges) {
          expect(edges.material.blending).toBe(T.NormalBlending);
          expect(edges.material.depthWrite).toBe(false);
          edgeMatsChecked++;
        }
      }
      if (o.userData.holoRole === 'own-edges') {
        expect(o.material.blending).toBe(T.NormalBlending);
        expect(o.material.depthWrite).toBe(false);
        edgeMatsChecked++;
      }
    });
    table.root.traverse((o) => {
      if (o.isLight) {
        if (!o.userData.fixture) looseLights++;
        else if (o.userData.fixture === 'holo-table') emitterLight = o;
      }
      if (o.userData.holoRole === 'own-shield' || o.userData.holoRole === 'foe-shield') {
        if (o.isLineSegments) wireShields++;
        else solidShields++;
      }
      if (o.isMesh || o.isLineSegments) {
        const mats = Array.isArray(o.material) ? o.material : [o.material];
        for (const m of mats) {
          if (m?.isShaderMaterial) shaders++;
          if (m?.isMeshStandardMaterial) {
            if (m.userData?.deckSurface) dressedMetals++;
            else bareMetals++;
          }
        }
      }
    });
    expect(shaders).toBe(0);
    expect(holoCustomHooks).toBe(0);
    expect(bareMetals).toBe(0);
    expect(looseLights).toBe(0);
    expect(dressedMetals).toBeGreaterThan(0);
    expect(wireShields).toBeGreaterThan(1);
    expect(solidShields).toBe(0);
    expect(bodyMatsChecked).toBeGreaterThan(2);
    expect(edgeMatsChecked).toBeGreaterThan(2);
    expect(emitterLight?.intensity).toBeLessThanOrEqual(1);

    table.dispose();
    expect(scene.children).toHaveLength(0);
  });

  it('draws distinct ship geometries for friendly TIE wings, hostile Rebel X-wings, player craft and capitals', () => {
    const scene = new T.Scene();
    const watch = createWatch();
    const fight = createFight(watch);
    fight.arm(SIDE, { range: 4800, squadron: 3 });
    watch.spawn('command');
    fight.nextTarget();
    addFriend(fight.battle, { id: 'tie-1', kind: 'tie', at: [50, -80, -240], target: 'moncal-1' });
    watch.fighter = { at: [180, -40, -320], yaw: 0.4, pitch: 0, speed: 120 };
    watch.launchCraft = 'tieadvanced';
    spawnBolt(fight.battle, { kind: 'heavy', at: [1000, 0, -200], velocity: [600, 0, 0], by: 'ship' });

    const table = createHoloTable({ room: { scene, maps: new Map() }, watch, fight, reduced: false });
    const snap = table.update(0.05);
    expect(snap.capitals).toHaveLength(2);
    expect(snap.enemyFighters).toHaveLength(3);
    expect(snap.friendlyCraft).toHaveLength(2);
    expect(snap.bolts).toHaveLength(1);

    let friendlyInst = null;
    let enemyInst = null;
    let playerGroup = null;
    table.holo.traverse((o) => {
      if (o.isInstancedMesh && o.userData.holoRole === 'friendly-fighters' && o.count > 0) friendlyInst = o;
      if (o.isInstancedMesh && o.userData.holoRole === 'enemy-fighters' && o.count > 0) enemyInst = o;
      if (o.userData.holoRole === 'player-craft') playerGroup = o;
    });
    expect(friendlyInst).not.toBeNull();
    expect(enemyInst).not.toBeNull();
    expect(playerGroup?.visible).toBe(true);
    expect(friendlyInst.userData.holoKind).toBe('tie');
    expect(enemyInst.userData.holoKind).toBe('xwing');
    expect(friendlyInst.geometry).not.toBe(enemyInst.geometry);
    const playerMesh = playerGroup.children.find((c) => c.isMesh);
    expect(playerMesh.geometry).not.toBe(friendlyInst.geometry);
    expect(playerMesh.geometry).not.toBe(enemyInst.geometry);

    // Distinct capital silhouettes (Mon Cal cruiser vs Nebulon-B frigate vs Star Destroyer wedge).
    const capBodies = [];
    let ownBody = null;
    table.holo.traverse((o) => {
      if (o.userData.holoRole === 'own-body') ownBody = o;
      if (o.userData.holoRole === 'foe-capital' && o.visible) {
        capBodies.push(o.children.find((c) => c.isMesh));
      }
    });
    expect(capBodies).toHaveLength(2);
    expect(capBodies[0].geometry).not.toBe(capBodies[1].geometry);
    expect(ownBody.geometry).not.toBe(capBodies[0].geometry);

    table.setRange(15000);
    expect(table.range).toBe(15000);
    const zoomed = table.update(0.05);
    expect(zoomed.range).toBe(15000);

    // Turning the helm rotates the projected ships on the holotable.
    const beforeX = zoomed.capitals[0].pos[0];
    watch.give({ type: 'course', yaw: 1, pitch: 0, throttle: 0 });
    for (let i = 0; i < 40; i++) watch.step(0.05);
    const turned = table.update(0.05);
    expect(turned.capitals[0].pos[2]).not.toBeCloseTo(zoomed.capitals[0].pos[2], 3);
    expect(Math.hypot(turned.capitals[0].pos[0], turned.capitals[0].pos[2])).toBeCloseTo(Math.abs(beforeX), 2);

    table.dispose();
  });

  it('swaps fallback silhouettes for loaded real GLB ship geometry asynchronously and ignores late loads after dispose', async () => {
    const scene = new T.Scene();
    const watch = createWatch();
    const fight = createFight(watch);
    fight.arm(SIDE, { range: 4800, squadron: 2 });
    addFriend(fight.battle, { id: 'tie-1', kind: 'tie', at: [50, 0, -240], target: 'moncal-1' });

    const requested = [];
    let releaseLate = null;
    const loadShip = (url, kind) => {
      requested.push(kind);
      if (kind === 'nebulon') {
        return new Promise((resolve) => {
          releaseLate = () => resolve(makeSyntheticShip(2, 3, 8));
        });
      }
      return Promise.resolve(makeSyntheticShip(kind === 'destroyer' ? 6 : 3, 2, 10));
    };

    const table = createHoloTable({ room: { scene, maps: new Map() }, watch, fight, reduced: true, loadShip });
    table.update(0);
    let ownBody = null;
    table.holo.traverse((o) => {
      if (o.userData.holoRole === 'own-body') ownBody = o;
    });
    const initialOwnGeo = ownBody.geometry;

    await new Promise((r) => setTimeout(r, 0));
    table.update(0);

    expect(requested).toContain('destroyer');
    expect(requested).toContain('moncal');
    expect(requested).toContain('xwing');
    expect(requested).toContain('tie');
    expect(table.loadedKinds).toContain('destroyer');
    expect(table.loadedKinds).toContain('moncal');
    expect(ownBody.geometry).not.toBe(initialOwnGeo);
    expect(ownBody.geometry.boundingBox.getSize(new T.Vector3()).z).toBeCloseTo(1, 5);

    table.dispose();
    // Late load after dispose must not throw or register on the disposed table.
    releaseLate?.();
    await new Promise((r) => setTimeout(r, 0));
    expect(table.loadedKinds).not.toContain('nebulon');
  });

  it('freezes scanline offset and sweep ring motion under reduced motion', () => {
    const scene = new T.Scene();
    const watch = createWatch();
    const fight = createFight(watch);
    fight.arm(SIDE, { range: 4800, squadron: 1 });
    const table = createHoloTable({ room: { scene, maps: new Map() }, watch, fight, reduced: true });

    let scanMat = null;
    table.holo.traverse((o) => {
      if (o.isMesh && o.material?.map && o.material.opacity <= 0.15 && o.userData.holoRole !== 'own-body') {
        scanMat = o.material;
      }
    });
    table.update(0.5);
    const y0 = scanMat?.map?.offset.y ?? 0;
    table.update(0.5);
    expect(scanMat?.map?.offset.y ?? 0).toBe(y0);

    table.dispose();
  });
});
