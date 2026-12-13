// The loaders haul.js runs, drawn (docks lane 4e): a sled hovering a hand's
// breadth off the floor, its deck the family's own floor tile from the kit
// and its push bar the kit's rail, both cut down to a cart's size (so they
// wear the kit's trim sheets, as the walls do), on a slab of dark plate with
// a strip of the station's light round it, a soft glow of that light on the
// floor under it, and the crates it carries (kitCrate.js's, in the good's
// colour) on its deck, a crate a unit, three by two at most. A few sleds at
// most (haul.js's HAUL.most): one instanced mesh a part of the deck, the bar
// and the crate, and one each for the slabs, the strips and the glows, about
// eight draws while a sled is in a room you can see, none while none is.
// Nothing new is lit; the strip and the glow are unlit. Without the kit's
// pieces (the kit late or failed) nothing is drawn: what you traded is in
// the hold all the same.
//
//   SLED: { w, d, h, ride, bob } metres (bob: the hover's rise and fall)
//   createSleds({ crate, deck, rail, glow }) → { root, set(sleds, t, shows?), dispose() } | null
//     crate: kitCrate.js's cutCrate; deck, rail: insideDress.js's part('floor'), part('rail'); glow: the
//     station's light (insideScene.js's LOOKS[family].glow); null without a deck or a crate
//     set: haul.js's sledsOf at the time t (seconds, for the hover); shows(room) → whether it's drawn there
//   slotOf(i) → [x, z] the i-th crate's place on a deck, in its own frame (forward −z)

import * as THREE from 'three';
import { creased, grain } from '../../../lib/three/grain';
import { HAUL } from './haul';
import { tinted } from './kitCrate';

export const SLED = Object.freeze({ w: 1.5, d: 1.05, h: 0.18, ride: 0.3, bob: 0.025 });
const CRATE = 0.4; // a carried crate's side, metres
const BAR = { h: 0.75, at: 0.44 }; // the push bar: its height over the deck, and how far back of the middle
const STRIP = 0.035; // the light round the slab's middle, metres high

// a glow's falloff, made here: white at the middle to nothing at the edge, its colour the material's
function glowMap(n = 64) {
  const data = new Uint8Array(n * n * 4);
  for (let y = 0; y < n; y++)
    for (let x = 0; x < n; x++) {
      const dx = (x + 0.5) / n - 0.5;
      const dy = (y + 0.5) / n - 0.5;
      const r = Math.min(1, Math.hypot(dx * 1.6, dy * 2) * 2);
      const a = Math.round(255 * (1 - r) ** 2);
      data.set([255, 255, 255, a], (y * n + x) * 4);
    }
  const t = new THREE.DataTexture(data, n, n, THREE.RGBAFormat);
  t.magFilter = THREE.LinearFilter;
  t.minFilter = THREE.LinearFilter;
  t.needsUpdate = true;
  return t;
}

export const slotOf = (i) => [((i % 3) - 1) * (CRATE + 0.06), Math.floor(i / 3) ? 0.13 : -0.29]; // (clear of the bar, at the back)

// (a part's geometry stretched to a box, its foot's middle at the origin: the kit's tile and rail to a cart's size)
function fitted(parts, size, to) {
  return parts.map(({ geometry, material }) => {
    const g = geometry.clone();
    g.scale(to[0] / size[0], to[1] / size[1], to[2] / size[2]);
    return { geometry: g, material };
  });
}

