import { describe, expect, it, vi } from 'vitest';
import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import * as THREE from 'three';
import { meshyRig } from '../../lib/three/meshyRig.fixture';
import { bodyOf } from '../../lib/cast/bodies';
import { closure, glslSites } from '../../runtime/shadingClosure';
import * as figures from './footFigures';
import * as classic from './footScene';
import { METRE } from './foot';

// every file a figure asks for, the animator's Meshy rig with a body to measure
const loader = vi.hoisted(() => ({ urls: [], loadAsync: null }));
vi.mock('../../lib/three/gltf', async (orig) => ({ ...(await orig()), gltfLoader: () => loader }));
loader.loadAsync = async (url) => {
  loader.urls.push(url);
  const r = meshyRig();
  r.model.add(new THREE.Mesh(new THREE.BoxGeometry(0.5, 1.8, 0.3).translate(0, 0.9, 0), new THREE.MeshStandardMaterial()));
  return { scene: r.model, animations: /-(idle|walk|run)\.glb$/.test(url) ? [r.clips[url.match(/-(idle|walk|run)\.glb$/)[1]]] : [] };
};

// a wardrobe of its own, to see which one a look goes through
const wardrobe = () => {
  const seen = { dressed: [], undressed: 0, assets: [] };
  return {
    seen,
    wear: {
      bodyAsset: (look) => (seen.assets.push(look.body), '/models/albuquerque/walt.glb'),
      bodyKind: (look) => `wd:${look.body}`,
      dress: (figure, look) => {
        seen.dressed.push({ figure, look });
        return () => seen.undressed++;
      },
    },
  };
};

