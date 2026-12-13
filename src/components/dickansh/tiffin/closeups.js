// The food alive at each kitchen station, drawn from its station's view()
// (./stations/*.js) every frame: the dosa poured, spread thin and lacy,
// browning, topped and folded on the iron tawa; the idlis rising in their
// moulds under the steamer's lid; the vadas, punugulu, bajjis and pooris
// bobbing and browning in the kadai's shimmering oil, turned and lifted on
// the slotted spoon; the stove's pot filling as the recipe goes in, stirred
// and simmering (the biryani's handi sealed with dough); the plates on
// the plating table's serving tray (./servingtray.js); the coffee poured from the brass filter into the
// tumbler and pulled to a froth. Steam and bubbles from ./closefx.js.
//
// createCloseups(food) → { tawa, steamer, fryer, stove, plating, coffee },
//   each (dishId) → { group, update(view, dt, t), pick?(ray) (the fryer's: a
//   piece's id under the pointer), dispose() }.
// A group's origin is its station's worktop, at the middle; the house's
// burner (./house.js) stands BURNER high under the tawa, the steamer, the
// kadai and the stove's pot, so each of those sits on it.

import * as THREE from 'three';
import { BATTERS } from '../dosa/rules';
import { createBoard } from './board';
import { STUFF } from './potstuff';
import { bubbles, ironDisc, ladleMesh, latheOf, puffs, spoonMesh, trackOf } from './closefx';
import { makeDosa, makeUttapam } from './dosasheet';
import { clamp01, discGeo, foodMat, lumpy, metal, smooth, sprinkle, VESSELS, vesselGeo } from './foodkit';
import { piece } from './pieces';
import { BURNER, boardAt } from './spots';
import { createServingTray } from './servingtray';
import { drinkGeo, sideTex } from './sides';
import { normalsInPlace } from './normals';

export { BURNER };

const TAU = Math.PI * 2;
const ease = (from, to, dt, k = 6) => from + (to - from) * (1 - Math.exp(-k * dt));

