import * as THREE from 'three';
import { describe, expect, it, vi } from 'vitest';
import { copyShip, ownMaterial, rideDistance, rideShip } from './rideShip';
import { GLASS } from './shipCopy';
import { CROSS_JOIN, LEAVE, MOUTH, OUT, SHIP_FAR, SHIP_NEAR, chasePlace } from './crossing';
import { HOLD_AT, T } from './timeline';
import { WALL_PASS } from './ridePicture';
import { tunnelLight } from './tunnelStage';

// a stand-in for the map’s ship: a pivot (scaled and banked, as the map
// flies it) round a hull 0.36 long, a part painted as the map paints it (a
// node twin of a classic material), a glass dome, a hidden stand-in, a line
// round the hull pushed out in its shader, and a spark of points
function mapShip() {
  const picture = new THREE.Texture();
  const hull = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.1, 0.36), new THREE.MeshStandardMaterial({ color: '#ff0000', map: picture, metalness: 0.9 }));
  const painted = new THREE.MeshStandardMaterial({ color: '#00ff00', map: picture });
  painted.isNodeMaterial = true;
  painted.type = 'MeshStandardNodeMaterial';
  const wing = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.02, 0.1), painted);
  const dome = new THREE.Mesh(new THREE.SphereGeometry(0.04, 16, 12), new THREE.MeshLambertMaterial({ color: '#bfe8ff', transparent: true, opacity: 0.6 }));
  const standIn = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial());
  standIn.visible = false;
  const inked = new THREE.MeshBasicMaterial({ side: THREE.BackSide });
  inked.isNodeMaterial = true;
  inked.type = 'MeshBasicNodeMaterial';
  inked.setupPositionView = () => {};
  const ink = new THREE.Mesh(hull.geometry, inked);
  const spark = new THREE.Points(new THREE.BufferGeometry(), new THREE.PointsMaterial());
  const group = new THREE.Group();
  group.add(hull, wing, dome, standIn, ink, spark);
  const pivot = new THREE.Group();
  pivot.add(group);
  pivot.scale.setScalar(0.26 / 0.36);
  pivot.rotation.set(0.1, 0, -0.3);
  pivot.position.set(40, 2, -7);
  return { pivot, hull, wing, dome, picture };
}

const meshes = (root) => {
  const out = [];
  root.traverse((o) => o.isMesh && out.push(o));
  return out;
};

