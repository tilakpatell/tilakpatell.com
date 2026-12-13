import * as T from 'three';
import { createLoop } from '../../lib/three/loop';
import { createRenderer, disposeTree } from '../../lib/three/renderer';
import { openArrivalShip } from './ship';
import { openParty } from './crew';
import { crewArrivalLines, arrivalLineAt } from '../universe/shared/arrival';
import { boardOnHull } from './boarding.js';
import { buildDamage } from './pageDamage.js';
import { configurePageLook } from '../../lib/three/arrivalLook';
import { hullSize, landingSpot, readPage } from './landingSpot.js';

const clamp = (n, a, b) => Math.max(a, Math.min(b, n));
const smooth = (a, b, t) => {
  const u = clamp((t - a) / (b - a), 0, 1);
  return u * u * (3 - 2 * u);
};
const HIT = 3.1,
  EXIT = 5.75,
  END = 12.1;
const pi = Math.PI;
function rampRig(scene) {
  const hinge = new T.Group();
  scene.add(hinge);
  const deck = new T.Group();
  hinge.add(deck);
  const steel = new T.MeshStandardMaterial({ color: 0x696461, roughness: 0.51, metalness: 0.54 });
  const pale = new T.MeshStandardMaterial({ color: 0xb6aaa0, roughness: 0.68, metalness: 0.24 });
  const glow = new T.MeshBasicMaterial({ color: 0xffcd89, toneMapped: false });
  const length = 4.25,
    width = 1.7;
  const box = (w, h, d, x, y, z, material) => {
    const b = new T.Mesh(new T.BoxGeometry(w, h, d), material);
    b.position.set(x, y, z);
    deck.add(b);
  };
  box(width, 0.17, length, 0, 0, length * 0.5, steel);
  for (let i = 0; i < 11; i++) box(width * 0.92, 0.052, 0.081, 0, 0.094, (length * (i + 0.4)) / 11, pale);
  for (const x of [-1, 1]) {
    box(0.12, 0.21, length, x * width * 0.52, 0.035, length * 0.5, pale);
    for (let j = 0; j < 3; j++) box(0.085, 0.06, 0.18, x * width * 0.52, 0.17, (j * 0.32 + 0.13) * length, glow);
  }
  return { hinge, deck, length };
}
function driveBand(root, scale) {
  const verts = [],
    rgb = [];
  for (let k = 0; k < 150; k++) {
    const a = (k - 75) * 0.115,
      b = a + 0.115;
    const colour = k % 6 === 0 ? [0.03, 0.21, 0.28] : [0.22, 1.7, 2.0];
    for (const [x, y] of [
      [a, -0.62],
      [a, 0.025],
      [b, 0.025],
      [a, -0.62],
      [b, 0.025],
      [b, -0.62],
    ]) {
      verts.push(x * scale, y * scale, (-4.12 - Math.sqrt(13.03 ** 2 - x * x)) * scale);
      rgb.push(...colour);
    }
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(verts, 3));
  g.setAttribute('color', new T.Float32BufferAttribute(rgb, 3));
  const mesh = new T.Mesh(g, new T.MeshBasicMaterial({ vertexColors: true, side: T.DoubleSide, transparent: true, depthWrite: false }));
  root.add(mesh);
  return mesh;
}
// Options beyond the flight: `still`, the landing already over, drawn once as it
// ended (a page that keeps its wreck, redrawn after a reload); `onMark`, told in
// screen px where a crash struck and where she comes to rest, as each phase
// starts and whenever the spot is chosen again ({ phase: 'flying' | 'struck' |
// 'down', hit, rest, size }), for the page to draw its own damage to; and the
// flight's `slide`, 1 to 6 of the usual run along the page after the strike
// (avengers/page/wreck.js's slideFor), longer by striking further back.
export async function mountArrival(host, { anchor, arrival, onComplete, onBoard, onLine, onMark, still = false, signal } = {}) {
  const doc = host.ownerDocument,
    win = doc.defaultView;
  const target = anchor ?? doc.querySelector('main [data-page-title]') ?? doc.querySelector('main');
  if (!target || signal?.aborted) throw new Error('Landing page was left');
  const crash = arrival.mode === 'crash';
  const run = crash ? clamp(Number.isFinite(arrival.slide) ? arrival.slide : 1, 1, 6) : 1;
  const back = 6.95 * (run - 1);
  const lines = crewArrivalLines(arrival.dress.kind, arrival.mode);
  let caption = null;
  const canvas = doc.createElement('canvas');
  canvas.setAttribute('aria-hidden', 'true');
  canvas.style.cssText = 'display:block;width:100%;height:100%;pointer-events:none';
  const gfx = createRenderer(canvas, { alpha: true, ratio: 1.5, toneMapping: T.ACESFilmicToneMapping, exposure: 1.12 });
  const renderer = gfx.renderer;
  host.append(canvas);
  const result = await Promise.allSettled([openArrivalShip(arrival.dress, renderer), openParty(arrival.dress)]);
  if (signal?.aborted || result.some((r) => r.status === 'rejected' || !r.value)) {
    for (const r of result) if (r.status === 'fulfilled') r.value?.dispose();
    gfx.dispose();
    canvas.remove();
    throw new Error('Arrival resources unavailable');
  }
  const [ship, party] = result.map((r) => r.value);
  try {
    const scene = new T.Scene(),
      camera = new T.PerspectiveCamera(35, 1, 0.1, 900);
    const hull = new T.Group(),
      normalized = new T.Group(),
      model = ship.group;
    scene.add(hull);
    hull.add(normalized);
    normalized.add(model);
    const bounds = new T.Box3(),
      partBounds = new T.Box3();
    model.updateMatrixWorld(true);
    model.traverseVisible((o) => {
      if (!o.isMesh) return;
      if (!o.geometry.boundingBox) o.geometry.computeBoundingBox();
      bounds.union(partBounds.copy(o.geometry.boundingBox).applyMatrix4(o.matrixWorld));
    });
    const length = 23,
      scale = length / bounds.getSize(new T.Vector3()).z;
    model.position.sub(bounds.getCenter(new T.Vector3()));
    normalized.scale.setScalar(scale);
    hull.updateMatrixWorld(true);
    // Cache extremal hull points in a small directional support table. Runtime
    // contact uses the deck geometry, including the prongs of a pitched nose.
    const verts = [],
      v = new T.Vector3(),
      dirs = [];
    for (let a = 0; a < pi * 2; a += pi / 8)
      for (let j = 0; j <= 6; j++) {
        const t = (j * pi) / 24;
        dirs.push(new T.Vector3(Math.sin(t) * Math.cos(a), -Math.cos(t), Math.sin(t) * Math.sin(a)));
      }
    model.traverseVisible((o) => {
      if (!o.isMesh) return;
      for (const m of [].concat(o.material)) {
        const max = renderer.capabilities.getMaxAnisotropy();
        for (const tex of [m.map, m.normalMap, m.roughnessMap, m.metalnessMap]) if (tex) tex.anisotropy = Math.min(max, 8);
      }
      const pos = o.geometry.getAttribute('position');
      for (let i = 0; i < pos.count; i += 1) {
        v.fromBufferAttribute(pos, i).applyMatrix4(o.matrixWorld);
        verts.push(v.x, v.y, v.z);
      }
    });
    const support = dirs.map((d) => {
      let hi = -Infinity,
        k = 0;
      for (let j = 0; j < verts.length; j += 3) {
        const q = d.x * verts[j] + d.y * verts[j + 1] + d.z * verts[j + 2];
        if (q > hi) {
          hi = q;
          k = j;
        }
      }
      return new T.Vector3(...verts.slice(k, k + 3));
    });
    const motor = ship.stockFalcon ? driveBand(hull, length / 34.152) : null;
    const ramp = rampRig(scene),
      people = new T.Group();
    scene.add(people);
    const damage = buildDamage(T, scene, doc);
    const look = configurePageLook(T, renderer, scene, hull, { camera, anchor: target, document: doc });
    // Cast the actual silhouette, ramp treads and crew onto the transparent
    // receiver. HTML remains visible right up to the penumbra.
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = T.PCFShadowMap;
    const sun = scene.children.find((o) => o.isDirectionalLight);
    if (sun) {
      sun.castShadow = true;
      sun.position.normalize().multiplyScalar(46);
      Object.assign(sun.shadow.camera, { left: -24, right: 24, top: 24, bottom: -24, near: 0.5, far: 100 });
      sun.shadow.camera.updateProjectionMatrix();
      sun.shadow.mapSize.set(768, 768);
      sun.shadow.bias = -0.0003;
      sun.shadow.normalBias = 0.028;
      sun.shadow.radius = 2;
    }
    for (const source of [hull, ramp.deck])
      source.traverse((o) => {
        if (o.isMesh) {
          o.castShadow = true;
          o.receiveShadow = true;
        }
      });
    const receiver = new T.Mesh(new T.PlaneGeometry(84, 72), new T.ShadowMaterial({ opacity: 0.32, depthWrite: false }));
    receiver.rotation.x = -pi / 2;
    receiver.receiveShadow = true;
    scene.add(receiver);
    const flash = new T.PointLight(0xff9639, 0, 28, 2);
    scene.add(flash);
    const hit = new T.Vector3(-4.6 - back, 0, -0.3);
    const hitOrientation = new T.Quaternion().setFromEuler(new T.Euler(0.36, 1.04, -0.21 * Math.sin(3.8) - 0.17, 'YXZ'));
    const firstFoot = new T.Vector3(0, -1, 0).applyQuaternion(hitOrientation.clone().invert());
    const frontPoint = support.reduce((chosen, p) => (p.dot(firstFoot) > chosen.dot(firstFoot) ? p : chosen), support[0]);
    const scar = frontPoint.clone().applyQuaternion(hitOrientation).add(hit);
    scar.y = 0;
    const path = new T.CubicBezierCurve3(new T.Vector3(-38 - back, 27, -41), new T.Vector3(-32 - back, 20, -23), new T.Vector3(-14 - back, 7, -6), hit);
    const slideAt = (q) => (1 - Math.exp(-q * 2.85)) * (0.99 + 0.01 * smooth(0.8, 1.4, q));
    const rest = new T.Vector3(hit.x + 6.95 * run * slideAt(END - HIT), 0, hit.z + 1.45 * slideAt(END - HIT));
    const seen = new T.Vector3();
    let marked = null;
    const down = new T.Vector3(),
      inv = new T.Quaternion(),
      origin = new T.Vector3(),
      outward = new T.Vector3();
    const width = bounds.getSize(new T.Vector3()).x * scale;
    let gone = false,
      completed = false,
      last = 0,
      elapsed = 0,
      w = 0,
      h = 0,
      size = 0,
      fromTitle = { x: 0, y: 0 };

    function alignView(t, shakeX, shakeY) {
      const r = target.getBoundingClientRect();
      const hostRect = host.getBoundingClientRect();
      const width = Math.max(1, Math.round(hostRect.width || win.innerWidth));
      const height = Math.max(1, Math.round(hostRect.height || win.innerHeight));
      if (width !== w || height !== h) {
        w = width;
        h = height;
        gfx.setSize(w, h);
        // Where she comes down is chosen as the page stands, and again when the
        // screen changes: beside the title, off its pictures, words and controls.
        size = hullSize(w);
        const view = { w, h };
        const page = readPage(doc, view, target, host);
        const here = (rect) => ({ left: rect.left - hostRect.left, top: rect.top - hostRect.top, right: rect.right - hostRect.left, bottom: rect.bottom - hostRect.top });
        const spot = landingSpot({ view, size, title: here(page.title), blocked: page.blocked.map((b) => ({ ...here(b), weight: b.weight })) });
        fromTitle = { x: spot.x - (r.left - hostRect.left), y: spot.y - (r.top - hostRect.top) };
      }
      const pxPerM = ((0.85 * size) / length) * (1 + 0.072 * smooth(5.1, 7.4, t));
      const dist = h / (2 * Math.tan(T.MathUtils.degToRad(camera.fov) * 0.5) * pxPerM);
      camera.position.set(0, 0.63, 0.78).normalize().multiplyScalar(dist);
      camera.lookAt(0, 0, 0);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      // The origin belongs to the heading, including during a scroll.
      const x = r.left - hostRect.left + fromTitle.x + shakeX;
      const y = r.top - hostRect.top + fromTitle.y + shakeY;
      camera.projectionMatrix.elements[8] = 1 - (2 * x) / w;
      camera.projectionMatrix.elements[9] = (2 * y) / h - 1;
      camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
      camera.updateMatrixWorld();
    }
    function pose(t) {
      const age = t - HIT,
        u = clamp(t / HIT, 0, 1),
        q = Math.max(0, age);
      const slide = slideAt(q);
      path.getPoint(crash ? u : 1 - (1 - u) ** 1.85, hull.position);
      const lift = hull.position.y;
      if (crash) {
        hull.position.x += 6.95 * run * slide;
        hull.position.z += 1.45 * slide;
      }
      const kick = smooth(0, 0.3, q),
        damp = Math.exp(-q * 3.2);
      const yaw = 0.89 + 0.15 * u + 0.34 * smooth(0, 1.45, q);
      const pitch = (0.23 + 0.13 * u) * (1 - kick) + kick * (0.038 - 0.095 * Math.sin(q * 14) * damp);
      const roll = (-0.21 * Math.sin(u * 3.8) - 0.17 * u) * (1 - kick) + kick * (0.078 + 0.26 * Math.sin(q * 12) * damp);
      hull.rotation.set(crash ? pitch : 0.16 * (1 - smooth(0.4, 1, u)), crash ? yaw : 1.35, crash ? roll : -0.08 * Math.sin(u * pi), 'YXZ');
      down.set(0, -1, 0).applyQuaternion(inv.copy(hull.quaternion).invert());
      let bottom = 0;
      for (const pt of support) bottom = Math.max(bottom, pt.dot(down));
      const bounce = crash && q < 0.51 ? 0.85 * Math.sin((pi * q) / 0.51) : 0;
      hull.position.y = bottom + 0.025 + lift + bounce;
      hull.updateMatrixWorld(true);
      ship.update?.(t);
      ship.setThrottle?.(1 - smooth(HIT - 0.7, HIT + 0.35, t));
      ship.park?.(age >= 0);
      ship.seated?.(t < EXIT);
      if (motor) {
        motor.material.opacity = (1 - smooth(0, 0.32, q)) * (0.9 + 0.09 * Math.cos(8 * t));
        motor.visible = motor.material.opacity > 0.01;
      }
      flash.position.copy(scar);
      flash.position.y = 2;
      flash.intensity = !crash || age < 0 ? 0 : 220 * Math.exp(-q * 12);
      origin.set(ship.stockFalcon ? -7.95 : -width * 0.43, -0.58, -1.55).applyMatrix4(hull.matrixWorld);
      outward.set(-1, 0, 0).applyQuaternion(hull.quaternion);
      outward.y = 0;
      outward.normalize();
      const rampYaw = Math.atan2(outward.x, outward.z);
      ramp.hinge.position.copy(origin);
      ramp.hinge.rotation.y = rampYaw;
      const rampUp = clamp(origin.y, 0.15, ramp.length * 0.82);
      const level = Math.asin(rampUp / ramp.length);
      const open = smooth(4.35, EXIT, t);
      ramp.deck.visible = open > 0.01;
      ramp.deck.rotation.x = T.MathUtils.lerp(-pi * 0.46, level, open);
      people.position.set(origin.x, 0, origin.z);
      people.rotation.y = rampYaw;
      party.step(people, t - EXIT, {
        rampHeight: rampUp,
        rampLength: Math.sqrt(ramp.length ** 2 - rampUp ** 2),
        height: 1.75,
        unitsPerMetre: 1,
        stagger: 1.05,
      });
      damage(crash ? age : -1, hull, scar);
      const next = still ? null : arrivalLineAt(lines, t - EXIT);
      if (next !== caption) {
        caption = next;
        onLine?.(next);
      }
      const jolt = crash && age >= 0 ? Math.exp(-q * 7.5) * 4.5 : 0;
      alignView(t, jolt * Math.sin(q * 70), jolt * Math.sin(q * 82));
      look?.update?.(t);
      renderer.render(scene, camera);
      if (crash && onMark) {
        const phase = age < 0 ? 'flying' : t >= END ? 'down' : 'struck';
        if (marked?.phase !== phase || marked.size !== size || marked.w !== w || marked.h !== h) {
          marked = { phase, size, w, h };
          const hostRect = host.getBoundingClientRect();
          const onScreen = (p) => {
            seen.copy(p).project(camera);
            return { x: hostRect.left + ((seen.x + 1) / 2) * w, y: hostRect.top + ((1 - seen.y) / 2) * h };
          };
          onMark({ phase, hit: onScreen(scar), rest: onScreen(rest), size });
        }
      }
    }
    function frame(now) {
      if (gone) return false;
      gfx.watch(now);
      if (!completed) {
        if (last !== 0) elapsed += Math.min(0.15, (now - last) / 1000);
        last = now;
      }
      pose(Math.min(END, elapsed));
      if (elapsed >= END && !completed) {
        completed = true;
        onComplete?.();
      }
      return !completed;
    }
    const loop = createLoop(
      (now) => {
        try {
          return frame(now);
        } catch {
          dispose();
          onLine?.(null);
          return false;
        }
      },
      { can: () => !gone && !doc.hidden },
    );
    function queue() {
      loop.kick();
    }
    function visibility() {
      last = 0;
      if (!doc.hidden) queue();
    }
    doc.addEventListener('visibilitychange', visibility);
    function replay() {
      if (gone) return;
      elapsed = still ? END : 0;
      last = 0;
      completed = false;
      queue();
    }
    const resize = new ResizeObserver(queue);
    resize.observe(host);
    resize.observe(target);
    win.addEventListener('scroll', queue, { passive: true, capture: true });
    win.addEventListener('resize', queue, { passive: true });
    const removeBoarding = boardOnHull(T, canvas, camera, model, () => elapsed >= EXIT, onBoard);
    signal?.addEventListener('abort', dispose, { once: true });
    replay();
    function dispose() {
      if (gone) return;
      gone = true;
      removeBoarding();
      loop.stop();
      doc.removeEventListener('visibilitychange', visibility);
      resize.disconnect();
      win.removeEventListener('scroll', queue, true);
      win.removeEventListener('resize', queue);
      signal?.removeEventListener('abort', dispose);
      look.dispose();
      model.removeFromParent();
      party.dispose();
      ship.dispose();
      disposeTree(scene, { keepShared: true });
      sun?.shadow?.dispose();
      gfx.dispose();
      canvas.remove();
    }
    return { replay, dispose };
  } catch (error) {
    ship.dispose();
    party.dispose();
    gfx.dispose();
    canvas.remove();
    throw error;
  }
}
