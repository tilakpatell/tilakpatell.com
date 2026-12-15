// Astra's resolved stellar population. The largest galaxy alone can open
// far enough to see individual stars; smaller galaxies keep their integrated light.
import { SEEN_GLSL, STOPS_PER_MAG } from './seen';
import * as THREE from 'three';
import { DEEP_GLSL } from './deep';
import { ASTRA_SKY_LIGHT } from './astraLight';
import { GALAXY_MEDIUM } from './galaxyVolume';

const STELLAR_VERT = /* glsl */ `
  uniform vec4 vShape;
  ${DEEP_GLSL}
  ${GALAXY_MEDIUM}
  uniform float imageHeight, uTime, uLive, uGain, uWidth, uBand;
  uniform vec2 uShow;
  uniform vec3 uCentre, uAxis;
  attribute vec3 stellar;
  varying vec3 intensity;
  varying float giant;
  void main() {
    vec3 eye=inverse(modelViewMatrix)[3].xyz;
    vec3 dp=eye-position;
    float dist=length(dp);
    vec3 dir=dp/max(dist,.0001);
    vec4 view=modelViewMatrix*vec4(position,1.);
    vec4 clip=projectionMatrix*view;
    gl_Position=vec4(clip.xy,clip.w*.99999,clip.w);
    float zoom=projectionMatrix[1].y*imageHeight*length(modelViewMatrix[0].xyz)/
               max(.0001,-view.z)/770.;
    float r=length(position.xy);
    float warp=.054*r*r*sin(atan(position.y,position.x)*2.+phase);
    float height=position.z-warp;
    float az=max(.055,abs(dir.z));
    float passage=clamp(.51-height*clamp(dir.z*35.,-1.,1.)*37.,0.,1.);
    float crossing=clamp(-height*sign(dir.z)/az,0.,min(dist,.5));
    vec2 middle=position.xy+dir.xy*crossing;
    float radius=length(middle);
    float attenuation=1.;
    if(oval<.5){
      float dust=cloud(middle,radius,.4).y;
      attenuation=exp(-.96*(dust+.18)*passage*exp(-1.84*radius)/az);
      attenuation*=mix(.20,1.,smoothstep(0.,.35,az));
      attenuation=mix(1.,attenuation,smoothstep(.02,.43,dist));
    }
    float heat=stellar.x;
    vec3 rgb=mix(vec3(1.,.52,.28),vec3(1.,.956,.868),smoothstep(.0,.52,heat));
    rgb=mix(rgb,vec3(.32,.67,1.),smoothstep(.56,.88,heat));
    if(heat>1.01) rgb=vec3(1.,.232,.39);
    giant=stellar.z;
    float bright=stellar.y;
    float boost=min(4.1,pow(zoom,.57));
    float footprint=(1.38+bright*1.64+7.3*giant)*pow(zoom,.54);
    gl_PointSize=clamp(footprint,1.,42.);
    float l=bright*attenuation*boost*min(1.,max(.065,zoom*1.31));
    float beat = uShow.y * (.75 + .25*sin(uTime*6.)*uLive);
    float gain = uGain * uShow.x * (1. + .7*beat) * avoidance(dot(uCentre,uAxis),uWidth,uBand);
    intensity=rgb*l*smoothstep(.002,.023,dist)*gain;
  }
`;
const STELLAR_FRAG = /* glsl */ `
  ${ASTRA_SKY_LIGHT}
  ${SEEN_GLSL}
  varying vec3 intensity;
  varying float giant;
  void main(){
    vec2 p=gl_PointCoord*2.-1.;
    float r=dot(p,p);
    if(r>=1.) discard;
    float profile=exp(-r*(3.24+32.*giant))+.115*giant*exp(-3.*r);
    profile+=giant*.088*exp(-32.*min(abs(p.x),abs(p.y))-3.*r);
    gl_FragColor=vec4(astraSkyLight(intensity*profile)*seenAmp(${STOPS_PER_MAG.toFixed(6)}),1.);
    #include <colorspace_fragment>
  }
`;
const COUNTS = { mid: 12000, high: 56000, ultra: 186000 };

