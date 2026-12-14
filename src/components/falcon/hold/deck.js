// The deck: the grilles over the whole floor with the hatch plate in it,
// and the polished plates of the two passages.
import * as T from 'three'
import {H,tau} from './kit.js'

export function buildDeck(k,m){
  const {bake,mat,canvas,add,cyl}=k
  const {iron,shade,steel}=m
  // Deck grilles. Their slot depth and edge wear use a separate height field.
  const vent=canvas(1024,c=>{
    c.fillStyle='#181717';c.fillRect(0,0,1024,1024)
    for(let y=0;y<1024;y+=512)for(let x=0;x<1024;x+=512){
      c.fillStyle='#909090';c.fillRect(x+5,y+5,502,502)
      c.fillStyle='#fafafa';c.fillRect(x+8,y+8,495,495)
      for(let j=0;j<3;j++)for(let i=0;i<11;i++){
        const u=x+23+43*i,v=y+26+j*160
        c.fillStyle='#8b8b8b';c.fillRect(u-2,v-2,30,142)
        c.fillStyle='#161416';c.fillRect(u,v,26,138)
        c.fillStyle='#2b2725';c.fillRect(u+3,v+16,19,118)
      }
      for(let j of [18,494])for(let i of [18,494]){
        c.beginPath();c.arc(x+i,y+j,6,0,tau);c.fillStyle='#454545';c.fill()
      }
    }
  })
  const deck=mat(0xffffff,.31,.88,{map:vent,bumpMap:vent,bumpScale:.006,roughnessMap:iron.roughnessMap||null})
  if(!bake)deck.onBeforeCompile=s=>{
    s.uniforms.plate={value:iron.map}
    s.uniforms.shade={value:shade}
    s.vertexShader='varying vec2 shadowUv;\n'+s.vertexShader.replace('#include <begin_vertex>',`#include <begin_vertex>
      shadowUv=position.xz/7.8+.5;`)
    s.fragmentShader='varying vec2 shadowUv; uniform sampler2D shade,plate;\n'+s.fragmentShader.replace('#include <map_fragment>','#include <map_fragment>\ndiffuseColor.rgb *= texture2D(plate,vMapUv*0.387).rgb*1.82;').replace('#include <opaque_fragment>', 'outgoingLight*=texture2D(shade,shadowUv).r;\n#include <opaque_fragment>')
  }
  const floor=new T.PlaneGeometry(7.8,7.8,76,76)
  const u=floor.attributes.uv
  for(let i=0;i<u.count;i++)u.setXY(i,u.getX(i)*6,u.getY(i)*6)
  add(deck,floor,0,0,0,-H)
  cyl(steel,.35,.003,.6,1.17,.006,0,0,1.17,10)
  const hatchPlate=new T.CylinderGeometry(1.13,1.13,.008,10)
  const hp=hatchPlate.attributes.uv
  for(let i=0;i<hp.count;i++)hp.setXY(i,hp.getX(i)*2,hp.getY(i)*2)
  add(deck,hatchPlate,.35,.007,.6)
  const floorGloss=mat(0x4e4841,.38,.19)
  const lampPower={value:1}
  // Trace the curved wall in reflection space to keep the corridor floor
  // reflective without rendering the entire hold twice on every turn.
  if(!bake)floorGloss.onBeforeCompile=s=>{
    s.uniforms.lampPower=lampPower
    s.vertexShader='varying vec3 passagePosition;\n'+s.vertexShader.replace('#include <begin_vertex>',`#include <begin_vertex>
      passagePosition=position;`)
    s.fragmentShader='uniform float lampPower; varying vec3 passagePosition;\n'+s.fragmentShader.replace('#include <opaque_fragment>',`
      if(passagePosition.z<-3.73){
        vec3 reflected=reflect(normalize(passagePosition-cameraPosition),vec3(0.,1.,0.));
        vec3 q=passagePosition-vec3(-6.32,1.005,-3.75);
        for(int i=0;i<9;i++){
          float sd=1.145-length(vec2(length(q.xz)-6.7,q.y));
          q+=max(sd,.0)*reflected;
        }
        float along=atan(-q.z,q.x)*6.7;
        float theta=abs(atan(length(q.xz)-6.7,q.y));
        float frame=abs(mod(along,1.48)-.74);
        float seam=abs(mod(theta,.512)-.256);
        float lamp=length(vec2((theta-1.024)*1.1,mod(frame+.109,.218)-.109));
        float panel=(1.-smoothstep(.54,.64,frame))*(1.-smoothstep(.207,.267,seam));
        float shine=(1.-smoothstep(.0,.03,abs(lamp-.048)))*(1.-smoothstep(.46,.54,frame));
        float fade=(1.-smoothstep(6.75,7.36,along))*smoothstep(.01,.35,along);
        vec3 mir=vec3(.096,.051,.019)*panel+vec3(.64,.493,.312)*shine*lampPower;
        outgoingLight=mix(outgoingLight,mir,.61*fade);
      }
      #include <opaque_fragment>`)
  }
  return {deck,floorGloss,lampPower}
}
