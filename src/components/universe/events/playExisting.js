// The director's seventeen events as the map has always played them (what
// scene.js's `happen` set going, and the escort and the eclipse it stepped
// each frame), moved out of the scene as they were: one player of the
// events' contract (sceneEvents.js), registering each while it runs.
//
// createExistingPlay(deps) → {
//   kinds: EXISTING,
//   start(id, ship, ctx) → whether it started (false where nothing could:
//     no side, no prey, no site, no star, no room, one already on),
//   update(dt, t, live) → moving (the escort or the eclipse on: keep the
//     frames coming), and lets go of what's over,
//   running() → [{ id: '<kind>:<n>', kind, name, at, big, from, t0 }],
//   busy (whether it holds the director: the escort or the eclipse),
//   drop(id) (that one let go: the escort or the eclipse dropped with it,
//     anything else only off the list, what plays it left to end it),
//   clear() (the escort, the eclipse and every running entry; the queue
//     stays), dispose(),
//   escort, eclipse, eclipseK (getters), eclipseSolid (the moon as the
//     lens's hider), dropEscort(), dropEclipse(),
//   later (what's due a moment on, { at, run }: the scene runs it),
// }
// `ctx.side` is the side it plays for, else `side()`'s. In `running()`,
// `at` is the event's own place (the rift's mouth, the flare's star, the
// supernova's site), else where the ship was, `from`; `t0` is the scene's
// clock when it started. Each is let go when what plays it says it's over
// (the hunters gone, the rocks, the mines, the pass, the rift, the capital
// ship, the Planet Remover, the escort, the eclipse), a sight after the most
// it lasts, and anything after half as long again.
//
// deps: values `group` (the map's), `hunters`, `traffic`, `pieces`,
// `leviathans`, `meteors`, `mines`, `novae`, `fleet`, `camera`, `burn`,
// `small`, `reduced`; and, read when wanted, `state()`, `side()`, `emit`,
// `hurt`, `deed`, `wall()`, `travelling(ship)`, `leadOf(ship)`, `hunts()`
// and `hunted()` (the scene's count of packs sent, the first a small one),
// `litKey()` (the star lighting you), `onRemover(ship)` → boolean (the
// scene's Planet Remover), `onDestroyer(ambush)` (its capital ship's fight)
// and `remover()`.

import * as THREE from 'three';
import { EVENTS } from '../director';
import { bodyAt, eclipseAt, eclipsePlan } from '../eclipse';
import { ESCORT, escortHull, escortPlan, escortTo } from '../escort';
import { PLACES, nearestStar } from '../deep';
import { STARS as LIT_STARS } from '../lighting';
import { forward } from '../ship';
import { pick as pickFaction } from '../sides';
import { SUPERNOVA_SITES } from '../supernova';
import { EVENT } from '../words';

export const EXISTING = ['hunt', 'destroyer', 'council', 'roadblock', 'distress', 'convoy', 'comet', 'supernova', 'flare', 'rift', 'leviathan', 'meteors', 'bounty', 'remover', 'minefield', 'escort', 'eclipse'];
const PLAYS = new Set(EXISTING);
const LONGER = 1.5; // (of the most an event lasts: anything still registered then is let go)

