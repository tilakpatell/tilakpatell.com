// The flight HUD's record: what the overlay shows this frame, worked out
// from plain values each map's scene hands it (its ship, its lock, its
// lists of threats and mates, its goal), the way both scenes' placeHud
// worked it out before. flightHud.js writes it into the page. Pure (no
// three.js, no DOM): the scene passes its own projection, `project(x, y,
// z, out)` → out { x, y (px), z (depth in front) }.
//
//   createFrame() → the record, made once and filled in place every frame:
//     { on, static, rect, h and tanHalf (the view's height in px and the lens's half angle's tangent, for a mark
//       drawn in the scene: sightLayer.js), layered (the pick's mark is drawn there this frame: the overlay's is put away), pipLayered (the lead pip likewise), ringLayered (the missile's ring likewise), reticleLayered (the reticle and its ticks likewise), accent (the map's --hot, as the writer
//       read it off the overlay: the locked ring's colour in the scene), foot (on foot: none drawn there),
//       reticle: { on, x, y, z (its depth in front), hot, hit, kill, crit (the hit was on a weak spot: lib/combat/zones.js) },
//       lock:    { on, x, y, z, r (its size on the screen, px), hot, name, dist, text, tough, hp, side, missile ('none' | 'acquiring' | 'locked'), acq (0–1) },
//       lead:    { on, x, y, z (its depth in front), hot, eased (q as the writer draws it, eased: flightHud.js), q (0–1: how far the rules trust it, sight.quality(); 1 where a map says none),
//                  cut (motion reduced: the pip's halves are set, not eased) },
//       incoming: { on, x, y, z, dist, shaken }: the nearest missile on you (lane 2, slice 6), its mark or its arrow;
//         shaken: one just thrown off, none on you now (the warning says so in its place)
//       arc:     { on, angle }: round the reticle toward where the last hit came from (lane 2, slice 7), incoming.js's
//         hitAngle, for HIT_ARC seconds
//       path:    { on, x, y, danger },
//       threats: { n, at: [{ x, y, z } × 3] } | null (on foot: left as it was),
//       mates:   { n, at: [{ x, y, z, name } × 4] } | null (likewise),
//       pod:     { on, x, y, z, name }: your cargo pod, its tag where it is or an arrow at the edge (the universe's),
//       nav:     { on, x, y, z, r, way, name, dist, text },
//       the parts round the overlay, each the scene's but the target's, null where it's left as it is:
//       cluster: the kit's cluster view ({ on, vitals, arms, abilities }); speed: { v, top, boosting }; autoFire (assisted fire is on: the AUTO lamp); kills;
//       alt: { on, alt (−1…1 of the ceiling), moving }; wanted: { on, stars, word, search, bounty };
//       damage: the ship's four systems, each 1 → 0 ({ engines, wings, guns, shields }: lib/combat/flight/shipDamage.js's
//         record, the scene's own, read not copied), for the lamps; null on foot;
//       radar: { points, range, dpr } (a tick's, or null between ticks);
//       target: { name, dist, tough (it takes a few hits: its bar shows), hp (0–1 while tough) } | null: the card, filled here
//         from the lock it brackets while the cluster shows, one record kept }
//   fillFlight(frame, v, project) → frame
//     v: { on, gun (the gun line shows), reach (how far out along the nose its mark is drawn: where the guns
//          meet, targeting.js's AIM.converge; six where none is said), foot, ship ({ x, y, z, heading, pitch } | null on foot),
//          course (optional: { direction, danger } for flight-path guidance),
//          hot, hit, kill, static, rect, tanHalf, h (the view's height in px),
//          lock ({ id, at, size, hp?, hpMax?, dist? } | null), lockName, lockText (null: the
//          distance in the map's unit), bracket ({ k, min, max }: BRACKET by default),
//          lead ({ x, y, z, t } | null), quality (0–1, the lead's: sight.js; 1 by default), life (a shot's seconds: the pip's reach), missile (the scene's missile
//          lock, lib/combat/flight/ordnance.js's record, or null), reduced (motion reduced: the ring's fill in steps),
//          incoming ({ at: { x, y, z }, dist } | null: the nearest missile after you, incoming.js's nearestOf),
//          shaken (a missile thrown off a moment ago), hitSide ({ from: { x, y, z }, age } | null: the last hit on you,
//          where it came from and how long ago),
//          cands (this frame's targets: each with a threat gets an arrow), mates (list | null),
//          to ({ id, name, at } | null: the pilot flown to), pod ({ at: { x, y, z }, name } | null: your cargo pod), goal ({ at: [x, y, z], reach, way,
//          name, text, dist? } | null), navMin (34 by default), navMax }
//   LAMPS        the four systems a lamp each, in the row's order, with the word each is said by
//   LAMP         { amber: 0.6, red: 0.25 }: a lamp is amber under the first, red under the second
//   lampOf(h)    0 (sound), 1 (amber) or 2 (red) for a system's share
//   hushTags(frame, unit), TAG_CLEAR: one tag at the sight (below); fillFlight calls it, v.sightU its unit (else hudZoom)
//   hudZoom(w, h) the HUD's scale for a view (flight.css's --hud-zoom, the same steps: sight.test.js holds the two together)
//   distText(d)  a distance as the HUD writes it: a tenth under ten, whole past it
//   BRACKET      the pick's mark in flight: the target's own size on the screen (×1), up to 0.84 of the view's height
//                (`share`), so a capital ship's corners stay in the picture; the sheet adds the margin round it and the
//                least it is drawn at, in the sight's unit (flight.css). A map may hand its own { k, min, max } (on foot)

