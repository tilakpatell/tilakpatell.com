// The host page of scripts/astra-surface-slab.mjs: the test slab (slab.js) drawn with the new engine's ground
// material (src/astra/surface/ground.js), a sun and a sky, no shadows. window.slab.shoot({ eye, at, clock,
// quality, lat, moisture, plants }) draws one frame and says when it has.
import * as T from 'three';
import { SLAB, heightAt, fieldsAt } from './slab.js';
import { groundGLSL, groundUniforms } from '../../src/astra/surface/ground.js';
import { createCover } from '../../src/astra/cover.js';

const canvas = document.getElementById('host');
const gl = new T.WebGLRenderer({ canvas, antialias: true, alpha: false, preserveDrawingBuffer: true, logarithmicDepthBuffer: false });
gl.setPixelRatio(1);
gl.setSize(window.innerWidth, window.innerHeight, false);
gl.outputColorSpace = T.LinearSRGBColorSpace;
gl.toneMapping = T.NoToneMapping;
const slab = (window.slab = { ready: false, errors: [], frames: 0 });

// the slab as a mesh, its fields per vertex
const { size, cells } = SLAB, step = size / cells;
const geo = new T.PlaneGeometry(size, size, cells, cells);
geo.rotateX(-Math.PI / 2);
const pos = geo.attributes.position, fields = new Float32Array(pos.count * 2);
for (let i = 0; i < pos.count; i += 1) {
  const x = pos.getX(i), z = pos.getZ(i);
  pos.setY(i, heightAt(x, z));
  const f = fieldsAt(x, z, step);
  fields[2 * i] = f.crest;
  fields[2 * i + 1] = f.flow;
}
geo.setAttribute('fields', new T.BufferAttribute(fields, 2));
geo.computeVertexNormals();

const SKY = new T.Color(0.42, 0.55, 0.75);
const uniforms = {
  uGroundScans: { value: null }, uGroundSize: { value: [] }, uGroundClock: { value: new T.Vector4() }, uGroundSeed: { value: 7 },
  uGroundSun: { value: new T.Vector3() }, uGroundLayers: { value: 3 }, uGroundFix: { value: 15 },
  uEye: { value: new T.Vector3() }, uPixel: { value: 0.001 }, uLat: { value: 0.6 }, uMoisture: { value: 0.55 }, uPlants: { value: 0.8 },
  uSunColor: { value: new T.Vector3(3.2, 3.0, 2.7) }, uSky: { value: new T.Vector3(SKY.r, SKY.g, SKY.b) },
};
const material = new T.ShaderMaterial({
  uniforms,
  glslVersion: T.GLSL3,
  vertexShader: /* glsl */ `
in vec2 fields;
out vec3 vPos;out vec3 vNormal;out vec2 vFields;
void main(){vPos=position;vNormal=normal;vFields=fields;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
  fragmentShader: /* glsl */ `
precision highp float;precision highp int;
in vec3 vPos;in vec3 vNormal;in vec2 vFields;
out vec4 outColor;
uniform vec3 uEye;uniform float uPixel;uniform float uLat;uniform float uMoisture;uniform float uPlants;uniform vec3 uSunColor;uniform vec3 uSky;
${groundGLSL}
vec3 aces(vec3 x){return clamp((x*(2.51*x+.03))/(x*(2.43*x+.59)+.14),0.,1.);}
void main(){
  GroundIn g;
  g.rel=vPos-uEye;g.tile=vPos+vec3(2048.,0.,2048.);g.up=vec3(0.,1.,0.);g.normal=normalize(vNormal);
  g.height=vPos.y+300.;g.lat=uLat;g.footprint=length(g.rel)*uPixel;g.fields=vec4(vFields,uMoisture,uPlants);g.lift=0.;
  GroundOut o=groundSurface(g);
  vec3 n=o.normal,v=normalize(-g.rel),l=normalize(uGroundSun),h=normalize(l+v);
  float nl=max(dot(n,l),0.),nv=max(dot(n,v),1e-3),nh=max(dot(n,h),0.),a=o.roughness*o.roughness;
  float d=a*a/(3.14159*pow(nh*nh*(a*a-1.)+1.,2.)),k=a*.5,vis=1./((nl*(1.-k)+k)*(nv*(1.-k)+k)+1e-4);
  float F=.04+.96*pow(1.-max(dot(h,v),0.),5.);
  F=mix(F,.02+.98*pow(1.-max(dot(h,v),0.),5.),o.wet);
  vec3 c=(o.albedo/3.14159*(1.-F)+d*vis*F/4.)*uSunColor*nl*o.sun;
  // the sky's light, less where the ground sees less of it; the ground's own bounce from below
  c+=o.albedo*o.ao*(uSky*(.55+.45*n.y)+vec3(.25,.22,.18)*(.5-.5*n.y))*.9;
  c+=o.ao*uSky*.6*pow(1.-nv,5.)*(1.-o.roughness);
  float fog=1.-exp(-length(g.rel)/9000.);
  c=mix(c,uSky*1.1,fog);
  outColor=vec4(pow(aces(c*.9),vec3(1./2.2)),1.);
}`,
});
const scene = new T.Scene();
scene.background = new T.Color(Math.pow(SKY.r * 1.1, 1 / 2.2), Math.pow(SKY.g * 1.1, 1 / 2.2), Math.pow(SKY.b * 1.1, 1 / 2.2));
scene.add(new T.Mesh(geo, material));
const camera = new T.PerspectiveCamera(50, window.innerWidth / window.innerHeight, 0.1, 20000);

try {
  const quality = Number(new URLSearchParams(window.location.search).get('quality') ?? 1);
  const assets = new Proxy({}, { get: (_, k) => `/astra/cover/${String(k)}.webp` });
  const cover = createCover(T, gl, assets, quality);
  uniforms.uGroundScans.value = cover.texture;
  await cover.ready;
  slab.ready = true;
} catch (e) {
  slab.errors.push(String(e?.stack ?? e));
}

slab.shoot = ({ eye, at, clock = null, quality = 1, lat = 0.6, moisture = 0.55, plants = 0.8, sun = [0.55, 0.62, 0.35], fix = 15 }) => {
  const u = groundUniforms({ clock, seed: 7, sun, quality, fix });
  uniforms.uGroundFix.value = u.uGroundFix;
  uniforms.uGroundSize.value = u.uGroundSize;
  uniforms.uGroundClock.value.set(...u.uGroundClock);
  uniforms.uGroundSun.value.set(...u.uGroundSun).normalize();
  uniforms.uGroundLayers.value = u.uGroundLayers;
  uniforms.uLat.value = lat;
  uniforms.uMoisture.value = moisture;
  uniforms.uPlants.value = plants;
  camera.position.set(...eye);
  camera.lookAt(...at);
  camera.updateMatrixWorld();
  uniforms.uEye.value.copy(camera.position);
  uniforms.uPixel.value = (2 * Math.tan((camera.fov * Math.PI) / 360)) / canvas.height;
  gl.render(scene, camera);
  gl.getContext().finish();
  slab.frames += 1;
  return slab.frames;
};
