// The fleet's 1,600 m hull, lit as in flight. The original orbital
// backdrop keeps its stars. The sky's glow lights the hull through PMREM.
import * as T from 'three';
import { detailLevel } from '../../lib/detail';
import { lightDestroyer, loadDestroyer } from '../../lib/three/destroyer';
import '../../lib/three/engineBank'; // (the engines' bank, for lightImperial to put on the hull: this room is on the classic renderer)
import { plateHull } from '../../lib/three/hullSurface';
import { lightImperial } from '../../lib/three/imperial';
import { createDeckShadow } from '../../lib/three/light/detailShadow';
import { aoOf, teachFinish } from '../../lib/three/light/finish';
import { createHeroShadow, heroSphere, shadowRoles } from '../../lib/three/light/heroShadow';
import { joinPicture } from '../../lib/three/picture';
import { envSize, shadowPlan } from '../../lib/three/pictureRules';
import { fitTexture } from '../../lib/three/textures';
import { ASTRA } from '../../lib/three/filmTone';

const spots = [
  { name: 'Overview', position: [-1425, 565, -1190], target: [0, 42, -55], fov: 32 },
  { name: 'Tower', position: [-312, 334, 64], target: [0, 257, 505], fov: 29 },
  { name: 'Hull', position: [-530, 260, -162], target: [-125, 98, 195], fov: 29 },
  { name: 'Docking bay', position: [-363, -339, -339], target: [0, -42, -118], fov: 37 },
  { name: 'Engines', position: [-428, 182, 1630], target: [0, 54, 525], fov: 37 },
  { name: 'Engine detail', position: [-106, 37, 1065], target: [-62, -2, 762], fov: 38 },
];

// Orbit about the selected detail. A lens zoom keeps the eye outside the
// hull, even on the close shots. The same two fingers can zoom and pan.
// The view is kept built while the walker is back aboard (./preloadCache.js's
// own slot), its listeners on the tour's one canvas: they hear it only while
// the view is drawn (`setActive`), so a drag or a wheel indoors turns nothing
// out here and takes no pointer from the walk.
export function controls(canvas, camera, target, invalidate) {
  const events = new AbortController();
  const held = new Map();
  let enabled = true;
  const offset = new T.Vector3();
  const orbit = new T.Spherical();
  function rotate(x, y) {
    orbit.setFromVector3(offset.subVectors(camera.position, target));
    orbit.theta -= x;
    orbit.phi = T.MathUtils.clamp(orbit.phi - y, 0.02, Math.PI - 0.02);
    camera.position.copy(target).add(offset.setFromSpherical(orbit));
    camera.lookAt(target);
  }
  function pan(dx, dy) {
    const h = camera.position.distanceTo(target) * 2 * Math.tan(T.MathUtils.degToRad(camera.getEffectiveFOV() / 2));
    offset.set(-dx, dy, 0).multiplyScalar(h / canvas.clientHeight).applyQuaternion(camera.quaternion);
    camera.position.add(offset);
    target.add(offset);
  }
  function zoom(factor) {
    camera.zoom = T.MathUtils.clamp(camera.zoom * factor, 0.55, 32);
    camera.updateProjectionMatrix();
  }
  function listen(type, fn) {
    canvas.addEventListener(type, (e) => enabled && fn(e), { signal: events.signal, passive: false });
  }
  listen('contextmenu', (e) => e.preventDefault());
  listen('pointerdown', (e) => {
    canvas.focus({ preventScroll: true });
    try { canvas.setPointerCapture(e.pointerId); } catch { /* no active pointer: the drag works without it */ }
    held.set(e.pointerId, e);
  });
  listen('lostpointercapture', (e) => held.delete(e.pointerId));
  listen('pointermove', (e) => {
    const was = held.get(e.pointerId);
    if (!was) return;
    const dx = e.clientX - was.clientX, dy = e.clientY - was.clientY;
    held.set(e.pointerId, e);
    if (held.size === 2) {
      const peer = [...held.values()].find((p) => p.pointerId !== e.pointerId);
      const span = (p) => Math.max(1, Math.hypot(peer.clientX - p.clientX, peer.clientY - p.clientY));
      pan(dx / 2, dy / 2);
      zoom(span(e) / span(was));
    } else if (e.shiftKey || (e.buttons & 6)) pan(dx, dy);
    else rotate(dx * 0.005 / camera.zoom, dy * 0.005 / camera.zoom);
    invalidate();
  });
  listen('wheel', (e) => {
    e.preventDefault();
    const dy = e.deltaMode ? e.deltaY * 24 : e.deltaY;
    zoom(Math.exp(-T.MathUtils.clamp(dy * 0.0018, -0.4, 0.4)));
    invalidate();
  });
  return {
    step(key, dt) {
      const x = key('ArrowRight') - key('ArrowLeft'), y = key('ArrowDown') - key('ArrowUp');
      const z = key('KeyW') - key('KeyS'), side = key('KeyD') - key('KeyA');
      if (x || y) rotate(x * dt, y * dt);
      if (side) pan(-side * dt * canvas.clientHeight * 0.5, 0);
      if (z) zoom(Math.exp(z * dt));
      return Boolean(x || y || z || side);
    },
    setActive(on) {
      enabled = Boolean(on);
      if (!enabled) held.clear();
    },
    get active() {
      return enabled;
    },
    dispose: () => events.abort(),
  };
}

