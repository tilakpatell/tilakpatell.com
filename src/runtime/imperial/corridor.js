import { DECK_HATCH, HOLOCOMM, TRAINING } from './rules'
import * as T from 'three'
import { DECK_EXPOSURE } from './rules'
import { dress } from './deckSurface'
import { beamsOf, createLamps, lampEnv, LAMP_WHITE } from './deckLamps'
import { lampOf, readout, shipNow } from './shipState'
import { Reflector } from 'three/addons/objects/Reflector.js'
import { REFLECT_SIZE, guardReflector } from './reflectorGuard'
import { createCrew } from './deckCrew'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'

function deck(scene,wear){
  const shader={
    ...Reflector.ReflectorShader,
    uniforms:{...Reflector.ReflectorShader.uniforms,wear:{value:null}},
    vertexShader: Reflector.ReflectorShader.vertexShader.replace('void main() {', 'varying vec2 pos; void main() { pos=position.xy;'),
    fragmentShader:`
      varying vec4 vUv;
      varying vec2 pos;
      uniform sampler2D tDiffuse, wear;
      void main(){
        float a=texture2D(wear,pos*.4).g;
        float b=texture2D(wear,pos*.47+vec2(.52,.21)).g;
        vec2 t = vUv.xy/vUv.w;
        vec2 uv = t+vec2(a-.4,b-.4)*.012;
        vec2 d = vec2(.0011,.0021)*(.4+2.*a);
        vec3 c=texture2D(tDiffuse,uv).rgb*2.;
        c+=texture2D(tDiffuse,uv+d).rgb+texture2D(tDiffuse,uv-d).rgb;
        c+=texture2D(tDiffuse,uv+d*vec2(-1.,1.)).rgb+texture2D(tDiffuse,uv+d*vec2(1.,-1.)).rgb;
        float fresnel = pow(clamp(1.-1.62/vUv.w,0.,1.),3.);
        float shade = 1.-smoothstep(1.3,1.97,abs(pos.x));
        vec3 base = vec3(.016,.017,.019)*(.45+1.4*b);
        c=base+c*(.052+fresnel*.275)*(.43+shade*.57)*(.5+b)/6.;
        gl_FragColor = vec4(c,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`
  }
  // (its picture held to REFLECT_SIZE, and taken only in sight and when the eye has moved, or one draw in four standing: ./reflectorGuard.js)
  const floor = new Reflector(new T.PlaneGeometry(4.8,36.5),{shader,textureWidth:REFLECT_SIZE.corridor[0],textureHeight:REFLECT_SIZE.corridor[1],multisample:0,clipBias:.001})
  floor.material.uniforms.wear.value=wear
  floor.rotation.x = -Math.PI/2
  scene.add(floor)
  guardReflector(floor)
}

function stencil(text,code){
  const cv=document.createElement('canvas')
  cv.width=1024; cv.height=160
  const ctx=cv.getContext('2d')
  ctx.fillStyle='#05090c'
  ctx.fillRect(0,0,1024,160)
  ctx.fillStyle='#adb8bb'
  ctx.fillRect(16,12,124,136)
  ctx.fillStyle='#14191f'
  ctx.font='bold 94px monospace'
  ctx.fillText(code,22,114)
  ctx.fillStyle='#c4d1dc'
  ctx.font='bold 66px monospace'
  ctx.letterSpacing='8px'
  // (a long name is set smaller, clear of the red tab at the sign's end)
  const wide=ctx.measureText?.(text).width??0
  if(wide>740){ ctx.font=`bold ${Math.floor(66*740/wide)}px monospace`; ctx.letterSpacing='5px' }
  ctx.fillText(text,176,103)
  ctx.fillStyle='#ac281b'
  ctx.fillRect(936,14,60,132)
  const tex=new T.CanvasTexture(cv)
  tex.colorSpace=T.SRGBColorSpace
  tex.anisotropy=4
  return new T.MeshBasicMaterial({map:tex})
}

