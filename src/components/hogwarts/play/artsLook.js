// How the found spells look in a duel (rules/grimoire.js’s `look`), drawn in
// the cards a duel already throws (play/glow.js’s createCards): each its own,
// none borrowed. A bolt’s trail: thorns that tumble off it (Spinacorda),
// almost nothing, a smear of ink (Nocticula), a forked line that flickers
// (Fulgur Atrum), two strands coiling round each other (Vinculum), a pale
// ribbon that swallows the sparks near it (Mutesco), and a Stupefy’s own
// blue (Larvaris lies). A ward: a brass ring round you (Contraria), a flat
// square wall ahead (Murus). A spell on yourself: a clean white ring
// (Finite), sparks spun round the tip (Celeritas).
//
//   createArtsLook(cards) → { trail(id, p, ahead, t), ward(id, centre, ahead, k), burst(id, p) }
//     p, centre: THREE.Vector3; ahead: a unit vector along the bolt’s way, or
//     the way the ward faces; t: seconds, for the flicker; k: 0…1, how much of it is left

import * as THREE from 'three';
import { foundById } from '../rules/grimoire';

const R = () => Math.random() - 0.5;

export function createArtsLook(cards) {
  const cols = new Map();
  const col = (hex, k) => {
    const key = `${hex}:${Math.round(k * 10)}`;
    if (!cols.has(key)) cols.set(key, new THREE.Color(hex).multiplyScalar(Math.round(k * 10) / 10));
    return cols.get(key);
  };
  const side = new THREE.Vector3();
  const up = new THREE.Vector3(0, 1, 0);
  const spawn = (o) => cards?.spawn?.(o);

  return {
    // one frame of a bolt’s trail; false for a spell that has no look of its own (the caller draws its usual)
    trail(id, p, ahead, t) {
      const s = foundById(id);
      if (!s) return false;
      side.crossVectors(ahead, up).normalize();
      const c = s.colour;
      switch (s.look) {
        case 'thorns':
          // (short dark-red barbs thrown off sideways, tumbling down)
          for (let i = 0; i < 2; i++) spawn({ p: p.toArray(), v: [side.x * R() * 3 + R(), 0.6 + Math.random(), side.z * R() * 3 + R()], life: 0.5, size: 0.05, colour: col(c, 2.4), drag: 1.5, grow: -0.5 });
          return true;
        case 'ink':
          if (Math.random() < 0.5) spawn({ p: p.toArray(), life: 0.6, size: 0.5, colour: col(c, 0.25), grow: 1, drag: 0 });
          return true;
        case 'fork': {
          // (a jagged line: points flung off the path, there one frame and gone the next)
          const on = Math.sin(t * 60) > -0.2;
          if (on) for (let i = 0; i < 3; i++) spawn({ p: [p.x - ahead.x * i * 0.25 + side.x * R() * 0.5, p.y + R() * 0.5, p.z - ahead.z * i * 0.25 + side.z * R() * 0.5], life: 0.08, size: 0.12, colour: col(c, 3), drag: 0 });
          return true;
        }
        case 'rope':
          for (const k of [0, Math.PI]) {
            const a = t * 14 + k;
            spawn({ p: [p.x + side.x * Math.cos(a) * 0.32, p.y + Math.sin(a) * 0.32, p.z + side.z * Math.cos(a) * 0.32], life: 0.7, size: 0.1, colour: col(c, 1.6), drag: 2 });
          }
          return true;
        case 'ribbon':
          spawn({ p: [p.x + side.x * Math.sin(t * 9) * 0.2, p.y + Math.sin(t * 5) * 0.08, p.z + side.z * Math.sin(t * 9) * 0.2], life: 0.9, size: 0.22, colour: col(c, 0.8), grow: 0.6, drag: 1 });
          return true;
        case 'mask':
          return false;
        default:
          return false;
      }
    },
    // a ward up round a duellist: Contraria’s ring, Murus’s wall
    ward(id, centre, ahead, k) {
      const s = foundById(id);
      if (!s || k <= 0) return;
      side.crossVectors(ahead, up).normalize();
      if (s.look === 'ring') {
        for (let i = 0; i < 3; i++) {
          const a = Math.random() * Math.PI * 2;
          spawn({ p: [centre.x + Math.cos(a) * 1.15, centre.y + 0.2 + Math.random() * 1.6, centre.z + Math.sin(a) * 1.15], life: 0.25, size: 0.08, colour: col(s.colour, 2.2 * k), drag: 0 });
        }
      } else if (s.look === 'wall') {
        for (let i = 0; i < 3; i++) {
          const u = Math.round(R() * 6) / 4;
          const v = Math.round(Math.random() * 6) / 4;
          spawn({ p: [centre.x + ahead.x * 1.1 + side.x * u, centre.y + 0.1 + v, centre.z + ahead.z * 1.1 + side.z * u], life: 0.3, size: 0.12, colour: col(s.colour, 1.8 * k), drag: 0 });
        }
      }
    },
    // a spell on yourself, as it goes
    burst(id, p) {
      const s = foundById(id);
      if (!s) return;
      const n = 24;
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2;
        const spin = s.look === 'spin';
        spawn({ p: p.toArray(), v: spin ? [Math.cos(a) * 0.6, 1.2 + Math.sin(a * 3) * 0.3, Math.sin(a) * 0.6] : [Math.cos(a) * 2.2, 0, Math.sin(a) * 2.2], life: spin ? 0.9 : 0.45, size: 0.07, colour: col(s.colour, 2.6), drag: spin ? 0.5 : 3 });
      }
    },
  };
}