import { nose, onScreen, sideOf } from '../../../lib/combat/flight/targeting.js';
import { HIT_ARC, hitAngle } from '../../../lib/combat/flight/incoming.js';

export const BRACKET = { k: 1, min: 0, share: 0.84 };
export const LAMPS = Object.freeze([['engines', 'Engines'], ['wings', 'Wings'], ['guns', 'Guns'], ['shields', 'Shields']]);
export const LAMP = Object.freeze({ amber: 0.6, red: 0.25 });
export const lampOf = (h) => (h < LAMP.red ? 2 : h < LAMP.amber ? 1 : 0);
// (width, height, scale: the last step a view reaches is its scale)
export const ZOOM_STEPS = Object.freeze([[2400, 1200, 1.3333], [3000, 1500, 1.6667], [3600, 1800, 2]]);
export const hudZoom = (w, h) => {
  let z = 1;
  for (let i = 0; i < ZOOM_STEPS.length; i++) if (w >= ZOOM_STEPS[i][0] && h >= ZOOM_STEPS[i][1]) z = ZOOM_STEPS[i][2];
  return z;
};
const THREATS = 3;
const NONE = Object.freeze([]);
const MATES = 4;

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const apart = (ax, ay, az, bx, by, bz) => Math.sqrt((ax - bx) ** 2 + (ay - by) ** 2 + (az - bz) ** 2);

export const distText = (d) => (d < 10 ? d.toFixed(1) : Math.round(d).toString());

export function createFrame() {
  return {
    on: false,
    static: false,
    rect: null,
    h: 0,
    tanHalf: 1,
    layered: false,
    pipLayered: false,
    ringLayered: false,
    reticleLayered: false,
    accent: '',
    foot: false,
    reticle: { on: false, x: 0, y: 0, z: 0, hot: false, hit: false, kill: false, crit: false },
    path: { on: false, x: 0, y: 0, danger: false },
    lock: { on: false, x: 0, y: 0, z: 0, r: 0, hot: false, name: '', dist: 0, text: null, tough: null, hp: 0, side: 'foe', missile: 'none', acq: 0 },
    lead: { on: false, x: 0, y: 0, z: 0, hot: false, q: 1, cut: false, eased: 1 },
    incoming: { on: false, x: 0, y: 0, z: 0, dist: 0, shaken: false },
    arc: { on: false, angle: 0 },
    threats: { n: 0, at: Array.from({ length: THREATS }, () => ({ x: 0, y: 0, z: 0 })) },
    mates: { n: 0, at: Array.from({ length: MATES }, () => ({ x: 0, y: 0, z: 0, name: '', hush: false })) },
    pod: { on: false, x: 0, y: 0, z: 0, name: '', hush: false },
    lost: false,
    nav: { on: false, x: 0, y: 0, z: 0, r: 0, way: false, name: '', dist: 0, text: null, hush: false },
    cluster: null,
    speed: null,
    autoFire: false,
    kills: null,
    damage: null,
    target: null,
    radar: null,
    wanted: null,
    alt: null,
  };
}