describe('the copy of the map’s ship', () => {
  it('keeps what it shows, and drops what it hides, its lines pushed out in a shader and its points', () => {
    const { pivot } = mapShip();
    const copy = copyShip(pivot);
    expect(meshes(copy.root)).toHaveLength(3);
    let points = 0;
    copy.root.traverse((o) => (points += o.isPoints ? 1 : 0));
    expect(points).toBe(0);
    copy.dispose();
  });

  it('is at rest and measured along its nose', () => {
    const { pivot } = mapShip();
    const copy = copyShip(pivot);
    expect(copy.root.position.length()).toBe(0);
    expect(copy.root.scale.x).toBe(1);
    expect(copy.root.quaternion.angleTo(new THREE.Quaternion())).toBe(0);
    expect(copy.length).toBeCloseTo(0.36, 6);
    copy.dispose();
  });

  it('draws with materials of its own, classic ones, see-through from the start and writing depth', () => {
    const { pivot, hull, wing, dome } = mapShip();
    const copy = copyShip(pivot);
    const [h, w, d] = meshes(copy.root);
    expect(d.material).not.toBe(dome.material);
    expect(h.material).not.toBe(hull.material);
    expect(w.material).not.toBe(wing.material);
    expect(w.material.type).toBe('MeshStandardMaterial');
    expect(w.material.isNodeMaterial).toBeUndefined();
    expect(w.material.color.getHexString()).toBe('00ff00');
    expect(h.material.color.getHexString()).toBe('ff0000');
    for (const m of [h.material, w.material, d.material]) {
      expect(m.transparent).toBe(true);
      expect(m.depthWrite).toBe(true);
    }
    expect(h.material.metalness).toBeLessThan(0.9); // (nothing round it to reflect)
    expect(copy.materials.find(([m]) => m === d.material)[1]).toBe(0.6); // (its glass as see-through as it was)
    copy.dispose();
  });

  it('wraps the map’s geometries and pictures, sharing their data, so neither’s freeing reaches the other', () => {
    const { pivot, hull, picture } = mapShip();
    const freed = vi.fn();
    hull.geometry.addEventListener('dispose', freed);
    hull.material.addEventListener('dispose', freed);
    picture.addEventListener('dispose', freed);
    const copy = copyShip(pivot);
    const [h, w] = meshes(copy.root);
    expect(h.geometry).not.toBe(hull.geometry);
    expect(h.geometry.attributes.position).toBe(hull.geometry.attributes.position);
    expect(h.geometry.index).toBe(hull.geometry.index);
    expect(h.material.map).not.toBe(picture);
    expect(h.material.map.source).toBe(picture.source);
    expect(w.material.map).toBe(h.material.map); // (one picture, sent once)
    copy.dispose();
    expect(freed).not.toHaveBeenCalled();
    expect(copy.root.parent).toBeNull();
  });

  // (the cruiser’s Rick and Morty: skinned figures sat aboard, their bones in the ship)
  const crewed = () => {
    const { pivot } = mapShip();
    const geo = new THREE.BoxGeometry(0.04, 0.08, 0.04);
    const n = geo.attributes.position.count;
    geo.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(new Array(n * 4).fill(0), 4));
    geo.setAttribute('skinWeight', new THREE.Float32BufferAttribute(Array.from({ length: n * 4 }, (_, i) => (i % 4 ? 0 : 1)), 4));
    const bone = new THREE.Bone();
    bone.position.set(0, 0.05, 0);
    const rick = new THREE.SkinnedMesh(geo, new THREE.MeshStandardMaterial({ color: '#c8e0f0' }));
    rick.add(bone);
    pivot.children[0].add(rick);
    pivot.updateMatrixWorld(true);
    rick.bind(new THREE.Skeleton([bone]));
    return { pivot, rick, bone };
  };

  it('seats the figures aboard on bones of its own, so they ride where the copy is, not where the page flew them', () => {
    const { pivot, rick, bone } = crewed();
    const copy = copyShip(pivot, { same: true });
    const skinned = [];
    copy.root.traverse((o) => o.isSkinnedMesh && skinned.push(o));
    expect(skinned).toHaveLength(1);
    const [own] = skinned;
    expect(own.skeleton).not.toBe(rick.skeleton);
    expect(own.skeleton.bones[0]).not.toBe(bone);
    let inside = false;
    copy.root.traverse((o) => (inside ||= o === own.skeleton.bones[0]));
    expect(inside).toBe(true);
    expect(rick.skeleton.bones[0]).toBe(bone); // (the page’s own left as it was)
    // a corner of the figure, as drawn: by the copy, near its middle; the page’s, out where it flew
    const holder = new THREE.Group();
    holder.add(copy.root);
    holder.position.set(0, 0, -1);
    holder.updateMatrixWorld(true);
    own.skeleton.update();
    const at = own.getVertexPosition(0, new THREE.Vector3()).applyMatrix4(own.matrixWorld);
    expect(at.distanceTo(new THREE.Vector3(0, 0, -1))).toBeLessThan(0.5);
    rick.skeleton.update();
    const page = rick.getVertexPosition(0, new THREE.Vector3()).applyMatrix4(rick.matrixWorld);
    expect(page.distanceTo(new THREE.Vector3(40, 2, -7))).toBeLessThan(0.5);
    copy.dispose();
  });

  it('draws what the page drew solid before its glass, so the crew under the dome shows through it', () => {
    const { pivot, rick } = crewed();
    const dome = pivot.children[0].children.find((o) => o.material?.opacity === 0.6);
    const copy = copyShip(pivot, { same: true });
    const order = new Map();
    copy.root.traverse((o) => o.isMesh && order.set(o.isSkinnedMesh ? 'rick' : o.material.opacity < 1 ? 'dome' : `hull${order.size}`, o.renderOrder));
    expect(dome).toBeTruthy();
    expect(rick.material.transparent).toBe(false);
    expect(order.get('rick')).toBe(0);
    expect(order.get('dome')).toBe(GLASS);
    copy.dispose();
  });

  it('drops a figure whose bones aren’t in the ship, rather than draw it where the page has them', () => {
    const { pivot, rick } = crewed();
    const away = new THREE.Bone();
    rick.bind(new THREE.Skeleton([away]));
    const copy = copyShip(pivot, { same: true });
    let skinned = 0;
    copy.root.traverse((o) => (skinned += o.isSkinnedMesh ? 1 : 0));
    expect(skinned).toBe(0);
    copy.dispose();
  });

  it('is none for nothing to show', () => {
    expect(copyShip(null)).toBeNull();
    expect(copyShip(new THREE.Group())).toBeNull();
    const odd = new THREE.Group();
    odd.add(new THREE.Mesh(new THREE.BoxGeometry(), new THREE.ShaderMaterial()));
    expect(copyShip(odd)).toBeNull();
  });

  it('copies no material it can’t draw as it should', () => {
    expect(ownMaterial(new THREE.ShaderMaterial())).toBeNull();
    expect(ownMaterial(null)).toBeNull();
    const physical = ownMaterial(new THREE.MeshPhysicalMaterial({ transmission: 1 }));
    expect(physical.type).toBe('MeshStandardMaterial'); // (no second pass for glass a tunnel hides)
  });

  it('copies every lit material as a standard one, in the one picture: none falls back to Lambert', () => {
    const lambert = ownMaterial(new THREE.MeshLambertMaterial({ color: '#336699' }));
    expect(lambert.type).toBe('MeshStandardMaterial');
    expect(`#${lambert.color.getHexString()}`).toBe('#336699');
    expect([lambert.roughness, lambert.metalness]).toEqual([1, 0]);
    // (as rough as it was shiny: Blinn-Phong's exponent as GGX's roughness)
    const phong = ownMaterial(new THREE.MeshPhongMaterial({ shininess: 98 }));
    expect(phong.type).toBe('MeshStandardMaterial');
    expect(phong.roughness).toBeCloseTo(Math.sqrt(2 / 100), 9);
    expect(ownMaterial(new THREE.MeshPhongMaterial({ shininess: 0 })).roughness).toBe(1);
  });

  it('copies a toon material as a standard one stepped by its own gradient, so its drawn terminator stays', () => {
    const gradient = new THREE.DataTexture(new Uint8Array([0, 0, 0, 255, 115, 115, 115, 255, 255, 255, 255, 255]), 3, 1);
    const toon = new THREE.MeshToonMaterial({ color: '#ff8800', gradientMap: gradient });
    const copy = ownMaterial(toon);
    expect(copy.type).toBe('MeshStandardMaterial');
    expect(`#${copy.color.getHexString()}`).toBe('#ff8800');
    expect(copy.roughness).toBe(1);
    expect(Array.from(copy.userData.pictureRamp).map((v) => Math.round(v * 255))).toEqual([0, 115, 255]);
    const sh = { fragmentShader: '#include <lights_physical_pars_fragment>', vertexShader: '', uniforms: {} };
    copy.onBeforeCompile(sh);
    expect(sh.fragmentShader).toContain('pictureRamp');
    expect(copy.customProgramCacheKey()).toContain('ramp:');
    // (a toon one with no gradient: three's three bands, as the picture's default)
    expect(ownMaterial(new THREE.MeshToonMaterial()).userData.pictureRamp).toBeDefined();
  });
});