// The original star field shifts a little with the line of sight.
function backdrop(scene, map) {
  const sky=new T.Mesh(new T.PlaneGeometry(2,2),new T.ShaderMaterial({
    uniforms:{bg:{value:map},shift:{value:new T.Vector2()},crop:{value:new T.Vector4()}},
    vertexShader:'varying vec2 st;void main(){st=uv;gl_Position=vec4(position.xy,1.,1.);}',
    depthWrite:false,
    fragmentShader:`
      varying vec2 st;
      uniform sampler2D bg;
      uniform vec2 shift;
      uniform vec4 crop;
      void main(){
        vec2 p=crop.xy+st*crop.zw;
        vec3 c=texture2D(bg,p+shift).rgb;
        c+=vec3(.0008,.002,.004)+vec3(.005,.013,.024)*exp(-6.*distance(p,vec2(.88,.61)));
        gl_FragColor=vec4(c,1.);
        #include <colorspace_fragment>
      }`
  }))
  sky.frustumCulled=false
  sky.renderOrder=-999
  scene.add(sky)
  return sky.material.uniforms;
}

// A depth-based contact shading and lens pass. Use the resolved multisample
// depth texture so fine details keep their silhouette even when zoomed out.
function compositor(renderer){
  const half=renderer.extensions.has('EXT_color_buffer_float')
  const depthTexture=new T.DepthTexture(2,2)
  const buffer=new T.WebGLRenderTarget(2,2,{samples:4,type:half?T.HalfFloatType:T.UnsignedByteType,depthTexture})
  const flat=new T.OrthographicCamera(-1,1,1,-1,0,1)
  const post=new T.Mesh(new T.PlaneGeometry(2,2),new T.ShaderMaterial({
    depthWrite:false,depthTest:false,
    uniforms:{image:{value:buffer.texture},depth:{value:depthTexture},param:{value:new T.Vector4()},span:{value:1}},
    vertexShader:'varying vec2 st;void main(){st=uv;gl_Position=vec4(position.xy,0.,1.);}',
    fragmentShader:`
      uniform sampler2D image,depth;
      uniform vec4 param;
      uniform float span;
      varying vec2 st;
      float Z(vec2 p){return param.z/(1.-texture2D(depth,p).r*param.w);}
      float horizon(float dz,float r){
        return clamp(dz/sqrt(dz*dz+r*r),-.92,.92) * (1.-smoothstep(r*2.,r*12.,abs(dz)));
      }
      void main(){
        vec3 c=texture2D(image,st).rgb;
        float z=Z(st);
        float occ=0.;
        if(z<9000.){
          vec2 v=vec2(1.,0.);
          const mat2 rot=mat2(-.737369,.67549,-.67549,-.737369);
          for(int i=0;i<14;i++){
            float a=(float(i)+1.)/14.;
            float r=1.+a*a*min(42.,span*37./z);
            vec2 d=param.xy*v*floor(r+.5);
            float h=horizon(z-Z(st+d),z*r/span)+horizon(z-Z(st-d),z*r/span);
            occ+=max(0.,h-.075);
            v=rot*v;
          }
          c*=max(.27,1.-occ*.084);
        }
        vec3 glow=vec3(0.);
        vec2 v=vec2(.92,.39);
        for(int i=0;i<12;i++){
          vec3 s=texture2D(image,st+param.xy*v*(1.4+float(i)*1.04)).rgb;
          glow+=max(vec3(0.),min(vec3(2.4),s-.64));
          v=mat2(-.737369,.67549,-.67549,-.737369)*v;
        }
        c+=.019*glow;
        gl_FragColor=vec4(c,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`
  }))
  const size = new T.Vector2();
  return {
    // (out of sight: its multisampled half-float target let go, hundreds of MB at 4K, made again at the next draw)
    release() {
      buffer.setSize(2, 2);
      buffer.dispose();
    },
    draw(scene, camera) {
      const { x: width, y: height } = renderer.getDrawingBufferSize(size);
      const samples = width * height > 1.5e7 ? 0 : Math.min(renderer.capabilities.maxSamples, 4);
      if (buffer.samples !== samples) {
        buffer.dispose();
        buffer.samples = samples;
      }
      buffer.setSize(width, height);
      renderer.setRenderTarget(buffer);
      renderer.render(scene, camera);
      renderer.setRenderTarget(null);
      post.material.uniforms.param.value.set(1 / width, 1 / height, camera.near, 1 - camera.near / camera.far);
      post.material.uniforms.span.value = height * camera.projectionMatrix.elements[5] * 0.5;
      renderer.render(post, flat);
    },
    dispose() {
      buffer.dispose();
      depthTexture.dispose();
      post.geometry.dispose();
      post.material.dispose();
    },
  };
}

