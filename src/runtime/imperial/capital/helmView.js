// The command station taken: the helm's view from the bridge's forward windows, 283 m up the tower,
// down the length of the ship's own deck to the bow. The wheel and the throttle are the keys and
// the stick; what they ask goes to the ship as a `course` order through the watch, and the ship
// answers as a hull of its mass does (lib/capital/helm.js). The console under the windows reads the
// ship back. A room in the tour's shape: it draws itself.

import * as T from 'three';
import { commandOf } from '../../../lib/capital/hangar';
import { createConsole } from './console';
import { courseFrom, helmRows, sameCourse } from './helmRules';
import { buildOutside } from './outside';
import { connWords, whyWords } from './words';

// the eye, in the ship's frame: just ahead of the tower's forward face, at the bridge's height
export const HELM_EYE = Object.freeze([0, 283, 492]);

const spots = [
  { name: 'Ahead', position: [0, 0, 0], target: [0, 0, -1], yaw: 0, pitch: -0.12 },
  { name: 'Console', position: [0, 0, 0], target: [0, 0, -1], yaw: 0, pitch: -0.78 },
  { name: 'Port beam', position: [0, 0, 0], target: [0, 0, -1], yaw: 1.2, pitch: -0.1 },
  { name: 'Starboard beam', position: [0, 0, 0], target: [0, 0, -1], yaw: -1.2, pitch: -0.1 },
];

export async function helm(_, { renderer, watch }) {
  const out = await buildOutside({ renderer, watch });
  watch.stand('command');
  const eye = new T.Group();
  eye.position.fromArray(HELM_EYE);
  out.hull.add(eye);
  const camera = new T.PerspectiveCamera(58, 1, 0.25, 90000);
  camera.rotation.order = 'YXZ';
  eye.add(camera);
  const desk = createConsole();
  desk.object.position.set(0, -0.7, -0.8);
  desk.object.rotation.x = 0.5;
  eye.add(desk.object);
  // the console's own lamp: the bridge's light on the desk, so its metal is not lit by the sun alone
  const lamp = new T.PointLight(0xbfd8ff, 0.6, 3, 2);
  lamp.position.set(0.5, 0.35, -0.3);
  eye.add(lamp);
  return {
    scene: out.scene, camera, spots, live: true,
    nearby: () => 'bridge',
    select(view) { camera.rotation.set(view.pitch ?? 0, view.yaw ?? 0, 0); },
    draw(key, dt, stick) {
      const ship = watch.ship();
      const input = {
        yaw: key('KeyD') - key('KeyA') + key('ArrowRight') - key('ArrowLeft') + (stick?.x ?? 0),
        pitch: key('ArrowUp') - key('ArrowDown') - (stick?.y ?? 0),
        throttle: key('KeyW') - key('KeyS'),
      };
      const want = courseFrom(ship.course, input, dt);
      if (!sameCourse(want, ship.course)) watch.give({ type: 'course', ...want });
      out.sync();
      const now = watch.ship();
      const what = { title: 'Helm', note: whyWords(watch.why) || connWords(commandOf(now.bay), now.last), rows: helmRows(now, watch.pose) };
      desk.write(what);
      out.draw(camera);
      // (the ship is under way or may be at any moment, the officer's orders and all: drawn every frame)
      return true;
    },
    dispose() {
      desk.dispose();
      out.dispose();
    },
  };
}
