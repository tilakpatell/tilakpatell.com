// The way down to the boats (the design’s §4.2, between the station and the
// water): the bank at night was black until the lake, so the path is lit:
// lanterns on iron posts down it to the jetty, each with its pool on the
// grass, the last two at the jetty’s head. Into the arrival’s own kit (the
// lake’s statics: there while the boats are), the lamps the platform’s own
// (./platform.js), stood on the ground the world gives.
//
//   waySpots(anchors, n) → [[x, z]]: the lanterns’ places, either side of the way by turns
//   createBank({ kit, anchors, heightAt, tier }) → { group, lights, step(dt, t), dispose() }

import * as THREE from 'three';
import { MeshBasicNodeMaterial } from 'three/webgpu';
import { length, smoothstep, uv, vec3 } from 'three/tsl';
import { shapes, release } from './build';
import { LAMP_H, buildLamp } from './platform';

// from up the bank (where the path’s shot starts) down to the jetty’s head
export function waySpots(anchors, n = 7) {
  const [jx, jz] = anchors.shore.jetty;
  const [bx, bz] = anchors.shore.bank;
  const span = Math.hypot(jx - bx, jz - bz) || 1;
  // (from a dozen metres up the bank past its head, whichever way the world’s shore lies)
  const from = [bx - ((jx - bx) / span) * 12, bz - ((jz - bz) / span) * 12];
  const dx = jx - from[0];
  const dz = jz - from[1];
  const l = Math.hypot(dx, dz) || 1;
  const out = [];
  for (let i = 0; i < n; i++) {
    const k = (i + 0.5) / n;
    const side = i % 2 ? 1 : -1;
    out.push([from[0] + dx * k + (-dz / l) * side * 2.6, from[1] + dz * k + (dx / l) * side * 2.6]);
  }
  return out;
}

export function createBank({ kit, anchors, heightAt = () => 0, tier = 'high' }) {
  const group = new THREE.Group();
  group.name = 'arrival:bank';
  const S = shapes(kit, { round: tier === 'low' ? 0.5 : 1 });
  const M = { iron: kit.mat('iron'), lampglass: kit.glow('#ffc070', 1.25, { transparent: true, opacity: 0.85 }), mantle: kit.glow('#fff2c8', 4.2) };
  const pool = new MeshBasicNodeMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false, polygonOffset: true, polygonOffsetFactor: -4 });
  pool.userData.noHouse = true;
  const fall = smoothstep(0.5, 0, length(uv().sub(0.5)));
  pool.colorNode = vec3(1.0, 0.62, 0.3).mul(fall.mul(fall)).mul(0.34);
  const spots = waySpots(anchors, tier === 'low' ? 5 : 7);
  const quads = [];
  const at = [];
  for (const [x, z] of spots) {
    const y = Math.max(anchors.water + 0.2, heightAt(x, z));
    buildLamp(S.at(0, y, 0), M, x, z);
    at.push([x, y + LAMP_H, z]);
    // (its pool: a card lying on the slope under it, tipped to the ground’s fall)
    const g = new THREE.PlaneGeometry(9, 9, 4, 4);
    g.rotateX(-Math.PI / 2);
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) p.setXYZ(i, p.getX(i) + x, Math.max(anchors.water, heightAt(p.getX(i) + x, p.getZ(i) + z)) + 0.06, p.getZ(i) + z);
    quads.push(g);
  }
  const pools = quads.map((g) => {
    const m = new THREE.Mesh(g, pool);
    m.renderOrder = 3;
    group.add(m);
    return m;
  });
  // the real lights: the lanterns nearest the water, where the camera comes down to
  const lights = [];
  for (const p of at.slice(-({ low: 0, mid: 1, high: 3, ultra: 4 }[tier] ?? 2))) {
    if (tier === 'low') break;
    const l = new THREE.PointLight(0xffb469, 34, 18, 1.7);
    l.position.set(p[0], p[1] - 0.25, p[2]);
    group.add(l);
    lights.push(l);
  }
  return {
    group,
    lights,
    spots: at,
    step(t) {
      for (let i = 0; i < lights.length; i++) lights[i].intensity = 34 * (0.95 + 0.05 * Math.sin(t * 5.1 + i * 2.3));
    },
    dispose() {
      for (const m of pools) m.geometry.dispose();
      pool.dispose();
      release(group);
      group.removeFromParent();
    },
  };
}