describe('the ship riding the tunnel', () => {
  const look = { pale: [0.7, 0.85, 1], deep: [0, 0.05, 0.15], engine: [0.7, 0.85, 1] };

  it('is none without a ship, so a jump rides on without one', () => {
    expect(rideShip(null, look)).toBeNull();
    expect(rideShip({ object: null, engines: [] }, look)).toBeNull();
  });

  it('is a length long, lit by the light ahead, its engines alight where its exhaust leaves', () => {
    const { pivot } = mapShip();
    const ride = rideShip({ object: pivot, engines: [[-0.05, 0, 0.18], [0.05, 0, 0.18], ['not', 'a', 'place']] }, look);
    const box = new THREE.Box3();
    ride.holder.updateMatrixWorld(true);
    ride.holder.traverse((o) => o.isMesh && o.name !== 'engine-flame' && box.union(new THREE.Box3().setFromObject(o)));
    const size = box.getSize(new THREE.Vector3());
    expect(size.z).toBeCloseTo(1, 1);
    // (one key, the tunnel's heart, and the walls' two lights as they pass: no sky, no fill; the light
    // round it is the one picture's, ridePicture.js)
    expect(ride.lights.map((l) => l.type)).toEqual(['DirectionalLight', 'DirectionalLight', 'DirectionalLight']);
    expect(ride.key).toBe(ride.lights[0]);
    const walls = ride.lights.slice(1);
    for (const l of walls) expect(l.castShadow).toBe(false);
    // (lit by the tunnel it rides: tunnelStage.js's light, laid on at the picture's level)
    ride.lightBy(tunnelLight(3.3, 1), 2);
    expect(ride.key.intensity).toBeCloseTo(2 * tunnelLight(3.3, 1).key.level, 6);
    for (const l of walls) {
      expect(l.target).toBe(ride.holder);
      expect(l.intensity).toBeGreaterThanOrEqual(0);
      expect(l.intensity).toBeLessThanOrEqual(2 * WALL_PASS.share);
      expect(l.position.distanceTo(ride.holder.position)).toBeCloseTo(10, 4);
    }
    expect(walls[0].intensity + walls[1].intensity).toBeGreaterThan(0); // (one or the other is always passing)
    // (aimed at a mark of its own: the picture moves its key's target, which must never be the ship)
    expect(ride.key.target).not.toBe(ride.holder);
    expect(ride.key.position.z).toBeLessThan(ride.key.target.position.z); // (from ahead)
    let sprites = 0;
    let flames = 0;
    ride.holder.traverse((o) => {
      sprites += o.isSprite ? 1 : 0;
      flames += o.name === 'engine-flame' ? 1 : 0;
    });
    expect(sprites).toBe(2);
    expect(flames).toBe(2); // (a plume out of each nozzle, besides its glow)
    expect(ride.pictures().length).toBeGreaterThanOrEqual(2);
    ride.dispose();
  });

  it('brings a narrow ship up to a fifth of the view across, but never so long its tail reaches the lens', () => {
    const narrow = (w) => {
      const pivot = new THREE.Group();
      pivot.add(new THREE.Mesh(new THREE.BoxGeometry(w, 0.1, 1), new THREE.MeshStandardMaterial()));
      const ride = rideShip({ object: pivot, engines: [] }, look);
      ride.holder.updateMatrixWorld(true);
      const size = new THREE.Box3().setFromObject(ride.holder).getSize(new THREE.Vector3());
      ride.dispose();
      return size;
    };
    expect(narrow(0.5).x).toBeCloseTo(0.8, 6); // (an RV from behind: 0.8 across, 1.6 long)
    expect(narrow(0.5).z).toBeCloseTo(1.6, 6);
    expect(narrow(0.2).z).toBeCloseTo(1.8, 6); // (no longer than that)
    expect(narrow(1.2).z).toBeCloseTo(1, 6); // (a wide one is a length long)
  });

  it('comes in with the tunnel, rides straight on its rail, and clears cleanly as the exit completes', () => {
    const { pivot, dome } = mapShip();
    const ride = rideShip({ object: pivot, engines: [] }, look);
    const glass = () => {
      let m = null;
      ride.holder.traverse((o) => {
        if (o.isMesh && o.material.color.getHexString() === dome.material.color.getHexString()) m = o.material;
      });
      return m;
    };
    expect(glass().opacity).toBe(0); // (a frame drawn before its first update shows nothing of it)
    ride.update(0, 0, 0);
    expect(ride.holder.visible).toBe(false);
    ride.update(HOLD_AT, 3, 1);
    expect(ride.holder.visible).toBe(true);
    expect(glass().opacity).toBeCloseTo(0.6, 6);
    const x0 = ride.holder.position.x;
    const y0 = ride.holder.position.y;
    const z = ride.holder.position.z;
    ride.update(T.tunnel + 0.05 * (T.end - T.tunnel), 3.4, 1);
    expect(ride.holder.position.z).toBeLessThan(z); // (accelerated forward down -z)
    expect(Math.abs(ride.holder.position.x - x0)).toBeLessThan(0.01); // (never slides diagonally to 0,0)
    expect(Math.abs(ride.holder.position.y - y0)).toBeLessThan(0.01);
    expect(ride.holder.visible).toBe(true); // (still crisp at the start of exit)
    expect(glass().opacity).toBeCloseTo(0.6, 6);
    ride.update(T.tunnel + 0.28 * (T.end - T.tunnel), 3.55, 1);
    expect(ride.holder.visible).toBe(false); // (gone before the opening reveals the page's own ship underneath)
    ride.dispose();
  });

  it('flies arrow-straight with a subtle heroic cant and zero tail-waggle', () => {
    const { pivot } = mapShip();
    const ride = rideShip({ object: pivot, engines: [] }, look);
    let most = 0;
    for (let c = 0; c < 20; c += 0.1) {
      ride.update(HOLD_AT, c, 1);
      most = Math.max(most, Math.abs(ride.holder.rotation.z));
      expect(ride.holder.rotation.x).toBeCloseTo(0.015, 6);
      expect(ride.holder.rotation.y).toBe(0);
    }
    expect(most).toBeGreaterThan(0.02);
    expect(most).toBeLessThanOrEqual(0.035 + 1e-9);
    ride.dispose();
  });

});