describe('footFigures, the crews’ figures without the ground', () => {
  it('reaches no GLSL', () => {
    const entry = fileURLToPath(new URL('./footFigures.js', import.meta.url));
    const files = closure(entry, { read: (p) => readFileSync(p, 'utf8'), exists: existsSync });
    const glsl = [...files].filter((f) => glslSites(readFileSync(f, 'utf8')).length);
    expect(glsl).toEqual([]);
    expect([...files].some((f) => f.endsWith('footScene.js'))).toBe(false);
  });

  it('is what footScene.js still hands out', () => {
    expect(classic.PARTY).toBe(figures.PARTY);
    expect(classic.loadSharedFigure).toBe(figures.loadSharedFigure);
    expect(classic.templateIn).toBe(figures.templateIn);
    expect(typeof classic.loadPartyFigure).toBe('function');
    expect(Object.keys(figures.PARTY)).toEqual(['cruiser', 'rv', 'falcon', 'xwing', 'destroyer']);
    // (the Star Destroyer's two: Vader, who leads and carries no gun here, and the officer of his bridge with a blaster)
    expect(figures.PARTY.destroyer.map((p) => [p.id, p.gun])).toEqual([['vader', null], ['officer', 'blaster']]);
  });

  it('dresses a look with the wardrobe it was handed, and takes it off again', async () => {
    const { seen, wear } = wardrobe();
    const { loadParty } = figures.figuresWith(wear);
    const walt = figures.PARTY.rv[0];
    const fig = await loadParty(walt, null, { walt: { body: 'heisenberg' } });
    expect(seen.assets).toEqual(['heisenberg']);
    expect(seen.dressed).toHaveLength(1);
    expect(seen.dressed[0].figure.group).toBe(fig.model);
    // (his own revolver in the hand, the look's hand gear left in the wardrobe)
    expect(seen.dressed[0].look.gear.hand).toBe('none');
    fig.dispose();
    expect(seen.undressed).toBe(1);
  });

  it('loads a figure in its own model, wearing nothing, and none the cast makes', async () => {
    // (the cast and the wardrobe draw in a toon ramp: a world of one art takes its figures plain)
    expect(await figures.loadPlainFigure(figures.PARTY.cruiser[0])).toBeNull();
    const walt = figures.PARTY.rv[0];
    loader.urls.length = 0;
    const fig = await figures.loadPlainFigure(walt);
    expect(fig.model).toBeTruthy();
    expect(typeof fig.update).toBe('function');
    expect(loader.urls).toContain(walt.src.url);
    const han = await figures.loadPlainFigure({ id: 'han', tall: 1.8, src: { built: 'han' } });
    expect(han.model.isGroup).toBe(true);
  });

  it('leaves the show’s own look as it is, and anyone built from shapes too', async () => {
    const { seen, wear } = wardrobe();
    const { loadParty, partyUrl } = figures.figuresWith(wear);
    const jesse = figures.PARTY.rv[1];
    const fig = await loadParty(jesse, null, {});
    expect(fig.model).toBeTruthy();
    expect(seen.dressed).toEqual([]);
    // (a droid built from shapes: what stands in for Artoo where his file won't come)
    const artoo = await loadParty({ id: 'artoo', name: 'Artoo', tall: 1.09, src: { built: 'artoo' } }, null);
    expect(artoo.hand).toBe(null);
    expect(artoo.bones).toEqual({});
    expect(artoo.model.isGroup).toBe(true);
    // Artoo himself is the game's astromech, on his own skeleton, at the film's height (the census, 2026-12-16)
    expect(figures.PARTY.xwing[1]).toMatchObject({ id: 'artoo', rig: 'own', ownRig: 'astromech', tall: 1.09, src: { url: '/models/galaxy/bf2017/crew/astromech.glb' } });
    expect(partyUrl(figures.PARTY.xwing[1])).toBe(null);
    // (Han is the game's, never a copy made on Rick's clips; Walt is the site's)
    expect(partyUrl(figures.PARTY.falcon[1])).toBe(null);
    expect(partyUrl(figures.PARTY.rv[0])).toBe('/models/albuquerque/walt.glb');
  });

  it('puts the Falcon’s and the X-wing’s people on the game’s bodies, from the one cast table', () => {
    for (const [ship, id, kind] of [
      ['falcon', 'chewie', 'chewie'],
      ['falcon', 'han', 'han'],
      ['xwing', 'luke', 'luke'],
    ]) {
      const spec = figures.PARTY[ship].find((s) => s.id === id);
      const row = bodyOf(kind);
      expect(row.source, kind).toBe('game');
      expect(spec, id).toMatchObject({ rig: 'walrus', pack: row.pack, tall: row.tall, src: { url: row.url } });
    }
    // (nobody on the map's Star Wars side is a Meshy or a remaster figure where the game has one)
    for (const spec of [...figures.PARTY.falcon, ...figures.PARTY.xwing]) expect(spec.src.url ?? '', spec.id).not.toMatch(/\/models\/(cockpit|galaxy\/crew|galaxy\/troops)\//);
  });

  it('stands a rigged figure on its soles, not the toes’ joint a few centimetres up inside the foot', () => {
    const rig = (below) => {
      const r = meshyRig();
      r.model.add(new THREE.Mesh(new THREE.BoxGeometry(0.5, 1.8 + below, 0.3).translate(0, (1.8 + below) / 2 - below, 0), new THREE.MeshStandardMaterial()));
      return r;
    };
    // (the soles 3 cm under the toes' joint: on the ground now, where they were 3 cm under it)
    const shod = figures.rigged(rig(0.03).model, {}, 1.8, [], { library: false });
    shod.model.updateMatrixWorld(true);
    expect(new THREE.Box3().setFromObject(shod.model).min.y).toBeCloseTo(0, 4);
    // (something hanging well below the feet: stood on the toes' joint, as before)
    const hung = figures.rigged(rig(0.5).model, {}, 1.8, [], { library: false });
    hung.model.updateMatrixWorld(true);
    expect(new THREE.Box3().setFromObject(hung.model).min.y).toBeLessThan(-0.3 * METRE);
    shod.dispose?.();
    hung.dispose?.();
  });

  it('hangs a figure’s cape on cloth, stepped once it is posed and placed, and leaves anyone else alone', () => {
    // a cape as the game's files have one: a skinned mesh under a node named …cape_mesh, here on the collar and a leg
    const caped = (node) => {
      const r = meshyRig();
      const bones = [r.bones.Spine, r.bones.LeftUpLeg];
      const geometry = new THREE.PlaneGeometry(0.6, 1.4, 2, 6).translate(0, 0.8, -0.2);
      const n = geometry.attributes.position.count;
      const skinIndex = [];
      const skinWeight = [];
      for (let v = 0; v < n; v++) {
        skinIndex.push(geometry.attributes.position.getY(v) > 1.2 ? 0 : 1, 0, 0, 0);
        skinWeight.push(1, 0, 0, 0);
      }
      geometry.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(skinIndex, 4));
      geometry.setAttribute('skinWeight', new THREE.Float32BufferAttribute(skinWeight, 4));
      const mesh = new THREE.SkinnedMesh(geometry, new THREE.MeshStandardMaterial({ name: 'mat_cape' }));
      const under = Object.assign(new THREE.Group(), { name: node });
      under.add(mesh);
      r.model.add(under);
      r.model.updateMatrixWorld(true);
      mesh.bind(new THREE.Skeleton(bones));
      return { ...r, mesh, geometry };
    };
    const plain = caped('hero_01_mesh');
    const none = figures.rigged(plain.model, {}, 1.8, [], { library: false });
    expect(none.cape).toBeNull();
    const vader = caped('darthvader_01_cape_mesh');
    const fig = figures.rigged(vader.model, {}, 2.02, [], { library: false });
    expect(fig.cape).toBeTruthy();
    const holder = new THREE.Group();
    holder.add(fig.model);
    const frame = { forward: new THREE.Vector3(0, 0, 1), up: new THREE.Vector3(0, 1, 0) };
    const step = () => {
      fig.update(1 / 60, 0);
      holder.updateMatrixWorld(true);
      fig.after(1 / 60, null, frame);
    };
    step();
    // (hung: the mesh is the same one, wearing what it wore, on a geometry of the cloth's own)
    expect(fig.cape.mesh).toBe(vader.mesh);
    expect(vader.mesh.material.name).toBe('mat_cape');
    expect(vader.mesh.geometry).not.toBe(vader.geometry);
    // (and simulated in metres, whatever the map's units)
    expect(fig.cape.unit).toBeCloseTo(METRE, 9);
    // a caller that poses after `after` steps it itself
    const was = [...vader.mesh.geometry.attributes.position.array];
    fig.cape.late = true;
    holder.position.x += 0.5 * METRE;
    step();
    expect([...vader.mesh.geometry.attributes.position.array]).toEqual(was);
    fig.cape.step(1 / 60, frame);
    expect([...vader.mesh.geometry.attributes.position.array]).not.toEqual(was);
    fig.dispose();
    expect(vader.mesh.geometry).toBe(vader.geometry);
    none.dispose();
  });

  it('builds a person from shapes the height asked, standing on the ground', () => {
    const fig = figures.built({ id: 'han', tall: 1.85, src: { built: 'han' } });
    fig.update(1 / 60, 0);
    fig.model.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(fig.model);
    expect(fig.built).toBe(true);
    expect(box.min.y).toBeGreaterThan(-0.1 * METRE);
    expect(box.max.y).toBeGreaterThan(1.6 * METRE);
    expect(box.max.y).toBeLessThan(2.1 * METRE);
    fig.dispose();
  });
});
