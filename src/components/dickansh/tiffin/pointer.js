// The first day's pointer: the first time at a station, a small cartoon
// arrow bobs gently over the thing the step to do now wants the hand on
// (./stations/guide.js `wants`: the batters, the spreader, the toppings'
// pans, the work itself), and is gone as soon as the hand is on it, coming
// back over the next step's thing; never which batter or topping (the
// ticket says which), only where that kind of thing is. Never over the
// plating table's ticket slot, which is the HUD's (./hud/Station.jsx).
// Drawn over everything, so a pan's rim never hides it, and the HUD's
// chocolate and sun, so it reads as the HUD's and not as a thing in the
// kitchen.
//
// pointing({ first, guide, touched }) → the want to point at, or null
//   (`first`: this is your first visit to the station; `touched`: the wants
//   the hand has been on, this visit).
// matches(want, id) → whether a thing's id is what a want names.
// createPointer({ reduced }) → { object, show(at | null), update(dt, t), dispose() }:
//   `at`, a world point (the thing's foot); the arrow stands over it (still, under reduced motion).

import * as THREE from 'three';

export const matches = (want, id) => Boolean(want && id) && (want === id || (want.endsWith(':') && id.startsWith(want)));

export function pointing({ first, guide, touched }) {
  if (!first || !guide?.wants) return null;
  const want = guide.wants[guide.at] ?? null;
  if (!want || want === 'slot' || touched.has(want)) return null;
  return want;
}

const OVER = 0.16; // metres over the thing's foot where the arrow's tip is
const SIZE = 0.09; // the arrow's height, metres
const BOB = 0.018; // how far it bobs

function paint() {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d');
  g.lineJoin = 'round';
  // a fat arrow pointing down: the HUD's sun, outlined in its chocolate
  g.beginPath();
  g.moveTo(44, 10);
  g.lineTo(84, 10);
  g.lineTo(84, 62);
  g.lineTo(110, 62);
  g.lineTo(64, 118);
  g.lineTo(18, 62);
  g.lineTo(44, 62);
  g.closePath();
  g.lineWidth = 12;
  g.strokeStyle = '#3b1d10';
  g.stroke();
  g.fillStyle = '#ffcd32';
  g.fill();
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export function createPointer({ reduced = false } = {}) {
  const map = typeof document === 'undefined' ? null : paint();
  const material = new THREE.SpriteMaterial({ map, depthTest: false, depthWrite: false, transparent: true });
  const sprite = new THREE.Sprite(material);
  sprite.name = 'tiffin-pointer';
  sprite.center.set(0.5, 0); // (its tip at the bottom, over the thing)
  sprite.scale.setScalar(SIZE);
  sprite.renderOrder = 10;
  sprite.visible = false;
  const base = new THREE.Vector3();
  let fade = 0;
  let on = false;
  return {
    object: sprite,
    show(at) {
      on = Boolean(at);
      if (at) base.copy(at);
    },
    update(dt, t) {
      fade = Math.max(0, Math.min(1, fade + (on ? dt * 4 : -dt * 6)));
      sprite.visible = fade > 0.01;
      if (!sprite.visible) return;
      material.opacity = fade;
      sprite.position.set(base.x, base.y + OVER + (reduced ? 0 : Math.sin(t * 3) * BOB), base.z);
    },
    dispose() {
      sprite.removeFromParent();
      material.dispose();
      map?.dispose();
    },
  };
}