function distribute(g, n, positions, properties) {
  let state = 2166136261;
  for (const ch of g.id) state = Math.imul(16777619, state ^ ch.charCodeAt(0));
  const rand = () => ((state = (Math.imul(1664525, state) + 1013904223) >>> 0) / 4294967296);
  const pitch = g.wind * (g.seed < .5 ? -.72 : .72), phase = g.seed * 2 * Math.PI, arms = g.arms;
  const oval = g.kind === 'elliptical' ? 1 / (.97 - .51 * g.seed) : 0;
  const bar = g.kind === 'barred', ring = g.kind === 'ring';
  const bulgeEnd = Math.round(n * 22300 / 186000), barEnd = Math.round(n * 34600 / 186000);
  const diffuseEnd = Math.round(n * 56600 / 186000), clusterStart = Math.round(n * 143000 / 186000);
  const tau=Math.PI*2
  const noise=()=>rand()+rand()+rand()+rand()-2
  const arm=(r,a)=>phase+pitch*Math.log(1+r*9)+
    (a*tau-.32*Math.sin(6*r+phase)-.21*Math.sin(13*r-phase))/arms
  let x=0,y=0,z=0,w=0,thermal=0,strength=0
  for(let i=0;i<n;i++) {
    let px,py,pz,heat,flux,glow
    const a=tau*rand()
    const b=rand()
    const q=rand()
    const rare=q>.997
    flux=.042+.14*q**4+.37*q**30
    glow=rare ? .85 : .024
    if(oval||i<bulgeEnd){
      const r=.012+Math.pow((rand()+rand())*.5,2.2)*(oval ? 1.03 : .533)
      const ct=2*b-1
      const st=Math.sqrt(1-ct*ct)
      px=r*Math.cos(a)*st
      py=r*Math.sin(a)*st
      pz=r*ct*(oval ? 1/oval : .53)
      heat=.15+rand()*.58
      flux*=.57
    }else if(bar && i<barEnd){
      const angle=phase+pitch*1.1
      const along=(b-.5)*.43
      const side=.042*noise()
      px=along*Math.cos(angle)-side*Math.sin(angle)
      py=along*Math.sin(angle)+side*Math.cos(angle)
      pz=.017*noise()
      heat=.18+.56*rand()
      flux*=.62
    }else if(i<clusterStart){
      const diffuse=i<diffuseEnd
      const r=ring && !diffuse ? .58+.066*noise() : .046+.871*(rand()+rand()+b)/3+.039*noise()
      const branch=Math.floor(rand()*arms)
      const alternate=i%6===0 ? .71*Math.sin(3*r+branch*2) : 0
      const theta=diffuse || ring ? a : arm(r,branch)+alternate+noise()*(.30+.21*rand() )
      px=r*Math.cos(theta)
      py=r*Math.sin(theta)
      pz=noise()*(diffuse ? .064 : .021)+.054*r*r*Math.sin(2*theta+phase)
      heat=diffuse ? .07+.83*rand() : .39+.6*rand()
      flux*=(diffuse ? .93 : 1.04)*(1.13-.66*r)
      if(bar>0 && !diffuse && r<.20) flux*=.38
    }else{
      if((i-clusterStart)%61===0){
        const r=ring ? .58+.045*noise() : .114+.787*rand()
        const theta=ring ? a : arm(r,Math.floor(rand()*arms))+noise()*(.165+rand()**2*.56)
        x=Math.cos(theta)*r
        y=Math.sin(theta)*r
        z=.054*r*r*Math.sin(2*theta+phase)+.008*noise()
        w=.002+rand()**2*.021
        thermal=rand()>.836 ? 1.2 : .79
        strength=Math.min(1,(.919-r)*8,(r-.10)*9)*(.39+rand()*.91)
      }
      const width=w*(.28+1.38*b)
      px=x+width*noise()
      py=y+width*noise()
      pz=z+width*.54*noise()
      flux*=thermal>1 ? .72 : .91
      heat=thermal+.24*(rand()-.5)
      if((i-clusterStart)%61===0){ glow=.88; flux=thermal>1 ? .76 : .57 }
      flux*=strength
    }
    positions[i*3]=px; positions[i*3+1]=py; positions[i*3+2]=pz
    properties[i*3]=heat; properties[i*3+1]=flux; properties[i*3+2]=glow
  }
}

export function createGalaxyStars(level, field) {
  const count = COUNTS[level];
  const geometry = new THREE.BufferGeometry();
  const size = new THREE.Vector2();
  const uniforms = {
    ...field,
    vShape: { value: new THREE.Vector4() },
    uShow: { value: new THREE.Vector2() },
    uCentre: { value: new THREE.Vector3() },
    imageHeight: { value: 960 },
  };
  const material = new THREE.ShaderMaterial({
    name: 'sky.galaxyStars', uniforms, vertexShader: STELLAR_VERT, fragmentShader: STELLAR_FRAG,
    transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false,
  });
  const points = new THREE.Points(geometry, material);
  points.name = 'Resolved galaxy stars';
  points.matrixAutoUpdate = points.visible = false;
  points.frustumCulled = false;
  points.renderOrder = -19.4;
  points.onBeforeRender = (renderer) => {
    uniforms.imageHeight.value = renderer.getRenderTarget()?.height ?? renderer.getDrawingBufferSize(size).y;
  };
  const u = new THREE.Vector3(), v = new THREE.Vector3(), axis = new THREE.Vector3(), scale = new THREE.Vector3();
  let lastId = null;
  return {
    points,
    update(g, focused, skyRadius, kind) {
      const gain = g ? THREE.MathUtils.smoothstep(g.span, .07, .16) * g.light * g.fade : 0;
      points.visible = gain > 0;
      if (!points.visible) return;
      if (lastId !== g.id) {
        if (!geometry.hasAttribute('position')) {
          for (const name of ['position', 'stellar']) geometry.setAttribute(name, new THREE.BufferAttribute(new Float32Array(count * 3), 3));
        }
        const { position, stellar } = geometry.attributes;
        distribute(g, count, position.array, stellar.array);
        position.needsUpdate = stellar.needsUpdate = true;
        lastId = g.id;
      }
      u.fromArray(g.u); v.fromArray(g.v); axis.crossVectors(u, v);
      uniforms.uCentre.value.fromArray(g.dir);
      uniforms.uShow.value.set(gain, focused ? 1 : 0);
      uniforms.vShape.value.set(kind, g.arms, g.wind, g.seed);
      const radius = Math.tan(g.drawn) * skyRadius;
      points.matrix.makeBasis(u, v, axis).scale(scale.setScalar(radius));
      points.matrix.setPosition(g.dir[0] * skyRadius, g.dir[1] * skyRadius, g.dir[2] * skyRadius);
      points.matrixWorldNeedsUpdate = true;
    },
    dispose() {
      geometry.dispose();
      material.dispose();
    },
  };
}
