// What a ship's core systems show on its hull (the Systems tab's tiers,
// ships/): cargo pods at a station of their own from the hold's Mk III, and a
// turning scanner dish at its own from the scanner's (ships/looks.js's
// SHOWS_FROM), bigger at Mk V; nothing below, so a ship as it comes draws
// just as its model is. Made in the hull's own skin (its panels, rivets,
// grime and satin paint: hulls.js's panelMaps, which a paint job recolours
// with the hull, through livery.js), at the real model's stations
// (moduleMounts.js), then settled flush on whatever hull the ship has
// (moduleSeat.js). In the ship's own frame (BUILT units, nose −z:
// shipModels.js puts them in with the ship). A pod or a dish just bought
// swings into place.
//
// buildModules(kind, { fresh, tiers, ink }) → { group, fit (the skin's paint
//   fit, for livery.js), seat(hull), easing, update(dt), dispose() }
// fresh: what's just been bought ('cargo', 'scanner'), which eases in.
// ink: the renderer's line (lib/three/ink.js's inkHull, or inkNodes.js's:
// shipModels gives the one its world draws with), round each part on a ship
// the show draws. seat(hull): settles each part on the meshes under hull
// (the model, once it's mounted; the stand-in before), shipModelsCore's to call.

import * as THREE from 'three';
import { paintMaterial, panelMaps, turned } from './hulls';
import { MOUNTS, SKINS } from './moduleMounts';
import { createSeat } from './moduleSeat';
import { LAY, both, boxUV, merge, rounded, tube } from './moduleShapes';
import { SHOWS_FROM, partScale } from './ships/looks';
import { hasCanvas } from '../../lib/canvas';

const EASE_IN = 0.45; // seconds a part takes to swing into place
// the ink round a part on a ship the show draws: its hull's line, as wide
// (cruiser3dCore's 0.036 of the ink shipModels builds it with, LENGTH / 2.7)
const INK_WIDTH = (0.036 * 0.26) / 2.7;
const INK_COLOR = 0x1b1424;
const UVS = 9; // (the skin repeats every 1/9 of a unit: plates the size the hull's are)

