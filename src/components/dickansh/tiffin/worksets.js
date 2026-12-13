// Every station's things out on its worktop in 3D all day (./worktop.js
// the tools, ./bins.js the pans of what's cooked with), your tray, and your
// hands at the station you're at: what the pointer picks up and what it
// does with it. A pourer held over where it pours pours ('pour-start' till
// it's off it or let go, 'pour-end'); a ladle or the dough moved round over
// the work stirs or seals ('circle', by the angle turned round it);
// anything else let go over where it acts is taken ('drop', with which of
// them: a mould, a plate, the board); what's on the work dragged onto your
// tray is taken off ('take'); a bell, the davara or a piece in the oil is
// clicked; a dosa's edge pressed and dragged over folds it, following the
// hand ('fold-move', then 'fold-end': ./stations/tawa.js foldGesture), a
// press in its middle still taking it off. Each act goes to the job (./job.js act(id, value, how)).
//
// createWorksets(food, { shadows, renderer, lamp }) → { update(dt, t, at), hover(ray) →
//   the name of what's under the pointer, or null, grab(ray) → bool,
//   carry(ray) → bool, drop(ray) → bool, where(kind, want, out) → where a step's thing stands
//   (./pointer.js), touching (the id the hand is on), dispose() }
// at: { stations ({ kind: station } for the day, or {}), open (the kind
//   you're at, or null), anchors ({ kind: Object3D }), hands (the foods you
//   carry), asOf(kind) (what a station's work is most like), camera, holder
//   (where your tray goes while you walk: an Object3D in the scene), act(id,
//   value, how), pick(ray) (the open close-up's: a piece's id, or null) }

import * as THREE from 'three';
import { createBins } from './bins';
import { binLamp } from './lamp';
import { createSaid } from './said';
import { createWorktop } from './worktop';
import { boardAt, frameOf, handsAt, handsTarget, targets } from './spots';
import { foldGesture, grabbable } from './stations/tawa';
import { STATION_KINDS } from './stations';
import { DISHES } from './menu';
import { metal } from './foodkit';
import { STATIONS } from './plan';

const whereSum = new THREE.Vector3(); // (`where`'s sum of a kind's places, ./pointer.js, each frame, no garbage)
const CLICK = 0.008; // metres moved before a press on the board is a drag, not a cut
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));

