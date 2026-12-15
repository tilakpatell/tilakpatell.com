// The Shipyard's showroom: the draft's ship on a turntable on a canvas of
// its own, under the one picture's light (./shipStage.js: one key, the
// sky's light in the shade, the key's shadow) on a gridded disc, turning
// slowly on its own and by a drag. It's
// built by the same buildShip the map flies, with the iconic ships' own
// models put over the stand-in as the map and the galaxy do (the X-wing,
// the Falcon, the RV, the cruiser), so what you see is what you fly. A new
// paint or part is a new outfit on the same ship; a new hull or module is a
// new ship. Pointing at a slot pulses what's bolted there. It draws at
// most FPS frames a second, only while the tab is visible and the canvas
// in view, and stops on dispose. After rickmorty/wardrobe/preview.js.
// The camera goes to the part being shopped (showroomViews.js: the tail for
// fins, the flank for boosters), easing there, and turns slowly at the
// yard's front door; a drag has the ship till the next part is picked. The
// ship is framed close, and `shift` moves it right of the middle, out from
// under a list over the left of the canvas. The Falcon opens on its
// exterior overview with an orbit, shift-drag pan and double-click reset.
//
// createShowroom(canvas, { reduced, shift }) → { show({ kind, build, loadout }),
//   focus(slot | null), frame({ shift, span }), park(), wake({ reduced, shift }),
//   lost(), dispose() } | null (no WebGL)
// The page keeps one (keptShowroom, lib/keptView): `park` as the Shipyard
// closes stops its loop and puts its view back at the front door, keeping
// the renderer, the scene, the ship shown and their programs; `wake` as it
// opens again. Made at every opening, it was a WebGL context and five
// programs linked again each time.

import * as THREE from 'three';
import { pixelRatio } from '../../../lib/device';
import { shownLoop } from '../../../lib/shownLoop';
import { keptView } from '../../../lib/keptView';
import { releaseContext } from '../../../lib/three/renderer';
import { LENGTH, buildShip } from '../shipModels';
import { paintById } from '../paint';
import { writeBuild } from './build';
import { BUILD_SLOTS } from './parts';
import { FPS, createFling, fitDistance, glowCopy, pulseAt, yawFromDrag } from './showroomRules';
import { EXTERIOR_UNIT, mountHero as mountOver, stageLighting, stageRenderer } from './shipStage';
import { HOME_VIEW, easeAngle, easeTo, viewFor } from './showroomViews';

const FOV = 30;
const FRAME = 0.8; // (closer than showroomRules' fit, a garage's framing: the views' `near` brings it nearer still)
const PULSE_COLOR = new THREE.Color('#7cc8ff');
// The exterior overview, measured from its look-at point. The mount
// centres the model's bounds and sets the saucer back over its engines.
const OVERVIEW = new THREE.Spherical().setFromVector3(new THREE.Vector3(-13.4, 12.28, -13.14));
const FALCON_VIEW = { yaw: -OVERVIEW.theta, lift: Math.PI / 2 - OVERVIEW.phi, near: HOME_VIEW.near };
const FALCON_AIM = new THREE.Vector3(0, -0.044, -0.107).multiplyScalar(LENGTH);

