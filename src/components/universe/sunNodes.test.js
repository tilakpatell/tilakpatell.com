import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import * as glsl from './sun';
import * as nodes from './sunNodes';

const FLAGS = ['transparent', 'blending', 'side', 'depthWrite', 'depthTest', 'toneMapped', 'premultipliedAlpha', 'forceSinglePass', 'fog'];
const flags = (m) => Object.fromEntries(FLAGS.map((k) => [k, m[k]]));
const plain = (v) => (v?.toArray ? v.toArray() : v);

describe('sunNodes, the twin of sun', () => {
  it('exports what sun exports, the noise a node function in place of its GLSL', () => {
    expect(Object.keys(nodes).sort()).toEqual([...Object.keys(glsl).filter((k) => k !== 'NOISE_GLSL'), 'snoise'].sort());
    expect(typeof nodes.snoise).toBe('function');
  });

  it.each([glsl, nodes])('keeps the corona on the apparent limb through a close, banked pass', (backend) => {
    const sun = backend.buildSun();
    const [surface, corona] = sun.group.children;
    const radius = surface.geometry.parameters.radius;
    sun.group.scale.setScalar(0.5);
    sun.group.position.set(8, -3, 42);
    const camera = new THREE.PerspectiveCamera(60, 1, 0.01, 1000);
    for (const radii of [12, 3, 1.2]) {
      camera.position.copy(sun.group.position).z += radii * radius * 0.5;
      sun.update(1, camera);
      corona.updateWorldMatrix(true, false);
      const edge = new THREE.Vector3(radius, 0, 0).applyMatrix4(corona.matrixWorld);
      const ray = new THREE.Ray(camera.position, edge.sub(camera.position).normalize());
      expect(ray.distanceToPoint(sun.group.position)).toBeCloseTo(radius * 0.5, 7);
      const turn = corona.quaternion.clone();
      camera.rotateZ(0.4);
      sun.update(1, camera);
      expect(corona.quaternion.angleTo(turn)).toBeLessThan(1e-6);
    }
    camera.position.copy(sun.group.position);
    sun.update(1, camera);
    expect(corona.visible).toBe(false);
    camera.position.z += radius;
    sun.update(1, camera);
    expect(corona.visible).toBe(true);
  });

  it.each([glsl, nodes])('uses fewer faces for a distant disc and restores them on approach', (backend) => {
    const renderer = { getDrawingBufferSize: (v) => v.set(1280, 720) };
    for (const small of [false, true]) {
      const sun = backend.buildSun({ small });
      const surface = sun.group.children[0];
      const geo = surface.geometry;
      const { radius, widthSegments, heightSegments } = geo.parameters;
      const camera = new THREE.PerspectiveCamera(60, 1280 / 720, 0.1, 50000);
      const draw = (distance) => {
        // (from the Sun, where it is: its group stands at layout.js's SUN.at, an orbit from the map's middle)
        camera.position.copy(sun.group.position);
        camera.position.z += radius * distance;
        camera.updateMatrixWorld();
        surface.updateWorldMatrix(true, false);
        surface.onBeforeRender(renderer, null, camera);
        const start = geo.drawRange.start, count = geo.drawRange.count;
        expect(start + count).toBeLessThanOrEqual(geo.index.count);
        return count / 3;
      };
      const faces = (step) => 2 * widthSegments / step * (heightSegments / step - 1);
      expect(draw(1.24)).toBe(faces(1));
      expect(draw(30)).toBe(faces(2));
      expect(draw(180)).toBe(faces(4));
      expect(draw(1.24)).toBe(faces(1));
    }
  });

  it('builds the surface and the corona under node materials, the same flags, uniforms and draw order', () => {
    const tex = new THREE.DataTexture(new Uint8Array([200, 120, 40, 255]), 1, 1);
    for (const T of [{}, { sun: tex, small: true }]) {
      const a = glsl.buildSun(T);
      const n = nodes.buildSun(T);
      expect(n.group.position.toArray()).toEqual(a.group.position.toArray());
      expect(n.group.children).toHaveLength(a.group.children.length);
      a.update(7.5, new THREE.PerspectiveCamera());
      n.update(7.5, new THREE.PerspectiveCamera());
      n.group.children.forEach((o, i) => {
        const was = a.group.children[i];
        expect(o.material.isNodeMaterial).toBe(true);
        expect(flags(o.material)).toEqual(flags(was.material));
        expect(o.renderOrder).toBe(was.renderOrder);
        expect(o.geometry.attributes.position.count).toBe(was.geometry.attributes.position.count);
        expect(o.rotation.toArray()).toEqual(was.rotation.toArray());
        expect(o.quaternion.toArray()).toEqual(was.quaternion.toArray());
        expect(Object.keys(o.material.uniforms).sort()).toEqual(Object.keys(was.material.uniforms).sort());
        // (no map: the twin’s uMap holds a stand-in texel, never shown)
        for (const k of Object.keys(was.material.uniforms)) if (k !== 'uMap' || T.sun) expect([k, plain(o.material.uniforms[k].value)]).toEqual([k, plain(was.material.uniforms[k].value)]);
      });
    }
  });
});