export function createWorksets(food, { shadows = true, renderer = null, lamp: given = null } = {}) {
  const sets = Object.fromEntries(STATION_KINDS.map((kind) => [kind, { kind, worktop: createWorktop(food, kind), bins: null }]));
  const hands = createHands(food);
  const said = createSaid();
  // (the bins' one lamp, in the scene and dark from the first frame, so no station's first
  // visit brings a light into the scene: the venue's own when it was made with it, ./lamp.js)
  const lamp = given ?? binLamp({ shadows });
  let now = null; // the last update's `at`
  let held = null; // { kind, tool, bin?, targets, over, angle, from, moved }
  let tools = {}; // kind → its tools, as last shown
  let hovered = null; // the id of the thing under the pointer, as last picked

  const spotsFor = (kind, tool) => {
    const st = now.stations[kind];
    const view = st?.view() ?? {};
    if (tool.how === 'take') return [handsTarget(kind)];
    const list = targets(kind, tool.to, view, { top: food.top }).map((t, i) => ({ ...t, value: i }));
    // (a raw thing for the stove's board goes on the board, or straight into the pot)
    if (tool.bin && tool.board && kind === 'stove') list.push({ ...targets('stove', 'board')[0], value: 'board' });
    return list;
  };
  const act = (id, value, how) => now?.act(id, value, how) ?? false;
  // a press on the tawa's dosa where a fold can start (its outer part): the fold to follow, or null
  const foldAt = (kind, ray) => {
    if (kind !== 'tawa') return null;
    const v = now.stations.tawa?.view();
    if (!v || !(v.batter > 0.04)) return null;
    const t = targets('tawa', 'work', v, { top: food.top })[0];
    const p = t && sets.tawa.worktop.point(ray, t.y ?? 0);
    if (!p) return null;
    const g = { start: [p.x, p.z], centre: [t.x, t.z], r: v.radius, folded: v.folded, yaw: v.foldYaw ?? 0, u: frameOf('tawa').u };
    return grabbable(g) ? { ...g, y: t.y ?? 0, last: null } : null;
  };

  const api = {
    update(dt, t, at) {
      now = at;
      if (!lamp.parent && at.holder) at.holder.add(lamp, lamp.target);
      for (const kind of STATION_KINDS) {
        const set = sets[kind];
        const st = at.stations[kind];
        const anchor = at.anchors[kind];
        const list = st ? st.tools() : [];
        tools[kind] = list;
        const view = st?.view() ?? {};
        set.worktop.show({ anchor, tools: list.filter((x) => x.id !== 'cut'), view, asOf: at.asOf?.(kind) ?? null });
        // (the board's things stand on the board; the lid, while it's on, over the pot)
        const b = boardAt();
        for (const x of list) if (x.look?.startsWith('board')) set.worktop.placeAt(x.id, b.x, b.z);
        const binned = list.filter((x) => x.bin).map((x) => ({ id: x.id, look: x.look }));
        if (binned.length && !set.bins) set.bins = createBins(food, { shadows, renderer, lamp });
        set.bins?.show(binned.length ? { kind, anchor, items: binned, picked: pickedOf(kind, view, list), lit: at.open === kind, eye: STATIONS[kind]?.eye } : null);
        set.bins?.update(dt);
        set.worktop.shade(at.open === kind);
        set.worktop.update(dt, t);
      }
      said.update(dt);
      hands.update(at.hands ?? [], at.open && at.anchors[at.open] ? { anchor: at.anchors[at.open], kind: at.open } : { holder: at.holder, camera: at.camera }, dt);
    },
    hover(ray) {
      const kind = now?.open;
      if (!kind) return null;
      const set = sets[kind];
      const bin = set.bins?.pick(ray) ?? null;
      const id = bin ?? set.worktop.pick(ray);
      set.bins?.lift(bin);
      set.worktop.lift(bin ? null : id);
      hovered = id ?? null;
      if (foldAt(kind, ray)) return now.stations.tawa.view().folded ? 'Drag over to fold again' : 'Drag the edge over to fold';
      if (!id) return now.pick?.(ray) ? 'Turn it' : null;
      const tool = tools[kind]?.find((x) => x.id === id);
      return tool?.name ?? null;
    },
    grab(ray) {
      const kind = now?.open;
      if (!kind) return false;
      const set = sets[kind];
      // (a piece in the oil, clicked: turned)
      const piece = now.pick?.(ray);
      if (piece) return act('piece', Number(String(piece).replace(/^p/, '')), 'click');
      const fold = foldAt(kind, ray);
      if (fold) {
        held = { kind, fold };
        return true;
      }
      const binId = set.bins?.pick(ray) ?? null;
      const id = binId ?? set.worktop.pick(ray);
      const tool = id && tools[kind]?.find((x) => x.id === id);
      if (!tool) return false;
      if (tool.how === 'click') return act(tool.id, null, 'click');
      // (the lid on the pot: a click lifts it off)
      if (tool.look === 'lid' && now.stations[kind]?.view().lid) return act(tool.id, null, 'click');
      const spots = spotsFor(kind, tool);
      if (binId) set.bins.hold(binId);
      else set.worktop.hold(tool.id, spots);
      held = { kind, tool, bin: Boolean(binId), targets: spots, over: -1, angle: null, from: null, moved: 0 };
      return true;
    },
    carry(ray) {
      if (!held) return false;
      if (held.fold) {
        const f = held.fold;
        const p = sets.tawa.worktop.point(ray, f.y);
        if (!p) return true;
        f.last = foldGesture({ ...f, now: [p.x, p.z] });
        if (f.last) act('fold', f.last, 'fold-move');
        return true;
      }
      const set = sets[held.kind];
      const p = held.bin ? set.bins.carry(ray, (x, z) => held.targets.some((t) => Math.hypot(x - t.x, z - t.z) < t.r)) : set.worktop.carry(ray);
      if (!p) return held.over >= 0;
      if (held.from) held.moved += Math.hypot(p.x - held.from.x, p.z - held.from.z);
      held.from = p;
      const over = held.targets.findIndex((t) => Math.hypot(p.x - t.x, p.z - t.z) < t.r);
      const { tool } = held;
      if (tool.how === 'pour' && over !== held.over) {
        if (held.over >= 0) act(tool.id, null, 'pour-end');
        if (over >= 0) act(tool.id, held.targets[over].value, 'pour-start');
      }
      if (tool.how === 'circle') {
        const t = held.targets[over];
        const a = t ? Math.atan2(p.z - t.z, p.x - t.x) : null;
        if (a != null && held.angle != null) act(tool.id, wrap(a - held.angle), 'circle');
        held.angle = a;
      }
      held.over = over;
      return over >= 0;
    },
    drop(ray) {
      if (!held) return false;
      if (ray) api.carry(ray);
      const h = held;
      held = null;
      if (h.fold) return h.fold.last ? act('fold', h.fold.last, 'fold-end') : false;
      const set = sets[h.kind];
      if (h.bin) set.bins.drop();
      else set.worktop.drop();
      const { tool } = h;
      if (tool.how === 'pour') return h.over >= 0 ? act(tool.id, null, 'pour-end') : false;
      if (tool.how === 'circle') return false;
      // (the board pressed and let go where it was: a cut)
      if (tool.look?.startsWith('board:') && h.over < 0 && h.moved < CLICK) return act('cut', null, 'click');
      if (h.over < 0) return false;
      if (tool.how === 'take') return act('take', null, 'take');
      const at = h.targets[h.over];
      const done = act(tool.id, at.value, 'drop');
      // (a handful from a bin, gone in: its name, for a moment, beside where it went)
      if (done && h.bin) said.say(`+ ${tool.name}`, now?.anchors?.[h.kind], at.x, at.z);
      return done;
    },
    // where what a step wants (./stations/guide.js wants: a tool's id, a kind of them ending ':', or
    // 'work') stands at a station, in the world, into `out`; null where it isn't out (./pointer.js)
    where(kind, want, out) {
      const set = sets[kind];
      const anchor = now?.anchors?.[kind];
      if (!set || !want || want === 'slot' || !anchor) return null;
      if (want === 'work') {
        const t = targets(kind, 'work', now.stations[kind]?.view() ?? {}, { top: food.top })[0];
        return t ? anchor.localToWorld(out.set(t.x, t.y ?? 0, t.z)) : null;
      }
      const one = (tool) => (tool.bin ? (set.bins?.where(tool.id, out) ?? null) : set.worktop.where(tool.id, out));
      const tool = tools[kind]?.find((x) => x.id === want);
      if (tool) return one(tool);
      // (a kind of them, the toppings' pans or the batters: the middle of them all, not the
      // first, which at the stove's forty pans is a corner at the frame's edge)
      const kin = want.endsWith(':') ? (tools[kind] ?? []).filter((x) => x.id.startsWith(want)) : [];
      let n = 0;
      const sum = whereSum.set(0, 0, 0);
      for (const x of kin) if (one(x)) (sum.add(out), n++);
      return n ? out.copy(sum).divideScalar(n) : null;
    },
    // what the hand is on: the thing held, else the one under the pointer (its id), or null
    get touching() {
      return held?.tool?.id ?? (held?.fold ? 'work' : hovered);
    },
    dispose() {
      for (const s of Object.values(sets)) {
        s.worktop.dispose();
        s.bins?.dispose();
      }
      lamp.intensity = 0;
      if (!given) {
        lamp.removeFromParent();
        lamp.target.removeFromParent();
        lamp.dispose();
      }
      hands.dispose();
      said.dispose();
    },
  };
  return api;
}