export function createShowroom(canvas, { reduced: reducedAt = false, shift: shiftAt = 0 } = {}) {
  let reduced = reducedAt;
  // (the canvas's renderer, the dock's light and the real ship over the stand-in: ./shipStage.js, the nav map's too)
  const renderer = stageRenderer(canvas);
  if (!renderer) return null;
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(FOV, 1, 0.01, 20);
  const lights = stageLighting(scene, renderer);
  // the dock's floor: a dark disc with a faint grid, under the ship
  const R = LENGTH * 1.25;
  const disc = new THREE.Mesh(new THREE.CylinderGeometry(R, R * 1.04, LENGTH * 0.04, 64), new THREE.MeshStandardMaterial({ color: 0x141a26, roughness: 0.8, metalness: 0.2 }));
  disc.position.y = -LENGTH * 0.24;
  disc.receiveShadow = true; // (the key's shadow, the one picture's: ./shipStage.js)
  const grid = new THREE.GridHelper(R * 2, 16, 0x7cc8ff, 0x3a4a66);
  grid.material.transparent = true;
  grid.material.opacity = 0.25;
  grid.position.y = disc.position.y + LENGTH * 0.021;
  scene.add(disc, grid);
  const turn = new THREE.Group();
  scene.add(turn);

  let model = null;
  let shownKey = null; // the kind and build the model is
  let focused = null; // { slot, swaps: [[mesh, material]] }

  // the camera where the view has it: `cam` eased toward the view each frame, `zoom` the wheel's
  const cam = { lift: HOME_VIEW.lift, near: HOME_VIEW.near };
  const aim = FALCON_AIM.clone();
  let shift = shiftAt;
  let span = 1;
  const place = () => {
    if (lights.falcon) {
      const d = OVERVIEW.radius * EXTERIOR_UNIT * (cam.near / HOME_VIEW.near);
      camera.position.setFromSphericalCoords(d, Math.PI / 2 - cam.lift, -yaw).add(aim);
      camera.lookAt(aim);
      return;
    }
    const d = fitDistance(camera.aspect, LENGTH, FOV) * FRAME * cam.near * zoom;
    camera.position.set(0, d * cam.lift, d * Math.sqrt(Math.max(0.2, 1 - cam.lift * cam.lift * 0.5)));
    camera.lookAt(0, 0, 0);
  };
  const fit = () => {
    const w = canvas.clientWidth || 320;
    const h = canvas.clientHeight || 240;
    renderer.setPixelRatio(pixelRatio(2));
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.fov = lights.falcon ? 31.8 : FOV;
    // Keep the overview's perspective and leave room between the panels.
    camera.zoom = lights.falcon ? Math.min(1, (camera.aspect * span) / 1.33) / zoom : 1;
    // (the ship right of the middle by `shift` of the width: the frame's own window, moved)
    if (shift) camera.setViewOffset(w, h, -shift * w, 0, w, h);
    else camera.clearViewOffset();
    place();
    camera.updateProjectionMatrix();
    dirty = true;
  };
  let zoom = 1;
  let dirty = true;
  const sizing = new ResizeObserver(fit);
  sizing.observe(canvas);

  // what's pointed at glows: each of its meshes on a copy of its material,
  // with an emissive the pulse sets (the originals are shared by the rest)
  const unfocus = () => {
    if (!focused) return;
    for (const [mesh, mat] of focused.swaps) {
      mesh.material.dispose();
      mesh.material = mat;
    }
    focused = null;
  };
  const holderOf = (slot) => {
    if (!model || !slot) return null;
    if (BUILD_SLOTS.includes(slot)) return model.build ? model.pivot : null; // (a build's modules are merged by material: the whole hull glows)
    return model.modules?.group.getObjectByName(slot) ?? null;
  };
  const applyFocus = (slot) => {
    unfocus();
    const holder = holderOf(slot);
    if (!holder) return;
    const swaps = [];
    holder.traverse((o) => {
      if (!o.isMesh || Array.isArray(o.material) || !o.material.emissive) return;
      swaps.push([o, o.material]);
      o.material = glowCopy(o.material);
    });
    focused = { slot, swaps };
  };
  let wantFocus = null;

  // the real ship over the stand-in, once it's loaded (only if this is
  // still the ship shown); the stand-in until then, or if it never comes
  const mountHero = (shown, kind, build) =>
    mountOver(shown, kind, build, {
      still: () => !gone && model === shown,
      mounted: (hull) => {
        lights.mounted(hull);
        dirty = true;
      },
    });
  let gone = false;

  // turning: slowly on its own (unless motion's reduced), by a drag, by
  // the arrow keys; a wheel or a pinch brings it a little nearer
  let yaw = HOME_VIEW.yaw;
  let held = false;
  let spin = reduced ? 0 : 0.3;
  let drag = null;
  // a drag let go at speed keeps it turning, slowing (showroomRules' fling); not with reduced motion
  const fling = createFling();
  let movedAt = 0;
  const pointers = new Map();
  // Moving the point of interest keeps details in reach at full zoom.
  const delta = new THREE.Vector3();
  const pan = (dx, dy) => {
    const height = 2 * camera.position.distanceTo(aim) * Math.tan(THREE.MathUtils.degToRad(camera.getEffectiveFOV() / 2));
    delta.set(-dx, dy, 0).applyQuaternion(camera.quaternion);
    aim.addScaledVector(delta, height / Math.max(1, canvas.clientHeight)).clampLength(0, LENGTH * 0.7);
    dirty = true;
  };
  const down = (e) => {
    pointers.set(e.pointerId, new THREE.Vector2(e.clientX, e.clientY));
    fling.grab();
    movedAt = performance.now();
    if (pointers.size === 1) drag = { x: e.clientX, y: e.clientY, yaw, lift: cam.lift };
    held = true; // (the pilot's turn now: the view leaves the yaw alone till another part's picked)
    canvas.setPointerCapture?.(e.pointerId);
  };
  const move = (e) => {
    const pointer = pointers.get(e.pointerId);
    if (!pointer) return;
    const dx = e.clientX - pointer.x;
    const dy = e.clientY - pointer.y;
    if (pointers.size === 2) {
      const [a, b] = pointers.values();
      const was = lights.falcon ? a.distanceTo(b) : Math.abs(a.x - b.x);
      pointer.set(e.clientX, e.clientY);
      if (lights.falcon) {
        pan(dx / 2, dy / 2);
        setZoom(zoom * (Math.max(1, was) / Math.max(1, a.distanceTo(b))));
      } else setZoom(zoom * (1 - (Math.abs(a.x - b.x) - was) * 0.004));
      return;
    }
    pointer.set(e.clientX, e.clientY);
    if (lights.falcon && (e.shiftKey || e.buttons === 2)) {
      pan(dx, dy);
      return;
    }
    if (drag) {
      const was = yaw;
      yaw = drag.yaw + yawFromDrag(e.clientX - drag.x);
      if (lights.falcon) cam.lift = THREE.MathUtils.clamp(drag.lift + (e.clientY - drag.y) * 0.008, -1.55, 1.55);
      const t = performance.now();
      fling.track(yaw - was, (t - movedAt) / 1000);
      movedAt = t;
    }
    dirty = true;
  };
  const up = (e) => {
    pointers.delete(e.pointerId);
    if (drag && !pointers.size) {
      const v = fling.release((performance.now() - movedAt) / 1000);
      if (reduced && v) fling.grab();
    }
    drag = null;
  };
  const setZoom = (z) => {
    zoom = lights.falcon ? THREE.MathUtils.clamp(z, 0.2, 1.5) : THREE.MathUtils.clamp(z, 0.7, 1.2);
    fit();
  };
  const wheel = (e) => {
    e.preventDefault();
    setZoom(zoom * (1 + Math.sign(e.deltaY) * 0.06));
  };
  const keydown = (e) => {
    if (lights.falcon && (e.key === 'ArrowUp' || e.key === 'ArrowDown')) {
      e.preventDefault();
      held = true;
      cam.lift = THREE.MathUtils.clamp(cam.lift + (e.key === 'ArrowUp' ? 0.15 : -0.15), -1.55, 1.55);
      dirty = true;
    }
    if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
      e.preventDefault();
      if (lights.falcon) held = true;
      yaw += e.key === 'ArrowLeft' ? -0.2 : 0.2;
      dirty = true;
    }
  };
  const viewForShip = () => {
    const view = viewFor(wantFocus);
    return lights.falcon && view === HOME_VIEW ? FALCON_VIEW : view;
  };
  const resetView = () => {
    const view = viewForShip();
    aim.copy(FALCON_AIM);
    yaw = view.yaw;
    cam.lift = view.lift;
    cam.near = view.near;
    zoom = 1;
    held = false;
    drag = null;
    pointers.clear();
    fling.grab();
    dirty = true;
  };
  const doubleClick = () => {
    if (!lights.falcon) return;
    resetView();
    fit();
  };
  const contextMenu = (e) => {
    if (lights.falcon) e.preventDefault();
  };
  canvas.addEventListener('pointerdown', down);
  canvas.addEventListener('pointermove', move);
  canvas.addEventListener('pointerup', up);
  canvas.addEventListener('pointercancel', up);
  canvas.addEventListener('wheel', wheel, { passive: false });
  canvas.addEventListener('keydown', keydown);
  canvas.addEventListener('dblclick', doubleClick);
  canvas.addEventListener('contextmenu', contextMenu);

  // the frame loop: at most FPS, and none while the tab's hidden or the
  // canvas is out of view (lib/shownLoop: no frame asked for at all)
  let last = performance.now();
  let drawn = 0;
  let covered = false;
  const t0 = last;
  const frame = (now) => {
    if (covered || now - drawn < 1000 / FPS - 1) return;
    const dt = Math.min(0.1, (now - last) / 1000);
    last = now;
    drawn = now;
    if (fling.moving) {
      yaw += fling.coast(dt);
      dirty = true;
    }
    // the view: a slot's, eased to, or the front door's, turning slowly (a drag's yaw holds till the slot changes)
    const view = viewForShip();
    const rotating = lights.falcon ? 0 : spin;
    let settling = false;
    if ((wantFocus || lights.falcon) && !drag && !fling.moving && !held) {
      const was = yaw;
      yaw = reduced ? view.yaw : easeAngle(yaw, view.yaw, dt);
      settling = Math.abs(yaw - was) > 1e-4;
    } else if (!wantFocus && !drag && !fling.moving) yaw += rotating * dt;
    const lift = lights.falcon && held ? cam.lift : reduced ? view.lift : easeTo(cam.lift, view.lift, dt);
    const near = reduced ? view.near : easeTo(cam.near, view.near, dt);
    if (Math.abs(lift - cam.lift) > 1e-4 || Math.abs(near - cam.near) > 1e-4) settling = true;
    cam.lift = lift;
    cam.near = near;
    if (rotating || dirty || focused || settling) {
      place();
      turn.rotation.y = lights.falcon ? 0 : yaw;
      if (focused) {
        const k = pulseAt((now - t0) / 1000);
        // (a breath of light, not a wash: the part keeps its skin, as a garage's camera on it says enough)
        for (const [mesh] of focused.swaps) mesh.material.emissive.copy(PULSE_COLOR).multiplyScalar(0.03 + 0.17 * k);
      }
      model?.update((now - t0) / 1000);
      model?.drive(dt, { throttle: 0.2 });
      renderer.render(scene, camera);
      dirty = false;
    }
  };
  let loop = shownLoop(canvas, frame);

  // as a new one would be: at the front door, nothing pointed at or held
  const home = () => {
    unfocus();
    wantFocus = null;
    resetView();
  };
  const park = () => {
    if (!loop) return;
    loop.stop();
    loop = null;
    sizing.disconnect();
    home();
  };

  return {
    show({ kind, build = null, loadout }) {
      if (!kind || !loadout) return;
      const k = `${kind}|${build ? writeBuild(build).join(',') : 'stock'}`;
      if (k !== shownKey) {
        unfocus();
        if (model) {
          model.group.removeFromParent();
          model.dispose();
        }
        model = buildShip(kind, {}, { build });
        model.group.scale.setScalar(1 / model.size); // (the room frames one ship length: a Star Destroyer is shown at a fighter's, not at its size on the map)
        model.setThrottle?.(0.2);
        turn.add(model.group);
        shownKey = k;
        const wasFalcon = lights.falcon;
        lights.show(kind, build, undefined, model.group);
        if (wasFalcon !== lights.falcon) {
          // An unobstructed orbit, including the underside.
          disc.visible = grid.visible = !lights.falcon;
          resetView();
          fit();
        }
        mountHero(model, kind, build);
      }
      model.paint(paintById(loadout.paint));
      unfocus();
      model.outfit(loadout);
      if (wantFocus) applyFocus(wantFocus);
      dirty = true;
    },
    focus(slot) {
      const next = slot ?? null;
      if (next !== wantFocus) {
        held = false;
        aim.copy(FALCON_AIM);
      }
      wantFocus = next;
      applyFocus(wantFocus);
      dirty = true;
    },
    frame({ shift: s = 0, span: width = 1 } = {}) {
      if (s === shift && width === span) return;
      shift = s;
      span = width;
      fit();
    },
    // Pause without losing the orbit, selected part or zoom.
    cover(on) {
      covered = on;
      if (on) fling.grab();
      else dirty = true;
    },
    park,
    wake({ reduced: r = false, shift: s = 0 } = {}) {
      if (loop) return;
      reduced = r;
      spin = reduced ? 0 : 0.3;
      shift = s;
      home();
      last = performance.now();
      fit(); // (at the box it was put in, before its first frame)
      sizing.observe(canvas);
      loop = shownLoop(canvas, frame);
    },
    lost: () => gone || renderer.getContext().isContextLost(),
    dispose() {
      park();
      gone = true;
      canvas.removeEventListener('pointerdown', down);
      canvas.removeEventListener('pointermove', move);
      canvas.removeEventListener('pointerup', up);
      canvas.removeEventListener('pointercancel', up);
      canvas.removeEventListener('wheel', wheel);
      canvas.removeEventListener('keydown', keydown);
      canvas.removeEventListener('dblclick', doubleClick);
      canvas.removeEventListener('contextmenu', contextMenu);
      unfocus();
      model?.dispose();
      disc.geometry.dispose();
      disc.material.dispose();
      grid.geometry.dispose();
      grid.material.dispose();
      lights.dispose();
      renderer.dispose();
      releaseContext(renderer);
    },
  };
}

// the page's one showroom (lib/keptView): made at the Shipyard's first
// opening, kept while the page is the one that showed it
export const keptShowroom = keptView((canvas, opts) => createShowroom(canvas, opts));
