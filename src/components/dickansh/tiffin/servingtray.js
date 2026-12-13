// The plating table's serving tray, drawn from its view()
// (./stations/plating.js) every frame: each plate laid on it, at its spot
// (./spots.js plateAt), facing the cook; the food put on it, drawn as the
// dish it's most like (./food.js; a drink stays in its tumbler); and a
// katori of each side ladled onto it, filling as it's ladled. A plate whose
// base changes is laid afresh; the tray sent out, its plates go.
//
// createServingTray(kit, food) → { group, update(view), dispose() }; its
//   origin is the plating table's worktop, at the middle.

import * as THREE from 'three';
import { trackOf } from './closefx';
import { DISHES } from './menu';
import { frameOf, place as laid, plateAt } from './spots';

export function createServingTray(kit, food) {
  const { dispose } = trackOf(kit);
  const group = new THREE.Group();
  const { yaw } = frameOf('plating');
  const slots = []; // a plate laid on the serving tray: { g, base, as, plate, dish, katoris }
  const off = (s, g) => g && (s.g.remove(g), food.release(g));
  const bare = (s) => {
    for (const g of [s.plate, s.dish, ...s.katoris.values()]) off(s, g);
    Object.assign(s, { base: null, as: null, plate: null, dish: null });
    s.katoris.clear();
  };
  return {
    group,
    update(v) {
      const list = v.plates ?? [];
      list.forEach((p, i) => {
        if (!slots[i]) {
          slots[i] = {
            g: new THREE.Group(),
            katoris: new Map(),
            base: null,
            as: null,
          };
          group.add(slots[i].g);
        }
        const s = slots[i];
        s.g.position.set(...plateAt(i));
        s.g.rotation.y = yaw;
        s.g.visible = true;
        if (s.base !== p.base) {
          bare(s);
          s.base = p.base;
          s.plate = food.serve(p.base);
          s.g.add(s.plate);
        }
        // (the food put on it, drawn as the dish it's most like; a drink is in its tumbler)
        const as = p.food?.as ?? null;
        if (s.as !== as) {
          off(s, s.dish);
          s.dish = null;
          s.as = as;
          if (as && DISHES[as] && DISHES[as].kind !== 'drink') {
            s.dish = food.dish(as);
            s.dish.position.y = food.top(p.base);
            s.g.add(s.dish);
          }
        }
        const ids = Object.keys(p.sides ?? {});
        ids.forEach((id, k) => {
          if (!s.katoris.has(id)) {
            const m = food.side(id);
            s.g.add(m);
            s.katoris.set(id, m);
          }
          const m = s.katoris.get(id);
          m.position.set(...laid(p.base, k, ids.length, food.top));
          if (id === 'appadam') m.visible = p.sides[id] > 0.05;
          else food.fill(m, p.sides[id]);
        });
      });
      // (the tray sent out: its plates gone)
      for (let i = list.length; i < slots.length; i++) {
        bare(slots[i]);
        slots[i].g.visible = false;
      }
    },
    dispose() {
      for (const s of slots) bare(s);
      dispose();
    },
  };
}