describe('the ship riding through a great portal', () => {
  const look = { engine: [0.7, 0.85, 1] };
  const cross = (name, from = CROSS_JOIN) => ({ from, name, aspect: () => 16 / 9 });
  const place = chasePlace();
  const tan = Math.tan((place.fov * Math.PI) / 360);
  const unit = place.depth / SHIP_NEAR;

  // the page’s ship in its scene, lit by a key, a fill and an ambient, and a
  // hull taught a patch of the page’s (a uniform of its own, a way in the world)
  function onPage() {
    const { pivot, hull } = mapShip();
    const rim = { value: new THREE.Vector3(0, 1, 0) };
    hull.material.onBeforeCompile = (shader) => {
      shader.uniforms.uRimDir = rim;
    };
    hull.material.customProgramCacheKey = () => 'page-patch';
    const scene = new THREE.Scene();
    const key = new THREE.DirectionalLight('#fff8f0', 2.35);
    key.position.set(-30, 31, 24);
    const ambient = new THREE.AmbientLight('#a9b6ea', 0.31);
    scene.add(pivot, key, ambient);
    scene.updateMatrixWorld(true);
    return { pivot, hull, rim, key };
  }
  const material = (ride, colour) => {
    let m = null;
    ride.holder.traverse((o) => {
      if (o.isMesh && o.material.color.getHexString() === colour) m = o.material;
    });
    return m;
  };

  it('is drawn in a scene of its own, through the chase view’s lens, as big as the page flies it', () => {
    const { pivot } = onPage();
    const ride = rideShip({ object: pivot, engines: [] }, look, { crossing: cross('gatehome') });
    expect(ride.scene.isScene).toBe(true);
    expect(ride.camera.fov).toBe(34);
    ride.update(T.jump, 1, 1);
    ride.holder.updateMatrixWorld(true);
    const size = new THREE.Box3().setFromObject(ride.holder).getSize(new THREE.Vector3());
    expect(Math.max(size.x, size.y, size.z)).toBeLessThan(0.4); // (0.26 long, banked: the page’s own size)
    ride.dispose();
  });

  it('is drawn by the page’s own patches, on its numbers as the page left them, kept its own', () => {
    const { pivot, hull, rim } = onPage();
    const ride = rideShip({ object: pivot, engines: [] }, look, { crossing: cross('gate') });
    const m = material(ride, 'ff0000');
    expect(m).not.toBe(hull.material);
    expect(m.type).toBe('MeshStandardMaterial');
    expect(m.metalness).toBe(0.9); // (not held down: it has the page’s reflections)
    const shader = { uniforms: { diffuse: { value: new THREE.Color() } }, vertexShader: '', fragmentShader: '' };
    m.onBeforeCompile(shader);
    expect(shader.uniforms.uRimDir).not.toBe(rim);
    expect(shader.uniforms.uRimDir.value.length()).toBeCloseTo(1, 9);
    expect(m.customProgramCacheKey()).toBe('page-patch|ride');
    rim.value.set(1, 0, 0); // (the page goes on; the copy keeps what it had)
    const again = { uniforms: {}, vertexShader: '', fragmentShader: '' };
    m.onBeforeCompile(again);
    expect(again.uniforms.uRimDir).toBe(shader.uniforms.uRimDir);
    ride.dispose();
  });

  it('is lit by the page’s own lights, as they lit it', () => {
    const { pivot, key } = onPage();
    const ride = rideShip({ object: pivot, engines: [] }, look, { crossing: cross('rift') });
    const lights = [];
    ride.scene.traverse((o) => o.isLight && lights.push(o));
    expect(lights.map((l) => l.type).sort()).toEqual(['AmbientLight', 'DirectionalLight']);
    const own = lights.find((l) => l.isDirectionalLight);
    expect(own.color.getHexString()).toBe(key.color.getHexString());
    expect(own.intensity).toBe(key.intensity);
    // (its way, in the ship’s own frame, as it was on the page)
    const onShip = key.position.clone().normalize().applyQuaternion(pivot.getWorldQuaternion(new THREE.Quaternion()).invert());
    const back = own.position.clone().applyQuaternion(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), -place.pitch));
    expect(back.distanceTo(onShip)).toBeLessThan(1e-6);
    ride.dispose();
  });

  it('through a crossing the map framed, starts a spark in the mouth’s eye and is where the chase view has it by the flash', () => {
    const { pivot } = onPage();
    const ride = rideShip({ object: pivot, engines: [] }, look, { crossing: cross('gate') });
    ride.update(CROSS_JOIN, 0, 1);
    const p = ride.holder.position;
    expect(-p.z).toBeCloseTo(SHIP_FAR * unit, 6);
    // (as a share of the half-height, as far off as it is)
    expect(p.x / (-p.z * tan)).toBeCloseTo(MOUTH.gate.eye[0], 6);
    expect(p.y / (-p.z * tan)).toBeCloseTo(MOUTH.gate.eye[1], 6);
    ride.update(T.flash, 0, 1);
    expect(-p.z).toBeCloseTo(place.depth, 6);
    expect(p.x).toBeCloseTo(0, 6);
    expect(p.y / (-p.z * tan)).toBeCloseTo(place.eye, 2);
    ride.dispose();
  });

  it('on the ways home, is where the page’s chase view had it from the first frame', () => {
    for (const name of ['gatehome', 'rifthome']) {
      const { pivot } = onPage();
      const ride = rideShip({ object: pivot, engines: [] }, look, { crossing: cross(name) });
      ride.update(CROSS_JOIN, 0, 1);
      expect(-ride.holder.position.z).toBeCloseTo(place.depth, 6);
      expect(ride.holder.position.y / (place.depth * tan)).toBeCloseTo(place.eye, 2);
      ride.dispose();
    }
  });

  it('shoots on into the light as the hold ends and is gone as the way out opens, never beside the page’s own ship', () => {
    for (const name of ['gatehome', 'rifthome', 'rift']) {
      const { pivot } = onPage();
      const ride = rideShip({ object: pivot, engines: [] }, look, { crossing: cross(name) });
      ride.update(HOLD_AT, 2, 1);
      expect(ride.holder.visible).toBe(true);
      const z = ride.holder.position.z;
      ride.update(T.tunnel, 2.1, 1);
      expect(ride.holder.position.z).toBeLessThan(z); // (on ahead, down its view)
      ride.update(LEAVE.gone, 2.2, 1);
      expect(ride.holder.visible).toBe(false);
      ride.update(T.tunnel + 0.6 * OUT, 2.6, 1);
      expect(ride.holder.visible).toBe(false);
      ride.dispose();
    }
  });

  it('holds where the chase view has it through the gate’s drop out of hyperspace, jolted, then faded onto the page’s own', () => {
    const { pivot } = onPage();
    const ride = rideShip({ object: pivot, engines: [] }, look, { crossing: cross('gate') });
    ride.fly((t) => (t >= T.tunnel ? { fade: t >= T.tunnel + 300 ? 0 : 1, lurch: t === T.tunnel + 100 ? 1 : 0 } : null));
    ride.update(HOLD_AT, 2, 1);
    const z = ride.holder.position.z;
    ride.update(T.tunnel, 2.05, 1);
    expect(ride.holder.position.z).toBeCloseTo(z, 6); // (not flown off into the way out)
    expect(-ride.holder.position.z).toBeCloseTo(place.depth, 6);
    ride.update(T.tunnel + 100, 2.1, 1);
    expect(-ride.holder.position.z).toBeLessThan(place.depth * 0.95); // (thrown at the camera as it brakes)
    ride.update(T.tunnel + 200, 2.2, 1);
    expect(-ride.holder.position.z).toBeCloseTo(place.depth, 6); // (and back where the page has its own)
    expect(ride.holder.visible).toBe(true);
    ride.update(T.tunnel + 300, 2.3, 1);
    expect(ride.holder.visible).toBe(false);
    ride.fly(null);
    ride.update(T.tunnel + 600, 3, 1);
    expect(-ride.holder.position.z).toBeGreaterThan(place.depth);
    ride.dispose();
  });
  it('answers the fire: knocked aside by a bolt let through, settling back, and weaving while the fire’s on', () => {
    const { pivot } = onPage();
    const ride = rideShip({ object: pivot, engines: [] }, look, { crossing: cross('gate') });
    const t = HOLD_AT - 1;
    let clock = 2;
    ride.update(t, clock, 1);
    const rest = { ...ride.screen() };
    // a bolt from the left, let through: the ship knocked right and rolled, then back where it rode
    ride.react('hit', [0.8, 0.1, 0.6]);
    for (let i = 0; i < 6; i++) ride.update(t, (clock += 1 / 60), 1);
    const knocked = { ...ride.screen() };
    expect(knocked.x).toBeGreaterThan(rest.x + 0.01);
    for (let i = 0; i < 150; i++) ride.update(t, (clock += 1 / 60), 1);
    expect(Math.abs(ride.screen().x - rest.x)).toBeLessThan(0.02);
    // the deflector raised: a flick of its roll, gone again
    const roll = () => new THREE.Euler().setFromQuaternion(ride.holder.quaternion, 'XYZ').z;
    const before = roll();
    ride.react('raise', [-0.5, 0, 0.8]);
    for (let i = 0; i < 8; i++) ride.update(t, (clock += 1 / 60), 1);
    expect(Math.abs(roll() - before)).toBeGreaterThan(0.05);
    // weaving: further across the screen over a few seconds than at rest
    const span = (on) => {
      ride.evade(on);
      let lo = Infinity;
      let hi = -Infinity;
      for (let i = 0; i < 400; i++) {
        ride.update(t, (clock += 1 / 60), 1);
        if (i > 200) {
          lo = Math.min(lo, ride.screen().x);
          hi = Math.max(hi, ride.screen().x);
        }
      }
      return hi - lo;
    };
    expect(span(1)).toBeGreaterThan(span(0) + 0.08);
    ride.dispose();
  });
  it('allows crossShip to accept optional tunnelLight override via lightBy', () => {
    const { pivot } = onPage();
    const ride = rideShip({ object: pivot, engines: [] }, look, { crossing: cross('gate') });
    ride.lightBy(tunnelLight(3.3, 1), 2);
    const dirLights = [];
    ride.scene.traverse((o) => o.isDirectionalLight && dirLights.push(o));
    expect(dirLights.length).toBe(4); // (original map key muted + tunnel key + 2 passing walls)
    expect(dirLights[0].intensity).toBe(0);
    expect(dirLights[1].intensity).toBeCloseTo(2 * tunnelLight(3.3, 1).key.level, 6);
    ride.lightBy(null);
    expect(dirLights[0].intensity).toBeGreaterThan(0);
    expect(dirLights[1].intensity).toBe(0);
    ride.dispose();
  });
});

