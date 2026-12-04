// The way to Hogsmeade from the grounds (the design’s §4.9): the village is
// a set of its own, so the road to it is a door, and a door has to be found.
// Where the road leaves the grounds (rules/places.js’s `road`) stands a
// fingerpost with the village’s name on its arm and a lantern lit beside
// it, a few setts of the lane’s start and a low wall either side; stand at
// it and the prompt is the road’s (“E Walk · The road to Hogsmeade”), and
// the walk comes back out to the same spot.
//
//   REACH: m from the post its prompt shows within
//   roadDoor() → { at: [x, z], label, verb, key, room } (pure: the place’s own words)
//   nearRoad(x, z) → whether you stand at it (pure)
//   createRoad({ rt, ground, tier }) → { group, near(x, z), door, dispose() }
//     (on mid and up the group also stands the village as it is seen from far off, from a broom or across the
//     arm: farVillage, below)
//   farVillage(ground) → [{ part: 'stone' | 'plaster' | 'slate', at: [x, y, z], ry, w, h, d, roof? }] (pure): each
//     house's ground floor, upper floor, roof and chimneys where the village's own plans put them, on the land

import * as THREE from 'three';
import { MeshBasicNodeMaterial } from 'three/webgpu';
import { placeById } from '../../rules/places';
import { createRoomKit } from '../../rooms/kit';
import { canvasTexture } from '../../../../lib/three/canvasTexture';
import { shapes, release } from '../arrival/build';
import { LAMP_H, buildLamp } from '../arrival/platform';
import { VILLAGE } from '../../rules/hogsmeade';
import { SITES } from './layout';
import { planHouse } from './plan';

export const REACH = 4.5;

export function roadDoor() {
  const p = placeById('road');
  return { at: p.at, label: p.door, verb: p.verb, key: 'E', room: p.room, faces: p.faces };
}

export const nearRoad = (x, z) => {
  const [px, pz] = roadDoor().at;
  return Math.hypot(x - px, z - pz) < REACH;
};

export function farVillage(ground = () => 0) {
  const out = [];
  for (const site of SITES) {
    const p = planHouse(site);
    const x = site.at[0] + VILLAGE.at[0];
    const z = site.at[1] + VILLAGE.at[1];
    const y = ground(x, z);
    const c = Math.cos(site.yaw);
    const sn = Math.sin(site.yaw);
    const at = (lx, lz, ly) => [x + lx * c + lz * sn, y + ly, z - lx * sn + lz * c];
    out.push({ part: 'stone', at: at(0, 0, 0), ry: site.yaw, w: p.w, h: p.ground, d: p.d });
    out.push({ part: 'plaster', at: at(0, p.overhang / 2, p.ground), ry: site.yaw, w: p.w, h: p.eaves - p.ground, d: p.d + p.overhang });
    out.push({ part: 'slate', at: at(0, p.overhang / 2, p.eaves), ry: site.yaw, w: p.w + 0.5, h: p.ridge - p.eaves, d: p.d + p.overhang + 0.7, roof: true });
    for (const ch of p.chimneys ?? []) out.push({ part: 'stone', at: at(ch.x, ch.z, p.eaves), ry: site.yaw, w: 0.9, h: ch.top - p.eaves, d: 0.7 });
  }
  return out;
}

// a gable roof w long (along x), d deep, h from its eaves to its ridge, its foot at y 0
function gable(w, d, h) {
  const s = new THREE.Shape();
  s.moveTo(-d / 2, 0);
  s.lineTo(d / 2, 0);
  s.lineTo(0, h);
  s.closePath();
  const g = new THREE.ExtrudeGeometry(s, { depth: w, bevelEnabled: false });
  g.translate(0, 0, -w / 2);
  g.rotateY(Math.PI / 2);
  return g;
}