// what's on, of the bins: the tawa's toppings on it, what's gone in the pot
function pickedOf(kind, view, list) {
  const ids = new Set(kind === 'tawa' ? [...(view.toppings ?? []), view.filling].filter(Boolean).map((t) => `top:${t}`) : kind === 'stove' ? (view.added ?? []).map((t) => `add:${t}`) : []);
  return new Set(list.filter((x) => ids.has(x.id)).map((x) => x.id));
}

// your tray: a steel tray with what you've taken off on it, set down beside
// the work at a station, carried in front of you as you walk
function createHands(food) {
  const group = new THREE.Group();
  group.name = 'tiffin-hands';
  // (pressed steel, as a tiffin centre's trays are: a flat bed with its edges eased, a rolled lip
  // round it, brushed as the house's steel is (./foodkit.js metal); it was a grey slab)
  const steel = metal(food.kit, 'steel');
  const rounded = (w, d, r) => {
    const s = new THREE.Shape();
    s.moveTo(-w / 2 + r, -d / 2);
    s.lineTo(w / 2 - r, -d / 2);
    s.quadraticCurveTo(w / 2, -d / 2, w / 2, -d / 2 + r);
    s.lineTo(w / 2, d / 2 - r);
    s.quadraticCurveTo(w / 2, d / 2, w / 2 - r, d / 2);
    s.lineTo(-w / 2 + r, d / 2);
    s.quadraticCurveTo(-w / 2, d / 2, -w / 2, d / 2 - r);
    s.lineTo(-w / 2, -d / 2 + r);
    s.quadraticCurveTo(-w / 2, -d / 2, -w / 2 + r, -d / 2);
    return s;
  };
  const bedGeo = new THREE.ExtrudeGeometry(rounded(0.32, 0.22, 0.03), { depth: 0.004, bevelEnabled: true, bevelThickness: 0.002, bevelSize: 0.003, bevelSegments: 2, curveSegments: 6 }).rotateX(-Math.PI / 2);
  const lip = rounded(0.35, 0.25, 0.04);
  lip.holes.push(rounded(0.33, 0.23, 0.032));
  const rimGeo = new THREE.ExtrudeGeometry(lip, { depth: 0.012, bevelEnabled: true, bevelThickness: 0.003, bevelSize: 0.0025, bevelSegments: 3, curveSegments: 6 }).rotateX(-Math.PI / 2);
  const tray = new THREE.Mesh(bedGeo, steel);
  tray.position.y = 0.002;
  tray.receiveShadow = true;
  const rim = new THREE.Mesh(rimGeo, steel);
  rim.position.y = 0.003;
  rim.castShadow = rim.receiveShadow = true;
  group.add(tray, rim);
  let key = '';
  let minis = [];
  const v = new THREE.Vector3();
  const q = new THREE.Quaternion();
  const e = new THREE.Euler(0, 0, 0, 'YXZ');
  const SPOT = [
    [-0.08, -0.055],
    [0.08, -0.055],
    [-0.08, 0.055],
    [0.08, 0.055],
  ];
  return {
    update(list, where) {
      const k = list.map((f) => f.as ?? f.kind).join(',');
      if (k !== key) {
        key = k;
        for (const m of minis) {
          m.removeFromParent();
          food.release(m);
        }
        minis = list.map((f, i) => {
          const id = f.as && DISHES[f.as] ? f.as : { tawa: 'plain_dosa', steamer: 'idli', fryer: 'medu_vada', stove: 'upma', coffee: 'filter_coffee' }[f.kind];
          const d = food.dish(id);
          d.scale.setScalar(0.42);
          d.position.set(SPOT[i][0], 0.012, SPOT[i][1]);
          group.add(d);
          return d;
        });
      }
      if (where.anchor) {
        if (group.parent !== where.anchor) where.anchor.add(group);
        const [x, y, z] = handsAt(where.kind);
        group.position.set(x, y, z);
        group.rotation.set(0, frameOf(where.kind).yaw, 0);
        group.scale.setScalar(1);
        group.visible = where.kind !== 'plating';
        return;
      }
      // (walking: in front of you, low and to the right, only while there's something on it)
      group.visible = list.length > 0 && Boolean(where.holder && where.camera);
      if (!group.visible) return;
      if (group.parent !== where.holder) where.holder.add(group);
      const cam = where.camera;
      cam.getWorldQuaternion(q);
      e.setFromQuaternion(q);
      e.set(0, e.y, 0);
      v.set(0.16, -0.36, -0.62).applyEuler(e).add(cam.getWorldPosition(new THREE.Vector3()));
      where.holder.worldToLocal(v);
      group.position.copy(v);
      group.rotation.set(0, e.y, 0);
      group.scale.setScalar(1);
    },
    dispose() {
      for (const m of minis) food.release(m);
      group.removeFromParent();
      bedGeo.dispose();
      rimGeo.dispose();
      // (the steel is the food kit's, shared)
    },
  };
}