// (made once: a frame's arrows' records, kept while on foot has them null;
// the lists gathered into kept slots and put in order, nearest the ship
// first, with their distances beside them: nothing is made per frame)
const kept = new WeakMap();
const list = [];
let count = 0;
let keys = new Float64Array(64);
const pt = { x: 0, y: 0, z: 0 };
const gun = [0, 0, 0];
let from = null;

const has = (l, id) => {
  for (let i = 0; i < l.length; i++) if (l[i].id === id) return true;
  return false;
};

// the first `max` of the gathered off the screen, nearest first, into `out.at`
function arrows(out, max, rect, project, named) {
  if (count > keys.length) keys = new Float64Array(count * 2);
  for (let i = 0; i < count; i++) {
    const c = list[i];
    keys[i] = apart(c.at.x, c.at.y, c.at.z, from.x, from.y, from.z);
  }
  // (an insertion sort in place, the nearer first and the even kept in their order: sort() would copy the list)
  for (let i = 1; i < count; i++) {
    const c = list[i];
    const k = keys[i];
    let j = i - 1;
    for (; j >= 0 && keys[j] > k; j--) {
      list[j + 1] = list[j];
      keys[j + 1] = keys[j];
    }
    list[j + 1] = c;
    keys[j + 1] = k;
  }
  let n = 0;
  for (let i = 0; i < count && n < max; i++) {
    const c = list[i];
    project(c.at.x, c.at.y, c.at.z, pt);
    if (onScreen(pt, rect)) continue;
    const a = out.at[n++];
    a.x = pt.x;
    a.y = pt.y;
    a.z = pt.z;
    if (named) a.name = c.name;
  }
  out.n = n;
  for (let i = 0; i < count; i++) list[i] = null; // (the slots kept, nothing held in them)
  count = 0;
}