export function createRoad({ rt = null, ground = () => 0, tier = 'high' } = {}) {
  const door = roadDoor();
  const [px, pz] = door.at;
  const y = ground(px, pz);
  const group = new THREE.Group();
  group.name = 'hogsmeade:road';
  group.position.set(px, y, pz);
  group.rotation.y = door.faces;
  const K = createRoomKit({ tier });
  const S = shapes(K);
  const oak = K.mat('darkoak');
  // the lane’s start: setts between two low walls of field stone, running off toward the village (+z here)
  S.box('flags', 0, -0.02, 4, 3.2, 0.12, 9);
  for (const e of [-1, 1]) {
    for (let i = 0; i < 9; i++) S.box('stonewarm', e * 2.0, 0.3 + (i % 2) * 0.04, 0.6 + i, 0.5, 0.6 + (i % 3) * 0.06, 0.96, { ry: (i % 2 ? 0.05 : -0.04) });
    S.box('ashlar', e * 2.0, 0.66, 4.6, 0.6, 0.08, 9);
    // a gate pier each side where the lane begins, a stone ball on its cap
    S.box('stonewarm', e * 2.0, 0.75, 0, 0.7, 1.5, 0.7);
    S.box('ashlar', e * 2.0, 1.55, 0, 0.86, 0.12, 0.86);
    S.ball('ashlar', e * 2.0, 1.85, 0, 0.26, { seg: 10 });
  }
  // the fingerpost: an oak post, its cap, the arm pointing down the lane, a brace under it
  S.box(oak, -2.9, 1.5, -0.4, 0.16, 3.0, 0.16);
  S.cone(oak, -2.9, 3.0, -0.4, 0.14, 0.2, { seg: 4, ry: Math.PI / 4 });
  S.box(K.paint('#e8dfc8', { rough: 0.8 }), -2.9, 2.55, 0.42, 0.05, 0.3, 1.5);
  S.cone(K.paint('#e8dfc8', { rough: 0.8 }), -2.9, 2.55, 1.17, 0.15, 0.3, { seg: 4, rx: Math.PI / 2, ry: Math.PI / 4 });
  S.rod(oak, [-2.9, 2.0, -0.4], [-2.9, 2.4, 0.3], 0.03, { seg: 4 });
  // its lantern, the platform’s own, and the light it throws on the piers (but on low)
  const M = { iron: K.mat('iron'), lampglass: K.glow('#ffc070', 1.25, { transparent: true, opacity: 0.85 }), mantle: K.glow('#fff2c8', 4.2) };
  buildLamp(S, M, 2.9, -0.4);
  K.build(group, { shadows: false });
  // the village as it is seen from far off, from a broom or across the arm (the street itself is a set of its own,
  // gone into at the road): its houses' masses, roofs and chimneys, three draws, on mid and up; stood in the
  // land's own frame, so this group's turn and place are taken off it
  let far = null;
  let FK = null;
  if (tier !== 'low') {
    FK = createRoomKit({ tier: 'low' });
    const mats = { stone: FK.paint('#7f786c', { rough: 0.95 }), plaster: FK.paint('#cfc3a8', { rough: 0.95 }), slate: FK.paint('#3d4148', { rough: 0.8 }) };
    for (const b of farVillage(ground)) {
      const g = b.roof ? gable(b.w, b.d, b.h) : new THREE.BoxGeometry(b.w, b.h, b.d).translate(0, b.h / 2, 0);
      FK.add(mats[b.part], g, { at: b.at, ry: b.ry });
    }
    far = new THREE.Group();
    far.name = 'hogsmeade:far';
    FK.build(far, { shadows: false });
    group.updateMatrix();
    far.matrixAutoUpdate = false;
    far.matrix.copy(group.matrix).invert();
    group.add(far);
  }
  if (tier !== 'low') {
    const l = new THREE.PointLight(0xffb469, 30, 16, 1.7);
    l.position.set(2.9, LAMP_H - 0.25, -0.4);
    group.add(l);
  }
  // the arm’s lettering, both faces: the village’s name, the site’s own
  let tex = null;
  let board = null;
  if (typeof document !== 'undefined') {
    const c = document.createElement('canvas');
    c.width = 512;
    c.height = 96;
    const g = c.getContext('2d');
    g.fillStyle = '#e8dfc8';
    g.fillRect(0, 0, 512, 96);
    g.fillStyle = '#2a1d12';
    g.font = '700 58px Cinzel, Georgia, serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText('HOGSMEADE', 256, 52);
    tex = canvasTexture(c, rt?.gfx?.renderer ?? null, { wrap: false });
    board = new THREE.Mesh(new THREE.PlaneGeometry(1.4, 0.26), new MeshBasicNodeMaterial({ map: tex, side: THREE.DoubleSide, color: new THREE.Color(0.75, 0.73, 0.68) }));
    board.material.userData.noHouse = true;
    board.position.set(-2.87, 2.55, 0.42);
    board.rotation.y = Math.PI / 2;
    group.add(board);
  }
  return {
    group,
    door,
    near: nearRoad,
    dispose() {
      K.dispose();
      FK?.dispose();
      board?.geometry.dispose();
      board?.material.dispose();
      tex?.dispose();
      release(group);
      group.removeFromParent();
    },
  };
}
