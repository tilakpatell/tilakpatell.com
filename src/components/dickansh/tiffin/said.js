// What you just put in, said for a moment where it went: “+ Turmeric” beside
// the pot as a handful from a bin is let go into it, rising a little and
// fading. A plain sans-serif, the HUD's chocolate with a thin light edge so
// it reads on steel, and nothing behind it (the owner's: no tag, no box).
//
// createSaid() → { say(text, anchor, x, z), update(dt), dispose() }: x, z in
//   the anchor's frame (a station's worktop), metres

import * as THREE from 'three';

const LIFE = 1.3; // seconds it's there
const RISE = 0.05; // metres it rises in that time
const HIGH = 0.16; // over the worktop where it starts
const SIDE = 0.12; // to the right of where it went
const SIZE = 0.068; // its letters' height, metres
const FONT = "800 64px system-ui, -apple-system, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif";

function paint(text) {
  const c = document.createElement('canvas');
  const g = c.getContext('2d');
  g.font = FONT;
  const w = Math.ceil(g.measureText(text).width) + 24;
  c.width = w;
  c.height = 96;
  g.font = FONT;
  g.textBaseline = 'middle';
  g.lineJoin = 'round';
  g.lineWidth = 4;
  g.strokeStyle = 'rgba(255, 252, 244, 0.9)';
  g.strokeText(text, 12, 50);
  g.fillStyle = '#3b1d10';
  g.fillText(text, 12, 50);
  return c;
}

export function createSaid() {
  const live = []; // { sprite, age, y }
  const gone = (x) => {
    x.sprite.removeFromParent();
    x.sprite.material.map.dispose();
    x.sprite.material.dispose();
  };
  return {
    say(text, anchor, x, z) {
      if (!anchor || !text) return;
      // (a new one takes the place of the last: two at once would sit over each other)
      while (live.length) gone(live.pop());
      const c = paint(text);
      const map = new THREE.CanvasTexture(c);
      map.colorSpace = THREE.SRGBColorSpace;
      const mat = new THREE.SpriteMaterial({ map, transparent: true, depthTest: false, depthWrite: false, toneMapped: false, fog: false });
      const sprite = new THREE.Sprite(mat);
      sprite.renderOrder = 20;
      sprite.center.set(0, 0.5); // (its start at the point, the words running right of it)
      sprite.userData.aspect = c.width / c.height;
      sprite.position.set(x + SIDE, HIGH, z);
      anchor.add(sprite);
      live.push({ sprite, age: 0, y: HIGH });
    },
    update(dt) {
      for (let i = live.length - 1; i >= 0; i--) {
        const x = live[i];
        x.age += dt;
        const u = x.age / LIFE;
        if (u >= 1) {
          gone(x);
          live.splice(i, 1);
          continue;
        }
        // (popped in, then still, then gone over its last half)
        const pop = Math.min(1, x.age / 0.12);
        const k = SIZE * (0.8 + 0.2 * pop);
        x.sprite.scale.set(k * x.sprite.userData.aspect, k, 1);
        x.sprite.position.y = x.y + RISE * (1 - (1 - u) * (1 - u));
        x.sprite.material.opacity = pop * Math.min(1, (1 - u) / 0.5);
      }
    },
    dispose() {
      while (live.length) gone(live.pop());
    },
  };
}
