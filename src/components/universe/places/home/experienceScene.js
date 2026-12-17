// Experience’s own scene (homeDress.js finds it by its name): the owner’s
// Experience station, the hall of roles, staged in the dock (station/scene.js:
// built by station/stage.js from station/experience/station.js, stood by
// station/experience/plan.js’s turn and move, what it blocks the walker’s).
// Its cases, plaques, marks and panels of tools are read by the plan’s own
// spots (the dock’s cards, homeWords.js); the three questions are the plan’s
// use spot at his lectern (the sheet, experienceSheets.jsx); the rest of what
// he made usable (the timeline wound up, the armillary turned, the EVA
// console) is a spot of the dock’s that says what his card said. His radar,
// headphones and turbine are the hall’s matched Meshy set, at the level’s cut.
// Two of the station’s things to do are reported here (places/homeDo.js,
// given as `doing`): each alcove the docent shows you (`find`, `tour-<i>`:
// experience/docent.js on experience/tour.js’s round), and the passport’s
// stamp, a ring over each case lit in its role’s colour once its card has been
// read (his stamp()).
//
// createScene({ tier, detail, things, add, stage, keep, load, doing }) → { ready, update(dt, me), view(camera, more),
//   cube(), noAO(), offers(spot), use(spot), dispose() }

import * as THREE from 'three';
import { createStationScene } from './station/scene';
import { AT, TURN, roomOf, solidsOf } from './station/experience/plan';
import { ROLES, museum } from './experience';
import { buildDocent } from './experience/docent';
import { PAGES } from './station/home/data';

const CUTS = Object.freeze({ ultra: 'hq', high: 'hq', mid: '', low: 'lo' });

export function createScene({ tier, detail, things, add, stage, keep, load, doing = null }) {
  const cut = CUTS[detail ?? tier] ?? '';
  const piece = (name) => `/models/universe/home/experience/m-${name}${cut}.glb`;
  // (a material a colour, shared: unlit and past white, or light added to what is behind it: the docent’s eye and beam)
  const mats = new Map();
  const made = (key, make) => (mats.has(key) || mats.set(key, keep(make())), mats.get(key));
  const solid = (colour, k = 1) => made(`s${colour}${k}`, () => new THREE.MeshBasicMaterial({ color: new THREE.Color(colour).multiplyScalar(k), toneMapped: false }));
  const light = (colour, k = 1) =>
    made(`l${colour}${k}`, () => new THREE.MeshBasicMaterial({ color: new THREE.Color(colour).multiplyScalar(k), toneMapped: false, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending }));
  // what keeps moving of its own once the station stands: the docent on its round, the passport’s rings
  const own = ({ ctx }) => {
    const docent = load ? buildDocent({ M: museum(), keep, load, solid, light, inRoom: (room, o) => add(o) }) : null;
    let t = 0;
    let looked = Infinity; // (the stamps are looked at again a few times a second, not every frame)
    return {
      update(dt, me) {
        t += dt;
        const shown = docent ? docent(t, dt, me) : -1;
        if (doing && shown >= 0 && shown < ROLES && !doing.seen('find', `tour-${shown}`)) doing.happen({ by: 'find', id: `tour-${shown}` });
        looked += dt;
        if (doing && looked > 0.25) {
          looked = 0;
          (ctx.stamps ?? []).forEach((s, i) => s.mat.color.copy(doing.seen('read', `role${i}`) ? s.lit : s.dim));
        }
      },
    };
  };
  return createStationScene({
    module: () => import('./station/experience/station'),
    stand: { id: 'experience', TURN, AT, solidsOf },
    roomOf,
    tier,
    detail,
    things,
    add,
    stage,
    keep,
    load,
    models: { radar: piece('radar'), phones: piece('headphones'), turbine: piece('engine') },
    // (the departures board’s six: every station of the site is open)
    stations: PAGES.map((p) => ({ id: p.id, name: p.label, what: p.line, accent: p.accent, built: true })),
    own,
  });
}
