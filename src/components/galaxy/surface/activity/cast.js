// The quest activity's hostiles on the living cast (../groundCast.js says who
// is somebody and what a meeting writes; this keeps the visit's part of it
// and draws it). One ledger a scene (src/lib/npc/ledger.js, `tp-cast-v1`):
// written as things happen, saved on leaving a step, on leaving the world and
// as the page goes (pagehide), never from inside a frame.
//
// createGroundCast({ site, universe?, storage?, group }) → {
//   (alive: the targets out now, for the page going)
//   ledger, join(t, slot) (who it is, its counter, before its first frame),
//   seen(t, time) → [speaker, text] | null (its first sight of you this visit,
//     a line if it remembers you), hitBy(t, { from }) (your hit on it),
//   hitYou(t) (its hit on you), downed(t, { by, from }), downedYou(t) →
//   [speaker, text] | null, part(targets) (leaving: what each alive one
//   writes), show(t, { near, y }) (its name plate), dress(t, fig) (its scars),
//   drop(t), view(targets), flush(), dispose() }
//   t.cast: { id, persona, record, ... } once joined; t.met: this visit's
//
// Nothing here changes what a head decides (hostiles.js): a counter is the
// spawn's own `hostile` with one of its traits added, as a site writes it.

import * as THREE from 'three';
import { createLedger } from '../../../../lib/npc/ledger';
import { castMaterial } from '../../../../lib/three/castLookNodes';
import { sharpen } from '../../../../lib/three/textures';
import { againLine, castLines, castOf, counterPatch, downLine, howOf, labelOf, matters, partingOf, scarsOf } from '../groundCast';

// a name plate: the label on a small canvas, drawn once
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
  sprite.scale.set(2.4, 0.375, 1);
  sprite.renderOrder = 5;
  return { sprite, dispose: () => (map.dispose(), sprite.material.dispose()) };
}

export function createGroundCast({ site = '', universe, storage, group = null, alive = () => [] } = {}) {
  const ledger = createLedger({ universe, ...(storage !== undefined ? { storage } : {}) });
  const lines = castLines();
  const memory = { facts: {}, said: {} };
  const place = String(site);
  const note = (t, type, data = null) => {
    // (the first thing between you this visit is a meeting: tally.met, which the lines and the story read)
    if (!t.met.noticed) {
      t.met.noticed = true;
      ledger.notice(t.cast.id, t.cast.who, { type: 'met', place });
    }
    return ledger.notice(t.cast.id, t.cast.who, { type, place, data });
  };
  const flush = () => ledger.flush();
  // (the page going: what each alive one came to is written first)
  const onHide = () => api.part(alive());
  globalThis.addEventListener?.('pagehide', onHide);

  const api = {
    ledger,
    join(t, slot) {
      if (!matters(t.spec)) return;
      t.cast = castOf(t.spec, slot, { ledger });
      t.met = { noticed: false, fought: false, said: false, downedYou: false, hit: false };
      // what it brings because of how it lost to you last time (hostiles.js's own traits)
      const h = t.cast.record ? counterPatch(t.cast.record, t.cast.persona, t.spec.hostile) : t.spec.hostile;
      if (h !== t.spec.hostile) {
        t.spec = { ...t.spec, hostile: h };
        t.hostile = h;
        t.shield = Math.max(t.shield, h.shield ?? 0);
      }
    },
    seen(t, time) {
      if (!t.cast || t.met.said) return null;
      t.met.said = true;
      t.met.line = againLine(lines, t.cast, { memory, now: time });
      return t.met.line;
    },
    hitBy(t, { from = null } = {}) {
      if (!t.cast) return;
      t.met.fought = true;
      t.met.from = from;
      note(t, 'shot', { by: 'bolt' });
    },
    hitYou(t) {
      if (!t?.cast) return;
      t.met.fought = true;
      t.met.hitYou = true;
      note(t, 'hitYou');
    },
    downed(t, { by = 'bolt', from = null } = {}) {
      if (!t.cast) return;
      const d = from ? Math.hypot(from.x - t.b.x, from.z - t.b.z) : Infinity;
      const behind = from ? Math.cos(Math.atan2(from.x - t.b.x, from.z - t.b.z) - t.b.yaw) < -0.3 : false;
      note(t, 'downed', { by, clean: !t.met.hitYou, how: howOf({ d, behind }) });
      t.met.done = true;
    },
    downedYou(t) {
      if (!t?.cast) return null;
      t.met.downedYou = true;
      note(t, 'downedYou');
      t.met.line = downLine(lines, t.cast, { memory });
      return t.met.line;
    },
    // leaving a step (or the world, or the page): the alive ones you fought write what it came to
    part(targets) {
      for (const t of targets) {
        if (!t.cast || t.met.done || t.down) continue;
        const type = partingOf({ hp: t.hp, hpMax: t.spec.hp ?? 1, fought: t.met.fought, downedYou: t.met.downedYou });
        if (type) {
          const from = t.met.from ?? null;
          const r = note(t, type, { by: 'bolt', how: type === 'maimed' ? howOf({ d: from ? Math.hypot(from.x - t.b.x, from.z - t.b.z) : Infinity }) : null });
          // it lived through you: a mark for it, and a cause against you
          if (type === 'maimed' && r) ledger.update(t.cast.id, { mark: 'scar', due: { why: 'revenge' } });
        }
        t.met.done = true;
      }
      flush();
    },
    // its name over its head: only one that remembers you, and only near
    show(t, { near = false, y = 2 } = {}) {
      if (!t.cast?.record || !group) return;
      if (!t.plate && near) {
        t.plate = plate(labelOf(t.cast));
        t.holder.add(t.plate.sprite);
      }
      if (t.plate) {
        t.plate.sprite.visible = near && !t.down;
        t.plate.sprite.position.y = y;
      }
    },
    // its marks on its body: the largest skinned mesh's material, scarred where the ledger says
    dress(t, fig) {
      const scars = t.cast?.record ? scarsOf(t.cast.record) : [];
      if (!scars.length || !fig?.model) return;
      let best = null;
      fig.model.traverse((o) => {
        if (o.isMesh && !Array.isArray(o.material) && (!best || o.geometry.attributes.position.count > best.geometry.attributes.position.count)) best = o;
      });
      if (!best) return;
      if (!best.geometry.boundingBox) best.geometry.computeBoundingBox();
      const was = best.material;
      try {
        best.material = castMaterial(was, { tint: [0, 0, 0], scars }, { box: best.geometry.boundingBox });
        t.scarred = { mesh: best, was, made: best.material };
      } catch {
        best.material = was;
      }
    },
    drop(t) {
      t.plate?.dispose();
      t.plate = null;
      if (t.scarred) {
        t.scarred.mesh.material = t.scarred.was;
        t.scarred.made.dispose();
        t.scarred = null;
      }
    },
    // (for the checks: who each one is, and whether it remembers you)
    view: (targets) => targets.filter((t) => t.cast).map((t) => ({ id: t.cast.id, kind: t.spec.kind, label: labelOf(t.cast), plate: Boolean(t.plate?.sprite.visible), scarred: Boolean(t.scarred), remembered: Boolean(t.cast.record), met: t.cast.record?.tally.met ?? 0, tally: t.cast.record?.tally ?? null, marks: t.cast.record?.marks ?? [], hostile: t.hostile, down: t.down > 0, hp: t.hp, line: t.met.line ?? null, at: [+t.b.x.toFixed(1), +t.b.z.toFixed(1)] })),
    flush,
    dispose() {
      globalThis.removeEventListener?.('pagehide', onHide);
      flush();
    },
  };
  return api;
}
