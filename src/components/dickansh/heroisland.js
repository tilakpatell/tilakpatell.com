// The party carries on over the island: sparkler fountains all round its
// rim, confetti coming down over the exhibits, hearts going up, fireworks
// round it, LED cubes circling it, a disco ball hung over it, beams from the
// rim into the dark, and a ring of dancers just inside the edge. Nothing on
// the island is moved for it: it goes round what’s there.
//
// buildIslandParty({ detail }) → { group, update(dt, t), setView(px), fire(what), dispose }

import * as THREE from 'three';
import { createKit } from './herokit';
import { createFolk } from './herofolk';
import { makeFx } from './herofx';
import { discoBall, ledCubes } from './heroprops';

const RIM = 26.4; // (the island’s edge is 27 metres out: ./universe.js ISLAND)
const CONFETTI = [0xff2fa0, 0xffd23a, 0x2fd0ff, 0x7aff6a, 0xffffff, 0xff6a2a];

export function buildIslandParty({ detail = 'high' } = {}) {
  const low = detail === 'low';
  const k = low ? 0.35 : detail === 'mid' ? 0.65 : 1;
  const kit = createKit();
  const group = new THREE.Group();
  const movers = [discoBall(kit, group, [0, 26, 0], 2.2), ledCubes(kit, group, low ? 8 : 14, (i) => [Math.cos(i * 0.45) * 38, 10 + (i % 4) * 2, Math.sin(i * 0.45) * 38, 1.6])];
  const fx = [];
  const add = (o) => (fx.push(o), group.add(o.points), o);
  const N = 24;
  const per = low ? 14 : 30;
  add(makeFx({ count: N * per, kind: 'fountain', shape: 'glow', size: 0.09, from: (i) => {
    const a = (Math.floor(i / per) / N) * Math.PI * 2;
    return [Math.cos(a) * RIM, 0.1, Math.sin(a) * RIM];
  }, color: (i) => (i % 3 ? 0xffd27a : 0xffffff), additive: true, life: 1.2, rate: 6.5, glow: 3, seed: 21 }));
  add(makeFx({ count: Math.round(1200 * k), kind: 'fall', shape: 'confetti', size: 0.2, from: () => [0, 0, 0], color: (i) => CONFETTI[i % CONFETTI.length], box: [26, 22, 26], rate: 1.2, seed: 22 }));
  add(makeFx({ count: Math.round(140 * k), kind: 'rise', shape: 'heart', size: 0.7, from: () => [0, 0, 0], color: (i) => (i % 3 ? 0xff3a6a : 0xff9ab8), box: [30, 24, 30], rate: 1, seed: 23 }));
  add(makeFx({ count: Math.round(1600 * k), kind: 'fireworks', shape: 'sparkle', size: 0.7, from: () => [0, 18, 0], color: () => 0xffffff, additive: true, box: [70, 18, 70], life: 3, rate: 11, groups: 6, glow: 2.2, seed: 24 }));
  const glitter = add(makeFx({ count: Math.round(900 * k), kind: 'burst', shape: 'sparkle', size: 0.25, from: () => [0, 4, 0], color: (i) => (i % 2 ? 0xffd86a : 0xe0e8ff), dir: [0, 1, 0], additive: true, rate: 16, life: 5, glow: 2.5, seed: 25 }));

  // the beams from the rim, turning slowly
  const beams = [];
  const geo = kit.keep(new THREE.CylinderGeometry(0.2, 3, 60, 18, 1, true).translate(0, 30, 0));
  [0xff2fa0, 0x2fd0ff, 0xffd23a, 0x7aff6a, 0xff2fa0, 0x2fd0ff].forEach((hex, i) => {
    const m = kit.keep(new THREE.MeshBasicMaterial({ color: hex, transparent: true, opacity: 0.07, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
    const b = new THREE.Mesh(geo, m);
    const a = (i / 6) * Math.PI * 2;
    b.position.set(Math.cos(a) * RIM, 0, Math.sin(a) * RIM);
    group.add(b);
    beams.push(b);
  });

  // dancers just inside the rim
  const KINDS = ['bhangra', 'disco', 'bolly', 'thumka', 'pushpa', 'uncle'];
  const rows = Array.from({ length: low ? 8 : 16 }, (_, i) => {
    const a = (i / (low ? 8 : 16)) * Math.PI * 2 + 0.2;
    const r = RIM - 2.2;
    return { x: Math.cos(a) * r, z: Math.sin(a) * r, face: Math.atan2(-Math.cos(a), -Math.sin(a)), kind: KINDS[i % KINDS.length], seed: i * 2.3, belly: KINDS[i % KINDS.length] === 'uncle' };
  });
  const folk = createFolk(rows);
  group.add(folk.group);
  kit.build(group);
  let now = 0;

  return {
    group,
    update(dt, t) {
      now = t;
      for (const m of movers) m.update(dt, t);
      for (const f of fx) f.uniforms.time.value = t;
      beams.forEach((b, i) => b.rotation.set(Math.sin(t * 0.4 + i) * 0.4, 0, Math.cos(t * 0.33 + i * 1.7) * 0.4));
      folk.update(t);
    },
    setView(px) {
      for (const f of fx) f.uniforms.px.value = px;
    },
    fire(what) {
      if (what === 'glitter' || what === 'confetti') glitter.fire(now);
    },
    dispose() {
      folk.dispose();
      for (const f of fx) f.dispose();
      kit.dispose();
    },
  };
}
