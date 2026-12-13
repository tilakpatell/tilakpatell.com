// The other students online, drawn and told where you are: each one of the
// cast's students (cast/figures.js), walking at the pace they say, sat on a
// broom when they fly, in their own house's trim (cast/house.js: each says
// their house with their step, as `hero`), with their name on a card over
// them and what they say over that. They were a pale lathe each until the
// player was given a figure of their own, so you saw yourself in robes and
// everyone else as a ghost; now each is seen as they see themselves.
// rules/online.js keeps them to the nearest few.
//
// The grounds are one area and each room another (rules/online.js). On the
// grounds they stand on the ground where they are, a flyer as high over it
// as they said; in a room the group stands where the room's frame does
// (rooms/host.js: far below the grounds, or in the world) and each at the
// height they said, the floor's under them in the room's frame.
//
//   makeStudent({ rt, house, look, id }) → { group, top, fig, broom, house, dispose() }
//     house: their house's id (the trim); look: the world's art (the broom's paint)
//   sway(student, p): the figure told how they move: on foot at their pace, astride the broom
//   seated(student, p): after the figure's clip, one flying sat on the broom (play/ride.js)
//   createOthers({ rt, scene, floorAt, rooms, origin, walker, rider, away, keep, house, look })
//     → { group, online(get), step(dt), where(id), dispose() }
//     walker(), rider(), away(): the grounds' walker's state, the broom's
//     rider or null, whether the world has you on its own rails; origin: the
//     rooms' usual place (ROOM_ORIGIN); keep: the set of what the host leaves
//     up in a room (module.js's `carried`), which the group joins; house():
//     your house's id, said with your step;
//     online(get): the page's room of the others, as a getter (it comes and
//     goes with going online); step(dt): once a frame, wherever you are;
//     where(id): where a student in your area stands, in the world, or null
//     (a duel's line runs to them: play/duelists.js)

import * as THREE from 'three';
import { createQuipSprite } from '../../../lib/three/quipSprite';
import { figure, studentFor } from '../cast/figures';
import { houseOf } from '../cast/house';
import { makeProp } from './props';
import { baseFor, seatOn } from './ride';
import { stepOf, studentsOf } from '../rules/online';

const TALL = 1.5; // (a student: cast/figures.js's heightOf)
const SNAP = 8; // m: a jump this far (a new place, a long gap) goes straight there
const TAG = 0.3;
const ALLY_INK = '#8dffad';

function idHash(id) {
  let h = 0x811c9dc5;
  for (const ch of String(id)) h = Math.imul(h ^ ch.charCodeAt(0), 0x01000193);
  return h >>> 0;
}

export function makeStudent({ rt = null, house = null, look = null, id = '' } = {}) {
  const group = new THREE.Group();
  group.name = 'hogwarts:other';
  const fig = figure(studentFor(idHash(id)), { rt, seed: idHash(id) % 997, house }); // (one of the school's six, the same for one id every time)
  group.add(fig.group);
  // (under one who's flying, a broom as yours is: play/props.js's, its seat at the group's origin)
  const broom = makeProp('broom', { house: look, rt });
  broom.position.z = 0.3;
  broom.visible = false;
  group.add(broom);
  return {
    group,
    top: TALL,
    fig,
    broom,
    house,
    dispose() {
      fig.dispose();
      broom.removeFromParent();
      broom.traverse((o) => {
        if (!o.isMesh) return;
        o.geometry?.dispose();
        for (const m of [].concat(o.material)) m?.dispose?.();
      });
    },
  };
}

// how they move, told to the figure: the walk at the pace they said, sat on the broom in the air
const SEAT_DROP = 0.5;
export function sway(f, p) {
  const ride = Boolean(p.ride);
  f.broom.visible = ride;
  // (astride it as you are: play/ride.js sits them after their clip, seated(); until the figure has
  // loaded and can be measured, a seat's depth under the shaft)
  f.fig.group.position.set(0, ride ? -SEAT_DROP : 0, 0);
  const speed = p.moving ? Math.max(p.speed ?? 0, ride ? 0 : 1.2) : 0;
  f.fig.set(ride ? { base: baseFor(null), speed: 0, side: 0 } : { base: null, speed, side: 0 });
}
// after the clip: on the broom, the hips on its seat, the hands on its handle, the feet on its stirrups
export const seated = (f, p) => (p.ride ? seatOn(f.fig, { broom: f.broom }) : null);

// a name, on a little card that faces the camera (an ally's in the ally green)
function nameTag(name, ally = false) {
  const c = document.createElement('canvas');
  const g = c.getContext('2d');
  const font = '600 30px system-ui, sans-serif';
  g.font = font;
  const w = Math.ceil(g.measureText(name).width) + 28;
  c.width = w;
  c.height = 44;
  g.font = font;
  g.fillStyle = ally ? 'rgba(14, 44, 28, 0.66)' : 'rgba(20, 28, 52, 0.62)';
  g.beginPath();
  g.roundRect(0, 0, w, 44, 12);
  g.fill();
  g.fillStyle = ally ? ALLY_INK : '#e6eeff';
  g.textBaseline = 'middle';
  g.fillText(name, 14, 23);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false, fog: false, toneMapped: false }));
  sp.scale.set((w / 44) * TAG, TAG, 1);
  sp.renderOrder = 5;
  return sp;
}
const dropTag = (sp) => {
  sp.removeFromParent();
  sp.material.map.dispose();
  sp.material.dispose();
};

