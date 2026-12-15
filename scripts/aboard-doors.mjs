// node scripts/aboard-doors.mjs
// Check the two shipped command decks. A walk alone can pass through a
// visible wall if the layout and the kit disagree. Cast rays through every
// opening as well, with the real leaves shut and drawn back. No browser,
// network or image decoding. Use aboard-check.mjs to see the lit rooms.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { Box3, Raycaster, Vector3 } from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { createServer } from 'vite';

const root = fileURLToPath(new URL('..', import.meta.url));
const base = '/src/components/universe/aboard/';
const vite = await createServer({ root, configFile: false, server: { middlewareMode: true, watch: null, hmr: false }, optimizeDeps: { noDiscovery: true } });

// Three's loader expects a browser when it meets the kit's embedded WebPs.
// Only the geometry and its transforms are needed for this check.
globalThis.self ??= globalThis;
globalThis.createImageBitmap ??= async () => ({ close() {} });
const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);

function checkOpening(inside, d, open) {
  const state = { [d.id]: { open: Number(open) } };
  inside.stream(d.a, (id) => Boolean(state[id]?.open));
  inside.doors(state);
  inside.root.updateMatrixWorld(true);
  assert.equal(inside.shows(d.b), open, d.id + ' room visibility');
  const meshes = [];
  inside.root.traverseVisible((o) => o.isMesh && meshes.push(o));
  const leaves = meshes.filter((m) => m.name.startsWith('ship-leaf-' + d.id + '-'));
  assert.equal(leaves.length, d.w < 2 ? 1 : 2, d.id + ' leaves');
  for (const leaf of leaves) {
    assert.ok(leaf.castShadow && leaf.receiveShadow, leaf.name + ' shadows');
    if (open && leaves.length === 1) assert.ok(new Box3().setFromObject(leaf, true).min.y > 1.8, leaf.name + ' headroom');
  }
  // Three lines across the visitor, at the shin, eye and crown.
  const ray = new Raycaster();
  ray.far = 0.9;
  const normal = d.axis === 'x' ? new Vector3(0, 0, 1) : new Vector3(1, 0, 0);
  for (const y of [0.2, 1.62, 1.82]) {
    for (const offset of [-0.4, 0, 0.4]) {
      const start = new Vector3(d.x, y, d.z).addScaledVector(normal, -ray.far / 2);
      start[d.axis] += offset;
      ray.set(start, normal);
      const [hit] = ray.intersectObjects(meshes, false);
      const at = d.id + ' at ' + offset + ' m across, ' + y + ' m up';
      if (open) assert.ok(!hit, at + ' blocked by ' + hit?.object.name);
      else assert.ok(leaves.includes(hit?.object), at + ' has no closed leaf');
    }
  }
}

function roundTrip(walk, r, pad) {
  const p = walk.body;
  const move = (x, z, room) => {
    for (let i = 0; i < 200; i++) {
      const dx = x - p.x, dz = z - p.z;
      const distance = Math.hypot(dx, dz);
      if (distance < 0.09) break;
      walk.step({ x: dx / distance, z: dz / distance }, true, 1 / 30);
    }
    assert.equal(p.room, room, r.id + ' via ' + room);
    assert.ok(Math.hypot(x - p.x, z - p.z) < 0.09, r.id + ' blocked in ' + room);
  };
  const x = r.door.axis === 'x' ? r.door.x : pad.x;
  const z = r.door.axis === 'z' ? r.door.z : 0;
  move(pad.x, 0, 'cross');
  move(x, z, r.passage);
  move(r.x, r.z, r.id);
  move(x, z, r.passage);
  move(pad.x, 0, 'cross');
  move(pad.x, pad.z, 'lift');
  assert.equal(p.falls, 0, r.id + ' falls');
}

try {
  const { DECK, COMPARTMENTS, KIT } = await vite.ssrLoadModule(base + 'destroyer.js');
  const { createShipInside } = await vite.ssrLoadModule(base + 'kitScene.js');
  const { buildLayout } = await vite.ssrLoadModule('/src/lib/rooms/layout.js');
  const { createDeckWalk } = await vite.ssrLoadModule(base + 'deckWalk.js');
  const layout = buildLayout(DECK);
  for (const file of [KIT, KIT.replace('.glb', '.lo.glb')]) {
    const data = await readFile(root + 'public' + file);
    const model = await loader.parseAsync(data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength), '');
    const inside = createShipInside(layout, { load: async () => model, forget: () => {} });
    try {
      await inside.ready;
      inside.root.visible = true;
      assert.equal(inside.counts().rooms, DECK.rooms.length);
      for (const r of COMPARTMENTS) {
        const deck = inside.deck().meshes.find((m) => m.parent.name === 'ship-room-' + r.id);
        assert.ok(deck?.receiveShadow, r.id + ' floor missing or unlit');
        const { position, _ao } = deck.geometry.attributes;
        assert.equal(position.count, _ao.count, r.id + ' contact shading');
        assert.ok(position.count >= r.w * r.d * 100, r.id + ' floor too coarse for contact shading');
      }
      for (const d of DECK.doors) {
        checkOpening(inside, d, false);
        checkOpening(inside, d, true);
      }
      for (const r of COMPARTMENTS) roundTrip(createDeckWalk(layout, inside.solids), r, DECK.starts.imperial);
      console.log(file, DECK.doors.length + ' doors checked both ways, ' + COMPARTMENTS.length + ' return walks');
    } finally {
      inside.dispose();
    }
  }
} finally {
  await vite.close();
}
