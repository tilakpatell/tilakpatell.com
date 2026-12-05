// What moves in the air, drawn from ./skyLife.js's rules:
//
//   - the birds, every flock in two instanced draws (the bodies, the wings,
//     each wing turned on its own so they beat), coloured by kind: grey
//     pigeons, dark starlings, white gulls; drawn a little over life size so
//     a flock reads from a street away; gone to roost at night;
//   - the news helicopter, the Meshy model in the repo (public/models/
//     invincible/heli.glb, CAST.heli), a blurred disc for its rotor, its
//     lights, and at night a searchlight down onto the streets;
//   - two airliners (one on the low tier) on ./jet.js's own model, its
//     contrails drawn out long behind them;
//   - the blimp, built in code: its envelope wears a made-up cola's name
//     both sides, lit from inside at night; its middle is a solid in the
//     map's grid (./waterLife.js's `addSolid`), carried along with it.
//
// None of it in the burnt city (nobody flies there); in the mirror city the
// blimp holds still (the mirror copies a solid once, as it finds it).
//
//   createSkyLife(world, { tier }) → { group, sky, update(dt, { hero, speed, night, dim, hold, follow }), focus(what), dispose() }

import * as THREE from 'three';
import { loadFigure } from '../../../lib/three/rig';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { CAST, asset } from '../cast';
import { buildJet } from './jet';
import { BLIMP, BLIMP_CORE, airlinerAt, blimpAt, heliAt, newSky, stepSky } from './skyLife';
import { addSolid, moveSolid, skierAt } from './waterLife';
import { WATER_Y } from './map';

// a colour pushed past 1, for the bloom to take; a texture drawn on a canvas; parts
// merged a mesh per material (the HQ kit's helpers, kept here: worlds are islands)
const hot = (hex, k) => new THREE.Color(hex).multiplyScalar(k);
function canvasTexture(w, h, draw) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}
class PartBuilder {
  parts = {};
  add(key, geo, { p = [0, 0, 0], r = [0, 0, 0], s = [1, 1, 1] } = {}) {
    const g = geo.index ? geo.toNonIndexed() : geo;
    g.scale(...s).rotateX(r[0]).rotateY(r[1]).rotateZ(r[2]).translate(...p);
    for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(k)) g.deleteAttribute(k);
    (this.parts[key] ??= []).push(g);
  }
  build(materials) {
    const group = new THREE.Group();
    for (const [k, list] of Object.entries(this.parts)) {
      const mesh = new THREE.Mesh(mergeGeometries(list, false), materials[k]);
      mesh.name = k;
      group.add(mesh);
      for (const g of list) g.dispose();
    }
    return group;
  }
}

const KIND = {
  pigeon: { size: 0.75, body: 0x4f555e, wing: 0x666d77 },
  starling: { size: 0.6, body: 0x1d1f23, wing: 0x26282d },
  gull: { size: 1.2, body: 0xf2f2ee, wing: 0xd2d5d8 },
};
// a bird's body, nose to +z, a little over half a metre long at size 1
function birdBody() {
  const v = [0, 0, 0.32, 0.07, 0, 0, -0.07, 0, 0, 0, 0.06, 0.02, 0, -0.05, 0.02, 0, 0.01, -0.3];
  const f = [0, 1, 3, 0, 3, 2, 0, 4, 1, 0, 2, 4, 5, 3, 1, 5, 2, 3, 5, 1, 4, 5, 4, 2];
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3));
  g.setIndex(f);
  // the tail's fan
  const t = new THREE.BufferGeometry();
  t.setAttribute('position', new THREE.Float32BufferAttribute([0, 0.01, -0.22, 0.09, 0.01, -0.42, -0.09, 0.01, -0.42], 3));
  t.setIndex([0, 1, 2]);
  const both = new THREE.BufferGeometry();
  const a = g.toNonIndexed();
  const b = t.toNonIndexed();
  const pos = new Float32Array([...a.attributes.position.array, ...b.attributes.position.array]);
  both.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  both.computeVertexNormals();
  return both;
}
// one wing, its root at the body (x 0) out to its tip (x +0.6), swept back
function birdWing() {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0.1, 0.62, 0, -0.12, 0, 0, -0.1, 0.3, 0, 0.06, 0.62, 0, -0.12, 0, 0, 0.1], 3));
  g.computeVertexNormals();
  return g;
}