export function createSleds({ crate, deck, rail = null, glow = '#cfe8ff' } = {}) {
  if (!crate?.parts?.length || !deck?.parts?.length) return null;
  const root = new THREE.Group();
  root.name = 'loaders';
  const most = HAUL.most;
  const own = [];
  const instanced = (geometry, material, n, name) => {
    const mesh = new THREE.InstancedMesh(geometry, material, n);
    mesh.name = name;
    mesh.count = 0;
    mesh.visible = false;
    mesh.frustumCulled = false; // (they go all over the station: few, and only drawn while out)
    root.add(mesh);
    own.push(mesh);
    return mesh;
  };
  // the deck: the floor tile cut down to a cart, laid on the slab; the bar: the rail turned across its back, as
  // long as the deck is wide; the slab under them dark plate, creased and grained, its strip the station's light
  const deckParts = fitted(deck.parts, deck.size, [SLED.w, Math.max(deck.size[1], 1e-3), SLED.d]).map((p) => ({ ...p, geometry: p.geometry.translate(0, SLED.h + 0.002, 0) }));
  const long = rail?.size[0] >= rail?.size[2];
  const railParts = rail?.parts?.length ? fitted(rail.parts, rail.size, long ? [SLED.w - 0.1, BAR.h, 0.12] : [0.12, BAR.h, SLED.w - 0.1]) : [];
  const decks = deckParts.map((p, i) => instanced(p.geometry, p.material, most, `loader-deck-${i}`));
  const bars = railParts.map((p, i) => instanced(p.geometry, p.material, most, `loader-bar-${i}`));
  const slabGeo = creased(new THREE.BoxGeometry(SLED.w, SLED.h, SLED.d, 1, 1, 1).translate(0, SLED.h / 2, 0));
  const slabMat = grain(new THREE.MeshStandardMaterial({ color: '#2b313a', roughness: 0.55, metalness: 0.6 }), 'metal');
  const slabs = instanced(slabGeo, slabMat, most, 'loader-slab');
  const stripGeo = new THREE.BoxGeometry(SLED.w + 0.02, STRIP, SLED.d + 0.02).translate(0, SLED.h * 0.45, 0);
  const stripMat = new THREE.MeshBasicMaterial({ color: glow });
  const strips = instanced(stripGeo, stripMat, most, 'loader-strip');
  const glowTex = glowMap();
  const glowMat = new THREE.MeshBasicMaterial({ color: glow, map: glowTex, transparent: true, opacity: 0.7, depthWrite: false, blending: THREE.AdditiveBlending });
  const glowGeo = new THREE.PlaneGeometry(SLED.w * 1.5, SLED.d * 1.5).rotateX(-Math.PI / 2);
  const glows = instanced(glowGeo, glowMat, most, 'loader-glow');
  const across = Math.max(crate.size[0], crate.size[2]);
  const crates = crate.parts.map(({ geometry, material }, i) => instanced(geometry, tinted(material), most * HAUL.crates, `loader-crate-${i}`));

  const sled = new THREE.Matrix4();
  const local = new THREE.Matrix4();
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const p = new THREE.Vector3();
  const s = new THREE.Vector3();
  const one = new THREE.Vector3(1, 1, 1);
  const up = new THREE.Vector3(0, 1, 0);
  const c = new THREE.Color();
  const barAt = new THREE.Matrix4().makeTranslation(0, SLED.h, BAR.at); // (across the deck's back, on the slab)

  return {
    root,
    set(sleds, t = 0, shows = () => true) {
      let n = 0;
      let k = 0;
      for (const sl of sleds ?? []) {
        if (n >= most || !shows(sl.room)) continue;
        const y = SLED.ride + Math.sin(t * 2.2 + sl.id * 1.7) * SLED.bob;
        sled.compose(p.set(sl.x, y, sl.z), q.setFromAxisAngle(up, sl.yaw), one);
        for (const mesh of [...decks, slabs, strips]) mesh.setMatrixAt(n, sled);
        for (const mesh of bars) mesh.setMatrixAt(n, local.multiplyMatrices(sled, barAt));
        glows.setMatrixAt(n, local.multiplyMatrices(sled, m.makeTranslation(0, -y + 0.04, 0)));
        for (let i = 0; i < Math.min(sl.crates, HAUL.crates); i++) {
          const [cx, cz] = slotOf(i);
          const scale = CRATE / across;
          m.compose(p.set(cx, SLED.h + 0.004, cz), q.setFromAxisAngle(up, ((i * 5) % 3 - 1) * 0.06), s.set(scale, (CRATE / crate.size[1]) * 0.98, scale));
          local.multiplyMatrices(sled, m);
          c.set(sl.colour ?? '#ffffff');
          for (const mesh of crates) {
            mesh.setMatrixAt(k, local);
            mesh.setColorAt(k, c);
          }
          k++;
        }
        n++;
      }
      for (const mesh of [...decks, ...bars, slabs, strips, glows]) {
        mesh.count = n;
        mesh.visible = n > 0;
        mesh.instanceMatrix.needsUpdate = true;
      }
      for (const mesh of crates) {
        mesh.count = k;
        mesh.visible = k > 0;
        mesh.instanceMatrix.needsUpdate = true;
        if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
      }
      return { sleds: n, crates: k };
    },
    dispose() {
      root.removeFromParent();
      for (const mesh of own) mesh.dispose();
      for (const part of [...deckParts, ...railParts]) part.geometry.dispose();
      for (const part of [...deck.parts, ...(rail?.parts ?? [])]) {
        part.geometry.dispose();
        part.material.dispose();
      }
      for (const part of crate.parts) {
        part.geometry.dispose();
        part.material.dispose();
      }
      glowGeo.dispose();
      glowMat.dispose();
      glowTex.dispose();
      slabGeo.dispose();
      slabMat.dispose();
      stripGeo.dispose();
      stripMat.dispose();
    },
  };
}
