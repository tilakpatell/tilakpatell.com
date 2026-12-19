// Rick's cruiser's twin (src/components/cockpit/vehicles/cruiserNodes.js)
// against cruiser.js: the cab from the pilot's eye at rest, Morty beside you,
// the dash, the wheel, your arms and the hood under the dome, the street
// at dusk beyond, its houses inked; and the same at the moment the portal
// opens ahead; and a glance over at Morty (his texture snapped to the
// show's colours for him); and down the flume past the portal, its far
// mouth at the end and rushing in, and that mouth close, where its goo meets
// the wall. The cab and the street in one scene here
// (the cockpit draws them in two passes), at a fixed time, so both sides are
// the same moment. (The portal's atlases are loaded first, so both faces and
// both walls take them up at once: neither side caught halfway through the
// fade from the procedural fluid.)
import * as CO from '../../../src/components/cockpit/vehicles/cruiser.js';
import * as CN from '../../../src/components/cockpit/vehicles/cruiserNodes.js';
import { loadPortalSwirl, loadPortalTunnel } from '../../../src/lib/three/portal/assets.js';

const PLAN = { spool: 900, peak: 2400 };
const CRUISE = { ...PLAN, cruise: 1500 };

const cab = (C, { launching = false, lt = 0, glance = false, flume = null, close = false, at = null, fov = 6 } = {}) => async ({ scene, camera }) => {
  await Promise.all([loadPortalSwirl(), loadPortalTunnel()]);
  const b = await C.build({ rich: true, coarse: false });
  scene.background = null;
  // (the pilot's eye at rest: its yaw and pitch, a 90° view)
  camera.fov = b.hfov;
  camera.near = 0.02;
  camera.far = 2000;
  camera.position.set(...b.eye);
  camera.rotation.set(b.rest[1], glance ? b.glance : b.rest[0], 0, 'YXZ');
  if (close) {
    // (a long lens on the far mouth where it hangs, cruiserFlume.js's FLUME.FAR, at the flume's height)
    camera.fov = 6;
    camera.lookAt(0, 1.4, -112);
  }
  if (at) { camera.fov = fov; camera.lookAt(...at); }
  camera.updateProjectionMatrix();
  scene.add(b.inside, b.outside);
  if (flume == null) {
    b.update(0.016, 2.4, { launching, t: lt, plan: PLAN, throttle: launching ? 0.2 : 0 });
    return;
  }
  // (through the portal in the cruise, then, the universe made, the far mouth `flume` of the way in)
  b.update(0.016, 2.4, { launching: true, t: CRUISE.cruise, plan: CRUISE, throttle: 1, cruise: 5000 });
  if (flume > 0) b.update(0.016, 2.4, { launching: true, t: CRUISE.cruise + flume * (CRUISE.peak - CRUISE.cruise), plan: CRUISE, throttle: 1, cruised: true });
};

export default {
  'cockpit-cruiser:zentry': { node: cab(CN, { launching: true, lt: 1500, at: [0, 1.4, -33], fov: 24 }), classic: cab(CO, { launching: true, lt: 1500, at: [0, 1.4, -33], fov: 24 }) },
  'cockpit-cruiser:zentry2': { node: cab(CN, { launching: true, lt: 1100, at: [0, 1.4, -38], fov: 24 }), classic: cab(CO, { launching: true, lt: 1100, at: [0, 1.4, -38], fov: 24 }) },
  'cockpit-cruiser:cab': { node: cab(CN), classic: cab(CO) },
  'cockpit-cruiser:morty': { node: cab(CN, { glance: true }), classic: cab(CO, { glance: true }) },
  'cockpit-cruiser:portal': { node: cab(CN, { launching: true, lt: 1100 }), classic: cab(CO, { launching: true, lt: 1100 }) },
  'cockpit-cruiser:flume': { node: cab(CN, { flume: 0 }), classic: cab(CO, { flume: 0 }) },
  'cockpit-cruiser:flume:exit': { node: cab(CN, { flume: 0.8 }), classic: cab(CO, { flume: 0.8 }) },
  'cockpit-cruiser:flume:mouth': { node: cab(CN, { flume: 0, close: true }), classic: cab(CO, { flume: 0, close: true }) },
};