export function createSkyLife(world, { tier = 'medium' } = {}) {
  const small = tier === 'low';
  const group = new THREE.Group();
  group.name = 'sky-life';
  const owned = [];
  const sky = newSky(world, { birds: small ? 110 : tier === 'medium' ? 170 : 240, seed: world.seed });
  const M4 = new THREE.Matrix4();
  const Q = new THREE.Quaternion();
  const QW = new THREE.Quaternion();
  const QT = new THREE.Quaternion();
  const E = new THREE.Euler(0, 0, 0, 'YXZ');
  const P = new THREE.Vector3();
  const S = new THREE.Vector3();
  const C = new THREE.Color();
  const Z = new THREE.Vector3(0, 0, 1);

  // ── the birds ──
  const n = sky.flocks.reduce((a, f) => a + f.birds.length, 0);
  const birdMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.85, side: THREE.DoubleSide });
  const bodyGeo = birdBody();
  const wingGeo = birdWing();
  owned.push(birdMat, bodyGeo, wingGeo);
  const bodies = new THREE.InstancedMesh(bodyGeo, birdMat, n);
  const wings = new THREE.InstancedMesh(wingGeo, birdMat, n * 2);
  for (const m of [bodies, wings]) {
    m.name = 'birds';
    m.frustumCulled = false;
    m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    group.add(m);
  }
  {
    let i = 0;
    for (const f of sky.flocks)
      for (let k = 0; k < f.birds.length; k++, i++) {
        bodies.setColorAt(i, C.set(KIND[f.kind].body));
        wings.setColorAt(i * 2, C.set(KIND[f.kind].wing));
        wings.setColorAt(i * 2 + 1, C.set(KIND[f.kind].wing));
      }
  }
  function drawBirds() {
    let i = 0;
    for (const f of sky.flocks) {
      const size = KIND[f.kind].size * 2.3; // (over life size: a flock reads from a street away)
      for (const b of f.birds) {
        const h = Math.hypot(b.v[0], b.v[2]);
        E.set(-Math.atan2(b.v[1], Math.max(0.1, h)) * 0.6, Math.atan2(b.v[0], b.v[2]), 0);
        Q.setFromEuler(E);
        S.setScalar(size);
        bodies.setMatrixAt(i, M4.compose(P.set(b.p[0], b.p[1], b.p[2]), Q, S));
        // each wing up and down about the body's length
        const a = Math.sin(b.flap) * 0.7 + 0.12;
        for (const s of [1, -1]) {
          QW.setFromAxisAngle(Z, a * s);
          S.set(size * s, size, size);
          wings.setMatrixAt(i * 2 + (s < 0 ? 1 : 0), M4.compose(P, QT.copy(Q).multiply(QW), S));
        }
        i++;
      }
    }
    bodies.instanceMatrix.needsUpdate = true;
    wings.instanceMatrix.needsUpdate = true;
  }

  // ── the helicopter: the model when it comes, a disc for its rotor, its lights ──
  const heli = new THREE.Group();
  heli.name = 'heli';
  group.add(heli);
  const body = new THREE.Group();
  heli.add(body);
  let top = 3; // (the rotor's height over its skids, once the model says)
  loadFigure(asset(CAST.heli.file))
    .then((t) => {
      if (gone) return;
      const m = t.scene.clone(true);
      const bb = new THREE.Box3().setFromObject(m);
      const size = bb.getSize(new THREE.Vector3());
      const k = CAST.heli.h / Math.max(1e-3, size.y);
      m.scale.setScalar(k);
      m.position.set(-((bb.min.x + bb.max.x) / 2) * k, -bb.min.y * k, -((bb.min.z + bb.max.z) / 2) * k);
      // (the model is modelled nose along −x: turned so its nose is +z, as everything else flies)
      const turn = new THREE.Group();
      turn.rotation.y = HELI_TURN;
      turn.add(m);
      m.traverse((o) => {
        if (o.isMesh) o.castShadow = false;
      });
      body.add(turn);
      top = CAST.heli.h * 0.97;
      rotor.position.y = top;
      // (the tail rotor where the model's tail is: its long side, measured)
      const long = Math.max(size.x, size.z) * k;
      tail.position.set(0.35, CAST.heli.h * 0.55, -long / 2 + 0.5);
    })
    .catch(() => {
      // a stand-in: a body, a tail boom and skids, in the station's colours
      const b = new PartBuilder();
      b.add('paint', new THREE.SphereGeometry(1.2, 12, 8), { p: [0, 1.5, 0.6], s: [1, 1, 1.8] });
      b.add('paint', new THREE.CylinderGeometry(0.25, 0.45, 6, 6), { p: [0, 1.8, -3.6], r: [Math.PI / 2, 0, 0] });
      b.add('dark', new THREE.BoxGeometry(0.1, 0.1, 3.4), { p: [0.8, 0.1, 0.4] });
      b.add('dark', new THREE.BoxGeometry(0.1, 0.1, 3.4), { p: [-0.8, 0.1, 0.4] });
      const mats = { paint: new THREE.MeshStandardMaterial({ color: 0x1d6fb8, roughness: 0.4 }), dark: new THREE.MeshStandardMaterial({ color: 0x222428 }) };
      owned.push(...Object.values(mats));
      body.add(b.build(mats));
    });
  // the rotor going round: a soft disc, darker at its rim
  const discTex = canvasTexture(128, 128, (x, w, h) => {
    const g = x.createRadialGradient(w / 2, h / 2, 4, w / 2, h / 2, w / 2);
    g.addColorStop(0, 'rgba(30,30,34,0.02)');
    g.addColorStop(0.75, 'rgba(30,30,34,0.08)');
    g.addColorStop(0.97, 'rgba(30,30,34,0.16)');
    g.addColorStop(1, 'rgba(30,30,34,0)');
    x.fillStyle = g;
    x.fillRect(0, 0, w, h);
  });
  const discMat = new THREE.MeshBasicMaterial({ map: discTex, transparent: true, depthWrite: false, side: THREE.DoubleSide });
  const rotor = new THREE.Mesh(new THREE.CircleGeometry(5.4, 24).rotateX(-Math.PI / 2), discMat);
  rotor.position.y = top;
  const tail = new THREE.Mesh(new THREE.CircleGeometry(0.9, 12).rotateY(Math.PI / 2), discMat);
  tail.position.set(0.35, 2.0, -7.6);
  heli.add(rotor, tail);
  owned.push(discTex, discMat, rotor.geometry, tail.geometry);
  // its lights: a red beacon blinking on top, red and green either side, a white one at the tail
  const lamp = (c, p, r = 0.18) => {
    const m = new THREE.Mesh(new THREE.IcosahedronGeometry(r, 0), new THREE.MeshBasicMaterial({ color: hot(c, 4), toneMapped: false }));
    m.position.set(...p);
    owned.push(m.geometry, m.material);
    heli.add(m);
    return m;
  };
  const beacon = lamp(0xff2a2a, [0, 3.35, -0.6], 0.2);
  lamp(0xff2a2a, [-1.0, 1.6, 0.4]);
  lamp(0x2aff6a, [1.0, 1.6, 0.4]);
  const strobe = lamp(0xffffff, [0, 2.2, -7.9], 0.15);
  // the searchlight at night: a pale cone down ahead of it
  const beamMat = new THREE.MeshBasicMaterial({ color: 0xfff1d0, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide });
  const beam = new THREE.Mesh(new THREE.ConeGeometry(22, 190, 16, 1, true).translate(0, -95, 0), beamMat);
  beam.position.set(0, 0.6, 2);
  beam.rotation.x = -0.55;
  beam.visible = false;
  heli.add(beam);
  owned.push(beamMat, beam.geometry);

  // ── the airliners, on ./jet.js's model ──
  const liners = (small ? [0] : [0, 1]).map((i) => {
    const j = buildJet();
    j.group.name = 'airliner';
    // (their contrails four times the length: up there they hang a long way back)
    j.group.traverse((o) => {
      if (o.isMesh && o.material?.isShaderMaterial) o.scale.z = 4;
    });
    group.add(j.group);
    return { i, group: j.group };
  });

  // ── the blimp ──
  const blimp = (() => {
    const tex = canvasTexture(512, 1024, (x, w, h) => {
      // around the envelope is across (from the belly, up the right side, over the top, down the left); along it is down, nose at the top
      x.fillStyle = '#f3f1ea';
      x.fillRect(0, 0, w, h);
      x.fillStyle = '#c8202f';
      for (const u of [0.5]) x.fillRect(w * u - w * 0.03, 0, w * 0.06, h);
      x.fillStyle = '#1f3f8a';
      x.fillRect(0, h * 0.92, w, h * 0.08);
      x.fillRect(0, 0, w, h * 0.03);
      x.font = '800 96px system-ui, sans-serif';
      x.textAlign = 'center';
      x.textBaseline = 'middle';
      for (const [u, rot] of [
        [0.25, Math.PI / 2],
        [0.75, -Math.PI / 2],
      ]) {
        x.save();
        x.translate(w * u, h * 0.47);
        x.rotate(rot);
        x.fillStyle = '#c8202f';
        x.fillText(BLIMP.name, 0, 0);
        x.restore();
      }
    });
    const b = new PartBuilder();
    // (the envelope's seam under its belly: phiStart a quarter round, so the names are each side)
    b.add('env', new THREE.SphereGeometry(1, 32, 16, Math.PI / 2).rotateX(Math.PI / 2), { s: [8.5, 8.5, 31] });
    for (const a of [0, Math.PI / 2, Math.PI, -Math.PI / 2]) {
      // (root along the envelope, the fin's back edge squared off: turned so the root runs aft from z −19)
      const fin = new THREE.Shape([new THREE.Vector2(0, 0), new THREE.Vector2(9, 0), new THREE.Vector2(9, 6), new THREE.Vector2(5, 6)]);
      const g = new THREE.ExtrudeGeometry(fin, { depth: 0.35, bevelEnabled: false }).translate(0, 0, -0.17).rotateY(Math.PI / 2).translate(0, 4.4, -19);
      b.add('fin', g.rotateZ(a));
    }
    b.add('gondola', new THREE.BoxGeometry(2.6, 2.2, 10), { p: [0, -9.2, 3] });
    b.add('glass', new THREE.BoxGeometry(2.64, 0.8, 8), { p: [0, -8.9, 3.4] });
    for (const s of [-1, 1]) b.add('gondola', new THREE.CylinderGeometry(0.7, 0.6, 2.2, 10), { p: [s * 2.6, -8.6, 0.5], r: [Math.PI / 2, 0, 0] });
    const mats = {
      env: new THREE.MeshStandardMaterial({ map: tex, roughness: 0.55, emissive: 0xffffff, emissiveMap: tex, emissiveIntensity: 0 }),
      fin: new THREE.MeshStandardMaterial({ color: 0xc8202f, roughness: 0.5 }),
      gondola: new THREE.MeshStandardMaterial({ color: 0xe9e7e0, roughness: 0.45 }),
      glass: new THREE.MeshStandardMaterial({ color: 0x14191f, roughness: 0.15, metalness: 0.6 }),
    };
    owned.push(tex, ...Object.values(mats));
    const g = b.build(mats);
    g.name = 'blimp';
    const tip = lamp(0xff2a2a, [0, 0, 0], 0.4);
    heli.remove(tip);
    tip.position.set(0, 8.6, 0);
    g.add(tip);
    group.add(g);
    return { group: g, env: mats.env, tip };
  })();
  const blimpSolid = addSolid(world, { solid: 'blimp', x0: 0, x1: 1, z0: 0, z1: 1, y0: -2000, y1: -1999 });
  const NOWHERE = { x0: 0, x1: 1, z0: 0, z1: 1, y0: -2000, y1: -1999 };

  let gone = false;
  let t = 0;
  let tBlimp = 0;
  let wasDim = 'home';
  return {
    group,
    sky,
    update(dt, { hero = null, speed = 0, night = 0, dim = null, hold = false, follow = null } = {}) {
      const d = dim ?? { id: 'home', mirror: false };
      const step = hold ? 0 : dt;
      t += step; // (on the water's clock, step for step: ./waterLifeKit.js's, for `focus`)
      group.visible = d.id !== 'burnt';
      if (!group.visible) {
        if (wasDim !== d.id) moveSolid(world, blimpSolid, NOWHERE);
        wasDim = d.id;
        return [];
      }
      wasDim = d.id;
      if (!d.mirror) tBlimp += step;
      // the rules see him where the map has him (the mirror city's groups are drawn reflected in x)
      const at = hero ? [d.mirror ? -hero[0] : hero[0], hero[1], hero[2]] : null;
      const ev = stepSky(sky, { hero: at, speed, follow }, step);
      // the birds roost at night
      const roost = night > 0.6;
      bodies.visible = wings.visible = !roost;
      if (!roost) drawBirds();
      // the helicopter on its ring
      const h = heliAt(sky);
      heli.position.set(...h.p);
      E.set(0.08, h.yaw, -h.bank);
      heli.quaternion.setFromEuler(E);
      beacon.visible = Math.sin(t * 6) > 0.3;
      strobe.visible = Math.sin(t * 9 + 1) > 0.85;
      beam.visible = night > 0.35;
      beamMat.opacity = 0.07 * night;
      // the airliners on their lines
      for (const L of liners) {
        const a = airlinerAt(L.i, t);
        L.group.position.set(...a.p);
        L.group.lookAt(a.p[0] + a.dir[0], a.p[1] + a.dir[1], a.p[2] + a.dir[2]);
      }
      // the blimp, and its middle in the map's grid
      const bl = blimpAt(tBlimp);
      blimp.group.position.set(...bl.p);
      blimp.group.rotation.set(0, bl.yaw, 0);
      blimp.env.emissiveIntensity = night * 0.45;
      blimp.tip.visible = Math.sin(t * 3) > 0;
      if (!d.mirror) {
        const [hx, hy, hz] = BLIMP_CORE;
        moveSolid(world, blimpSolid, { x0: bl.p[0] - hx, x1: bl.p[0] + hx, z0: bl.p[2] - hz, z1: bl.p[2] + hz, y0: bl.p[1] - hy, y1: bl.p[1] + hy });
      }
      return ev;
    },
    // where something is, for a shot to frame it: { p, v } (p, v with x, y, z)
    focus(what) {
      if (what === 'heli') {
        const h = heliAt(sky);
        return { p: new THREE.Vector3(...h.p), v: new THREE.Vector3(Math.sin(h.yaw), 0, Math.cos(h.yaw)) };
      }
      if (what === 'birds' || what === 'gulls') {
        // (the first flock, the pigeons; or the river's gulls, whose ring stays over the open water)
        const f = what === 'gulls' ? sky.flocks.find((q) => q.kind === 'gull') : sky.flocks[0];
        return { p: new THREE.Vector3(...f.mid), v: new THREE.Vector3(f.v[0], 0, f.v[2]) };
      }
      if (what === 'skier') {
        // (the water's, framed from here for the shots: the skier where the rules have it at the sky's clock)
        const k = skierAt(t);
        return { p: new THREE.Vector3(k.x, WATER_Y + 1, k.z), v: new THREE.Vector3(Math.sin(k.yaw), 0, Math.cos(k.yaw)) };
      }
      if (what === 'blimp') {
        const b = blimpAt(tBlimp);
        return { p: new THREE.Vector3(...b.p), v: new THREE.Vector3(Math.sin(b.yaw), 0, Math.cos(b.yaw)) };
      }
      return null;
    },
    dispose() {
      gone = true;
      group.removeFromParent();
      moveSolid(world, blimpSolid, NOWHERE);
      for (const m of [bodies, wings]) m.dispose();
      for (const L of liners)
        L.group.traverse((o) => {
          if (!o.isMesh) return;
          o.geometry.dispose();
          o.material.map?.dispose();
          o.material.dispose();
        });
      blimp.group.traverse((o) => o.isMesh && o.geometry.dispose());
      for (const o of owned) o.dispose();
    },
  };
}
// the model's nose, turned to +z (measured from the model: see the hand-off)
const HELI_TURN = Math.PI / 2;
