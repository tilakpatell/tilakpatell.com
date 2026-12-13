// Experience’s own scene: the hall of roles, a museum (home/experience.js
// says its plan, homeDress.js finds this by its name). What is built in code
// there and what moves: the nave’s colonnade, partitions and lamps
// (experience/nave.js), a diorama a role on its dais (experience/dioramas.js),
// the rotunda with the timeline wound up in it and the instrument room’s
// armillary (experience/wings.js), and the docent on its round
// (experience/docent.js, experience/tour.js). A room’s standing pieces are
// three meshes (experience/kit.js’s bags); each room’s moving ones are
// stepped only while it is drawn. It adds no light to the scene: its lamps
// are their glow, their cone and their pool, and the real light under them
// is the station’s `lights` rows (home/experience.js), drawn by
// places/homeLamps.js. Two of the station’s things to do are reported here
// (places/homeDo.js, given as `doing`): each alcove the docent shows you
// (`find`, `tour-<i>`), and the passport’s stamp, lit on a case’s top once
// its card has been read.
//
//   createScene({ id, tier, accent, plan, things, words, inRoom, keep, load, shows, doing }) → { ready, update(dt, me) }
//   (homeDress.js’s header says each)

import * as THREE from 'three';
import { MUSEUM, ROLES, museumOf } from './experience';
import { bag, hoop, labels, lifted, looksOf, stood, WARM } from './experience/kit';
import { buildNave } from './experience/nave';
import { buildDioramas } from './experience/dioramas';
import { buildInstruments, buildRotunda } from './experience/wings';
import { buildDocent } from './experience/docent';

const CUTS = Object.freeze({ ultra: 'hq', high: 'hq', mid: '', low: 'lo' });

export function createScene({ tier, accent, plan, things, words, inRoom, keep, load, shows, doing = null }) {
  const boxes = Object.fromEntries(plan.rooms.map((r) => [r.id, { x0: r.x - r.w / 2, x1: r.x + r.w / 2, z0: r.z - r.d / 2, z1: r.z + r.d / 2, h: r.h }]));
  const M = museumOf(boxes);
  const looks = looksOf({ keep, tier, accent });
  const low = tier === 'low';
  const waits = [];
  // a material a colour, shared: unlit and past white (solid), or light added to what is behind it (light)
  const mats = new Map();
  const made = (key, make) => (mats.has(key) || mats.set(key, keep(make())), mats.get(key));
  const solid = (colour, k = 1) => made(`s${colour}${k}`, () => new THREE.MeshBasicMaterial({ color: new THREE.Color(colour).multiplyScalar(k), toneMapped: false }));
  const light = (colour, k = 1) =>
    made(`l${colour}${k}`, () => new THREE.MeshBasicMaterial({ color: new THREE.Color(colour).multiplyScalar(k), toneMapped: false, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending }));
  // a model stood at a size: the station’s own pieces (`dish`) or this hall’s (`experience/radio`), its level’s cut
  // (lift: lit a little by its own colours, as the nave’s are under their lamps: the nave is dark, and those lamps
  // are drawn, not lights)
  const model = (path, size, lift = 0.5) => {
    const wait = load(`/models/universe/home/${path}${CUTS[tier] ?? ''}.glb`)
      .then((gltf) => {
        const m = stood(gltf, size);
        if (m) for (const part of m.parts) (keep(part.geometry), keep(lift ? lifted(part.material, lift) : part.material));
        return m;
      })
      .catch(() => null);
    waits.push(wait);
    return wait;
  };
  // the words drawn in light: each alcove’s year and name (the timeline’s lines, oldest first)
  const sheet = labels(keep, words.timeline?.panel.lines ?? [], { size: 1024 });
  sheet.material = keep(new THREE.MeshBasicMaterial({ map: sheet.texture, color: new THREE.Color(WARM).multiplyScalar(1.5), toneMapped: false, transparent: true, depthWrite: false }));
  document.fonts?.load?.('700 24px "Archivo Variable"').then(() => sheet.paint(), () => null);

  const bags = (room) => {
    const b = { lit: bag(), glow: bag(), haze: bag() };
    b.done = () => {
      for (const [kind, order] of [['lit', 0], ['glow', 0], ['haze', 2]]) {
        const mesh = b[kind].mesh(looks[kind], `exp-${room}-${kind}`);
        if (!mesh) continue;
        keep(mesh.geometry);
        mesh.renderOrder = order;
        inRoom(room, mesh);
      }
    };
    return b;
  };
  const base = { M, H: boxes.hall, boxes, looks, words, keep, inRoom, load, model, solid, light, sheet, accent, tier, low, daisH: MUSEUM.dais.h };

  const hall = bags('hall');
  const ctx = { ...base, ...hall };
  buildNave(ctx);
  const dioramas = buildDioramas(ctx);
  const docent = buildDocent(ctx);
  hall.done();
  const round = bags('rotunda');
  const rotunda = M.rotunda ? buildRotunda(base, round) : null;
  round.done();
  const study = bags('instruments');
  const instruments = M.instruments ? buildInstruments(base, study) : null;
  study.done();

  // the passport’s stamps: a ring of light over each case (where its badge is), lit once its card has been read
  // (in a group the room shows and hides: each stamp’s own visible is this scene’s)
  const ring = keep(hoop(0.24, 0.02, 40));
  const stamped = new THREE.Group();
  stamped.name = 'exp-stamps';
  inRoom('hall', stamped);
  const stamps = (things?.panels ?? [])
    .filter((p) => p.style === 'badge' && p.room === 'hall' && p.slot)
    .map((c) => {
      const m = new THREE.Mesh(ring, solid(accent, 1.8));
      m.position.set(c.x, 1.95, c.z);
      m.visible = false;
      m.name = `exp-stamp-${c.slot}`;
      stamped.add(m);
      return { slot: c.slot, m };
    });
  let looked = Infinity; // (the stamps are looked at again a few times a second, not every frame)

  let t = 0;
  return {
    ready: Promise.all(waits).then(() => undefined),
    update(dt, me) {
      t += dt;
      if (shows('hall')) {
        dioramas(t, dt);
        const shown = docent(t, dt, me);
        if (doing && shown >= 0 && shown < ROLES && !doing.seen('find', `tour-${shown}`)) doing.happen({ by: 'find', id: `tour-${shown}` });
        looked += dt;
        if (doing && looked > 0.25) {
          looked = 0;
          for (const s of stamps) s.m.visible = doing.seen('read', s.slot);
        }
      }
      if (rotunda && shows('rotunda')) rotunda(t, dt, me);
      if (instruments && shows('instruments')) instruments(t, dt);
    },
  };
}