// The air under the passage's lamps: the recessed ceiling lamp of every
// fourth bay, and the dimmer strip in each cross-frame.
// The passage's loose things, against its walls so the way stays open.
export const CORRIDOR_PROPS = Object.freeze([
  { kind: 'toolchest', x: 1.22, z: -3.6, yaw: -1.57 },
  { kind: 'barrel', x: -1.25, z: 3 }, { kind: 'barrel', x: -1.2, z: 3.85 },
  { kind: 'crate', x: 1.25, z: 9.5, yaw: 0.15 }, { kind: 'crate', x: -1.25, z: -11.5, yaw: -0.2 },
])
// The passage's fittings (./deckLamps.js): the recessed roof lamp of every
// fourth bay (an area light its own size), the slit diffusers let into the
// walls every six metres, the strip in each cross-frame and the red lamp
// over each lift.
export const CORRIDOR_FIXTURES = Object.freeze([
  ...[-12.75, -6.75, -0.75, 5.25, 11.25, 17.25].map((z, i) => ({ id: 'roof-' + i, kind: 'bank', at: [0, 3.36, z], size: [0.9, 0.72], power: 36 })),
  ...[-1, 1].flatMap((s) => [-16.5, -10.5, -4.5, 1.5, 7.5, 13.5].map((z, i) => ({ id: `wall-${s < 0 ? 'port' : 'starboard'}-${i}`, kind: 'glow', at: [s * 1.78, 1.72, z], size: [0.44, 2.9], power: 3.8, reach: 6 }))),
  ...[-12, -6, 0, 6, 12].map((z, i) => ({ id: 'frame-' + i, kind: 'glow', at: [0, 3.05, z], size: [1.1, 0.09], power: 1.6, reach: 3.5 })),
  // (each hatch's lit sign and code plate: the recess is read by its own light)
  { id: 'hatch-training', kind: 'glow', at: [-1.7, 1.62, TRAINING.panel], size: [1.34, 0.21], power: 1.8, reach: 3.2 },
  { id: 'hatch-deck', kind: 'glow', at: [1.7, 1.62, DECK_HATCH], size: [1.34, 0.21], power: 1.8, reach: 3.2 },
  { id: 'hatch-holocomm', kind: 'glow', at: [1.7, 1.62, HOLOCOMM.panel], size: [1.34, 0.21], power: 1.8, reach: 3.2 },
  ...[-1, 1].map((f) => ({ id: f < 0 ? 'lift-bridge' : 'lift-hangar', kind: 'glow', at: [0, 2.79, f * 17.3], size: [1.15, 0.06], colour: [1, 0.05, 0.03], power: 2.2, reach: 4 })),
])
// Each end door: a double door whose leaves meet on the centre line at its plane (|z| 17.99, in
// front of the end wall behind them) and slide 1.2 m each into the jambs; its clear opening, for
// the room beyond drawn through it (./doorView.js): half its width, its height.
export const CORRIDOR_DOOR = Object.freeze({ plane: 17.99, travel: 1.2, half: 1.15, height: 2.82 })
// Each side hatch: two leaves that meet at its middle, slid 0.8 m each fore and aft along the wall;
// its plane 1.9 m out from the passage's middle, behind the leaves' face; its clear opening.
export const HATCH = Object.freeze({ plane: 1.9, travel: 0.825, half: 0.83, height: 2.71 })
// A sliding hatch's leaves go into a pocket each side (x from the wall's face to the leaves' back, z
// from the clear opening's edge past a leaf's whole travel, up to the header's underside): an open
// leaf is out of sight inside it, never through the jambs or the next rib (./corridor.test.js). A leaf
// as drawn: 0.823 m wide on a middle 0.417 m off the hatch's, x 1.8135 … 1.919 off the middle line
// with its strips and rims, its top at 2.714 m.
export const HATCH_LEAF = Object.freeze({ middle: 0.417, width: 0.823, x: Object.freeze([1.8135, 1.919]), top: 2.714 })
export const HATCH_POCKET = Object.freeze({ x: Object.freeze([1.805, 2.035]), z: Object.freeze([0.83, 1.67]), top: 2.7375 })
// The command passage's side hatches, by wall (s: −1 port, +1 starboard) and place along it: each
// its code, the name on its plate, the name stencilled over it and the doorway it is (./shipWalk.js's
// JOINS; none for the deck hatch, which still takes its prompt, its leaves standing as built). The
// holocomm chamber's H1 is opposite the training room's C6, clear of the deck hatch at −7.5.
export const HATCHES = Object.freeze([
  Object.freeze({ s: -1, z: TRAINING.panel, code: 'C6', plate: 'TRAINING ROOM', sign: 'TRAINING', join: 'training-hatch' }),
  Object.freeze({ s: 1, z: DECK_HATCH, code: 'B4', plate: 'COMMAND DECK', sign: 'COMMAND DECK', join: null }),
  Object.freeze({ s: 1, z: HOLOCOMM.panel, code: 'H1', plate: 'HOLOCOMM CHAMBER', sign: 'HOLOCOMM CHAMBER', join: 'holocomm-hatch' }),
])
const hatchAt=(s,z)=>HATCHES.find(h=>h.s===s&&h.z===z)
export const CORRIDOR_AIR = Object.freeze({
  beams: beamsOf(CORRIDOR_FIXTURES, { drop: 3.36, spread: 0.75, strength: 0.7 }),
  haze: [0.0095, 0.01, 0.0108], sigma: 0.03, reach: 36, exposure: DECK_EXPOSURE,
})