describe('the ship in the tunnel at its own size', () => {
  const look = { pale: [0.7, 0.85, 1], deep: [0, 0.05, 0.15], engine: [0.7, 0.85, 1] };
  it('keeps large ships cleanly ahead of the camera via rideDistance', () => {
    expect(rideDistance(32)).toBeCloseTo(32 * 1.55, 6);
    expect(rideDistance(0.7)).toBe(SHIP_NEAR);
  });
  it('flies an X-wing and the Falcon at their true lengths in the tube, the Falcon the bigger', async () => {
    const { shipInTube } = await import('./tunnelStage');
    const frameHeightAt = (z) => 2 * Math.abs(z) * Math.tan((60 * Math.PI) / 360);
    const makeRide = (kind) => {
      const { pivot } = mapShip();
      const ride = rideShip({ object: pivot, engines: [], kind }, look);
      const box = new THREE.Box3();
      ride.holder.updateMatrixWorld(true);
      ride.holder.traverse((o) => o.isMesh && o.name !== 'engine-flame' && box.union(new THREE.Box3().setFromObject(o)));
      return { ride, len: box.getSize(new THREE.Vector3()).z };
    };
    const xwing = makeRide('xwing');
    const cruiser = makeRide('cruiser');
    const rv = makeRide('rv');
    const falcon = makeRide('falcon');
    const destroyer = makeRide('destroyer');
    expect(xwing.len).toBeCloseTo(shipInTube(13.4), 2);
    expect(falcon.len).toBeCloseTo(shipInTube(34.75), 2);
    // smaller ships stay at true size and ride closer so they read clearly (~14–22% of frame height)
    for (const small of [cruiser, rv, xwing]) {
      const share = small.len / frameHeightAt(small.ride.holder.position.z);
      expect(share).toBeGreaterThanOrEqual(0.14);
      expect(share).toBeLessThanOrEqual(0.22);
      expect(small.ride.span).toBeLessThan(falcon.ride.span);
    }
    expect(falcon.ride.holder.position.z).toBeCloseTo(-SHIP_NEAR, 6);
    expect(destroyer.ride.holder.position.z).toBeCloseTo(-SHIP_NEAR, 6);
    for (const r of [cruiser, rv, xwing, falcon, destroyer]) r.ride.dispose();
  });
});