export function buildModules(kind, { fresh = [], tiers = null, ink = null } = {}) {
  const at = MOUNTS[kind] ?? MOUNTS.falcon;
  const skin = SKINS[kind] ?? SKINS.falcon;
  const u = at.u;
  const group = new THREE.Group();
  group.name = 'modules';
  const made = []; // materials and geometries to dispose
  const easing = []; // { holder, age }: the parts just bought, swinging into place
  const spinners = []; // (the scanner's dish, turning)
  const seats = {}; // slot → { dir, embed, key }: which way its hull is
  let slot = null; // the slot whose part is being built (its meshes go in its own holder)
  const holders = {};

  // the hull's own skin (none in Node: the tests'; none on a ship the show
  // draws, whose parts are flat paint with its line round them)
  const toon = Boolean(skin.toon);
  const maps = toon || !hasCanvas() ? null : panelMaps(`part-${kind}`, skin);
  const mat = (m) => (made.push(m), m);
  const skinned = (color, roughness, metalness) =>
    toon
      ? new THREE.MeshStandardMaterial({ color, roughness: 0.9, metalness: 0.02 })
      : paintMaterial(maps ? { color, map: maps.map, normalMap: maps.normalMap, normalScale: new THREE.Vector2(0.45, 0.45), roughnessMap: maps.roughnessMap, roughness, metalness } : { color, roughness, metalness });
  const metal = mat(skinned(maps ? '#ffffff' : skin.base, 0.62, 0.18)); // (the hull's panels: takes the paint)
  const band = mat(skinned(skin.trim, 0.55, 0.15)); // (its markings: takes the trim)
  const dark = mat(new THREE.MeshStandardMaterial({ color: toon ? '#41454c' : '#2b2d32', roughness: toon ? 0.85 : 0.55, metalness: toon ? 0.05 : 0.55, ...(maps ? { roughnessMap: maps.roughnessMap, normalMap: maps.normalMap, normalScale: new THREE.Vector2(0.3, 0.3) } : {}) }));
  const add = (geo, material) => {
    if (material === metal || material === band || material === dark) boxUV(geo, UVS);
    const mesh = new THREE.Mesh(geo, material);
    made.push(geo);
    holders[slot].add(mesh);
    return mesh;
  };
  const begin = (s) => {
    slot = s;
    holders[s] = new THREE.Group();
    holders[s].name = s;
  };
  const seatAs = (dir, embed = 0.0012) => (seats[slot] = { dir, embed, key: `${slot}:${tiers?.[slot === 'cargo' ? 'hold' : slot] ?? 1}` });

  // cargo pods at a station of their own (under a wing's middle, under the
  // belly, on a camper's wings), banded in the trim
  begin('cargo');
  if ((tiers?.hold ?? 1) >= SHOWS_FROM.hold && at.cargo) {
    const k = partScale(tiers.hold);
    const [x, y, z, len, r] = at.cargo;
    const [w, h, l] = [r * 1.6 * k, r * 1.3 * k, len * k];
    const on = at.cargoSeat === 'down';
    const cy = on ? y + h / 2 : y - h / 2;
    add(merge(both([[rounded(w, h, l), [x, cy, z]]])), metal);
    add(merge(both([[rounded(w * 1.05, h * 1.05, l * 0.1), [x, cy, z - l * 0.32]], [rounded(w * 1.05, h * 1.05, l * 0.1), [x, cy, z + l * 0.32]]])), band);
    seatAs(on ? 'down' : 'up');
  }
  // and a scanner dish on a short mast at a place of its own, turning as it flies
  begin('scanner');
  if ((tiers?.scanner ?? 1) >= SHOWS_FROM.scanner && at.scan) {
    const k = partScale(tiers.scanner);
    const [x, y, z] = at.scan;
    const R = 0.011 * k * (u / 0.0085);
    const mast = 0.008 * k * (u / 0.0085);
    add(merge([[tube(R * 0.12, mast), [x, y + mast / 2, z]]]), dark);
    // (a shell with a back to it, out round the lip and in under the bowl, so it's a dish from behind too; a feed on a stalk at its focus)
    const bowl = turned([[0, 0], [R * 0.5, R * 0.08], [R, R * 0.32], [R * 1.04, R * 0.36], [R * 1.06, R * 0.3], [R * 0.52, R * 0.02], [R * 0.14, -R * 0.05], [0, -R * 0.05]], 32);
    const feed = merge([[bowl], [tube(R * 0.035, R * 0.5, 8), [0, 0, R * 0.25], LAY], [new THREE.SphereGeometry(R * 0.08, 12, 8), [0, 0, R * 0.52]]]);
    const dish = add(merge([[feed, [0, 0, 0], [-0.9, 0, 0]]]), metal);
    dish.position.set(x, y + mast, z);
    dish.userData.spin = 0.9;
    spinners.push(dish);
    seatAs('down');
  }
  slot = null;

  // each part in its own holder about its own middle, so it can swing in from there
  const box3 = new THREE.Box3();
  const mid = new THREE.Vector3();
  for (const [s, holder] of Object.entries(holders)) {
    if (!holder.children.length) continue;
    box3.setFromObject(holder);
    box3.getCenter(mid);
    for (const c of holder.children) c.position.sub(mid);
    holder.position.copy(mid);
    group.add(holder);
    if (fresh.includes(s)) {
      holder.scale.setScalar(0.001);
      easing.push({ holder, age: 0 });
    }
  }
  // the show's line round each part on a ship it draws: not round what turns as it flies (its line would stay where it was)
  if (toon && ink && hasCanvas()) {
    const moving = new Set(spinners);
    for (const holder of Object.values(holders)) {
      if (!holder.parent) continue;
      const aside = holder.children.filter((c) => moving.has(c));
      for (const c of aside) holder.remove(c);
      made.push(ink(holder, INK_WIDTH, { color: INK_COLOR }));
      for (const c of aside) holder.add(c);
    }
  }
  const seat = createSeat({ group, holders, seats, ports: {} });

  const back = (t) => {
    const c = 1.7;
    return 1 + (c + 1) * (t - 1) ** 3 + c * (t - 1) ** 2; // (eases out, a touch past, and settles)
  };
  return {
    group,
    // how livery.js reads the skin: a plain panel's luminance (its base's), the markings' saturation
    fit: { mid: skin.mid ?? 0.5, marks: [0.45, 0.65], keep: 0.03 },
    seat,
    // whether a part's still swinging in (so the page keeps drawing)
    get easing() {
      return easing.length > 0;
    },
    update(dt) {
      for (const sp of spinners) sp.rotation.y += dt * sp.userData.spin;
      for (let i = easing.length - 1; i >= 0; i--) {
        const e = easing[i];
        e.age = Math.min(EASE_IN, e.age + dt);
        e.holder.scale.setScalar(Math.max(0.001, back(e.age / EASE_IN)));
        if (e.age >= EASE_IN) easing.splice(i, 1);
      }
    },
    dispose() {
      for (const m of made) m.dispose();
    },
  };
}
