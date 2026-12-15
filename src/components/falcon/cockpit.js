import {cockpitProbe} from './light-probe.js'
import {asset} from './asset.js'
import * as T from 'three';

const base = 'cockpit/';
const cameraStations = [
  {name:'Cockpit',position:[0,1.58,1.045],target:[0,1.17,-1.34],fov:74},
  {name:'Flight controls',position:[-.284,1.36,-.13],target:[-.12,1.076,-1.53],fov:68},
  // From over the console's far edge, high enough that the hyperdrive
  // levers (their tops 1.29 m up, 0.3 m from here) stay under the frame.
  {name:'Pilots',position:[0,1.7,-1.62],target:[0,1.2,-.2],fov:60}
];

// The cabin file, unzipped: one block a finish. Three counts (the finish's
// id, vertices, indices), then positions in 1/10000 m, normals, colours
// (stored as their square roots), texture coordinates in 1/4096 and indices.
export function readCabin(bytes){
  let start = 0;
  function read(Type, size){
    const a = new Type(bytes, start, size);
    start += size * Type.BYTES_PER_ELEMENT;
    return a;
  }
  function normalized(array, scale, power=1){
    const out = new Float32Array(array.length);
    for(let i=0;i<array.length;i++)out[i]=(array[i]*scale)**power;
    return out;
  }
  const meshes=[];
  while(start<bytes.byteLength){
    const [id,n,m]=read(Uint32Array,3);
    const geo=new T.BufferGeometry();
    geo.setAttribute('position',new T.BufferAttribute(normalized(read(Int16Array,n*3),.0001),3));
    geo.setAttribute('normal',new T.BufferAttribute(read(Int8Array,n*3),3,true));
    geo.setAttribute('color',new T.BufferAttribute(normalized(read(Uint8Array,n*3),1/255,2),3));
    geo.setAttribute('uv',new T.BufferAttribute(normalized(read(Int16Array,n*2),1/4096),2));
    geo.setIndex(new T.BufferAttribute(read(Uint32Array,m),1));
    meshes[id]=geo;
  }
  return meshes;
}

// The cabin's meshes and finishes alone, with no light and no probe: the explorer's cockpit adds its own
// (buildCockpit), and the universe's walk aboard lights it as the rest of the ship (universe/aboard/falconBuild.js).
// → { meshes, emissives }: one mesh a finish, the two lit finishes (their emissiveIntensity the panels' power)
export async function buildCabin(){
  const [geometry,paint,lining,leather]=await Promise.all([
    cabin(),
    surface('blue_metal_plate',[6.7,3.1,2.14],.42,1.13,.56),
    surface('scuffed_cement',[1.95,1.87,1.89],.09,1,.4),
    surface('fabric_leather_01',[1.26,1.24,1.25],.02,1,.57)
  ]);
  const solid=(roughness,metalness)=>new T.MeshStandardMaterial({vertexColors:true,roughness,metalness,side:T.DoubleSide});
  const luminous=(intensity)=>{
    const m=new T.MeshStandardMaterial({vertexColors:true,emissive:0xffffff,color:0x0a0a0a,emissiveIntensity:intensity});
    m.onBeforeCompile=shader=>{
      shader.fragmentShader=shader.fragmentShader.replace('#include <emissivemap_fragment>','totalEmissiveRadiance *= vColor.rgb;');
    };
    return m;
  };
  const emissives=[luminous(3.38),luminous(5.25)];
  // Soft optical falloff, depth tested so a console never shines through a seat.
  function spill(strip){
    const m=new T.ShaderMaterial({
      vertexColors:true,transparent:true,depthWrite:false,blending:T.AdditiveBlending,
      uniforms:{power:{value:1}},
      vertexShader:`
        varying vec2 local;
        varying vec3 tint;
        void main(){
          tint = color;
          local = uv * 2. - 1.;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.);
        }`,
      fragmentShader:`
        varying vec2 local;
        varying vec3 tint;
        uniform float power;
        void main(){
          float r=${strip?'abs(local.x)':'length(local)'};
          float glow = pow(max(0.,1.-r),3.1);
          gl_FragColor = vec4(tint * power * ${strip?'vec3(.62,.78,1.)':'vec3(1.)'},glow*${strip?'.35':'.73'});
        }`
    });
    m.onBeforeRender=()=>{m.uniforms.power.value=emissives[0].emissiveIntensity/3.38;};
    return m;
  }
  const materials=[solid(.51,.29),solid(.28,.63),paint,lining,leather,...emissives,spill(false),spill(true)];
  return {meshes:geometry.map((g,i)=>new T.Mesh(g,materials[i])),emissives};
}

// Typed buffers contain one draw call for each finish, including the fine hardware.
async function cabin(){
  const response = await fetch(asset(base+'cabin.bin'));
  if (!response.ok) throw new Error('Could not load flight deck');
  let bytes;
  if ('DecompressionStream' in globalThis) {
    const stream=response.body.pipeThrough(new DecompressionStream('gzip'));
    bytes=await new Response(stream).arrayBuffer();
  } else {
    const {gunzipSync}=await import('three/addons/libs/fflate.module.js');
    bytes=gunzipSync(new Uint8Array(await response.arrayBuffer())).buffer;
  }
  return readCabin(bytes);
}

async function surface(name,tint,metalness,roughness,normalScale){
  const loader=new T.TextureLoader();
  const [map,normalMap,roughnessMap]=await Promise.all(['Diffuse','nor_gl','Rough'].map(async suffix=>{
    const tx=await loader.loadAsync(asset(base+name+'_'+suffix+(suffix==='Diffuse'?'.webp':'.jpg')));
    tx.wrapS=tx.wrapT=T.RepeatWrapping;tx.anisotropy=8;
    return tx;
  }));
  map.colorSpace=T.SRGBColorSpace;
  return new T.MeshStandardMaterial({vertexColors:true,side:T.DoubleSide,map,color:new T.Color(...tint),metalness,roughness,normalMap,normalScale:new T.Vector2(normalScale,normalScale),roughnessMap});
}
export async function buildCockpit(software=false){
  const scene=new T.Scene();
  scene.background=new T.Color(0x02030a);
  const [{meshes,emissives}]=await Promise.all([buildCabin(),cockpitProbe(scene,software).catch(e=>console.warn(e))]);
  meshes.forEach(m=>scene.add(m));
  const lights=[];
  function add(l,x=0,y=0,z=0){
    l.position.set(x,y,z);
    scene.add(l);
    lights.push(l);
  }
  add(new T.HemisphereLight(0xe0e9ff,0x736d75,1.03),0,1,0);
  add(new T.DirectionalLight(0xabcfff,1.6),-3,6,-5);
  function lamp(hex,power,x,y,z,reach=2.8){
    add(new T.PointLight(hex,power,reach,1.8),x,y,z);
  }
  for(const s of [-1,1]){
    lamp(0xcadfff,1.44,s*1.035,1.378,.26);
    lamp(0xfce4c7,.73,s*.781,1.382,1.488,1.95);
  }
  lamp(0xffbb70,1.62,.02,1.421,2.264,1.86);
  lamp(0xaccfff,.62,-.426,1.44,-.945,1.433);
  lamp(0xffa976,.625,.55,1.48,-.817,1.75);
  lamp(0xffaa51,.416,0,.654,-.731,1.38);
  lamp(0xc4e2ff,.88,-.325,1.86,-1.935,1.883);
  return {scene,cameras:cameraStations,lights,emissives,setPower(value){scene.environmentIntensity=.12*(.27+.73*value)}};
}