export function createExistingPlay(deps) {
  const { group, hunters, traffic, pieces, leviathans, meteors, mines, novae, fleet, camera, burn, small, reduced } = deps;
  const { state, side: sideNow, emit, hurt, deed, wall, travelling, leadOf, hunts, hunted, litKey, onRemover, onDestroyer, remover } = deps;

  // a ship you're seeing to the next place (escort.js): { plan, run (traffic's), t0, sent, hull, side, to }
  let escort = null;
  // an eclipse (eclipse.js): { plan, t0, star }, its moon (made when first
  // wanted), how much of the sun it hides now (the key light and its glare
  // dim by it), and the moon as something that hides a star from the lens
  let eclipse = null;
  let eclipseMoon = null;
  let eclipseK = 0;
  const eclipseSolid = { id: 'eclipse', at: [0, 0, 0], r: 0 };
  const eclipseEye = new THREE.Vector3();
  const dropEclipse = () => {
    eclipse = null;
    eclipseK = 0;
    eclipseSolid.r = 0;
    if (eclipseMoon) eclipseMoon.visible = false;
  };
  const dropEscort = () => {
    escort = null;
  };
  const later = []; // { at, run }: what the director set going, a moment on

  // what's going on, and what says each is over
  const running = [];
  let n = 0;
  const OVER = {
    hunt: () => !hunters?.active,
    council: () => !hunters?.active,
    roadblock: () => !hunters?.active,
    bounty: () => !hunters?.active,
    distress: () => !hunters?.count, // (pirates on their prey aren't `active` till they turn on you)
    destroyer: () => !pieces.destroyerHere,
    meteors: () => !meteors.count,
    minefield: () => !mines.count,
    leviathan: () => !leviathans.busy,
    rift: () => !pieces.riftAt,
    remover: () => !remover(),
    escort: () => !escort,
    eclipse: () => !eclipse,
  };
  const register = (kind, ship, at = null) => {
    const from = [ship.x, ship.y, ship.z];
    n += 1;
    running.push({ id: `${kind}:${n}`, kind, name: EVENT.name[kind], at: at ?? from, big: Boolean(EVENTS[kind]?.big), from, t0: state().clock });
  };
  const letGo = () => {
    const clock = state().clock;
    for (let i = running.length - 1; i >= 0; i--) {
      const r = running[i];
      const most = EVENTS[r.kind].lasts[1];
      const over = OVER[r.kind] ? OVER[r.kind]() : clock - r.t0 > most;
      if (over || clock - r.t0 > most * LONGER) running.splice(i, 1);
    }
  };

  // what the director sets going: false if it couldn't, else true (or the
  // event's own place, where it has one: running()'s `at`). On the way
  // somewhere (out in the open at speed), a pack comes in ahead of you and interdicts you:
  // an ambush (laid where you'll be once they've pulled the drive down, not
  // where you are: at the pulse drive's speed that's a few hundred units on)
  const play = (id, ship, side) => {
    const st = state();
    const ambush = travelling(ship) ? { ahead: true, interdict: true, lead: leadOf(ship) } : {};
    // (more of them, and the ace more often, the more trouble you've made; the first pack is a small one)
    const strength = { heat: st.heat, first: hunts() === 0 };
    if (id === 'hunt' || id === 'council' || id === 'roadblock') hunted();
    if (id === 'hunt') hunters.pack(pickFaction(side, 'hunt'), ship, { ...ambush, ...strength });
    else if (id === 'council') pieces.portals(hunters.pack(pickFaction(side, 'council'), ship, { ...ambush, ...strength }));
    else if (id === 'roadblock') {
      // the DEA across your bows: in ahead, and holding you there
      const lead = ambush.lead ?? 0;
      hunters.pack('dea', ship, { ahead: true, interdict: true, lead, ace: Math.random() < 0.5, ...strength });
      pieces.roadblock(ship, lead); // (and a helicopter over it, its searchlight on you)
      emit({ type: 'event', id: 'roadblock' });
    } else if (id === 'destroyer') {
      if (!pieces.destroyer(ship, side.capitalShip)) return false;
      emit({ type: 'event', id: 'destroyer' });
      // (its fighters launch a moment after it's here: its 'launch' event, in the scene's adventure)
      onDestroyer(ambush);
    } else if (id === 'remover') {
      if (!onRemover(ship)) return false;
    } else if (id === 'distress') {
      const prey = traffic?.distress(ship, side);
      if (!prey) return false;
      hunters.pack(pickFaction(side, 'pirates'), ship, { prey, size: 2, ace: false });
      emit({ type: 'event', id: 'distress' });
    } else if (id === 'convoy') traffic?.convoy(ship, side);
    else if (id === 'comet') {
      pieces.comet(ship);
      later.push({ at: st.clock + 5, run: () => emit({ type: 'event', id: 'comet' }) });
    } else if (id === 'supernova') {
      // the nearest site that's still a good way off (so it's a sight, not a blast)
      const sites = SUPERNOVA_SITES.map((at) => ({ at, d: Math.hypot(at[0] - ship.x, at[1] - ship.y, at[2] - ship.z) })).filter((o) => o.d > 1100).sort((a, b) => a.d - b.d);
      const site = (sites[Math.floor(Math.random() * Math.min(2, sites.length))] ?? sites[0])?.at;
      if (!site) return false;
      novae.explode(site, { color: ['#9fc6ff', '#ffd9a0', '#ffffff'][Math.floor(Math.random() * 3)] });
      later.push({ at: st.clock + 2.2, run: () => emit({ type: 'event', id: 'supernova' }) });
      return site;
    } else if (id === 'flare') {
      // the nearest star flares; its shockwave reaches you a while after
      const { star } = nearestStar(ship.x, ship.y, ship.z);
      const f = pieces.flare(star, ship);
      if (!f) return false;
      emit({ type: 'event', id: 'flare' });
      later.push({
        at: st.clock + f.arrives,
        run: () => {
          const s = state();
          if (!s.ship || s.crash) return;
          hurt(15);
          s.static = 4;
          s.flare = Math.max(s.flare, 2.2);
          if (!reduced) s.shake = Math.max(s.shake, 0.8);
        },
      });
      return star.at;
    } else if (id === 'rift') {
      if (!pieces.rift(ship)) return false;
      emit({ type: 'event', id: 'rift' });
      st.note = { text: 'A rift has opened ahead: fly into it', until: wall() + 5 };
      return pieces.riftAt?.toArray() ?? true;
    } else if (id === 'leviathan') {
      const sub = leviathans.pass(ship, side);
      if (!sub) return false;
      later.push({ at: st.clock + 3, run: () => emit({ type: 'event', id: 'leviathan', sub }) });
    } else if (id === 'meteors') {
      if (!meteors.storm(ship)) return false;
      emit({ type: 'event', id: 'meteors' });
    } else if (id === 'eclipse') {
      // a moon across the sun that lights you, from where you are
      const key = litKey();
      const star = key && LIT_STARS.find((s) => s.id === key.id);
      if (!star || eclipse) return false;
      // (from the eye: the chase camera sits a few units off the ship, enough
      // to put the moon off the sun's middle 70 units out)
      camera.getWorldPosition(eclipseEye);
      eclipse = { plan: eclipsePlan({ eye: group.worldToLocal(eclipseEye).toArray(), sun: star }), t0: st.clock, star };
      if (!eclipseMoon) {
        // (round, its night side to you: a dark disc on the sun)
        eclipseMoon = new THREE.Mesh(new THREE.SphereGeometry(1, small ? 32 : 64, small ? 24 : 48), new THREE.MeshStandardMaterial({ color: '#3a3634', roughness: 0.95, metalness: 0 }));
        eclipseMoon.name = 'eclipse moon';
        group.add(eclipseMoon);
      }
      eclipseMoon.scale.setScalar(eclipse.plan.r);
      eclipseMoon.visible = true;
      emit({ type: 'event', id: 'eclipse' });
    } else if (id === 'minefield') {
      if (!mines.lay(ship)) return false;
      emit({ type: 'event', id: 'minefield' });
    } else if (id === 'escort') {
      // beside you and a little ahead, bound for the next place along
      if (escort || !traffic) return false;
      const to = escortTo(ship, PLACES.map((p) => ({ id: p.id, at: p.at, r: p.reach })));
      if (!to) return false;
      const [fx, fz] = forward(ship.heading);
      const from = [ship.x + fx * 10 - fz * 6, ship.y + 1.5, ship.z + fz * 10 + fx * 6];
      const plan = escortPlan({ from, to: to.at, reach: to.r });
      if (plan.length < 40) return false;
      const run = traffic.escort(plan.path, ESCORT.speed, side);
      if (!run) return false;
      escort = { plan, run, t0: st.clock, sent: 0, hull: 1, side, to: to.id };
      if (side.id === 'rickmorty') pieces.portals([new THREE.Vector3(...from)]); // (Rick's universe goes by portal)
      emit({ type: 'event', id: 'escort' });
    } else if (id === 'bounty') {
      // one hunter, tough and quick: Boba Fett in Slave I (its model, once it's
      // here: Vader stands in till then), Phoenixperson, or the Cousins
      const who = pickFaction(side, 'bounty');
      if (!who) return false;
      if (who === 'fett' && !fleet.loaded('slave1')) {
        fleet.want(['slave1']);
        hunters.pack('empire', ship, { size: 1, ace: true, interdict: ambush.interdict });
      } else hunters.pack(who, ship, { size: 1, ace: false, interdict: ambush.interdict });
    }
    return true;
  };

  // the eclipse: the moon along its way, and how much of the sun it hides
  // from the eye (the light and the lens's glare dim by it)
  const stepEclipse = () => {
    const since = state().clock - eclipse.t0;
    if (since > eclipse.plan.time) return dropEclipse();
    camera.getWorldPosition(eclipseEye);
    const eye = group.worldToLocal(eclipseEye).toArray();
    const at = bodyAt(eclipse.plan, since, eye, eclipse.star);
    eclipseMoon.position.set(at[0], at[1], at[2]);
    eclipseMoon.rotation.y = since * 0.02;
    eclipseSolid.at = at;
    eclipseSolid.r = eclipse.plan.r;
    eclipseK = eclipseAt({ eye, sun: eclipse.star, bodies: [eclipseSolid] })?.k ?? 0;
  };
  // the escort: the pirates when the plan says, its hull worn down by the
  // ones on it, and how it ends (there, or lost)
  const stepEscort = (dt, live) => {
    const e = escort;
    const ship = e.run.ship;
    const since = state().clock - e.t0;
    while (live && ship.parent && e.sent < e.plan.pirates.length && since >= e.plan.pirates[e.sent].at) {
      hunters?.pack(pickFaction(e.side, 'pirates'), live, { prey: ship, size: 2, ace: false });
      if (e.sent === 0) emit({ type: 'event', id: 'escortPirates' });
      e.sent += 1;
    }
    let on = 0;
    if (ship.parent && hunters) for (const h of hunters.wire()) if (Math.hypot(h[2] - ship.position.x, h[3] - ship.position.y, h[4] - ship.position.z) < ESCORT.near) on += 1;
    e.hull = escortHull(e.hull, on, dt);
    if (e.hull <= 0 && ship.parent) {
      const at = e.run.kill();
      if (at) burn(at, 1.4);
      emit({ type: 'event', id: 'escortLost' });
      escort = null;
    } else if (!ship.parent) {
      if (e.run.arrived) {
        if (e.side.id === 'rickmorty') pieces.portals([new THREE.Vector3(...e.plan.path[2])]);
        deed('rescued');
        emit({ type: 'event', id: 'escorted' });
      } else emit({ type: 'event', id: 'escortLost' });
      escort = null;
    }
  };

  return {
    kinds: EXISTING,
    start(id, ship, ctx = null) {
      const side = ctx?.side ?? sideNow();
      if (!side || !PLAYS.has(id)) return false;
      const at = play(id, ship, side);
      if (!at) return false;
      register(id, ship, Array.isArray(at) ? at : null);
      return true;
    },
    update(dt, t, live) {
      let moving = false;
      if (eclipse) {
        moving = true;
        stepEclipse();
      }
      if (escort) {
        moving = true;
        stepEscort(dt, live);
      }
      letGo();
      return moving;
    },
    running: () => [...running],
    get busy() {
      return Boolean(escort) || Boolean(eclipse);
    },
    drop(id) {
      const i = running.findIndex((r) => r.id === id);
      if (i < 0) return;
      const [r] = running.splice(i, 1);
      if (r.kind === 'escort') dropEscort();
      else if (r.kind === 'eclipse') dropEclipse();
    },
    clear() {
      dropEscort();
      dropEclipse();
      running.length = 0;
    },
    dispose() {
      eclipseMoon?.geometry.dispose();
      eclipseMoon?.material.dispose();
    },
    get escort() {
      return escort;
    },
    get eclipse() {
      return eclipse;
    },
    get eclipseK() {
      return eclipseK;
    },
    eclipseSolid,
    dropEscort,
    dropEclipse,
    later,
  };
}
