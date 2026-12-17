import { fighters } from './fighters'
import { DECK_EXPOSURE } from './rules'
import * as T from 'three'
import { deckLight } from './deckLight'
import { createCrew } from './deckCrew'
import { beamsOf, createLamps } from './deckLamps'
import { lampOf, readout, shipNow } from './shipState'
import { Reflector } from 'three/addons/objects/Reflector.js'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'

// Ventral bay study, based on the Imperial Star Destroyer and TIE fighter
// entries in the Lucasfilm Databank and the Empire hangar still in the
// EA Squadrons TIE gallery. This arrangement is interpretive.
// https://www.starwars.com/databank/imperial-star-destroyer
// https://www.starwars.com/databank/tie-fighter
// https://www.ea.com/games/starwars/squadrons/overview/starfighters/galactic-empire/tie-fighter
// Miniature proportions from https://www.theforce.net/swtc/tie.html
// Surface scan: Rob Tuytel, Blue Metal Plate (CC0), 4K roughness channel
// https://polyhaven.com/a/blue_metal_plate
//
// The deck is drawn in metres, with the hangar aperture at -Z. All detailing
// is local geometry, including the cockpit frames and the solar collector mesh.
// The air under the two banks of strip lamps that run the hangar's length
// (three strips a side, 5.45 to 7.83 m out, nearly 20 m up), and the haze
// of a room this size, as far as the launch aperture.
// The hangar's loose things, set down by its walls and its aft end: tool
// chests by the berths, barrels and crates stacked where the deck crews
// left them (./force.js places the ones that stand on open deck).
export const HANGAR_PROPS = Object.freeze([
  { kind: 'toolchest', x: -15.6, z: 24, yaw: 1.57 }, { kind: 'toolchest', x: 15.6, z: 24, yaw: -1.57 },
  { kind: 'toolchest', x: -15.6, z: -18, yaw: 1.57 }, { kind: 'toolchest', x: 15.6, z: -18, yaw: -1.57 },
  { kind: 'barrel', x: -14.8, z: 26.2 }, { kind: 'barrel', x: -14, z: 27 }, { kind: 'barrel', x: -15.5, z: 27.3 },
  { kind: 'barrel', x: 13.8, z: -20 }, { kind: 'barrel', x: 14.6, z: -20.9 },
  { kind: 'crate', x: 14.6, z: 26, yaw: 0.2 }, { kind: 'crate', x: 15.7, z: 26.4, yaw: -0.3 }, { kind: 'crate', x: 15.1, z: 27.5, yaw: 0.9 },
  { kind: 'crate', x: -4.6, z: 18.5, yaw: 0.4 }, { kind: 'crate', x: 4.8, z: 6.5, yaw: -0.6 }, { kind: 'barrel', x: 5.4, z: 7.3 },
])
// The hangar's fittings (./deckLamps.js): the two banks of strip lamps, each
// three tubes abreast over eleven bays, an area light the bank's size; the
// marker lamps let into the deck along each flight line.
export const HANGAR_FIXTURES = Object.freeze([
  ...[-1, 1].map((s) => ({ id: s < 0 ? 'bank-port' : 'bank-starboard', kind: 'bank', at: [s * 6.64, 19.74, 0], size: [2.6, 65.3], colour: [0.75, 0.857, 1], power: 15 })),
  ...[-1, 1].flatMap((s) => [-20, 0, 20].map((z, i) => ({ id: `line-${s < 0 ? 'port' : 'starboard'}-${i}`, kind: 'glow', at: [s * 4.83, 0.25, z], size: [0.25, 0.25], power: 3, reach: 7 }))),
])
// The aft airlock: two leaves meeting on the centre line, their plane at 31.36 (in front of the
// bulkhead behind them), slid 1.4 m each into the jambs; its clear opening, half its width and its
// height, for the flight deck's passage drawn through it (./doorView.js).
export const AIRLOCK = Object.freeze({ plane: 31.36, travel: 1.4, half: 1.45, height: 3.36 })
export const HANGAR_AIR = Object.freeze({
  beams: beamsOf(HANGAR_FIXTURES, { drop: 19.8, spread: 3.6, strength: 0.4 }),
  haze: [0.0125, 0.013, 0.014], sigma: 0.016, reach: 60, exposure: DECK_EXPOSURE,
})

// The flight deck's crew (./deckCrew.js), an addition beside the room: a
// trooper walking each flight line, an officer at ease by the lift and two
// more by a berth, looking over its fighter.
export const HANGAR_CREW = Object.freeze([
  { id: 'line-port', kind: 'trooper', at: [-3.2, 24], beat: [[-3.2, 24], [-3.2, -22]] },
  { id: 'line-starboard', kind: 'trooper', at: [3.2, -22], beat: [[3.2, -22], [3.2, 24]], offset: 11 },
  { id: 'lift-officer', kind: 'officer', at: [-2.2, 27.2], yaw: 0.3 },
  { id: 'berth-officer', kind: 'officer', at: [-4.6, 9.2], yaw: 1.1 },
  { id: 'berth-trooper', kind: 'trooper', at: [-4.2, 10.6], yaw: 1.4 },
])

