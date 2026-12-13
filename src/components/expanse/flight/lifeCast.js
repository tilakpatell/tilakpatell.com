// The planet flight's life on the living cast, the visit's half
// (./flightCast.js says who is somebody and what is said; this keeps what
// happens and draws it): one ledger for the universe flown from
// (src/lib/npc/ledger.js, `tp-cast-v1`), written to as things happen and
// saved off the frame (a timer), as the flight goes and as the page goes.
// lifeScene.js makes one and tells it what its streamer did.
//
// createLifeCast({ spec, universe?, storage?, parent?, say? }) → {
//   ledger, join(actor), hit(id) (its shot landed on your ship), fired(id)
//   (it fired at you), contact(actor, action) → a line to say in place of
//   the contact's own, or null, near(actors, observer, ship, alt) (a close
//   pass: on foot within NEAR.foot, or the ship low within NEAR.ship),
//   left(actor | id) (let go of: a fight you flew off from), plates(actors, at,
//   observer) (names over the remembered within NEAR.plate), view(),
//   flush(), dispose() }

import * as THREE from 'three';
import { createLedger } from '../../../lib/npc/ledger';
import { sharpen } from '../../../lib/three/textures';
import { againSaid, flightCastOf, flightLines, flightMatters, labelOf, noticeOf } from './flightCast';

export const NEAR = { foot: 30, ship: 80, alt: 40, plate: 60 };

function plate(text) {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 40;
  const c = canvas.getContext('2d');
  c.font = '600 22px system-ui, sans-serif';
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.lineWidth = 5;
  c.strokeStyle = 'rgba(0,0,0,0.8)';
  c.strokeText(text, 128, 21);
  c.fillStyle = '#ffd9a0';
  c.fillText(text, 128, 21);
  const map = new THREE.CanvasTexture(canvas);
  sharpen(map);
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map, transparent: true, depthTest: false, depthWrite: false }));
  sprite.scale.set(4.8, 0.75, 1);
  sprite.renderOrder = 5;
  return { sprite, dispose: () => (map.dispose(), sprite.material.dispose()) };
}

export function createLifeCast({ spec, universe = 'tilakverse', storage, parent = null, say = () => {} } = {}) {
  const ledger = createLedger({ universe, ...(storage !== undefined ? { storage } : {}) });
  const lines = flightLines();
  const memory = { facts: {}, said: {} };
  const place = String(spec?.id ?? '');
  const joined = new Map(); // id → actor, everyone out now who is somebody
  const group = parent ? new THREE.Group() : null;
  if (group) {
    group.name = 'cast-plates';
    parent.add(group);
  }
  let timer = null;
  const soon = () => {
    if (timer != null) return;
    timer = setTimeout(() => {
      timer = null;
      ledger.flush();
    }, 0);
  };
  const note = (a, what) => {
    const type = noticeOf(what);
    if (!a?.cast || !type) return null;
    if (!a.met.noticed && type !== 'met') ledger.notice(a.cast.id, a.cast.who, { type: 'met', place });
    a.met.noticed = true;
    const r = ledger.notice(a.cast.id, a.cast.who, { type, place });
    soon();
    return r;
  };
  // its first meeting with you this visit: a line, if it remembers you
  const greet = (a) => {
    if (!a?.cast || a.met.said) return null;
    a.met.said = true;
    a.met.line = againSaid(lines, a.cast, { memory });
    return a.met.line;
  };
  const show = (line) => line && say(line[0] ? `${line[0]}: “${line[1]}”` : line[1]);
  const onHide = () => {
    for (const a of joined.values()) api.left(a);
    ledger.flush();
  };
  globalThis.addEventListener?.('pagehide', onHide);

  const api = {
    ledger,
    join(a) {
      if (!flightMatters(a) || a.cast) return;
      a.cast = flightCastOf(a, spec, { ledger, universe });
      a.met = { noticed: false, said: false, fought: false, line: null };
      joined.set(a.id, a);
    },
    hit(id) {
      const a = joined.get(id);
      if (!a) return;
      a.met.fought = true;
      note(a, 'hit');
    },
    fired(id) {
      const a = joined.get(id);
      if (!a) return;
      a.met.fought = true;
      show(greet(a));
    },
    contact(a, action) {
      if (!a?.cast) return null;
      const line = greet(a);
      note(a, action);
      return line ? (line[0] ? `${line[0]}: “${line[1]}”` : line[1]) : null;
    },
    near(actors, observer, ship, alt) {
      const foot = observer !== ship;
      for (const a of actors) {
        if (!a.cast || a.met.near) continue;
        const d = Math.hypot(a.b.x - observer.x, a.b.z - observer.z);
        if (foot ? d > NEAR.foot : d > NEAR.ship || alt > NEAR.alt) continue;
        a.met.near = true;
        show(greet(a));
        // (a predator or a patrol met close: a meeting; a hostile's is its fight)
        if (a.role !== 'hostile') note(a, 'near');
      }
    },
    left(x) {
      const a = typeof x === 'string' ? joined.get(x) : x;
      if (!a?.cast || a.met.done) return;
      a.met.done = true;
      if (a.met.fought) note(a, 'leave');
      joined.delete(a.id);
      a.plate?.dispose();
      a.plate?.sprite.removeFromParent();
      a.plate = null;
    },
    plates(actors, at, observer) {
      if (!group) return;
      for (const a of actors) {
        if (!a.cast?.record) continue;
        const near = Math.hypot(a.b.x - observer.x, a.b.z - observer.z) < NEAR.plate;
        if (near && !a.plate) {
          a.plate = plate(labelOf(a.cast));
          group.add(a.plate.sprite);
        }
        if (!a.plate) continue;
        a.plate.sprite.visible = near;
        a.plate.sprite.position.set(a.b.x - at[0], a.b.y - at[1] + (a.row?.height ?? 2.4) + 1.2, a.b.z - at[2]);
      }
    },
    // (for the checks: who each one is, and whether it remembers you)
    view: () => [...joined.values()].map((a) => ({ id: a.cast.id, actor: a.id, role: a.role, label: labelOf(a.cast), people: a.cast.persona.people, remembered: Boolean(a.cast.record), met: a.cast.record?.tally.met ?? 0, tally: ledger.get(a.cast.id)?.tally ?? null, plate: Boolean(a.plate?.sprite.visible), line: a.met.line, at: [Math.round(a.b.x), Math.round(a.b.z)] })),
    universe,
    flush: () => ledger.flush(),
    dispose() {
      globalThis.removeEventListener?.('pagehide', onHide);
      if (timer != null) clearTimeout(timer);
      onHide();
      group?.removeFromParent();
    },
  };
  return api;
}