// the students drawn: each placed, eased to where they said, turned, walked, carded
function createStudents({ rt, look, height }) {
  const group = new THREE.Group();
  group.name = 'travellers';
  const drawn = new Map();
  const make = (p) => {
    const root = new THREE.Group();
    const f = makeStudent({ rt, house: houseOf(p.hero), look, id: p.id });
    const tag = nameTag(p.name, Boolean(p.ally));
    root.add(f.group, tag);
    group.add(root);
    return { f, root, tag, quip: null, name: p.name, ally: Boolean(p.ally), x: p.x, z: p.z, y: p.y ?? 0, face: p.face };
  };
  const drop = (id, d) => {
    d.root.removeFromParent();
    d.f.dispose();
    dropTag(d.tag);
    d.quip?.dispose();
    drawn.delete(id);
  };
  return {
    group,
    update(list, dt) {
      const here = new Set();
      const k = 1 - Math.exp(-dt * 9);
      for (const p of list) {
        here.add(p.id);
        let d = drawn.get(p.id);
        // (sorted since they came, or a house said late: dressed again)
        if (d && d.f.house !== houseOf(p.hero)) {
          drop(p.id, d);
          d = null;
        }
        if (!d) drawn.set(p.id, (d = make(p)));
        const ally = Boolean(p.ally);
        if (d.name !== p.name || d.ally !== ally) {
          dropTag(d.tag);
          d.tag = nameTag(p.name, ally);
          d.root.add(d.tag);
          d.name = p.name;
          d.ally = ally;
        }
        if (Math.hypot(p.x - d.x, p.z - d.z) > SNAP) {
          d.x = p.x;
          d.z = p.z;
          d.y = p.y ?? 0;
        }
        d.x += (p.x - d.x) * k;
        d.z += (p.z - d.z) * k;
        let df = p.face - d.face;
        df = Math.atan2(Math.sin(df), Math.cos(df));
        d.face += df * k;
        d.y += ((p.y ?? 0) - d.y) * k;
        d.root.position.set(d.x, height(d.x, d.z), d.z);
        d.f.group.position.y = d.y;
        d.f.group.rotation.y = d.face;
        d.tag.position.y = d.y + d.f.top + TAG * 0.85 + (p.ride ? 0.3 : 0);
        sway(d.f, p);
        d.f.fig.tick(dt);
        seated(d.f, p);
        if (p.quip && !d.quip) {
          d.quip = createQuipSprite({ height: TAG });
          d.root.add(d.quip.sprite);
        }
        if (d.quip) {
          d.quip.set(p.quip ?? null);
          d.quip.sprite.position.y = d.tag.position.y + TAG * 0.6;
        }
        // (seen here only out of doors: one the world has on its rails is gone)
        d.root.visible = !p.inside;
      }
      for (const [id, d] of drawn) if (!here.has(id)) drop(id, d);
    },
    dispose() {
      for (const [id, d] of drawn) drop(id, d);
    },
  };
}

export function createOthers({ rt = null, scene, floorAt, rooms, origin, walker, rider = () => null, away = () => false, keep = null, house = () => null, look = null }) {
  let get = null;
  let indoors = false;
  let at = null; // (the area's frame as last stepped: its origin, the ground under it)
  const ghosts = createStudents({ rt, look, height: (x, z) => (indoors ? 0 : floorAt(x, z)) });
  scene.add(ghosts.group);
  keep?.add(ghosts.group);
  return {
    group: ghosts.group,
    online(fn) {
      get = typeof fn === 'function' ? fn : null;
    },
    step(dt) {
      const room = rooms.room ?? null;
      const walk = (room ? rooms.walker?.state : null) ?? walker();
      const o = room ? (Array.isArray(room.origin) ? room.origin : origin) : null;
      const [h, flags] = stepOf({ walk, rider: room ? null : rider(), floor: room ? 0 : floorAt(walk.x, walk.z), room: room ? rooms.id : null, origin: o, roomFloor: room ? (room.floorAt?.(walk.x - o[0], walk.z - o[2]) ?? 0) : 0, away: away(), house: house?.() ?? null });
      const link = get?.() ?? null;
      link?.pose(h, flags);
      indoors = Boolean(room);
      at = o;
      ghosts.group.position.set(o?.[0] ?? 0, o?.[1] ?? 0, o?.[2] ?? 0);
      ghosts.update(studentsOf(link?.list() ?? [], h), dt);
    },
    where(id) {
      const p = (get?.()?.list() ?? []).find((r) => r.id === id);
      if (!p) return null;
      if (at) return [p.x + at[0], (p.y ?? 0) + at[1], p.z + at[2]];
      return [p.x, floorAt(p.x, p.z) + (p.y ?? 0), p.z];
    },
    dispose() {
      scene.remove(ghosts.group);
      ghosts.dispose();
    },
  };
}