export async function hangar(texture){
  const scene = new T.Scene()
  const camera = new T.PerspectiveCamera(63, 1, .06, 360)
  const V = (...p) => new T.Vector3(...p), pi = Math.PI, H=pi/2, sides=[-1,1]
  const gray=0x667181, ice=0x8a9bad, steel=0x414851, dark=0x16191e, black=0x090c11
  const lamp=new T.Color(5.25,6,7), red=new T.Color(2,.002,.001), amber=new T.Color(4,.84,.07)
  let seed=7411
  function rand(){seed=(Math.imul(seed,1664525)+1013904223)>>>0; return seed/4294967296}
  scene.background = new T.Color(0x000208)
  scene.fog=new T.FogExp2(0x243c5d,.0164)
  // Linear radiance for bright ceiling fixtures and side-wall strip reflections.
  const data=new Uint16Array(256*128*4)
  for(let y=0;y<128;y++) for(let x=0;x<256;x++){
    const top=y>80, bright=top ? x%53<7 && y<119 : (y>49 && x%24<2)
    const l=bright ? 6 : y>60 ? .17 : .048
    const i=(y*256+x)*4
    ;[l*.8,l,l*1.3,1].forEach((v,j)=> data[i+j]=T.DataUtils.toHalfFloat(v))
  }
  const env=new T.DataTexture(data,256,128,T.RGBAFormat,T.HalfFloatType)
  env.mapping=T.EquirectangularReflectionMapping
  env.needsUpdate=true
  scene.environment=env
  scene.environmentIntensity=.71
  const lamps=createLamps(scene,HANGAR_FIXTURES)
  const light = (x,y,z,c,l) => {
    const d=new T.DirectionalLight(c,l)
    d.position.set(x,y,z)
    scene.add(d)
    return d
  }
  // Sunlight cuts through the launch aperture, grazing each row in turn.
  const key=light(7,12,-54,0xc6deff,3.1)
  const plate = new T.MeshStandardMaterial({color:0xffffff,metalness:.58,roughness:.274})
  const glass = new T.MeshStandardMaterial({color:0x283953,metalness:.94,roughness:.096,envMapIntensity:.68,transparent:true,opacity:.32,depthWrite:false})
  const glow = new T.MeshBasicMaterial()
  const all=new Map(), batches=all
  const box=new T.BoxGeometry(), soft=new RoundedBoxGeometry(1,1,1,1,.042)
  // A 44-triangle bevelled billet avoids the vertex cost of fully rounded
  // boxes on thousands of metal fittings. The vertex shader scales the edge
  // radius in metres so long beams have no elongated end bevels.
  function chamferedBox(){
    const vertices=[],indices=[],normals=[]
    const face=(a,b,c)=>{
      const pa=vertices[a],pb=vertices[b],pc=vertices[c]
      const cross=pb.clone().sub(pa).cross(pc.clone().sub(pa))
      if(cross.dot(pa)>0)indices.push(a,b,c)
      else indices.push(a,c,b)
    }
    const quad=(a,b,c,d)=>{face(a,b,c);face(a,c,d)}
    for(let i=0;i<8;i++){
      const s=[1,2,4].map(bit=>i&bit?1:-1)
      for(let k=0;k<3;k++){
        vertices.push(V(...s.map((e,q)=>e*(q===k?.5:.46))))
        normals.push(V(...s.map((e,q)=>e*(q===k?1:.077))).normalize())
      }
      face(i*3,i*3+1,i*3+2)
    }
    for(let k=0;k<3;k++){
      const x=(k+1)%3,y=(k+2)%3
      for(const t of [0,1<<k]){
        const a=t*3+k,dx=(1<<x)*3,dy=(1<<y)*3
        quad(a,a+dx,a+dx+dy,a+dy)
      }
      for(let i=0;i<8;i++) if(!(i&(1<<k))){
        const a=i*3,b=a+(1<<k)*3
        quad(a+x,b+x,b+y,a+y)
      }
    }
    const g=new T.BufferGeometry().setFromPoints(vertices)
    g.setAttribute('normal',new T.Float32BufferAttribute(normals.flatMap(n=>n.toArray()),3))
    g.setIndex(indices)
    return g
  }
  const rolled=chamferedBox()
  const cyl=new T.CylinderGeometry(.5,.5,1,16)
  const obj=new T.Object3D(), parent = new T.Object3D()
  function place(x=0,y=0,z=0,a=0){
    parent.position.set(x,y,z); parent.rotation.y=a; parent.updateMatrix()
  }
  // (the aft airlock's two leaves are drawn apart from the room's batches, so they slide: ./deckDoor.js)
  let into=null
  function shape(g,x,y,z,w,h,d,c,rot=[],mat=c?.isColor?glow:plate){
    if(g===box&&mat===plate&&Math.max(w,h,d)>.29&&Math.min(w,h,d)>.031)g=rolled
    const key=g.uuid+mat.uuid
    const batches=into??all
    if(!batches.has(key)) batches.set(key,{g,mat,parts:[]})
    obj.position.set(x,y,z)
    obj.scale.set(w,h,d)
    if(rot.isQuaternion) obj.quaternion.copy(rot)
    else obj.rotation.set(rot[0]||0,rot[1]||0,rot[2]||0)
    obj.updateMatrix()
    batches.get(key).parts.push([obj.matrix.clone().premultiply(parent.matrix),c?.isColor?c:new T.Color(c)])
  }
  const B=(...p)=>shape(box,...p), P=(...p)=>shape(soft,...p), C=(...p)=>shape(cyl,...p)
  function bar(a,b,w,c,d=w,g=box){
    const start=V(...a),end=V(...b),mid=start.clone().lerp(end,.5)
    shape(g,...mid,w,start.distanceTo(end),d,c,new T.Quaternion().setFromUnitVectors(V(0,1,0),end.sub(start).normalize()))
  }
  function ring(r,t,n=48){
    return new T.TorusGeometry(r,t,6,n)
  }
  const flareMap = document.createElement('canvas')
  flareMap.width=flareMap.height=128
  const ctx=flareMap.getContext('2d')
  const grad=ctx.createRadialGradient(64,64,0,64,64,64)
  for(const [a,b] of [[0,1],[.07,.6],[.22,.23],[.5,.052],[1,0]]) grad.addColorStop(a,'rgba(255,255,255,'+b+')')
  ctx.fillStyle=grad
  ctx.fillRect(0,0,128,128)
  const tex=new T.CanvasTexture(flareMap)
  const halo=new T.SpriteMaterial({map:tex,color:0xa0d3ff,opacity:.47,transparent:true,blending:T.AdditiveBlending,depthWrite:false})
  const alert=halo.clone()
  alert.color.set(0xff2805)
  alert.opacity=.54
  function flare(x,y,z,w,h,mat=halo){
    const f=new T.Sprite(mat)
    f.position.set(x,y,z).applyMatrix4(parent.matrix)
    f.scale.set(w,h,1)
    scene.add(f)
  }
  const rows=[-22.2,-9.4,3.4,16.2]
  const berths=fighters({rows, V, pi, H, sides, gray, ice, steel, dark, black, lamp, red, amber, rand, glass, place, shape, B, P, C, bar, ring})
  // Repeating, recessed service galleries against the outer walls
  for(const s of sides){
    place(s*24,0,0,-s*H)
    B(0,11,-.52,67,22,1,black)
    for(const h of [1.1,5.9,7.3,16,18,19.4]){
      B(0,h,.23,66,.4,.84,dark)
      B(0,h+.25,.64,66,.082,.12,steel)
      C(0,h-.35,.52,.17,66,.17,gray,[0,0,H])
    }
    for(let ix=-5;ix<=5;ix++){
      const x=ix*6
      P(x,10.8,.03,5.5,20.5,.4,steel)
      for(let j=0;j<3;j++){
        const a=x-1.8+j*1.8
        B(a,11.8,.33,1.64,7.5,.25,dark)
        P(a,11.8,.54,1.265,7.09,.22,0x313740)
        B(a,14.25,.67,.82,1.6,.16,black)
        for(let t=0;t<9;t++) B(a,13.61+t*.16,.773,.76,.048,.036,steel)
      }
      B(x,3.5,.48,4.65,4.7,.24,dark)
      for(const sign of sides){
        P(x+sign*.88,3.1,.68,1.686,3.9,.2,steel)
        P(x+sign*.65,3.66,.79,.78,2.4,.14,0x20232a)
        P(x+sign*1.5,2.63,.805,.065,2.61,.096,gray)
      }
      B(x,5.37,.71,3.9,.5,.175,black)
      B(x,5.405,.817,2.78,.105,.06,lamp)
      B(x-2.14,3,.67,.31,1.15,.16,black)
      for(let j=0;j<6;j++) B(x-2.14,3.35-.14*j,.792,.182,.065,.07,j%4?steel:red)
      // truss, lower diagonal, and luminous spine
      const r=x+2.98
      P(r,10.6,.84,.93,21.2,1.4,dark)
      P(r,11,1.64,.66,21.8,.44,steel)
      bar([r,.11,4.12],[r,5,1.76],.98,dark,1.22)
      for(let j=0;j<7;j++){
        P(r,6.01+j*2.14,1.93,.42,2.02,.27,black)
        P(r,6.01+j*2.14,2.078,.209,1.85,.07,lamp)
      }
      for(let j=0;j<3;j++){
        B(r,1.01+j*1.52,4.41-j*.75,.2,1.51,.118,lamp,[-.457])
      }
      flare(r,12,2.35,5.1,21)
      flare(r,2.7,4.51,2.4,8.2)
      bar([r,16,1.51],[r,21,8.8],1.1,dark,.83)
      bar([r,16,1.97],[r,20.5,8.54],.55,gray,.21)
      for(let n=0;n<8;n++){
        B(x-2.3+n*.636,17,.89,.14,.79,.062,(n+ix)%3?dark:lamp)
      }
    }
    // walkway and railings
    B(0,6.13,2.2,66,.4,3.4,dark)
    B(0,5.91,3.8,66,.21,.32,gray)
    for(let j=0;j<45;j++) B(-33+j*1.5,6.83,3.78,.057,1.16,.065,steel)
    for(const y of [6.68,7.42]) C(0,y,3.78,.065,66,.065,gray,[0,0,H])
    // Maintenance racks over parked craft
    for(const z of rows){
      const x=s*z
      B(x,10,7,2.7,.44,11.75,dark)
      for(let j=0;j<14;j++){
        B(x,10.26,j*.74+2,2.6,.09,.69,j%5===0?gray:steel)
      }
      for(const d of sides){
        B(x+d*1.39,9.88,7,.16,.73,11.99,steel)
        B(x+d*1.28,9.47,8,.121,.08,8.18,lamp)
        flare(x+d*1.28,9.39,10,5.1,2.35)
        for(let j=0;j<10;j++) B(x+d*1.29,10.91,j*1.13+2,.06,1.21,.06,steel)
        B(x+d*1.29,11.47,7.19,.07,.066,10.62,gray)
        C(x+d*.57,14.7,11,.16,9.43,.16,gray)
        C(x+d*.57,13.2,11,.34,5.7,.34,dark)
      }
      for(const sign of sides){
        for(let k=0;k<6;k++){
          const l=x+sign*.97
          B(l,9.61,4.55+k*1.37,.123,.14,1.17,gray)
          B(l,9.525,4.51+k*1.37,.119,.061,.22,dark)
        }
        for(let j=0;j<2;j++){
          const cable=new T.CatmullRomCurve3([
            V(x+sign*1.03,9.78,7.45),V(x+sign*.97,9.12-j*.28,8.4),
            V(x+sign*.24,8.96-j*.28,10),V(x+sign*.31,9.32,11.3),
            V(x+sign*.51,9.68,12.81)])
          const mesh=new T.Mesh(new T.TubeGeometry(cable,18,.041,6,false),new T.MeshStandardMaterial({color:j?0x39332b:0x18171b}))
          mesh.applyMatrix4(parent.matrix)
          scene.add(mesh)
        }
      }
      B(x,9.7,12.9,3.1,1.22,.52,steel)
      for(const d of sides){
        B(x+d*1.44,9.76,13.16,.12,1,.13,gray)
        for(let j=0;j<4;j++) B(x+d*1.45,9.36+j*.25,13.24,.059,.067,.051,dark)
        C(x+d*.42,10.94,12.2,.069,1.45,.069,gray)
        B(x+d*.42,11.76,12.2,.16,.27,.14,dark)
      }
      C(x,11.82,12.2,.083,.81,.083,steel,[0,0,H])
      B(x,9.76,13.19,2.89,.85,.15,black)
      for(let i=0;i<9;i++){
        B(x+.68,9.48+i*.073,13.3,.63,.033,.07,gray)
      }
      B(x-.95,9.73,13.33,.37,.23,.12,red)
      flare(x-.95,9.73,13.47,3.6,3.6,alert)
    }
  }
  place()
  // Recessed ceiling and overhead track
  B(0,22.3,0,48,1,68,black)
  for(let ix=-5;ix<=5;ix++){
    const z=ix*6
    P(0,21.5,z,47,.7,5.94,steel)
    B(0,20.8,z+2.76,48,.97,.74,dark)
    B(0,20.3,z+2.76,48,.11,.9,steel)
    C(0,20.4,z-2.46,.32,44,.32,steel,[0,0,H])
    for(const s of sides){
      for(let k=0;k<3;k++){
        const x=s*(5.45+k*1.19)
        B(x,20.29,z,.84,.6,5.99,dark)
        B(x,19.94,z,.5,.23,5.73,black)
        P(x,19.79,z,.19,.1,5.33,lamp)
        if(k===1)flare(x,19.61,z,13,13)
      }
      for(let j=0;j<11;j++){
        const x=s*(11+j*.91)
        B(x,20.88,z,.73,.59,3.41,j%2?dark:steel)
        B(x,20.52,z,.51,.16,2.19,black)
      }
    }

    for(let j=0;j<8;j++) B(-2.68+j*.75,21,z,.37,.34,4.24,dark)
    // Warren trusses with paired conduits and articulated hoist saddles
    for(const s of sides){
      const xx=s*3.75
      B(xx,18.6,z,.33,.26,6,steel)
      B(xx,18.47,z,.49,.074,6,gray)
      for(const d of sides){
        bar([xx,18.75,z],[xx,19.91,z+d*2.7],.12,gray,.17)
        B(xx,19.3,z+2.71*d,.18,1.45,.22,steel)
        C(xx+s*.34,18.74,z+d*1.4,.13,2.83,.13,steel,[H])
      }
      C(xx,18.72,z,.34,.52,.34,gray,[0,0,H])
      C(xx,18.72,z,.166,.577,.166,dark,[0,0,H])
      if(ix%2===0){
        B(s*10.15,19.25,z,1.73,.69,3.65,dark)
        B(s*10.15,18.91,z,1.41,.24,3.31,steel)
        for(let k=-4;k<=4;k++)B(s*10.15,18.77,z+k*.312,1.16,.071,.183,black)
      }
    }
  }
  for(const s of sides){
    for(const x of [3.42,4.24,9.74,10.45]) C(s*x,19.8,0,.31,66,.31,gray,[H])
  }
  // Aft pressure doors, segmented arches and the ventral well aperture
  for(const back of [false,true]){
    place(0,0,back?33:-33,back?pi:0)
    B(0,19,0,48,6.3,1.6,dark)
    for(let n=-11;n<=11;n++){
      P(n*2,18.61,1.05,1.96,4.64,.61,steel)
      P(n*2,18.07,1.44,1.55,2.43,.38,dark)
      for(let k=0;k<7;k++) B(n*2,17.23+k*.27,1.66,1.17,.08,.09,gray)
      B(n*2,20.24,1.51,1.54,.17,.24,n%3?lamp:red)
    }
    for(const s of sides){
      // Opaque corner returns between the portal and the pressure hull
      bar([s*16.26,12.18,-.44],[s*12.01,16.41,-.44],2.5,black,1.2)
      bar([s*16.5,14,-.44],[s*14,16.5,-.44],3.1,black,1.2)
      B(s*19.76,8,0,8.77,16,1.8,dark)
      B(s*18.62,8.3,1.2,4.99,14.64,.65,steel)
      for(let i=0;i<8;i++) {
        for(let j=0;j<3;j++){
          P(s*(17.44+j*1.22),1.98+i*1.8,1.59,.84,1.59,.24,dark)
          P(s*(17.44+j*1.22),1.98+i*1.8,1.74,.18,1.33,.067,i===6?red:lamp)
        }
      }
      flare(s*18.66,8,1.95,8.8,26)
      for(let k=0;k<4;k++) {
        const d=k*.73, l=s*(15.87-d)
        const edge=[[l,0,d],[l,11.48-d/2,d],[s*(11-d*.66),16.31-d,d],[0,16.31-d,d]]
        for(let i=0;i<3;i++){
          bar(edge[i],edge[i+1],1,k%2?dark:gray,1.21)
          if(k===3) bar(edge[i].map((v,j)=>j===2?v+.64:v),edge[i+1].map((v,j)=>j===2?v+.64:v),.12,back?red:lamp,.05)
        }
      }
      if(back){
        B(s*7.76,8,.18,15.4,16,.7,steel)
        for(let k=0;k<4;k++){
          B(s*(2+k*3.26),6.77,.61,3.13,12.95,.26,dark)
          P(s*(2+k*3.26),6.82,.87,2.74,11.87,.38,0x384049)
          for(let j=0;j<5;j++) B(s*(2+k*3.26),3+j*.25,1.08,2.05,.126,.22,dark)
        }
      }
    }
    if(back) B(0,8,-.5,31.62,16,.57,black)
  }
  place()
  // Glimpse of a blue atmospheric limb through the bay opening
  const sky=new T.Mesh(new T.PlaneGeometry(260,180),new T.ShaderMaterial({
    vertexShader:`varying vec2 p;
      void main(){p=position.xy;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader:`varying vec2 p;
      float hash(vec2 p){return fract(sin(dot(p,vec2(13.75,71.17)))*13631.64);}
      float noise(vec2 p){
       vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f);
       return mix(mix(hash(i),hash(i+vec2(1.,0.)),f.x),mix(hash(i+vec2(0.,1.)),hash(i+1.),f.x),f.y);
      }
      void main(){
        vec2 g=p*2.8;float star=hash(floor(g));
        vec3 c=vec3(.0003,.001,.004)+vec3(1.,1.3,1.5)*smoothstep(.964,1.,star)*exp(-43.*dot(fract(g)-.5,fract(g)-.5));
        float f=length(p+vec2(57.,339.))-350.;
        vec2 q=vec2(p.x,f*4.);
        float h=noise(q*.3)+.6*noise(q*.54)+.38*noise(q*1.3)+.24*noise(q*2.8)+.16*noise(q*6.2);
        if(f<0.) c=vec3(.045,.132,.23)*(h+.3)+vec3(.25,.36,.45)*pow(h*.5,4.);
        c+=vec3(.06,.26,.65)*exp(-abs(f)*.52)+vec3(.62,1.24,1.79)*exp(-abs(f)*2.4);
        gl_FragColor=vec4(c,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`
  }))
  sky.position.z=-114
  scene.add(sky)
  const scratches = texture('bridge-metal')
  scratches.wrapS=scratches.wrapT=T.RepeatWrapping
  scratches.anisotropy=4
  // Project the 4K scan in world space so a rail and a wall have the same
  // grain scale. Larger panels show the same scuffed finish as the deck.
  const wear=texture('corridor-wear')
  wear.wrapS=wear.wrapT=T.RepeatWrapping
  wear.anisotropy=2
  plate.onBeforeCompile=program=>{
    program.uniforms.scan={value:scratches}
    program.uniforms.wear={value:wear}
    const varying='varying vec2 wornUV; varying vec3 localPoint; varying float edge;\n'
    program.vertexShader=varying+program.vertexShader.replace(
      '#include <beginnormal_vertex>',
      `#include <beginnormal_vertex>
      vec3 sz=vec3(length(instanceMatrix[0].xyz),length(instanceMatrix[1].xyz),length(instanceMatrix[2].xyz));
      vec3 chamfer=1.-step(vec3(.0002),abs(abs(position)-vec3(.46)));
      bool ruled=abs(dot(chamfer,vec3(1.))-2.)<.01 && max(max(abs(position.x),abs(position.y)),abs(position.z))==.5;
      if(ruled)objectNormal*=sz;`).replace('#include <project_vertex>',
      `float radius=clamp(min(sz.x,min(sz.y,sz.z))*.132,.001,.038);
      if(ruled) transformed=sign(position)*(.5-chamfer*radius/sz);
      edge=ruled?1.:0.;
      #include <project_vertex>
      vec3 xyz=(instanceMatrix*vec4(transformed,1.)).xyz;
      localPoint=xyz;
      vec3 n=abs(normalize(mat3(instanceMatrix)*objectNormal));
      wornUV=(n.y>max(n.z,n.x)?xyz.xz:(n.z>n.x?xyz.xy:xyz.zy))*.43;`)
    program.fragmentShader=varying+'uniform sampler2D scan;uniform sampler2D wear;\n'+program.fragmentShader
      .replace('#include <map_fragment>',`#include <map_fragment>
        float scuffs=texture2D(scan,wornUV).r;
        float grime=texture2D(wear,wornUV*.53+vec2(.73,.37)).g;
        float machined=texture2D(scan,wornUV*3.26+vec2(.14,.73)).r;
        diffuseColor.rgb*=clamp(1.47-scuffs*1.83+grime*.34-machined*1.08,.28,1.18);
        diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.066,.061,.053),.22*smoothstep(.47,.68,grime));
        float xx=abs(localPoint.x);
        float ceiling=1.-smoothstep(18.,21.2,localPoint.y);
        float shade=1.-.54*smoothstep(16.,22.5,xx);
        float ao=mix(.32,1.,ceiling)*shade;
        // The wings occlude light at each landing cradle and across the
        // cockpit. White overhead strips throw a grazing edge on the sill.
        vec2 bay=vec2(xx-9.78,mod(localPoint.z+3.,12.8)-6.4);
        vec2 axis=mat2(.752,-.66,.66,.752)*bay;
        float cockpit=length(vec3(axis,localPoint.y-4.13));
        float nearPod=1.-smoothstep(.96,1.29,cockpit);
        float nearWing=1.-smoothstep(.1,.85,abs(abs(axis.x)-2.88));
        ao*=1.-.54*nearPod-.4*nearWing*(1.-smoothstep(1.4,3.,abs(axis.y)))*(1.-smoothstep(6.,8.,localPoint.y));
        diffuseColor.rgb*=ao;
      `)
      .replace('#include <roughnessmap_fragment>',`#include <roughnessmap_fragment>
        roughnessFactor=clamp(roughnessFactor+scuffs*.47+grime*.16-machined*.32,.135,.61);
      `)
      .replace('#include <normal_fragment_maps>',`#include <normal_fragment_maps>
        // Restrained paint relief. Limiting the derivatives keeps distant
        // railings stable while close inspections reveal hairline scuffs.
        vec2 micro=clamp(vec2(dFdx(scuffs+machined),dFdy(scuffs+machined)),vec2(-.24),vec2(.24));
        normal=normalize(normal+vec3(micro*.175,0.));
      `)
      .replace('#include <opaque_fragment>',`
        outgoingLight*=mix(.46,1.,ao);
        vec3 faceN=normalize(cross(dFdx(vViewPosition),dFdy(vViewPosition)));
        float chamfer=edge*pow(clamp(1.-abs(dot(faceN,normalize(normal))),0.,1.),.65);
        outgoingLight+=vec3(.24,.27,.31)*chamfer*(.92-scuffs)*ao;
        // Warm spill from servicing lights contrasts with the cool deck.
        float wash=length(vec3(abs(axis.x)-1.55,axis.y-1.4,localPoint.y-1.9));
        outgoingLight+=diffuseColor.rgb*vec3(.275,.215,.17)*exp(-wash*.7);
        #include <opaque_fragment>
      `)
  }
  const shader={
    ...Reflector.ReflectorShader,
    uniforms:{...Reflector.ReflectorShader.uniforms,rough:{value:null}},
    vertexShader:Reflector.ReflectorShader.vertexShader
      .replace('varying vec4 vUv;', 'varying vec4 vUv; varying vec2 tile;')
      .replace('vUv =','tile = position.xy; vUv ='),
    fragmentShader:`
      uniform sampler2D tDiffuse,rough;
      varying vec4 vUv;
      varying vec2 tile;
      void main(){
        vec2 p=tile/6.0;
        float r=texture2D(rough,p).r;
        float s=texture2D(rough,p.yx*.483).r;
        vec2 xy=vUv.xy/vUv.w;
        xy+=(vec2(r,s)-.22)*vec2(.007,.021);
        vec3 refl=texture2D(tDiffuse,xy).rgb*.45;
        refl+=texture2D(tDiffuse,xy+vec2(.0005,-.0023)).rgb*.21;
        refl+=texture2D(tDiffuse,xy+vec2(-.0005,.0021)).rgb*.21;
        refl+=texture2D(tDiffuse,xy+vec2(.0000,.0044)).rgb*.065;
        refl+=texture2D(tDiffuse,xy+vec2(.0000,-.0044)).rgb*.065;
        float seam=1.-smoothstep(.001,.004,min(abs(fract(p.x)-.5),abs(fract(p.y)-.5)));
        vec3 c=min(refl,vec3(2.4))*max(.031,.213-r*.36);
        float rails=length(vec2(abs(tile.x)-4.83,mod(tile.y+2.4,4.8)-2.4));
        c+=vec3(.026,.046,.082)*exp(-3.9*rails);
        vec3 paint=vec3(.006,.011,.017)+vec3(.022,.033,.049)*getShadowMask();
        c+=paint*(.27+2.75*r+.8*s);
        // The plane's +Y runs towards -Z. Only the four occupied rows
        // occlude the strip lights, with tight contact under both skids.
        vec2 bay=vec2(abs(tile.x)-9.78,mod(-tile.y+3.,12.8)-6.4);
        vec2 local=abs(mat2(.752,-.66,.66,.752)*bay);
        float skid=length(max(vec2(abs(local.x-2.88)-.23,local.y-2.14),0.));
        float parked=step(-28.6,-tile.y)*step(-tile.y,22.6);
        float ao=.52+.48*smoothstep(1.,5.,length(bay));
        c*=mix(1.,ao*(.27+.73*smoothstep(.0,.48,skid)),parked);
        gl_FragColor=vec4(c*(1.-.74*seam),1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`
  }
  const deck=new Reflector(new T.PlaneGeometry(48,66),{shader,textureHeight:576,textureWidth:1024,multisample:0})
  const reflect=deck.onBeforeRender
  const size=new T.Vector2()
  const overview=new T.PerspectiveCamera()
  // Reflection UVs must span the full frame even when the output is
  // assembled from camera.setViewOffset tiles. Cache one per capture.
  let projectionKey=''
  deck.onBeforeRender=(renderer,scene,source,...args)=>{
    const tile=source.view
    if(tile?.enabled){
      const key=[...source.matrixWorld.elements,source.fov,source.aspect,source.zoom,tile.fullWidth,tile.fullHeight].join(',')
      if(projectionKey===key)return
      projectionKey=key
      overview.copy(source)
      overview.clearViewOffset()
      overview.updateMatrixWorld()
      const width=Math.min(tile.fullWidth,2688)
      deck.getRenderTarget().setSize(width,Math.round(width/source.aspect))
      reflect.call(deck,renderer,scene,overview,...args)
      return
    }
    projectionKey=''
    renderer.getDrawingBufferSize(size)
    const ratio=Math.min(.67,3072/Math.max(size.x,size.y))
    if(!deck.fullSize || deck.getRenderTarget().width!==320) deck.getRenderTarget().setSize(Math.max(16,Math.round(size.x*ratio)),Math.max(16,Math.round(size.y*ratio)))
    reflect.call(deck,renderer,scene,source,...args)
  }
  deck.material.uniforms.rough.value=scratches
  deck.rotation.x=-H
  scene.add(deck)

  // View-aligned luminous volume on the launch lights. An analytic falloff
  // softens the rim and attenuates the pool before it reaches eye level.
  const volumeMat=new T.ShaderMaterial({
    transparent:true,depthWrite:false,blending:T.AdditiveBlending,
    side:T.DoubleSide,forceSinglePass:true,
    vertexShader:`
      varying vec2 local;
      void main(){
        vec3 origin=instanceMatrix[3].xyz;
        vec3 eye=cameraPosition-origin;
        vec3 tangent=normalize(vec3(eye.z,0.,-eye.x));
        vec3 p=origin+tangent*position.x*instanceMatrix[0][0];
        p.y+=(position.y+.5)*instanceMatrix[1][1];
        local=vec2(position.x,position.y+.5);
        gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
      }`,
    fragmentShader:`
      varying vec2 local;
      void main(){
        float core=local.x/(.07+.24*local.y);
        float haze=exp(-2.5*core*core)*exp(-4.*local.y)*(1.-smoothstep(.67,1.,local.y));
        gl_FragColor=vec4(vec3(.51,.74,1.),haze*.27);
      }`
  })
  const lightVolume=new T.InstancedMesh(new T.PlaneGeometry(1,1),volumeMat,26)
  const transform=new T.Matrix4()
  let vi=0
  for(const s of sides)for(let j=-6;j<=6;j++){
    lightVolume.setMatrixAt(vi++,transform.makeScale(2.8,2.94,1).setPosition(s*4.83,.05,j*4.8))
  }
  scene.add(lightVolume)
  // Lane lines and inset spotlights
  for(const s of sides) {
    B(s*4.17,.007,0,.081,.01,64,ice)
    B(s*4.41,.007,0,.036,.01,64,gray)
    for(let n=-15;n<16;n++) {
      P(s*3.72,.009,n*2,.11,.011,.65,0xd08d40)
    }
    for(let j=-6;j<=6;j++){
      const z=j*4.8
      C(s*4.83,.014,z,.42,.028,.42,steel)
      C(s*4.83,.037,z,.25,.028,.25,lamp)
      flare(s*4.83,.091,z,3.75,2.15)
    }
    for(const z of rows){
      for(const t of sides) {
        B(s*10.16,.012,z+t*5.39,8.66,.01,.074,gray)
        B(s*5.86,.012,z+t*4.32,.074,.01,2.14,gray)
        B(s*14.46,.012,z+t*4.32,.074,.01,2.14,gray)
      }
    }
  }
  for(let j=-14;j<=14;j++) {
    B(j*.9,.01,-29.95,.67,.01,.16,red)
  }
  // Corridor airlock on the aft bulkhead
  place(0,0,31.68,pi)
  B(0,2,-.165,4.16,4.09,.9,dark)
  const airlock=[]
  for(const s of sides) {
    into=new Map()
    B(s*.736,1.71,.31,1.423,3.32,.17,steel)
    B(s*.78,1.6,.411,.89,2.14,.041,dark)
    B(s*.78,1.6,.436,.79,2.04,.04,gray)
    airlock.push(into)
    into=null
    B(s*1.67,1.68,.41,.27,3.35,.46,black)
    P(s*1.67,1.68,.652,.087,2.96,.036,lamp)
  }
  P(0,3.62,.48,3.65,.21,.29,black)
  P(0,3.62,.653,3.35,.082,.055,lamp)
  // Bay 17 is the destination marked on the corridor lift.
  const stencil=document.createElement('canvas')
  stencil.width=1024; stencil.height=512
  const ink=stencil.getContext('2d')
  ink.fillStyle='#adbdcd'
  ink.textBaseline='middle'
  ink.textAlign='center'
  ink.font='900 461px Arial, sans-serif'
  ink.fillText('17',512,220)
  ink.fillRect(16,42,176,341)
  ink.fillRect(830,42,176,341)
  ink.font='bold 65px Arial, sans-serif'
  ink.fillText('H A N G A R     B A Y',512,467)
  const marker=new T.CanvasTexture(stencil)
  marker.colorSpace=T.SRGBColorSpace
  const bayNumber=new T.Mesh(new T.PlaneGeometry(6.3,3.15),new T.MeshStandardMaterial({map:marker,transparent:true,opacity:.72,depthWrite:false}))
  bayNumber.rotation.y=pi
  bayNumber.position.set(0,7.48,31.89)
  scene.add(bayNumber)
  for(const sign of sides){
    B(sign*2.03,1.52,.237,.42,1.41,.43,dark)
    B(sign*2.03,1.56,.47,.34,1.24,.12,steel)
    for(let i=0;i<7;i++){
      B(sign*2.03,1.09+.136*i,.565,.26,.063,.065,i===5?red:(i===3?lamp:black))
    }
    for(let i=0;i<8;i++){
      B(sign*.78,1.55+i*.11,.484,.61,.06,.053,steel)
    }
  }
  place()
  const instance=(list,to)=>{
    let x=0,n=0
    for(const {g,mat,parts} of list.values()){
      const mesh=new T.InstancedMesh(g,mat,parts.length)
      parts.forEach(([matrix,color],i)=>{mesh.setMatrixAt(i,matrix);mesh.setColorAt(i,color);x+=matrix.elements[12];n++})
      to.add(mesh)
    }
    return n?x/n:0
  }
  instance(batches,scene)
  // The aft airlock's leaves, each its own group, slid apart into the jambs as the door opens: the
  // doorway onto the flight deck's passage (./shipWalk.js's `hangar-aft`).
  const doors={'hangar-aft':{leaves:[],half:AIRLOCK.half,height:AIRLOCK.height}}
  for(const own of airlock){
    const group=new T.Group()
    group.name='hangar-door-leaf'
    const x=instance(own,group)
    scene.add(group)
    doors['hangar-aft'].leaves.push({group,dir:Math.sign(x)||1,travel:AIRLOCK.travel})
  }
  const spots=[
    {name:'Flight line',position:[0,2.12,30],target:[0,5.64,-14]},
    {name:'Fighter berth',position:[-4.43,3.22,11.78],target:[-10,4.13,3.4]},
    {name:'Launch aperture',position:[3.25,1.85,-18.8],target:[-5,6.2,-43]},
    {name:'Canopy inspection',position:[-8.095,4.205,5.396],target:[-9.78,4.128,3.4]}
  ]
  camera.position.set(...spots[0].position)
  camera.lookAt(...spots[0].target)
  const walkable=(x,z)=>{
    if(Math.abs(z)>29.6 && Math.abs(x)>12.7) return false
    if(Math.abs(x)<5||Math.abs(x)>15) return true
    for(const row of rows) {
      const dx=Math.abs(x)-9.78,dz=z-row
      const lateral=Math.abs(dx*.752+dz*.66), localZ=dz*.752-dx*.66
      if(lateral<3.45 && Math.abs(localZ)<3.53 && (lateral>2.3 || Math.abs(localZ)<1.51)) return false
    }
    return true
  }
  const crew=await createCrew(scene,HANGAR_CREW,{camera})
  const unshadow=deckLight(scene,key,34)
  crew.figures.filter(f=>f.post.beat).forEach(f=>f.holder.traverse(o=>{ if(o.isMesh) o.castShadow=false }))
  let clock=0
  return {
    scene,camera,spots,berths,bounds:[-18.4,18.4,-29.5,30.8],walkable,air:HANGAR_AIR,props:HANGAR_PROPS,
    // the doorway it draws leaves for, by its join: slid by the tour (./deckDoor.js)
    doors,
    fixtures:HANGAR_FIXTURES, lamps, crew,
    // the banks drop on the ship's alarm (the capital lane's ship: ./shipState.js)
    update(dt){ clock+=dt; lamps.set(lampOf(readout(shipNow()).ship.alarm,clock)); crew.update(dt) },
    dispose(){ unshadow(); crew.dispose(); lamps.dispose() }
  }
}
