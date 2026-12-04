// Transfiguration, matchstick to needle (rules/transfiguration.js): at your
// desk in Professor McGonagall’s classroom, a match laid square in front of
// you. Hold E and your concentration climbs on the bar over it; let go while
// the marker is in the green and the match goes a stage further (silvered,
// pointed, thinned, an eye pierced); too soon and nothing; too long and it
// slips back. Four stages, ten points, and the achievement for the needle.
//
//   create(ctx, at) → { step, act(down), state(), over, dispose() }

import * as THREE from 'three';
import { MeshStandardNodeMaterial } from 'three/webgpu';
import { STAGES, TRANSFIGURATION, bandOf, changeBot, newChange, press, release, stepChange } from '../../rules/transfiguration';
import { createSpellSounds } from '../spellSounds';
import { createGauge, frame, furniture } from './kit';

const WHO = 'Professor McGonagall';
const SILVER = new THREE.Color('#d8dce4');
const WOOD = new THREE.Color('#c8a46a');

export function create(ctx, at) {
  const { scene, camera, house, rt, floorAt, said, cards, tell = () => {} } = ctx;
  const f = frame(at, floorAt);
  const group = new THREE.Group();
  group.name = 'hogwarts-lesson-transfiguration';
  scene.add(group);
  const sounds = createSpellSounds(rt);
  const gauge = cards ? createGauge(cards) : null;

  // the desk (the room’s own in the classroom), the match on it
  const deskAhead = ctx.room ? 0.6 : 1.4;
  const desk = furniture('desk', { house, w: 1.2, d: 0.6, h: 0.76 });
  desk.position.copy(f.put(0, deskAhead));
  desk.rotation.y = f.yaw;
  if (!ctx.room) group.add(desk);
  const top = f.put(0, deskAhead, 0.775);
  const mat = new MeshStandardNodeMaterial({ color: WOOD.clone(), roughness: 0.7, metalness: 0 });
  const stick = new THREE.Mesh(new THREE.CylinderGeometry(0.004, 0.004, 0.07, 8).rotateZ(Math.PI / 2), mat);
  const tip = new THREE.Mesh(new THREE.SphereGeometry(0.007, 8, 6), new MeshStandardNodeMaterial({ color: '#8a1a14', roughness: 0.6 }));
  const point = new THREE.Mesh(new THREE.ConeGeometry(0.004, 0.02, 8).rotateZ(-Math.PI / 2), mat);
  const eye = new THREE.Mesh(new THREE.TorusGeometry(0.003, 0.0012, 4, 10).rotateY(Math.PI / 2), mat);
  tip.position.x = -0.036;
  point.position.x = 0.045;
  eye.position.x = -0.03;
  const match = new THREE.Group();
  match.add(stick, tip, point, eye);
  // (the match is small; on the desk it is shown at three times its size, as a teacher’s demonstration would be)
  match.scale.setScalar(3);
  match.position.copy(top);
  match.rotation.y = f.yaw + 0.3;
  group.add(match);
  const head = f.put(0.8, 4, 1.9);

  let s = newChange();
  let left = -1;
  const look = new THREE.Vector3();
  const say = (text) => text && said?.say(WHO, text, head);
  // the match as it stands: wood to silver, the head gone, a point, thinner, an eye
  const show = () => {
    const k = Math.min(1, s.stage / 1);
    mat.color.copy(WOOD).lerp(SILVER, k);
    mat.metalness = k;
    mat.roughness = 0.7 - k * 0.5;
    tip.visible = s.stage < 1;
    point.visible = s.stage >= 2;
    stick.scale.set(1, s.stage >= 3 ? 0.5 : 1, s.stage >= 3 ? 0.5 : 1);
    eye.visible = s.stage >= 4;
  };
  const objective = () => ctx.objective(s.done ? null : `Hold E, let go in the green · ${STAGES[s.stage]} → ${STAGES[s.stage + 1]}`, true);
  show();
  say('Look at the match until you know it. Then see the needle, and let go when you can.');
  objective();

  const sparkle = (n, colour) => {
    if (!cards) return;
    for (let i = 0; i < n; i++) cards.spawn({ p: match.position.toArray(), v: [(Math.random() - 0.5) * 0.8, Math.random() * 0.8, (Math.random() - 0.5) * 0.8], life: 0.5, size: 0.04, colour, drag: 2 });
  };
  const self = {
    over: false,
    act(down) {
      if (s.done) return true;
      if (down) s = press(s);
      else {
        const r = release(s);
        s = r.change;
        if (r.grade === 'good') {
          sounds.cast({ kind: 'lift' });
          sparkle(16, new THREE.Color(1.6, 1.6, 2));
        }
        say(r.says);
        if (r.points > 0) {
          ctx.points(r.points, 'transfiguration');
          ctx.done();
          tell('lesson-in-room', { id: 'transfiguration' });
          left = 4;
        }
        show();
        objective();
      }
      return true;
    },
    step(dt) {
      const r = stepChange(s, dt);
      s = r.change;
      if (r.slipped) {
        sounds.fizzle();
        say('Too long. It slipped back. You can’t hold a change by force.');
        show();
        objective();
      }
      // the bar over the match: the green band, and your concentration’s marker
      if (gauge && s.holding) {
        const right = new THREE.Vector3().setFromMatrixColumn(camera.matrixWorld, 0);
        const [lo, hi] = bandOf(s.stage);
        const over = match.position.clone().setY(match.position.y + 0.22);
        const k = Math.min(1, s.focus / TRANSFIGURATION.top);
        gauge.bar(over, right, 0.6, k, [lo / TRANSFIGURATION.top, hi / TRANSFIGURATION.top], s.focus >= lo && s.focus <= hi ? new THREE.Color(1.6, 1.6, 0.6) : new THREE.Color(1.8, 0.6, 0.9));
      }
      // eyes on the match
      camera.getWorldDirection(look);
      const want = match.position.clone().sub(camera.position).normalize();
      camera.rotateX((Math.asin(Math.max(-1, Math.min(1, want.y))) - Math.asin(Math.max(-1, Math.min(1, look.y)))) * 0.5);
      match.rotation.x = s.holding ? Math.sin(performance.now() / 90) * 0.04 * s.focus : 0;
      if (left > 0 && (left -= dt) <= 0) self.over = true;
      return true;
    },
    bot() {
      const what = changeBot(s);
      if (what === 'press') self.act(true);
      else if (what === 'release') self.act(false);
    },
    state: () => ({ stage: s.stage, focus: Math.round(s.focus * 100) / 100, holding: s.holding, slips: s.slips, done: s.done }),
    dispose() {
      scene.remove(group);
      desk.geometry.dispose();
      for (const m of [stick, tip, point, eye]) m.geometry.dispose();
      mat.dispose();
      tip.material.dispose();
    },
  };
  return self;
}
