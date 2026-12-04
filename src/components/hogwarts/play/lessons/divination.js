// Divination, the tea leaves (rules/divination.js): at a little table in
// Professor Trelawney’s room, your cup turned the right way up again with the
// leaves left in it in three clumps: at the rim, on the side, at the bottom.
// For each, three shapes are offered (1, 2 or 3, or a click on the card); the
// clump being read glows a little. Two of three read right, ten points and
// the achievement; she finds doom in every one.
//
//   create(ctx, at) → { step, act(down), pick(n), state(), over, dispose() }
//   tells the page 'choices' { title, options: [{ n, text }] } (null when none)

import * as THREE from 'three';
import { MeshStandardNodeMaterial } from 'three/webgpu';
import { DIVINATION, WHERE, choicesOf, choose, newReading, readingBot } from '../../rules/divination';
import { frame, furniture } from './kit';
import { spellById } from '../../rules/spells';

const WHO = 'Professor Trelawney';

export function create(ctx, at) {
  const { scene, camera, house, floorAt, said, wand, tell = () => {} } = ctx;
  const f = frame(at, floorAt);
  const group = new THREE.Group();
  group.name = 'hogwarts-lesson-divination';
  scene.add(group);

  // the table (the room’s own in the Divination room), the cup on its saucer, the leaves in it
  const ahead = ctx.room ? 0.5 : 1.0;
  const table = furniture('desk', { house, w: 0.8, d: 0.8, h: 0.45, colour: '#5a2a3a' });
  table.position.copy(f.put(0, ahead));
  if (!ctx.room) group.add(table);
  const y = ctx.room ? 0.455 : 0.46;
  const china = new MeshStandardNodeMaterial({ color: '#efe6d8', roughness: 0.3, side: THREE.DoubleSide });
  const cupGeo = new THREE.LatheGeometry([[0.001, 0], [0.03, 0], [0.032, 0.006], [0.045, 0.03], [0.05, 0.055], [0.052, 0.06]].map(([r, h]) => new THREE.Vector2(r, h)), 20);
  const cup = new THREE.Mesh(cupGeo, china);
  // (shown at three times its size: a cup read close, as you would hold it)
  const K = 3;
  cup.scale.setScalar(K);
  cup.position.copy(f.put(0, ahead, y + 0.01));
  group.add(cup);
  // the three clumps: rim, side, bottom, each a few dark flecks
  const leafMat = new MeshStandardNodeMaterial({ color: '#2a1a0e', roughness: 1 });
  const glowMat = new MeshStandardNodeMaterial({ color: '#2a1a0e', roughness: 1, emissive: new THREE.Color('#c87a3a'), emissiveIntensity: 0 });
  const flecks = new THREE.SphereGeometry(0.004, 5, 4);
  const spots = [[0.045, 0.054], [0.04, 0.032], [0.008, 0.004]];
  const clumps = spots.map(([r, h], i) => {
    const g = new THREE.Group();
    const a = i * 2.1 + 0.4;
    for (let k = 0; k < 9; k++) {
      const m = new THREE.Mesh(flecks, i === 0 ? glowMat : leafMat);
      m.position.set(Math.sin(a + k * 0.09) * (r - 0.002) + (k % 3) * 0.002, h + (k % 2) * 0.003, Math.cos(a + k * 0.09) * (r - 0.002));
      g.add(m);
    }
    cup.add(g);
    return g;
  });
  const head = f.put(-0.9, 2.2, 1.7);

  let r = newReading(Math.floor(Math.random() * 1e6));
  let left = -1;
  const look = new THREE.Vector3();
  const say = (text) => text && said?.say(WHO, text, head);
  const offer = () => {
    const c = choicesOf(r);
    if (!c) {
      tell('choices', null);
      return;
    }
    tell('choices', { title: `The leaves ${WHERE[r.at]}:`, options: c.map((x) => ({ n: x.n, text: x.text })) });
    clumps.forEach((g, i) => g.children.forEach((m) => (m.material = i === r.at ? glowMat : leafMat)));
  };
  const objective = () => ctx.objective(r.done ? null : `1, 2 or 3 · what do you see ${WHERE[r.at]}? (${r.at + 1} of ${DIVINATION.reads})`);
  say('Swirl, turn it over, and turn it back. Now. Tell me what you see. Do not be afraid. Be a little afraid.');
  offer();
  objective();
  // (the cast keys 1 to 3 are the reading’s while it runs)
  wand?.take?.((id) => {
    const n = spellById(id)?.key;
    if (!n || n > 3 || r.done) return false;
    self.pick(n);
    return true;
  });

  let t = 0;
  const self = {
    over: false,
    act() {
      return true;
    },
    pick(n) {
      if (r.done) return;
      const out = choose(r, n);
      if (!out.reading) return;
      r = out.reading;
      say(out.says);
      ctx.toast(out.right ? 'You write it in your book. It was there.' : 'You write it in your book. You aren’t sure it was there.');
      if (r.done) {
        if (out.points > 0) ctx.points(out.points, 'divination');
        ctx.done();
        tell('lesson-in-room', { id: 'divination', passed: out.points > 0 });
        tell('choices', null);
        left = 5;
      } else offer();
      objective();
    },
    step(dt) {
      t += dt;
      glowMat.emissiveIntensity = 0.6 + Math.sin(t * 3) * 0.4;
      // eyes down into the cup
      camera.getWorldDirection(look);
      const want = cup.position.clone().sub(camera.position).normalize();
      camera.rotateX((Math.asin(Math.max(-1, Math.min(1, want.y))) - Math.asin(Math.max(-1, Math.min(1, look.y)))) * 0.5);
      if (left > 0 && (left -= dt) <= 0) self.over = true;
      return true;
    },
    bot() {
      const n = readingBot(r);
      if (n) self.pick(n);
    },
    state: () => ({ at: r.at, right: r.right, done: r.done, cup: r.cup }),
    dispose() {
      wand?.take?.(null);
      tell('choices', null);
      scene.remove(group);
      table.geometry.dispose();
      cupGeo.dispose();
      flecks.dispose();
      for (const m of [china, leafMat, glowMat]) m.dispose();
    },
  };
  return self;
}