export function fillFlight(frame, v, project) {
  if (!kept.has(frame)) kept.set(frame, { threats: frame.threats, mates: frame.mates, target: { name: '', dist: 0, tough: false, hp: 0, side: 'foe', law: false, onYou: false } });
  const arrowsOf = kept.get(frame);
  const s = v.ship;
  frame.on = v.on;
  frame.static = v.static;
  frame.rect = v.rect;
  frame.h = v.h;
  frame.tanHalf = v.tanHalf;
  frame.foot = Boolean(v.foot);
  frame.layered = false;
  frame.pipLayered = false;
  frame.ringLayered = false;
  frame.reticleLayered = false; // (a scene with the sight's layer says so after this: sightLayer.js)
  // the gun line: out along the nose, where the guns meet
  const ret = frame.reticle;
  const reach = v.reach ?? 6;
  ret.on = Boolean(v.on && v.gun && s);
  if (ret.on) {
    nose(s, gun); // (read by index: taking it apart as `[nx, ny, nz]` makes an iterator a frame)
    project(s.x + gun[0] * reach, s.y + gun[1] * reach, s.z + gun[2] * reach, pt);
    ret.x = pt.x;
    ret.y = pt.y;
    ret.z = pt.z;
    ret.hot = v.hot;
    ret.hit = v.hit;
    ret.kill = v.kill;
    ret.crit = Boolean(v.crit);
  }
  // The velocity marker and nose both project the same reach ahead. They
  // coincide in straight flight, where only a collision cue adds anything.
  const path = frame.path;
  path.on = false;
  if (ret.on && !v.foot && v.course) {
    const d = v.course.direction;
    project(s.x + d[0] * reach, s.y + d[1] * reach, s.z + d[2] * reach, pt);
    const visible = onScreen(pt, v.rect, 28);
    path.danger = v.course.danger;
    path.on = path.danger || (visible && Math.hypot(pt.x - ret.x, pt.y - ret.y) >= 26);
    // A collision behind the pilot still needs its brake cue in view.
    path.x = visible ? pt.x : v.rect.x + v.rect.w / 2;
    path.y = visible ? pt.y : v.rect.y + v.rect.h / 2;
  }
  // the lock: brackets round it, its name and range
  const t = v.on ? v.lock : null;
  const lock = frame.lock;
  lock.on = Boolean(t);
  if (t) {
    project(t.at.x, t.at.y, t.at.z, pt);
    const b = v.bracket ?? BRACKET;
    const px = pt.z > 0 ? (t.size / (pt.z * v.tanHalf)) * (v.h / 2) * b.k : 0;
    lock.x = pt.x;
    lock.y = pt.y;
    lock.z = pt.z;
    lock.r = clamp(px, b.min, b.max ?? v.h * b.share);
    lock.hot = v.hot;
    lock.name = v.lockName;
    lock.dist = s ? apart(t.at.x, t.at.y, t.at.z, s.x, s.y, s.z) : t.dist;
    lock.text = v.lockText ?? null;
    // (what it has left, for the ones that take a few hits; on foot, not said)
    lock.tough = v.foot ? null : (t.hpMax ?? 1) > 1;
    lock.hp = lock.tough ? t.hp / t.hpMax : 0;
    lock.side = sideOf(t); // (its side to you, by the bracket's shape: lane 2, slice 3)
    // the missile lock on it (lib/combat/flight/ordnance.js, lane 2's slice 5): its ring filling as it acquires, whole once
    // locked; with motion reduced the fill goes in quarters, read without watching it move
    const m = v.missile && v.missile.id === t.id ? v.missile : null;
    lock.missile = m ? m.state : 'none';
    lock.acq = !m ? 0 : m.state === 'locked' ? 1 : v.reduced ? Math.floor(m.fill * 4) / 4 : m.fill;
  }
  // the target's card in the cluster: the lock it brackets, while the cluster shows
  if (t && frame.cluster?.on) {
    const card = arrowsOf.target;
    card.name = v.lockName;
    card.dist = lock.dist;
    // (a number always, as the lock's: a field that holds a number or null is handed a new one each frame)
    card.tough = (t.hpMax ?? 1) > 1;
    card.hp = card.tough ? t.hp / t.hpMax : 0;
    // (its side, the law's own, and whether it's after you: never a friend)
    card.side = lock.side;
    card.law = Boolean(t.law);
    card.onYou = card.side !== 'friend' && (t.threat || 0) > 0;
    frame.target = card;
  } else frame.target = null;
  // the ones coming at you that you can't see, and your allies: arrows at
  // the edge (on foot, left as they were)
  if (v.foot) {
    frame.threats = null;
    frame.mates = null;
  } else {
    frame.threats = arrowsOf.threats;
    frame.mates = arrowsOf.mates;
    frame.threats.n = 0;
    frame.mates.n = 0;
    from = s;
    if (v.on && s) {
      const cands = v.cands ?? NONE;
      for (let i = 0; i < cands.length; i++) {
        const c = cands[i];
        if (c.threat && c.id !== t?.id) list[count++] = c;
      }
      arrows(frame.threats, THREATS, v.rect, project, false);
      if (v.mates) {
        for (let i = 0; i < v.mates.length; i++) list[count++] = v.mates[i];
        // (and the pilot flown to, ally or not, so you can see where the trip's taking you)
        if (v.to && !has(v.mates, v.to.id)) list[count++] = v.to;
        arrows(frame.mates, MATES, v.rect, project, true);
      }
    }
  }
  // your cargo pod, where you went down: its tag where it is, or an arrow at the edge (none on foot)
  const pod = frame.pod;
  pod.on = Boolean(v.on && !v.foot && v.pod?.at);
  if (pod.on) {
    project(v.pod.at.x, v.pod.at.y, v.pod.at.z, pt);
    pod.x = pt.x;
    pod.y = pt.y;
    pod.z = pt.z;
    pod.name = v.pod.name ?? '';
  }
  // the lead pip, where a shot would meet the lock, while a shot reaches it
  const lead = frame.lead;
  lead.on = false;
  if (t && v.lead && v.lead.t <= v.life && lock.side !== 'friend') { // (none for a friend: nowhere to aim)
    project(v.lead.x, v.lead.y, v.lead.z, pt);
    lead.on = onScreen(pt, v.rect, 8);
    lead.x = pt.x;
    lead.y = pt.y;
    lead.z = pt.z;
    lead.hot = v.hot;
    const q = v.quality ?? 1;
    lead.q = q < 0 ? 0 : q > 1 ? 1 : q;
    lead.cut = Boolean(v.reduced);
  }
  // the nearest missile on you: its mark where it is, or an arrow at the edge the way it's coming from
  const m = v.on ? v.incoming : null;
  const inc = frame.incoming;
  inc.on = Boolean(m?.at);
  inc.shaken = Boolean(v.on && v.shaken && !inc.on);
  if (inc.on) {
    project(m.at.x, m.at.y, m.at.z, pt);
    inc.x = pt.x;
    inc.y = pt.y;
    inc.z = pt.z;
    inc.dist = m.dist;
  }
  // the arc round the reticle: the side the last hit came from, in the ship's own frame, a moment
  const arc = frame.arc;
  arc.on = Boolean(v.on && s && v.hitSide?.from && v.hitSide.age < HIT_ARC);
  if (arc.on) arc.angle = hitAngle(s, v.hitSide.from);
  // the way to go
  const g = v.on ? v.goal : null;
  const nav = frame.nav;
  nav.on = Boolean(g);
  if (g) {
    project(g.at[0], g.at[1], g.at[2], pt);
    const px = pt.z > 0 && g.reach ? (g.reach / (pt.z * v.tanHalf)) * (v.h / 2) * 2.2 : 0;
    nav.x = pt.x;
    nav.y = pt.y;
    nav.z = pt.z;
    nav.r = clamp(px, v.navMin ?? 34, v.navMax);
    nav.way = g.way;
    nav.name = g.name;
    nav.dist = g.dist ?? (s ? apart(g.at[0], g.at[1], g.at[2], s.x, s.y, s.z) : 0);
    nav.text = g.text ?? null;
  }
  frame.lost = Boolean(v.lost); // (your ship lost, as the scene says: the fight's down, presence.js)
  hushTags(frame, v.sightU ?? hudZoom(v.rect?.w ?? 0, v.rect?.h ?? 0));
  return frame;
}

// One tag at the sight (the combat UI's design, §4.1): while the pick's tag is out, no other label stands within
// TAG_CLEAR of the sight's units of the reticle: the way's name, a mate's and the pod's are hushed there (`hush`, the
// writer's data-hush), their marks kept. `unit`: a px of the sight (flight.css's --sight-u: the HUD's zoom).
export const TAG_CLEAR = 80;
export function hushTags(frame, unit = 1) {
  const { lock, reticle, rect } = frame;
  const out = Boolean(lock.on && rect && onScreen(lock, rect));
  const cx = reticle.on ? reticle.x : rect ? rect.x + rect.w / 2 : 0;
  const cy = reticle.on ? reticle.y : rect ? rect.y + rect.h / 2 : 0;
  const reach = TAG_CLEAR * unit;
  const near = (p) => out && Math.hypot(p.x - cx, p.y - cy) < reach;
  frame.nav.hush = frame.nav.on && near(frame.nav);
  if (frame.pod) frame.pod.hush = frame.pod.on && near(frame.pod);
  if (frame.mates) for (let i = 0; i < frame.mates.at.length; i++) frame.mates.at[i].hush = i < frame.mates.n && near(frame.mates.at[i]);
}
