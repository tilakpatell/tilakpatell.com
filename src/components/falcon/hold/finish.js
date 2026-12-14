// The hold's light and its last pass: the practical lamps, a small
// reflection probe, and each finish merged into one mesh wearing its baked
// occlusion and a layer of grime.
import * as T from 'three'
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js'

// The bake holds a byte a vertex. Lifted by this power, so the corners stay
// dark without the open plates going grey.
export const AO_GAMMA=.67
export function occlusion(ao,from,count){
  const c=new Uint8Array(count*3)
  for(let i=0;i<count;i++){
    const v=255*Math.pow((ao[from+i]??255)/255,AO_GAMMA)
    c[i*3]=v;c[i*3+1]=v;c[i*3+2]=v
  }
  return c
}

export function lightHold(k){
  const {bake,scene,lights,illuminate,canvas}=k
  // Local practical illumination. Floor shadows and ambient occlusion are baked.
  const amb=new T.HemisphereLight(0xe3eaff,0xffdda9,.62)
  lights.push(amb);scene.add(amb)
  illuminate(-.245,2.238,-.45,0xf8f5ff,8.27,7)

  illuminate(-1.992,1.913,-1.207,0xffc08c,2.133,3.2)
  illuminate(.462,2.126,2.007,0xb3d1ff,6.079,5)
  illuminate(-1.009,1.925,-3.062,0xffa047,2.28,2.91)
  illuminate(1.711,1.928,-3.211,0xff9e53,1.62,2.48)
  // A small reflection probe approximates the light panels and the two
  // warm passages, giving polished hardware a legible edge in shadow.
  if(!bake){
    const probe=canvas(256,(c,n)=>{
      const g=c.createLinearGradient(0,0,0,n)
      ;['#edf0f7','#89878d','#564f49','#363535','#19191d'].forEach((v,i)=>g.addColorStop(i/4,v))
      c.fillStyle=g;c.fillRect(0,0,n,n)
      for(let i=0;i<8;i++){
        c.fillStyle=i%2?'#fff0cb':'#f5faff'
        c.fillRect(i*32+6,42,22,14)
        c.fillStyle=i%2?'#3e5e87':'#e2ad6b'
        c.fillRect(i*32+11,111,11,41)
      }
      c.fillStyle='#fff1dc'; c.fillRect(54,92,12,8); c.fillRect(61,152,29,4)
    })
    probe.mapping=T.EquirectangularReflectionMapping
    scene.environment=probe;scene.environmentIntensity=.72
  }
}

export async function finishHold(k,m,{deck,floorGloss}){
  const {bake,scene,emissives,batches}=k
  const {oxide,aoPromise}=m
  const ao=bake?null:new Uint8Array(await aoPromise||0)
  let used=0
  for(const [material,geometries] of batches){
    const g=mergeGeometries(geometries)
    if(ao?.length){
      const n=g.attributes.position.count
      g.setAttribute('color',new T.BufferAttribute(occlusion(ao,used,n),3,true))
      used+=n
      material.vertexColors=true
    }
    // A continuous layer of mottled wear crosses seams and connecting
    // hardware. Project in hold space, avoiding stretched hose/corner UVs.
    if(!bake&&material!==deck&&material!==floorGloss&&!emissives.includes(material)){
      material.onBeforeCompile=s=>{
        s.uniforms.grime={value:oxide.map}
        s.vertexShader='varying vec3 wearPos,wearNormal;\n'+s.vertexShader.replace('#include <begin_vertex>',`#include <begin_vertex>
          wearPos=position*.95; wearNormal=normal;`)
        s.fragmentShader='uniform sampler2D grime; varying vec3 wearPos,wearNormal;\n'+s.fragmentShader
          .replace('#include <map_fragment>',`#include <map_fragment>
            vec3 triplanar=vec3(texture2D(grime,wearPos.yz).r,texture2D(grime,wearPos.xz).r,texture2D(grime,wearPos.xy).r);
            vec3 weights=wearNormal*wearNormal;
            float patina=clamp(dot(triplanar,weights)*2.5,.0,.55);
            diffuseColor.rgb *= .773+.883*patina;`)
          .replace('#include <roughnessmap_fragment>',`#include <roughnessmap_fragment>
            roughnessFactor=clamp(roughnessFactor+.173-.501*patina,.178,.95);`)
      }
    }
    scene.add(new T.Mesh(g,material))
  }
  batches.clear()
  if(ao?.length&&used!==ao.length)console.warn('Hold lighting needs rebaking')
}