// The passage's traffic (./deckCrew.js), an addition beside the room: two
// troopers on patrol, one each way, and an officer walking between the lifts.
export const CORRIDOR_CREW = Object.freeze([
  { id: 'patrol-forward', kind: 'trooper', at: [0.62, 13], beat: [[0.62, 13], [0.62, -13]] },
  { id: 'patrol-aft', kind: 'trooper', at: [-0.62, -13], beat: [[-0.62, -13], [-0.62, 13]], offset: 7 },
  { id: 'officer-passage', kind: 'officer', at: [0.1, -10], beat: [[0.1, -10], [0.1, 9]], pace: 1.3, offset: 15 },
])

// The passage as it stands behind the bridge, and the same passage, placed whole, on the flight
// deck (`flightway`: the owner's 36.5 m module again, between the hangar's aft airlock and the
// deck's lift, with no side hatches): its two end doors' joins and plates, and its hatches.
export const COMMAND_WAY = Object.freeze({
  fore: Object.freeze({ join: 'bridge-aft', name: 'COMMAND BRIDGE', code: '01', spot: 'Bridge lift' }),
  aft: Object.freeze({ join: 'lift-command', name: 'HANGAR BAY', code: '17', spot: 'Hangar lift' }),
  hatches: true,
})
export const FLIGHT_WAY = Object.freeze({
  fore: Object.freeze({ join: 'hangar-aft', name: 'HANGAR BAY', code: '17', spot: 'Hangar door' }),
  aft: Object.freeze({ join: 'lift-flight', name: 'DECK LIFT', code: 'F1', spot: 'Deck lift' }),
  hatches: false,
})
export const BATTERY_WAY = Object.freeze({
  fore: Object.freeze({ join: 'gunnery-aft', name: 'BATTERY', code: 'B2', spot: 'Battery hatch' }),
  aft: Object.freeze({ join: 'lift-battery', name: 'DECK LIFT', code: 'B1', spot: 'Deck lift' }),
  hatches: false,
})
export const flightway=(texture,options)=>corridor(texture,{...options,way:FLIGHT_WAY})
// the battery deck's passage: the owner's passage placed whole again, between the gunnery room's aft
// hatch and the deck's lift
export const batteryway=(texture,options)=>corridor(texture,{...options,way:BATTERY_WAY})