export function createCloseups(food) {
  const kit = food.kit;

  // ── the tawa ──
  function tawa(dishId) {
    const { track, dispose } = trackOf(kit);
    const group = new THREE.Group();
    const T = 0.012;
    const pan = new THREE.Group();
    pan.position.y = BURNER;
    group.add(pan);
    pan.add(ironDisc(kit, 0.25, T));
    const oil = new THREE.Mesh(track(new THREE.CircleGeometry(0.2, 64).rotateX(-Math.PI / 2)), track(new THREE.MeshPhysicalMaterial({ color: 0xe0b860, transparent: true, opacity: 0.06, roughness: 0.05, clearcoat: 1, depthWrite: false })));
    oil.position.y = T + 0.0003;
    pan.add(oil);
    const top = new THREE.Group();
    top.position.y = T + 0.0008;
    pan.add(top);
    const uttapam = dishId === 'onion_uttapam';
    // the batter as it's poured, before the ladle spreads it: a soft mound
    const puddle = new THREE.Mesh(track(new THREE.SphereGeometry(1, 48, 16, 0, TAU, 0, Math.PI / 2)), track(new THREE.MeshPhysicalMaterial({ color: 0xf0e2bc, roughness: 0.22, clearcoat: 0.6 })));
    puddle.castShadow = true;
    top.add(puddle);
    const R = uttapam ? 0.1 : 0.2;
    let made = null;
    let mix = null;
    const make = (m) => {
      made?.dispose();
      if (made) top.remove(made.group);
      made = uttapam ? makeUttapam(kit, { R, brown: 0, toppings: ['onion', 'tomato', 'chilli'] }) : makeDosa(kit, { batter: m, R, brown: 0, live: true, holes: 0 });
      top.add(made.group);
      puddle.material.color.set(BATTERS[m]?.color ?? '#f0e2bc').multiplyScalar(0.86);
      mix = m;
    };
    const steam = puffs(kit, 60, { size: 0.07, rise: 0.12, life: 2.2, alpha: 0.18 });
    group.add(steam.points);
    // (an uttapam's bubbles, rising through it until they set and it's turned)
    const bub = bubbles(kit, 40, { color: 0xf6ead0, size: 0.004 });
    top.add(bub.mesh);
    const s = { fold: null, p: 0, flip: 0, oil: 0 };
    return {
      group,
      update(v, dt, t) {
        const m = v.mix ?? 'rice';
        if (!made || m !== mix) make(m);
        const on = (v.batter ?? 0) > 0.001;
        const r = Math.max(0.0001, v.radius ?? 0);
        const spread = clamp01(v.spread ?? 0);
        made.group.visible = on;
        // the puddle: thick in the middle as it's poured, flattened away as it's spread
        const pr = Math.max(0.02, r * (0.95 - spread * 0.5));
        puddle.visible = on && spread < 0.98;
        puddle.scale.set(pr, (uttapam ? 0.012 : 0.007) * Math.sqrt(clamp01(v.batter)) * (1 - spread) + 0.0008, pr);
        if (uttapam) {
          made.group.scale.set(r / R, 0.35 + 0.65 * spread, r / R);
          made.set({ brown: v.flipped ? v.brown : Math.min(v.brown ?? 0, 0.3) });
          made.group.children[2].visible = (v.toppings ?? []).length > 0;
        } else {
          made.group.scale.setScalar(r / R);
          // (a fold under way follows the hand; let go, it goes on over, or falls back open)
          const shape = (f) => (f === 'roll' ? (m === 'rava' ? 'lacy' : 'roll') : f === 'half' && v.filling ? 'halfFilled' : f);
          const fold = v.folding ? shape(v.folding.fold) : v.folded ? shape(v.folded) : null;
          if (fold && fold !== s.fold) {
            const half = s.fold === 'half' || s.fold === 'halfFilled';
            // (a half folded again: a triangle's first half is the half; a triangle let go of, the half again)
            s.p = half && fold === 'triangle' ? s.p * 0.5 : s.fold === 'triangle' && fold !== 'triangle' ? Math.min(1, s.p * 2) : s.fold ? 0 : s.p;
            s.fold = fold;
          }
          const goal = v.folding ? v.folding.p : v.folded ? 1 : 0;
          s.p = v.folding ? ease(s.p, goal, dt, 18) : goal > s.p ? Math.min(goal, s.p + dt / 0.6) : Math.max(goal, s.p - dt / 0.35);
          if (!fold && s.p <= 0) s.fold = null;
          made.group.rotation.y = v.foldYaw ?? 0;
          const toppings = [...(v.toppings ?? []), ...(v.filling ? [v.filling] : [])];
          made.set({ brown: v.brown ?? 0, toppings, holes: Math.pow(spread, 1.6) * 0.9, wet: 1 - clamp01((v.brown ?? 0) * 3), fold: s.fold, p: v.folding ? s.p : smooth(0, 1, s.p) });
        }
        // turned over: the browned face comes up
        s.flip = ease(s.flip, v.flipped ? 1 : 0, dt, 8);
        made.group.rotation.x = s.flip * Math.PI;
        // (a fold moves the dosa to one side of where it lay: drawn back to the middle)
        // (a triangle is a half first, then folded again: drawn back to the middle the same way)
        const k = uttapam ? 0 : r / R;
        const q = v.folding ? clamp01(s.p) : smooth(0, 1, s.p);
        const shift = s.fold === 'triangle' ? (q <= 0.5 ? [0, (-R / 2) * (q / 0.5)] : [(-R / 2) * ((q - 0.5) / 0.5), -R / 2]) : ({ roll: [0, -R], lacy: [0, -R], half: [0, -R / 2], halfFilled: [0, -R / 2] }[s.fold] ?? [0, 0]).map((x) => x * q);
        // (turned with the sheet: its fold comes from the edge that was grabbed)
        const yaw = uttapam ? 0 : (v.foldYaw ?? 0);
        const [cy, sy] = [Math.cos(yaw), Math.sin(yaw)];
        made.group.position.x = (shift[0] * cy + shift[1] * sy) * k;
        made.group.position.z = (-shift[0] * sy + shift[1] * cy) * k;
        made.group.position.y = Math.sin(s.flip * Math.PI) * 0.06 + (s.flip > 0.5 ? (uttapam ? 0.012 * made.group.scale.y : 0.0015) : 0);
        oil.visible = on;
        oil.scale.setScalar(Math.min(1.2, (r * 1.15) / 0.2));
        // oiled round its edge: the oil runs gold and sizzles up
        s.oil = ease(s.oil, v.oiled ? 1 : 0, dt, 3);
        oil.material.opacity = 0.06 + 0.3 * s.oil;
        bub.mesh.position.y = 0.012 * made.group.scale.y;
        bub.update(dt, uttapam && !v.flipped ? (v.bubbles ?? 0) * 30 : 0, () => {
          const a = Math.random() * TAU;
          const d = Math.sqrt(Math.random()) * r * 0.85;
          return [Math.cos(a) * d, Math.sin(a) * d];
        });
        const hot = on && !v.folded ? 1 - clamp01((v.brown ?? 0) - 0.6) : 0;
        steam.emit(dt, hot * 10 + (v.oiled ? (1 - s.oil) * 40 : 0), () => {
          const a = Math.random() * TAU;
          const d = Math.sqrt(Math.random()) * r * 0.8;
          return [Math.cos(a) * d, BURNER + T + 0.01, Math.sin(a) * d];
        });
        steam.update(dt, t);
      },
      dispose() {
        made?.dispose();
        steam.dispose();
        bub.dispose();
        dispose();
      },
    };
  }

  // ── the idli steamer: a pot, a tray of four moulds on its rod, the lid ──
  function steamer() {
    const { track, dispose } = trackOf(kit);
    const alu = metal(kit, 'alu');
    const group = new THREE.Group();
    const base = new THREE.Group();
    base.position.y = BURNER;
    group.add(base);
    const PH = 0.12; // the tray's height over the pot's foot
    const pot = new THREE.Mesh(
      track(
        latheOf([
          [0, 0],
          [0.115, 0],
          [0.125, 0.008],
          [0.128, PH - 0.01],
          [0.132, PH],
          [0.128, PH + 0.002],
          [0.124, PH - 0.01],
          [0.121, 0.012],
          [0, 0.012],
        ]),
      ),
      alu,
    );
    base.add(pot);
    // the tray: a disc with four holes and a cup under each
    const tray = new THREE.Group();
    tray.position.y = PH - 0.004;
    base.add(tray);
    const CUP = 0.036;
    const at = [0, 1, 2, 3].map((i) => [Math.cos((i / 4) * TAU + Math.PI / 4) * 0.058, Math.sin((i / 4) * TAU + Math.PI / 4) * 0.058]);
    const cupGeo = track(new THREE.SphereGeometry(CUP, 32, 10, 0, TAU, Math.PI / 2, Math.PI / 2).scale(1, 0.62, 1));
    const cupMat = track(alu.clone());
    cupMat.side = THREE.DoubleSide;
    const idlis = at.map(([x, z], i) => {
      const cup = new THREE.Mesh(cupGeo, cupMat);
      cup.position.set(x, 0.0005, z);
      tray.add(cup);
      const p = piece(kit, 'idli', { live: true, seed: i + 1, cooked: 0 });
      p.group.position.set(x, -CUP * 0.62 + 0.002, z);
      tray.add(p.group);
      return p;
    });
    const rod = new THREE.Mesh(track(new THREE.CylinderGeometry(0.006, 0.006, 0.16, 12)), alu);
    rod.position.y = 0.07;
    tray.add(rod);
    // the tray's face, cut round each cup's mouth
    const face = new THREE.Mesh(
      track(
        (() => {
          const sh = new THREE.Shape();
          sh.absarc(0, 0, 0.118, 0, TAU, false);
          for (const [x, z] of at) {
            const h = new THREE.Path();
            h.absarc(x, -z, CUP, 0, TAU, true);
            sh.holes.push(h);
          }
          const hub = new THREE.Path();
          hub.absarc(0, 0, 0.007, 0, TAU, true);
          sh.holes.push(hub);
          return new THREE.ShapeGeometry(sh, 48).rotateX(-Math.PI / 2);
        })(),
      ),
      alu,
    );
    face.position.y = 0.001;
    tray.add(face);
    const lid = new THREE.Mesh(
      track(
        latheOf([
          [0, 0.075],
          [0.012, 0.075],
          [0.012, 0.062],
          [0.05, 0.055],
          [0.1, 0.03],
          [0.132, 0.004],
          [0.134, 0],
          [0.13, 0],
          [0.128, 0.004],
          [0.098, 0.028],
          [0, 0.052],
        ]),
      ),
      alu,
    );
    base.add(lid);
    const steam = puffs(kit, 80, { size: 0.09, rise: 0.18, life: 2.4, alpha: 0.22 });
    group.add(steam.points);
    const s = { lid: 0 };
    return {
      group,
      update(v, dt, t) {
        const cooked = clamp01(v.cooked ?? 0);
        (v.moulds ?? []).forEach((fill, i) => {
          const p = idlis[i];
          if (!p) return;
          p.group.visible = fill > 0.01;
          const rise = 1 + cooked * 0.35;
          p.group.scale.set(0.9 * Math.min(1, 0.6 + fill * 0.5), Math.max(0.05, fill) * 0.95 * rise, 0.9 * Math.min(1, 0.6 + fill * 0.5));
          p.set({ cooked });
        });
        s.lid = ease(s.lid, v.lid ? 0 : 1, dt, 5);
        lid.position.set(s.lid * 0.22, PH + 0.002 + s.lid * 0.12, 0);
        lid.rotation.z = -s.lid * 0.6;
        lid.visible = s.lid < 0.98;
        const amt = clamp01(v.steam ?? 0);
        steam.emit(dt, amt * 18, () => {
          if (v.lid) {
            const a = Math.random() * TAU;
            return [Math.cos(a) * 0.13, BURNER + PH + 0.01, Math.sin(a) * 0.13];
          }
          const [x, z] = at[Math.floor(Math.random() * 4)];
          return [x, BURNER + PH + 0.02, z];
        });
        steam.update(dt, t);
      },
      dispose() {
        for (const p of idlis) p.dispose();
        steam.dispose();
        dispose();
      },
    };
  }

  // ── the fryer: a black iron kadai of oil ──
  function fryer(dishId = 'medu_vada') {
    const { track, dispose } = trackOf(kit);
    const group = new THREE.Group();
    const OIL = 0.1; // the oil's surface over the kadai's foot
    const pan = new THREE.Group();
    pan.position.y = BURNER;
    group.add(pan);
    const prof = [];
    for (let i = 0; i <= 16; i++) {
      const a = (i / 16) * Math.PI * 0.5;
      prof.push([Math.sin(a) * 0.22, 0.155 - Math.cos(a) * 0.155]);
    }
    const inner = prof
      .slice()
      .reverse()
      .map(([r, y]) => [Math.max(0, r - 0.005), y + 0.004]);
    const kadai = new THREE.Mesh(track(latheOf([...prof, [0.226, 0.157], [0.222, 0.16], ...inner])), metal(kit, 'blackiron'));
    kadai.castShadow = kadai.receiveShadow = true;
    pan.add(kadai);
    for (const sx of [-1, 1]) {
      const h = new THREE.Mesh(track(new THREE.TorusGeometry(0.03, 0.006, 8, 20, Math.PI)), metal(kit, 'blackiron'));
      h.position.set(sx * 0.232, 0.15, 0);
      h.rotation.set(Math.PI / 2, 0, sx > 0 ? -Math.PI / 2 : Math.PI / 2);
      pan.add(h);
    }
    // the oil: a disc of rings, rippled about each piece
    const rOil = Math.sqrt(0.155 ** 2 - (0.155 - OIL) ** 2) * (0.22 / 0.155) - 0.004;
    const oilGeo = track(discGeo(kit).clone());
    const oilMat = track(new THREE.MeshPhysicalMaterial({ color: 0x9a6418, roughness: 0.0, metalness: 0.1, clearcoat: 1, clearcoatRoughness: 0.0, transparent: true, opacity: 0.62, emissive: 0x2a1404, emissiveIntensity: 0.5 }));
    const oil = new THREE.Mesh(oilGeo, oilMat);
    oil.scale.set(rOil, 1, rOil);
    oil.position.y = OIL;
    oil.receiveShadow = true;
    pan.add(oil);
    const flat = oilGeo.attributes.position.array.slice();
    const EM = 16; // (pieces in the oil at most whose ripples are drawn)
    const em = new Float32Array(EM * 3);
    let ne = 0;
    const bub = bubbles(kit, 140, { color: 0xffe8a0 });
    oil.add(bub.mesh);
    bub.mesh.scale.set(1 / rOil, 1, 1 / rOil);
    // the slotted spoon
    const spoon = spoonMesh(kit);
    spoon.position.set(0.05, OIL + 0.13, 0.03);
    spoon.rotation.y = -0.4;
    pan.add(spoon);
    const pieces = [];
    const s = { lift: 0, flips: [] };
    return {
      group,
      // the piece under the pointer, to be taken (turned or lifted) by a click
      pick(ray) {
        for (const h of ray.intersectObjects(pieces.map((p) => p.group).filter((g) => g.visible), true)) {
          for (let o = h.object; o; o = o.parent) if (o.userData.piece) return o.userData.piece;
        }
        return null;
      },
      update(v, dt, t) {
        const list = v.pieces ?? [];
        // (each piece drawn as its own dish: a new one, or one of another kind in its place, is made afresh)
        list.forEach((pv, i) => {
          const kind = pv.kind ?? dishId;
          if (pieces[i]?.kind === kind) return;
          if (pieces[i]) {
            pan.remove(pieces[i].group);
            pieces[i].dispose();
          }
          const p = piece(kit, kind, { live: true, seed: i + 1, brown: [0, 0] });
          p.kind = kind;
          p.group.userData.piece = `p${i}`; // (clicked, it's turned, ./worksets.js)
          pan.add(p.group);
          pieces[i] = p;
          s.flips[i] = Math.PI;
        });
        s.lift = ease(s.lift, v.lifted ? 1 : 0, dt, 4);
        spoon.visible = s.lift > 0.02;
        const n = list.length;
        const ring = n > 1 ? Math.min(rOil * 0.55, 0.03 + n * 0.012) : 0;
        // (each piece's place in the oil and its reach, written into one array made with the
        // kadai: this ran every frame, and its arrays and destructurings, one a vertex for each
        // piece, were the Tiffin House's biggest garbage, about 274 KB a step)
        ne = 0;
        for (let i = 0; i < pieces.length; i++) {
          const p = pieces[i];
          const pv = list[i];
          // (one lifted out on its own is gone to the plate)
          p.group.visible = !!pv && !(pv.out && !v.lifted);
          if (!pv || !p.group.visible) continue;
          p.set({ brown: pv.brown });
          s.flips[i] = ease(s.flips[i], pv.up ? Math.PI : 0, dt, 7);
          const a = (i / Math.max(1, n)) * TAU + 0.3;
          const h = p.size[1];
          const bob = Math.sin(t * 2.4 + i * 1.7) * 0.0015;
          const ix = Math.cos(a) * ring;
          const iy = OIL - h * 0.2 + bob;
          const iz = Math.sin(a) * ring;
          const sx = spoon.position.x + Math.cos(a) * ring * 0.45;
          const sy = spoon.position.y + h * 0.5 + 0.004;
          const sz = spoon.position.z + Math.sin(a) * ring * 0.45;
          p.group.position.set(ix + (sx - ix) * s.lift, iy + (sy - iy) * s.lift, iz + (sz - iz) * s.lift);
          p.group.rotation.set(s.flips[i] + Math.sin(t * 1.3 + i) * 0.04, a * 0.7, Math.sin(t * 1.7 + i) * 0.04);
          const puff = p.kind === 'poori' ? 0.45 + 0.55 * clamp01(pv.puff ?? 0) : 1;
          p.group.scale.set(1, puff, 1);
          if (ne < EM) {
            em[ne * 3] = ix;
            em[ne * 3 + 1] = iz;
            em[ne * 3 + 2] = Math.max(p.size[0], p.size[2]) * 0.5;
            ne++;
          }
        }
        // ripples round each piece, and a slow shimmer everywhere
        const pos = oilGeo.attributes.position;
        const frying = v.inOil && ne > 0;
        const xyz = pos.array;
        for (let i = 0; i < pos.count; i++) {
          const x = flat[i * 3] * rOil;
          const z = flat[i * 3 + 2] * rOil;
          let y = Math.sin(x * 40 + t * 1.3) * Math.sin(z * 37 - t * 1.1) * 0.0004;
          if (frying) {
            for (let k = 0; k < ne; k++) {
              const d = Math.hypot(x - em[k * 3], z - em[k * 3 + 1]) - em[k * 3 + 2];
              if (d > 0 && d < 0.06) y += Math.sin(d * 260 - t * 14) * 0.0007 * (1 - d / 0.06);
            }
          }
          xyz[i * 3 + 1] = y;
        }
        pos.needsUpdate = true;
        normalsInPlace(oilGeo);
        bub.update(dt, frying ? ne * 40 : 0, () => {
          const k = Math.floor(Math.random() * ne);
          const a = Math.random() * TAU;
          const d = em[k * 3 + 2] * (0.9 + Math.random() * 0.5);
          return [em[k * 3] + Math.cos(a) * d, em[k * 3 + 1] + Math.sin(a) * d];
        });
      },
      dispose() {
        for (const p of pieces) p.dispose();
        bub.dispose();
        dispose();
      },
    };
  }

  // ── the stove: a kadai, or the biryani's handi ──
  // (what each thing looks like in the pot: ./potstuff.js)

  function stove(dishId) {
    const { track, dispose } = trackOf(kit);
    const group = new THREE.Group();
    const handi = dishId === 'biryani';
    const pot = new THREE.Group();
    pot.position.y = BURNER;
    group.add(pot);
    const H = handi ? 0.2 : 0.11;
    const innerR = handi ? (y) => (y < 0.09 ? 0.085 + (y / 0.09) * 0.06 : 0.145 - ((y - 0.09) / 0.11) * 0.04) : (y) => 0.1 + (y / 0.11) * 0.045;
    const outer = handi
      ? [
          [0, 0],
          [0.08, 0],
          [0.12, 0.03],
          [0.15, 0.09],
          [0.135, 0.16],
          [0.11, 0.19],
          [0.115, 0.2],
          [0.122, 0.205],
        ]
      : [
          [0, 0],
          [0.095, 0],
          [0.105, 0.01],
          [0.15, 0.105],
          [0.156, 0.112],
        ];
    const inner = [];
    for (let i = 12; i >= 0; i--) {
      const y = (i / 12) * (H - 0.004) + 0.004;
      inner.push([innerR(y), y]);
    }
    inner.push([0, 0.004]);
    const body = new THREE.Mesh(track(latheOf([...outer, ...inner])), metal(kit, handi ? 'copper' : 'alu'));
    body.castShadow = body.receiveShadow = true;
    pot.add(body);
    if (!handi) {
      for (const sx of [-1, 1]) {
        const h = new THREE.Mesh(track(new THREE.TorusGeometry(0.022, 0.005, 8, 16, Math.PI)), metal(kit, 'alu'));
        h.position.set(sx * 0.16, 0.1, 0);
        h.rotation.set(Math.PI / 2, 0, sx > 0 ? -Math.PI / 2 : Math.PI / 2);
        pot.add(h);
      }
    }
    // what's in it
    const fill = new THREE.Group();
    pot.add(fill);
    const surfMat = track(new THREE.MeshPhysicalMaterial({ color: 0xffffff, roughness: 0.5, clearcoat: 0.5 }));
    const surf = new THREE.Mesh(discGeo(kit, 0.006, 0.003, 7), surfMat);
    surf.receiveShadow = true;
    fill.add(surf);
    const bitsOf = new Map();
    const rMid = innerR(H * 0.5) * 0.8;
    const chickGeo = track(lumpy(new THREE.SphereGeometry(0.018, 28, 18).scale(1.5, 0.6, 1.1), 0.004, 70, 5));
    // the lid, the dough that seals it, the ladle
    const lidR = handi ? 0.125 : 0.158;
    const lid = new THREE.Mesh(
      track(
        latheOf([
          [0, 0.03],
          [0.012, 0.03],
          [0.01, 0.018],
          [lidR * 0.6, 0.014],
          [lidR, 0],
          [lidR - 0.004, 0],
          [0, 0.01],
        ]),
      ),
      metal(kit, handi ? 'copper' : 'alu'),
    );
    lid.position.y = H + 0.003;
    pot.add(lid);
    const dough = new THREE.Mesh(undefined, foodMat(kit, 'dough', { color: 0xe8d6a8, rough: 0.85 }));
    dough.rotation.x = Math.PI / 2;
    dough.position.y = H + 0.004;
    pot.add(dough);
    let sealed = -1;
    const ladle = ladleMesh(kit);
    pot.add(ladle);
    // (what's caught on the bottom while it's stirred: a dark bit, darker as it heats)
    const spotGeo = track(new THREE.CircleGeometry(0.024, 16));
    const spots = Array.from({ length: 8 }, () => {
      const m = new THREE.Mesh(spotGeo, track(new THREE.MeshStandardMaterial({ color: 0x8a5a2a, roughness: 0.9 })));
      m.rotation.x = -Math.PI / 2;
      m.visible = false;
      return m;
    });
    const caught = [new THREE.Color(0x9a6a32), new THREE.Color(0x140a04)];
    const steam = puffs(kit, 70, { size: 0.09, rise: 0.16, life: 2.4, alpha: 0.2 });
    group.add(steam.points);
    const bub = bubbles(kit, 60, { color: 0xffffff });
    fill.add(bub.mesh);
    const col = new THREE.Color();
    const tmp = new THREE.Color();
    const s = { lid: 0, level: 0, key: null };
    // the chopping board, at the worktop's front between the cook and the pot (./board.js)
    const board = createBoard(kit);
    {
      const b = boardAt();
      board.group.position.set(b.x, 0, b.z);
      board.group.rotation.y = b.yaw;
    }
    group.add(board.group);
    return {
      group,
      update(v, dt, t) {
        board.update(v.board, dt);
        const added = v.added ?? [];
        const key = added.join();
        if (key !== s.key) {
          s.key = key;
          // the colour: each thing's by its weight; saffron streaks the rice
          col.set(0x000000);
          let w = 0;
          let wet = 0;
          for (const id of added) {
            const it = STUFF[id] ?? { c: 0x9a8a6a, w: 0.5 };
            if (it.c != null) {
              col.add(tmp.set(it.c).multiplyScalar(it.w));
              w += it.w;
            }
            wet += it.wet ?? 0;
            if (!bitsOf.has(id) && (it.bits || it.chicken || it.chunks || it.saffron)) {
              let g;
              if (it.chicken || it.chunks) {
                // (pieces in the pot: the biryani's chicken, a curry's meat, fish, brinjals or prawns)
                g = new THREE.Group();
                const n = it.n ?? 7;
                for (let i = 0; i < n; i++) {
                  const m = new THREE.Mesh(chickGeo, foodMat(kit, `chunk:${it.chunks ?? 0x8a3414}`, { color: it.chunks ?? 0x8a3414, rough: 0.45, gloss: 0.5 }));
                  const a = i * 2.4;
                  m.position.set(Math.cos(a) * rMid * 0.6 * Math.sqrt(i / n + 0.1), 0.004, Math.sin(a) * rMid * 0.6 * Math.sqrt(i / n + 0.1));
                  m.rotation.y = a;
                  if (it.k) m.scale.set(...it.k);
                  g.add(m);
                }
              } else if (it.saffron) {
                g = sprinkle(kit, [['rice', 400]], { rad: rMid, seed: 77, tilt: 0.35 });
                for (const m of g.children) {
                  for (let i = 0; i < m.count; i++) m.setColorAt(i, tmp.set(i % 3 ? 0xec8a22 : 0xf4c050));
                  m.instanceColor.needsUpdate = true;
                }
              } else g = sprinkle(kit, it.bits, { rad: rMid, seed: id.length * 7 + 3, tilt: 0.5 });
              g.position.y = 0.003;
              fill.add(g);
              bitsOf.set(id, g);
            }
          }
          s.base = w ? col.multiplyScalar(1 / w).clone() : new THREE.Color(0x6a5a40);
          s.wet = wet;
        }
        const cooked = clamp01(v.cooked ?? 0);
        // as it cooks the water goes in: duller, thicker, a touch darker
        surfMat.color.copy(s.base).offsetHSL(0, 0.04 * cooked, -0.08 * cooked);
        surfMat.roughness = s.wet > 1.5 && cooked < 0.5 ? 0.06 : 0.55 - Math.min(0.35, s.wet * 0.1);
        surfMat.clearcoat = s.wet > 0 ? 0.9 - cooked * 0.5 : 0.2;
        s.level = ease(s.level, clamp01(v.level ?? 0), dt, 4);
        const y = 0.004 + s.level * (H - 0.03);
        const r = innerR(y) - 0.002;
        fill.position.y = y;
        surf.scale.set(r, 1, r);
        fill.visible = added.length > 0;
        surf.visible = s.level > 0.005 || added.length > 0;
        for (const g of bitsOf.values()) g.scale.set(r / innerR(H * 0.5), 1, r / innerR(H * 0.5));
        // lid and seal
        s.lid = ease(s.lid, v.lid ? 0 : 1, dt, 5);
        lid.position.set(s.lid * 0.24, H + 0.003 + s.lid * 0.1, 0);
        lid.rotation.z = -s.lid * 0.5;
        lid.visible = s.lid < 0.98;
        const seal = Math.round(clamp01(v.seal ?? 0) * 24) / 24;
        if (seal !== sealed) {
          sealed = seal;
          if (dough.geometry) dough.geometry.dispose();
          dough.geometry = seal > 0 ? new THREE.TorusGeometry(lidR - 0.002, 0.008, 8, 64, seal * TAU) : new THREE.BufferGeometry();
        }
        dough.visible = handi && seal > 0 && s.lid < 0.5;
        // the ladle goes round with the stirring
        const a = v.stir ?? 0;
        ladle.visible = !v.lid && added.length > 0;
        // (its bowl in what's cooking, never through the pot's floor)
        ladle.position.set(Math.cos(a) * r * 0.55, Math.max(y + 0.012, 0.038), Math.sin(a) * r * 0.55);
        ladle.rotation.set(0, -a, 0.3);
        spots.forEach((m, i) => {
          const p = v.spots?.[i];
          if (m.parent !== fill) fill.add(m);
          m.visible = Boolean(p);
          if (!p) return;
          const [q, heat] = p;
          m.position.set(Math.cos(q) * r * 0.55, 0.006, Math.sin(q) * r * 0.55);
          m.scale.setScalar(0.6 + heat * 0.7);
          m.material.color.lerpColors(caught[0], caught[1], heat);
        });
        const boil = !v.lid && s.wet > 0 && v.level > 0 ? cooked * 30 + 6 : 0;
        bub.update(dt, boil, () => {
          const q = Math.random() * TAU;
          const d = Math.sqrt(Math.random()) * 0.85;
          return [Math.cos(q) * d * r, Math.sin(q) * d * r];
        });
        steam.emit(dt, cooked > 0.05 ? (v.lid ? 4 : 12) : 0, () => {
          const q = Math.random() * TAU;
          const d = v.lid ? lidR : Math.random() * r;
          return [Math.cos(q) * d, BURNER + (v.lid ? H + 0.01 : y + 0.01), Math.sin(q) * d];
        });
        steam.update(dt, t);
      },
      dispose() {
        board.dispose();
        dough.geometry?.dispose();
        for (const g of bitsOf.values()) g.traverse((m) => m.isInstancedMesh && kit.release(m));
        steam.dispose();
        bub.dispose();
        dispose();
      },
    };
  }

  // ── the plating table ──
  // ── the plating table: ./servingtray.js ──
  const plating = () => createServingTray(kit, food);

  // ── the coffee counter ──
  function coffee(dishId) {
    const { track, dispose } = trackOf(kit);
    const group = new THREE.Group();
    const chai = dishId === 'irani_chai';
    // the brass filter (two drums, a lid) or the chai's copper pot
    const filter = new THREE.Group();
    filter.position.set(-0.17, 0, -0.04);
    group.add(filter);
    if (chai) {
      const k = new THREE.Mesh(
        track(
          latheOf([
            [0, 0],
            [0.08, 0],
            [0.095, 0.05],
            [0.09, 0.12],
            [0.06, 0.16],
            [0.065, 0.17],
            [0, 0.17],
          ]),
        ),
        metal(kit, 'copper'),
      );
      filter.add(k);
    } else {
      const drum = (y, h, r) => {
        const m = new THREE.Mesh(
          track(
            latheOf([
              [0, y],
              [r - 0.002, y],
              [r, y + 0.003],
              [r, y + h - 0.004],
              [r + 0.003, y + h],
              [0, y + h],
            ]),
          ),
          metal(kit, 'brass'),
        );
        filter.add(m);
      };
      drum(0, 0.09, 0.045);
      drum(0.09, 0.08, 0.044);
      drum(0.17, 0.012, 0.047);
      const knob = new THREE.Mesh(track(new THREE.SphereGeometry(0.012, 16, 10)), metal(kit, 'brass'));
      knob.position.y = 0.19;
      filter.add(knob);
    }
    // the tumbler in its davara (a glass for chai)
    const V = chai ? VESSELS.glass : VESSELS.tumbler;
    const davara = new THREE.Mesh(chai ? drinkGeo(kit, 'saucer') : vesselGeo(kit, 'davara'), chai ? metal(kit, 'china') : metal(kit, 'steel'));
    group.add(davara);
    const cup = new THREE.Group();
    group.add(cup);
    const glass = new THREE.Mesh(chai ? vesselGeo(kit, 'glass') : vesselGeo(kit, 'tumbler'), chai ? metal(kit, 'glass') : metal(kit, 'steel'));
    glass.renderOrder = 2;
    cup.add(glass);
    const liqMat = track(new THREE.MeshPhysicalMaterial({ color: 0x2a1406, roughness: 0.12, clearcoat: 0.8 }));
    const liquid = new THREE.Mesh(discGeo(kit), liqMat);
    cup.add(liquid);
    const body = chai ? new THREE.Mesh(drinkGeo(kit, 'chaiBody'), liqMat) : null;
    if (body) cup.add(body);
    const froth = new THREE.Mesh(drinkGeo(kit, 'froth'), foodMat(kit, chai ? 'chaiFroth' : 'froth', { map: sideTex(kit, chai ? 'chai' : 'froth'), bump: sideTex(kit, 'froth'), bumpScale: 2, rough: 0.85 }));
    cup.add(froth);
    const sugar = sprinkle(kit, [['sesame', 40]], { rad: 0.012, seed: 5 });
    for (const m of sugar.children) {
      for (let i = 0; i < m.count; i++) m.setColorAt(i, new THREE.Color(0xffffff));
      m.instanceColor.needsUpdate = true;
    }
    cup.add(sugar);
    // the long pour: the tumbler held high over the davara, a stream between
    const stream = new THREE.Mesh(track(new THREE.CylinderGeometry(0.0035, 0.0045, 1, 10, 1, true)), liqMat);
    group.add(stream);
    const steam = puffs(kit, 40, { size: 0.06, rise: 0.1, life: 2, alpha: 0.15 });
    group.add(steam.points);
    const DARK = new THREE.Color(chai ? 0x5a2a0c : 0x2a1406);
    const MILKY = new THREE.Color(chai ? 0xc88a52 : 0xb07848);
    const s = { poured: 0, pour: 0, sugar: 0, sweet: 0 };
    const lift = chai ? 0.006 : VESSELS.davara.floor;
    return {
      group,
      update(v, dt, t) {
        const d = clamp01(v.decoction ?? 0);
        const m = clamp01(v.milk ?? 0);
        const fill = Math.min(0.92, d * 0.32 + m * 0.55);
        const y = V.floor + (V.rim - V.floor) * Math.max(0.02, fill);
        const r = V.inner(y);
        liquid.position.y = y;
        liquid.scale.set(r, 1, r);
        liquid.visible = fill > 0.01;
        liqMat.color.copy(DARK).lerp(MILKY, d + m > 0 ? (m * 0.6) / (d * 0.3 + m * 0.6) : 0);
        if (body) {
          body.visible = fill > 0.01;
          body.scale.set(1, y / V.rim, 1);
        }
        const f = clamp01(v.froth ?? 0);
        froth.visible = f > 0.02 && fill > 0.05;
        froth.position.y = y;
        froth.scale.set(r * (1 + f * 0.04), 0.3 + f * 1.4, r * (1 + f * 0.04));
        // a spoon of sugar sinks
        if ((v.sugar ?? 0) !== s.sugar) {
          s.sugar = v.sugar ?? 0;
          s.sweet = 1;
        }
        s.sweet = Math.max(0, s.sweet - dt * 0.8);
        sugar.visible = s.sweet > 0 && fill > 0.02;
        sugar.position.y = y + 0.001 - (1 - s.sweet) * 0.006;
        // (each pull keeps it up: held high and tipped while you circle, settling back once
        // you stop; it rises and dips a little with each pull, the stream stretching with it)
        if ((v.poured ?? 0) !== s.poured) {
          s.poured = v.poured ?? 0;
          s.since = 0;
        }
        s.since = (s.since ?? 9) + dt;
        s.pour += ((s.since < 0.35 ? 1 : 0) - s.pour) * (1 - Math.exp(-dt * (s.since < 0.35 ? 6 : 3)));
        const k = s.pour * (0.88 + 0.12 * Math.sin(t * 7));
        cup.position.set(-k * 0.05, lift + k * 0.3, 0);
        cup.rotation.z = Math.min(1, s.pour * 1.4) * 1.5;
        stream.visible = k > 0.25 && fill > 0.02;
        if (stream.visible) {
          const top = lift + k * 0.3 + 0.02;
          stream.position.set(-k * 0.05 - 0.035, (top + 0.02) / 2, 0);
          stream.scale.set(1, Math.max(0.01, top - 0.02), 1);
        }
        steam.emit(dt, fill > 0.1 ? 5 : 0, () => [Math.random() * 0.02 - 0.01, lift + y + 0.01, Math.random() * 0.02 - 0.01]);
        steam.update(dt, t);
      },
      dispose() {
        kit.release(sugar.children[0]);
        steam.dispose();
        dispose();
      },
    };
  }

  return { tawa, steamer, fryer, stove, plating, coffee };
}
