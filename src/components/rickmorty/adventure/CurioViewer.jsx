import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { prefersReducedMotion } from '../../../lib/hooks';
import { gltfLoader } from '../../../lib/three/gltf';
import { inkHull } from '../../../lib/three/ink';
import { toonify } from '../portal/toon';
import { gentleRamp } from '../world/kit';

// One curio turning slowly on Rick's bench (./Bench.jsx), in the worlds' own
// finish: flat colour and one step of shadow (../portal/toon.js on the
// world's gentle ramp), and the cast's ink round it. Still if motion is
// reduced. Its renderer and model go when it closes.
export default function CurioViewer({ curio }) {
  const canvas = useRef(null);
  useEffect(() => {
    const el = canvas.current;
    if (!el || !curio) return undefined;
    let r;
    try {
      r = new THREE.WebGLRenderer({ canvas: el, antialias: true, alpha: true });
    } catch {
      return undefined;
    }
    r.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
    const size = () => r.setSize(el.clientWidth, el.clientHeight, false);
    size();
    const scene = new THREE.Scene();
    const cam = new THREE.PerspectiveCamera(30, 1, 0.1, 50);
    cam.position.set(0, 0.9, 3.4);
    cam.lookAt(0, 0.45, 0);
    scene.add(new THREE.HemisphereLight(0xffffff, 0x8a7f6a, 1.4));
    const sun = new THREE.DirectionalLight(0xffffff, 2.2);
    sun.position.set(3, 6, 5);
    scene.add(sun);
    const turn = new THREE.Group();
    scene.add(turn);
    let ink = null;
    let raf = 0;
    let gone = false;
    const still = prefersReducedMotion();
    const draw = () => {
      if (!still) turn.rotation.y += 0.008;
      r.render(scene, cam);
      if (!still) raf = requestAnimationFrame(draw);
    };
    gltfLoader()
      .loadAsync(curio.model)
      .then((g) => {
        if (gone) return;
        const o = toonify(g.scene, { gradientMap: gentleRamp(), dispose: true });
        const box = new THREE.Box3().setFromObject(o);
        const s = new THREE.Vector3();
        box.getSize(s);
        o.scale.setScalar(1 / Math.max(s.x, s.y, s.z));
        box.setFromObject(o);
        const c = new THREE.Vector3();
        box.getCenter(c);
        o.position.set(-c.x, -box.min.y, -c.z);
        turn.add(o);
        ink = inkHull(o, 0.012);
        turn.rotation.y = -0.5;
        draw();
      })
      .catch(() => {});
    window.addEventListener('resize', size);
    return () => {
      gone = true;
      cancelAnimationFrame(raf);
      window.removeEventListener('resize', size);
      scene.traverse((n) => {
        n.geometry?.dispose();
        for (const m of [n.material].flat()) if (m && m !== ink) m.dispose?.();
      });
      ink?.dispose();
      r.dispose();
    };
  }, [curio]);
  return <canvas ref={canvas} className="rm-curio-view" aria-hidden="true" />;
}