export async function corridor(texture,{way=COMMAND_WAY}={}){
  const scene=new T.Scene()
  scene.background=new T.Color(0x030406)
  const camera = new T.PerspectiveCamera(68,1,.027,62)
  const spots=[
    {name:'Main passage',position:[0,1.62,10.55],target:[0,1.54,-9]},
    {name:way.fore.spot,position:[.68,1.62,-13.7],target:[0,1.49,-18]},
    ...way.hatches?[
      {name:'Deck hatch',position:[.48,1.62,DECK_HATCH],target:[2.2,1.49,DECK_HATCH]},
      {name:'Training hatch',position:[-.48,1.62,TRAINING.panel],target:[-2.2,1.49,TRAINING.panel]},
      {name:'Holocomm hatch',position:[.48,1.62,HOLOCOMM.panel],target:[2.2,1.49,HOLOCOMM.panel]},
    ]:[],
    {name:way.aft.spot,position:[-.68,1.62,13.7],target:[0,1.49,18]}
  ]
  camera.position.fromArray(spots[0].position)
  camera.lookAt(...spots[0].target)
  const wear = texture('corridor-wear')
  wear.wrapS=wear.wrapT=T.RepeatWrapping
  wear.anisotropy=4
  deck(scene,wear)
  // Painted steel, a real material now: the scan as its relief, roughness
  // and wear (./deckSurface.js), lit by the passage's own fittings. The
  // panels' colours are each box's own (the instance's).
  scene.environment=lampEnv()
  scene.environmentIntensity=.55
  // (a passage with no side hatches has no hatch signs to light)
  const fixtures=way.hatches?CORRIDOR_FIXTURES:CORRIDOR_FIXTURES.filter(f=>!f.id.startsWith('hatch-'))
  const lamps=createLamps(scene,fixtures)
  const shade=`{
    vec3 p=abs(deckWorld);
    float contact=clamp((abs(2.29-p.x)+.048)*11.,.3,1.)*clamp((3.54-p.y+.11)*5.,.35,1.)*clamp((p.y+.05)*4.,.2,1.);
    outgoingLight*=contact;
  }`
  const paint=dress(new T.MeshStandardMaterial({color:0xffffff,roughness:.46,metalness:.32}),'painted',{scan:wear,channel:'g',shade})
  const cube=new T.BoxGeometry()
  const round=new RoundedBoxGeometry(1,1,1,1,.052)
  const diodes=new T.MeshBasicMaterial()
  const emit={w:new T.Color(LAMP_WHITE[0]*4.4,LAMP_WHITE[1]*4.4,LAMP_WHITE[2]*4.4),b:new T.Color(.24,.8,2.4),r:new T.Color(3.,.016,.003),a:new T.Color(2.2,.48,.025)}
  const batches=new Map()
  const tmp=new T.Object3D()
  const pale=0x6d7177, gray=0x53575c, steel=0x35383c, edge=0x26282c, black=0x0f1012, silver=0x959799
  const pi=Math.PI
  // (each end door's leaves are drawn apart from the room's batches, so they slide: ./deckDoor.js)
  let into=null
  function put(g,m,x,y,z,w,h,d,col,ax=0,ay=0,az=0){
    tmp.position.set(x,y,z)
    tmp.rotation.set(ax,ay,az)
    tmp.scale.set(w,h,d)
    tmp.updateMatrix()
    const list=into??batches
    if(!list.has(g))list.set(g,new Map())
    if(!list.get(g).has(m))list.get(g).set(m,[])
    list.get(g).get(m).push([tmp.matrix.clone(),col])
  }
  const box=(...p)=>put(cube,paint,...p)
  const rim=(...p)=>put(round,paint,...p)
  const lamp=(x,y,z,w,h,d,c='w')=>put(cube,diodes,x,y,z,w,h,d,emit[c])
  const halo=new T.ShaderMaterial({transparent:true,blending:T.AdditiveBlending,depthWrite:false,side:T.DoubleSide,
    vertexShader:`varying vec2 pos; varying vec3 tint; void main(){pos=uv-.5;tint=instanceColor;
      gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(position,1.);}`,
    fragmentShader:`varying vec2 pos; varying vec3 tint; void main(){
      float r=dot(pos,pos);
      gl_FragColor=vec4(tint,exp(-25.*r)*.39);
    }`
  })
  const glow=new T.PlaneGeometry()
  const flare=(x,y,z,w,h,c='w',ay=0,ax=0)=>put(glow,halo,x,y,z,w,h,1,emit[c].clone().multiplyScalar(.22),ax,ay)
  const bandLabel = new T.PlaneGeometry(.31,.13)
  const hatchLabels=new Map()
  for(const {code,plate} of HATCHES){
    const cv=document.createElement("canvas")
    cv.width=512
    cv.height=212
    const g=cv.getContext("2d")
    g.fillStyle="#0d1118"
    g.fillRect(0,0,512,212)
    g.fillStyle="#b44c32"
    g.fillRect(8,9,487,18)
    g.fillStyle="#a0aaba"
    g.font="bold 113px monospace"
    g.fillText(code,20,133)
    g.fillRect(175,55,6,86)
    for(let i=0;i<27;i++)g.fillRect(201+i*10,53,2+(i*7%6),78)
    g.font="bold 31px monospace"
    g.fillText(plate,20,184)
    const map=new T.CanvasTexture(cv)
    map.colorSpace=T.SRGBColorSpace
    map.anisotropy=8
    hatchLabels.set(code,new T.MeshBasicMaterial({map}))
  }
  // Each diffuser panel has three staggered columns of slits.
  const shapes=[]
  for(let j=-1;j<=1;j++)for(let k=0;k<5;k++){
    const xc=j*.146, yc=.57+k*.54+(j===0?.172:0)
    const path=new T.Shape()
    path.absarc(xc,yc+.173,.041,0,pi)
    path.absarc(xc,yc-.173,.041,pi,2*pi)
    path.closePath()
    shapes.push(path)
  }
  const slots=new T.ShapeGeometry(shapes,6)
  function bank(s,z) {
    rim(s*2.16,1.72,z,.13,3.13,.69,steel)
    box(s*2.085,1.72,z,.028,3.01,.581,black)
    put(slots,diodes,s*2.068,0,z,1,1,1,emit.w,0,-s*pi/2)
    flare(s*2.032,1.69,z,1.58,6.55,'w',pi/2)
    for(const j of [-1,1]){
      box(s*2.079,1.73,z+j*.316,.035,3.03,.019,gray)
      for(let i=0;i<=4;i++)box(s*2.056,.38+i*.657,z+j*.316,.009,.024,.018,silver)
    }
  }
  function keypad(s,z,y=1.42){
    rim(s*2.071,y,z,.146,.62,.49,steel)
    rim(s*1.989,y,z,.039,.55,.415,black)
    box(s*1.962,y+.173,z,.031,.129,.36,edge)
    for(let i=0;i<5;i++){
      const zz=z+(i-2)*.065
      rim(s*1.94,y+.17,zz,.037,.067,.046,gray)
      lamp(s*1.92,y+.17,zz,.006,.051,.036,['r','r','w','b','a'][i])
      for(let k=0;k<3;k++)box(s*1.949,y+.042-k*.061,zz,.047,.043,.05,(k+i)%2?gray:steel)
      if(i!==2)lamp(s*1.938,y-.176,zz,.009,.023,.037,i<2?'r':'w')
    }
    box(s*1.94,y-.115,z,.024,.012,.262,silver)
    for(const u of [-1,1])for(const v of [-1,1]){
      box(s*1.958,y+.246*v,z+.169*u,.023,.016,.016,silver)
      box(s*1.945,y+.246*v,z+.169*u,.004,.005,.011,black)
    }
    flare(s*1.915,y+.173,z-.103,.52,.36,'r',pi/2)
  }
  // Pier and light pockets between adjacent wall panels.
  function pier(s,z){
    box(s*2.168,1.8,z,.18,3.6,.175,black)
    rim(s*2.08,1.67,z,.12,3.04,.114,steel)
    for(const y of [.22,1.25,2.31,3.11])box(s*2.005,y,z,.033,.123,.143,gray)
  }
  // Lift access hatch inset between the structural ribs.
  const hatches=[], plates=new Map()
  function hatch({s,z,code,sign:named,join}){
    const label = new T.Mesh(bandLabel,hatchLabels.get(code))
    label.rotation.y=-s*pi/2
    label.position.set(1.822*s,1.615,z+.49)
    const sign=new T.Mesh(new T.PlaneGeometry(1.34,.21),stencil(named,code))
    sign.rotation.y=-s*pi/2
    sign.position.set(1.782*s,3.067,z)
    scene.add(sign)
    scene.add(label)
    // (the code plate is on the aft leaf: it slides with it)
    plates.set(code,label)
    box(s*2.047,1.52,z,.17,3.024,2.082,edge)
    box(s*1.948,1.463,z,.068,2.805,1.905,black)
    for(const f of [-1,1]){
      const zz=z+.417*f
      // (its two leaves are drawn apart from the room's batches, so they slide along the wall: ./deckDoor.js)
      into=new Map()
      box(s*1.892,1.374,zz,.054,2.68,.823,gray)
      rim(s*1.855,1.36,zz,.03,2.179,.672,steel)
      rim(s*1.839,1.36,zz,.009,2.143,.632,gray)
      box(s*1.836,1.46,z+f*.145,.029,1.868,.027,edge)
      box(s*1.83,1.876,z+f*.145,.033,.631,.035,black)
      hatches.push({s,f,code,own:into})
      into=null
      box(s*1.938,1.425,z+f*.994,.188,2.834,.163,steel)
      box(s*1.839,1.358,z+f*.995,.031,2.67,.06,black)
      box(s*1.816,2.604,z+f*.772,.104,.29,.682,edge,f*.766)
      for(let j=0;j<6;j++)
        box(s*1.797,.33+j*.386,z+f*.987,.046,.044,.109,steel)
    }
    // (a sliding hatch's pockets, each side: its open leaf inside, HATCH_POCKET)
    if(join) for(const f of [-1,1]){
      const {x:[a,b],z:[n,m],top}=HATCH_POCKET
      box(s*(a+b)/2,top/2,z+f*(n+m)/2,b-a,top,m-n,edge)
    }
    box(s*1.893,2.889,z,.172,.303,1.768,edge)
    box(s*1.792,2.854,z,.039,.104,.922,black)
    for(let j=-3;j<=3;j++)
      lamp(s*1.761,2.854,z+j*.121,.024,.028,.066,'r')
    flare(s*1.726,2.854,z,1.96,.627,'r',pi/2)
  }
  function bulkhead(s,z){
    for(const a of [-1,1]){
      box(s*1.972,1.52,z+a*.198,.264,3.14,.085,black)
      box(s*1.954,1.55,z+a*.232,.255,3.06,.048,gray)
      box(s*1.505,3.09,z+a*.218,1.067,.252,.08,gray,0,0,-s*pi/4)
    }
    box(s*1.989,1.47,z,.292,2.94,.36,edge)
    box(s*1.837,1.588,z,.025,2.578,.282,black)
    for(let j=0;j<15;j++){
      const yy=.46+j*.158
      box(s*1.815,yy,z,.022,.099,.251,steel)
      box(s*1.8,yy,z,.011,.058,.193,black)
    }
    box(s*1.52,3.05,z,1.23,.33,.36,edge,0,0,-s*pi/4)
    box(s*1.615,2.92,z,.78,.22,.275,steel,0,0,-s*pi/4)
    box(s*1.92,.197,z,.33,.394,.467,steel)
    box(s*1.75,.265,z,.015,.112,.336,black)
    lamp(s*1.74,.265,z,.009,.052,.262,'r')
    flare(s*1.7,.265,z,.83,.66,'r',pi/2)
    for(const f of [-1,1]){
      lamp(s*1.922,.265,z+f*.236,.18,.05,.009,'r')
      flare(s*1.922,.265,z+f*.247,.78,.56,'r')
    }
  }
  for(const s of [-1,1]){
    box(s*2.336,1.8,0,.13,3.62,36.4,black)
    box(s*2.159,.111,0,.29,.222,36,edge)
    box(s*2.003,.093,0,.039,.024,36,gray)
    box(s*1.962,.016,0,.175,.033,36,black)
    box(s*1.656,.002,0,.016,.004,36,gray)
    box(s*1.612,.002,0,.013,.004,36,steel)
    box(s*.88,.002,0,.008,.004,36,black)
    for(let i=0;i<12;i++){
      const z=1.5+3*i-18
      pier(s,z-1.5)
      for(const f of [-1,1]){
        const q=z+f*.727
        box(s*2.239,1.78,q,.088,3.08,1.428,gray)
        box(s*2.176,1.85,q,.041,2.291,1.385,steel)
        rim(s*2.135,1.853,q,.074,2.264,1.349,i%3===0?pale:gray)
        for(const j of [-1,1]){
          const center=q+f*(i%2===0?.16:0)
          const offset=i%2===0?.398:.558
          const end=center+j*offset
          for(const y of [.845,2.863]){
            box(s*2.093,y,end,.017,.031,.03,edge)
            box(s*2.082,y,end,.011,.006,.016,gray)
          }
          box(s*2.091,1.866,end,.019,1.574,.015,steel)
          box(s*2.09,2.716,end-j*.084,.018,.211,.017,steel,-j*.93)
          box(s*2.09,1.01,end-j*.084,.018,.211,.017,steel,j*.93)
          box(s*2.091,j>0?2.78:.948,center,.019,.016,offset*2-.328,steel)
        }
        const ventCenter=q+f*(i%2===0?.173:0)
        const ventWidth=i%2===0?1.012:1.361
        rim(s*2.134,.474,ventCenter,.156,.438,ventWidth,steel)
        for(let j=0;j<5;j++)box(s*2.046,.35+j*.061,ventCenter,.024,.033,ventWidth-.156,black)
        // Recessed ceiling lip sockets, exposed cross fins and narrow rim lights.
        box(s*1.907,3.378,q,.72,.182,1.41,steel)
        lamp(s*1.986,3.282,q,.406,.024,1.204)
        box(s*1.714,3.301,q,.136,.268,1.414,edge)
        for(let j=-3;j<=3;j++)
          box(s*1.958,3.244,q+.182*j,.439,.177,.019,steel)
        flare(s*1.993,3.189,q,1.81,.81,'w',pi/2)
      }
      if(i%2===0)bank(s,z)
      else if(way.hatches&&hatchAt(s,z))hatch(hatchAt(s,z))
      else {
        box(s*2.046,1.643,z,.146,2.81,.128,edge)
        box(s*1.957,1.66,z,.035,2.676,.034,steel)
        keypad(s,z+.629)
        for(let k=0;k<3;k++){
          box(s*2.067,1.48,z-.7+k*.174,.083,1.77,.14,steel)
          rim(s*2.027,1.48,z-.7+k*.174,.018,1.41,.082,edge)
        }
      }
    }
    for(const z of [-12,-6,0,6,12])bulkhead(s,z)
  }
  // Ceiling spine and service conduits.
  box(0,3.711,0,4.63,.353,36.4,black)
  for(const s of [-1,1]){
    box(s*1.464,3.412,0,.222,.283,36,gray)
    box(s*.787,3.436,0,.123,.218,36,steel)
    for(let j=0;j<4;j++){
      const pipe=new T.Mesh(new T.CylinderGeometry(.05,.05,35.9,10),new T.MeshBasicMaterial({color:j%2?0x252a34:0x1a1e24}))
      pipe.rotation.x=pi/2
      pipe.position.set(s*(.925+j*.118),3.44,0)
      scene.add(pipe)
    }
    for(let j=0;j<36;j++)box(s*1.127,3.373,j-17.5,.56,.048,.079,steel)
  }
  for(let i=0;i<24;i++){
    const z=1.5*i-17.25
    rim(0,3.5,z,1.363,.145,1.456,gray)
    box(0,3.423,z,1.122,.028,.983,steel)
    box(0,3.407,z,1.046,.023,.907,edge)
    if((i+1)%4===0){
      for(let j=-3;j<=3;j++)lamp(j*.129,3.382,z,.064,.028,.72)
      flare(0,3.33,z,2.82,2.547,'w',0,pi/2)
    } else {
      for(let j=-3;j<=3;j++)box(0,3.379,z+j*.109,.691,.059,.048,black)
    }
    box(0,.001,z-.75,3.966,.002,.009,edge)
  }
  for(const z of [-12,-6,0,6,12]){
    box(0,3.421,z,2.44,.362,.367,edge)
    for(const j of [-1,1])box(0,3.412,z+j*.218,2.38,.249,.071,gray)
    box(0,3.217,z,2.12,.061,.269,steel)
    box(0,3.18,z,1.595,.012,.176,black)
    for(let j=-2;j<=2;j++)lamp(j*.229,3.164,z,.167,.012,.086)
    box(0,.009,z,3.789,.019,.258,steel)
    for(let j=-2;j<=2;j++)box(0,.019,z+j*.046,3.566,.008,.019,black)
  }

  const ends=[]
  for(const f of [-1,1]){
    box(0,1.83,18.105*f,4.731,3.7,.205,black)
    for(const s of [-1,1]){
      into=new Map()
      box(s*.634,1.409,f*17.973,1.247,2.815,.085,gray)
      rim(s*.642,1.375,f*17.914,1.093,2.483,.086,steel)
      rim(s*.641,1.375,f*17.867,1.019,2.413,.042,gray)
      box(s*.141,1.282,f*17.819,.045,2.092,.034,steel)
      ends.push({f,s,own:into})
      into=null
      box(s*1.823,1.77,f*17.855,.787,3.55,.251,gray)
      box(s*1.314,1.439,f*17.812,.324,2.905,.431,edge)
      box(s*1.313,1.424,f*17.569,.245,2.759,.071,black)
      for (let j=0;j<16;j++)lamp(s*1.303,.195+j*.161,f*17.493,.179,.066,.025)
      flare(s*1.303,1.408,f*17.467,.72,5.18)
      box(s*.994,2.576,f*17.74,.766,.224,.287,edge,0,0,-s*pi/4)
      box(s*1.052,2.611,f*17.541,.778,.128,.057,steel,0,0,-s*pi/4)
      box(s*1.725,1.428,f*17.672,.354,.519,.146,edge)
      box(s*1.726,1.428,f*17.59,.296,.458,.024,black)
      for(let j=0;j<4;j++){
        for(let k=0;k<3;k++){
          const xx=s*(1.628+.084*k)
          const yy=1.298+j*.085
          box(xx,yy,f*17.557,.061,.064,.034,gray)
          if(j===3||j===0)lamp(xx,yy,f*17.532,.039,.039,.016,k===2?'w':'r')
        }
      }
    }
    box(0,3.072,17.741*f,3.51,.781,.316,steel)
    box(0,2.794,17.563*f,1.498,.142,.074,black)
    lamp(0,2.794,17.512*f,1.15,.062,.043,'r')
    flare(0,2.794,17.469*f,2.6,.598,'r')
    const end=f<0?way.fore:way.aft
    const label=new T.Mesh(new T.PlaneGeometry(1.798,.279),stencil(end.name,end.code))
    label.position.set(0,3.086,17.556*f)
    if(f>0)label.rotation.y=pi
    scene.add(label)
  }
  const instance=(list,to)=>{
    for(const [g,materials] of list)for(const [m,instances] of materials){
      const mesh=new T.InstancedMesh(g,m,instances.length)
      const tmpCol=new T.Color()
      instances.forEach(([matrix,col],i)=>{
        mesh.setMatrixAt(i,matrix)
        mesh.setColorAt(i,tmpCol.set(col))
      })
      to.add(mesh)
    }
  }
  instance(batches,scene)
  // Each end door's two leaves, each its own group, slid apart into the jambs as the door opens:
  // the forward pair is the bridge's doorway, the aft pair the lift's (./shipWalk.js, ./liftCar.js).
  const door=()=>({leaves:[],half:CORRIDOR_DOOR.half,height:CORRIDOR_DOOR.height})
  const doors={[way.fore.join]:door(),[way.aft.join]:door(),
    // the port hatch (C6) is the training room's door, the starboard H1 the holocomm chamber's: their
    // leaves slide fore and aft along the wall
    ...way.hatches?Object.fromEntries(HATCHES.filter(h=>h.join).map(h=>[h.join,{leaves:[],half:HATCH.half,height:HATCH.height}])):{}}
  for(const {f,s,own} of ends){
    const group=new T.Group()
    group.name='corridor-door-leaf'
    instance(own,group)
    scene.add(group)
    doors[f<0?way.fore.join:way.aft.join].leaves.push({group,dir:s,travel:CORRIDOR_DOOR.travel})
  }
  for(const {f,code,own} of hatches){
    const {join}=HATCHES.find(h=>h.code===code)
    // (the deck hatch, B4, still takes its prompt: its leaves stand as built)
    if(!join){ instance(own,scene); continue }
    const group=new T.Group()
    group.name='corridor-hatch-leaf'
    instance(own,group)
    if(f>0&&plates.has(code))group.add(plates.get(code))
    scene.add(group)
    doors[join].leaves.push({group,dir:f,travel:HATCH.travel,axis:'z'})
  }
  let clock=0
  const crew=await createCrew(scene,CORRIDOR_CREW,{camera})
  return {
    scene,camera,spots,bounds:[-1.65,1.65,-17.3,17.3],air:CORRIDOR_AIR,props:CORRIDOR_PROPS,crew,
    // the doorways it draws leaves for, by their join: their leaves, slid by the tour (./deckDoor.js),
    // and their clear opening, the room beyond drawn through it (./doorView.js)
    doors,
    fixtures, lamps,
    update(dt){ clock+=dt; lamps.set(lampOf(readout(shipNow()).ship.alarm,clock)); crew.update(dt) },
    dispose(){ crew.dispose(); lamps.dispose(); scene.environment?.dispose() }
  }
}