export async function exterior(_, { renderer, invalidate, reduced }) {
  const model = await loadDestroyer(undefined, { plate: (hull) => plateHull(hull, { white: ASTRA.exposure }), white: ASTRA.exposure, turrets: true });
  if (!model) throw new Error('Could not load the Imperial hull');
  const loader = new T.TextureLoader();
  const [sky, stars] = await Promise.all([
    loader.loadAsync(import.meta.env.BASE_URL + 'textures/universe/sky-glow-sm.webp'),
    loader.loadAsync(import.meta.env.BASE_URL + 'models/imperial/orbit.png'),
  ]);
  stars.colorSpace = T.SRGBColorSpace;
  stars.wrapS = stars.wrapT = T.MirroredRepeatWrapping;
  const tier = detailLevel();
  // Three takes a quarter of an equirect's width for each cube face.
  fitTexture(sky, 4 * envSize(tier));
  sky.colorSpace = T.SRGBColorSpace;
  sky.mapping = T.EquirectangularReflectionMapping;
  const scene = new T.Scene();
  const camera = new T.PerspectiveCamera(32, 1, 1, 12500);
  const sun = new T.DirectionalLight(0xfff5e8);
  sun.position.set(830, 1020, -1190);
  scene.add(model, sun);
  const picture = joinPicture({ renderer, scene, tier, sun, shadows: false, space: true });
  scene.environment = sky;
  const { crop, shift } = backdrop(scene, stars);
  const size = Math.min(renderer.capabilities.maxTextureSize, shadowPlan(tier).size);
  const shadow = createHeroShadow(sun, { size });
  const deck = createDeckShadow(renderer, sun);
  const plate = model.getObjectByName('Hull');
  model.traverse((o) => {
    if (!o.isMesh) return;
    const { cast, receive } = shadowRoles(o.material);
    o.castShadow = cast;
    o.receiveShadow = receive;
    teachFinish(o.material, { ...aoOf(o.geometry), detailShadow: o === plate ? deck : null });
  });
  // The tour moves only the eye. Both shadow maps stay valid for all six views.
  const bounds = heroSphere(model, { at: new T.Vector3() });
  shadow.fit(model.localToWorld(bounds.at), bounds.reach * model.matrixWorld.getMaxScaleOnAxis());
  sun.shadow.autoUpdate = false;
  sun.shadow.needsUpdate = true;
  lightImperial('destroyer', model);
  lightDestroyer(model);
  // (the bells' light on the stern is the engines' bank's, lib/three/engineBank.js: a light a nozzle on every level,
  // where one to four point lights stood for seven bells)
  const shadows = renderer.shadowMap;
  const original = { enabled: shadows.enabled, type: shadows.type };
  const target = new T.Vector3(), direction = new T.Vector3();
  const input = controls(renderer.domElement, camera, target, invalidate);
  const post = compositor(renderer);
  return {
    scene, camera, spots,
    select(view) {
      target.fromArray(view.target);
      camera.zoom = 1;
      camera.near = T.MathUtils.clamp(camera.position.distanceTo(target) * 0.0009, 0.065, 2);
    },
    draw(key, dt) {
      shadows.enabled = true;
      shadows.type = T.PCFShadowMap;
      const moving = input.step(key, dt);
      camera.getWorldDirection(direction);
      const u = T.MathUtils.clamp(camera.aspect * 0.51, 0.48, 1);
      const v = Math.min(1, 2.3 / camera.aspect);
      crop.value.set((1 - u) / 2, (1 - v) * 0.22, u, v);
      shift.value.set(-0.072 * (direction.x - 0.76), 0.065 * (direction.y + 0.29));
      deck.draw(plate, size);
      post.draw(scene, camera);
      return moving || (!reduced && direction.z < 0);
    },
    // shown or put away by the tour (./tour.js's show): put away, it hears no pointer and holds no frame's target
    setActive(on) {
      input.setActive(on);
      if (!on) post.release();
    },
    dispose() {
      input.dispose();
      post.dispose();
      deck.dispose();
      sun.shadow.dispose();
      picture.dispose();
      sky.dispose();
      Object.assign(shadows, original);
    },
  };
}
