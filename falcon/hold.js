import {asset} from './asset.js'
import * as T from 'three'
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js'
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js'

// Main hold. Dimensions are in metres with Y up. Local +Z is the face
// of a bulkhead. Fixed random seed keeps the baked vertex lighting aligned.
export async function buildHold(){
  const scene=new T.Scene(), lights=[], emissives=[]
  const bake=typeof document==='undefined'
  const PI=Math.PI, H=PI/2, tau=2*PI, V=(...a)=>new T.Vector3(...a)
  let seed=87481
  function rnd(){seed=(1664525*seed+1013904223)>>>0;return seed/4294967296}
  const resource=(file)=>'/hold/'+file
  const aoPromise=bake?null:fetch(asset(resource('ambient.bin'))).then(r=>r.ok?r.arrayBuffer():null).catch(()=>null)
  const assets=[]
  function surface(key){
    if(bake)return {map:new T.Texture()}
    const maps={}
    for(const [type,name] of [['map','Diffuse'],['normalMap','nor_gl'],['roughnessMap','Rough']]){
      assets.push(new T.TextureLoader().loadAsync(resource(key+'-'+name+'.webp')).then(t=>{
        t.anisotropy=8
        if(type==='map')t.colorSpace=T.SRGBColorSpace
        t.wrapT=t.wrapS=T.RepeatWrapping
        maps[type]=t
      }))
    }
    return maps
  }
  const iron=surface('metal_plate_02'), leather=surface('leather_white'), oxide=surface('rusty_metal_05')
  const [shade]=await Promise.all([bake?null:new T.TextureLoader().loadAsync(resource('shade.webp')),...assets])
  if(shade)shade.flipY=false
  const mat=(color,metalness=.38,roughness=.6,other={})=>new T.MeshStandardMaterial({color,metalness,roughness,...other})
  function glow(color,power){
    const m=mat(0x121315,.03,.24,{emissive:color,emissiveIntensity:power})
    emissives.push(m)
    return m
  }
  const shell=mat(0xffffff,.32,.95,iron), skin=mat(0xbac5d3,.27,.87,iron), black=mat(0x1c1c21,.22,.41), rubber=mat(0x221f1e,.09,.76)
  const steel=mat(0x8d8984,.72,.4), aluminium=mat(0xc9c4b8,.66,.36), graphite=mat(0x504e54,.46,.4), bronze=mat(0xa16540,.57,.49)
  const rust=mat(0xaa9a90,.43,.88,oxide), putty=mat(0xbebbb3,.03,.84,leather), tan=mat(0xe2d9cc,.04,.95,leather)
  const ivory=mat(0xede3cf,.17,1.17,leather), crates=mat(0xf0e0c5,.31,1.1,iron), slate=mat(0x24262a,.27,.45)
  const enamel=mat(0xbcbcaa,.22,.4), orange=mat(0xc76a2e), blue=mat(0x1b527b), brass=mat(0xb89c65), red=mat(0x812910)
  const cool=glow(0xcddfff,6), white=glow(0xffe5c8,6), yellow=glow(0xffa332,4.2), cherry=glow(0xff0b03,1.96), ice=glow(0x2467ff,4.6), mint=glow(0x73f5ca,3)
  const indicators=[cool,white,cool,yellow,yellow,cherry,cherry,ice,ice,mint]
  const led=()=>indicators[Math.floor(rnd()*indicators.length)]
  function illuminate(x,y,z,color,power,range){
    const l=new T.PointLight(color,power,range,1.65)
    l.position.set(x,y,z).applyMatrix4(space)
    lights.push(l);scene.add(l)
    return l
  }
  const batches=new Map()
  let space=new T.Matrix4()
  function place(x,y,z,rx,ry,rz){
    return new T.Matrix4().makeRotationFromEuler(new T.Euler(rx,ry,rz,'YXZ')).setPosition(x,y,z)
  }
  function at(x,y,z,angle,f,rx=0,rz=0){
    const prev=space
    space=space.clone().multiply(place(x,y,z,rx,angle,rz))
    f()
    space=prev
  }
  function add(m,g,x=0,y=0,z=0,rx=0,ry=0,rz=0){
    if(!g.index)g.setIndex(Array.from({length:g.attributes.position.count},(_,i)=>i))
    if(!batches.has(m))batches.set(m,[])
    g.applyMatrix4(space.clone().multiply(place(x,y,z,rx,ry,rz)))
    batches.get(m).push(g)
  }
  function uv(g,w,h,m){
    if(m.map){
      const u=g.attributes.uv, scale=m.map===iron.map?1.75:.68, a=rnd(),b=rnd()
      for(let i=0;i<u.count;i++)u.setXY(i,a+u.getX(i)*w/scale,b+u.getY(i)*h/scale)
    }
    return g
  }
  function box(m,x,y,z,w,h,d,rx=0,ry=0,rz=0){
    const step=Math.max(w,h,d)>.5?.19:1
    const g=new T.BoxGeometry(w,h,d,Math.ceil(w/step),Math.ceil(h/step),Math.ceil(d/step))
    add(m,uv(g,w,Math.max(h,d*.65),m),x,y,z,rx,ry,rz)
  }
  function soft(m,x,y,z,w,h,d,r=.03,rx=0,ry=0,rz=0){
    const g=new RoundedBoxGeometry(w,h,d,r>.02?2:1,r)
    add(m,uv(g,w,Math.max(h,d*.65),m),x,y,z,rx,ry,rz)
  }
  function cyl(m,x,y,z,r,h,rx=0,rz=0,r2=r,n=r>.14?48:r>.046?20:10){
    add(m,uv(new T.CylinderGeometry(r,r2,h,n,Math.ceil(h/.24)),tau*r,h,m),x,y,z,rx,0,rz)
  }
  function ring(m,x,y,z,r,w,rx=0,a=tau,n=r>.75?96:r>.12?52:16){
    add(m,new T.TorusGeometry(r,w,w>.02?10:6,n,a),x,y,z,rx)
  }
  function wire(m,r,points,ribs=0){
    const c=new T.CatmullRomCurve3(points.map(p=>V(...p)))
    const n=Math.floor(ribs*4)||points.length*5
    const g=new T.TubeGeometry(c,n,r,r>.025?9:6)
    if(ribs){
      const p=g.attributes.position,d=g.attributes.normal
      for(let i=0;i<p.count;i++)if(Math.floor(i/(g.parameters.radialSegments+1))%4===0){
        const v=V().fromBufferAttribute(p,i).addScaledVector(V().fromBufferAttribute(d,i),-.16*r)
        p.setXYZ(i,v.x,v.y,v.z)
      }
      g.computeVertexNormals()
    }
    add(m,g)
  }
  function canvas(size,fn){
    if(bake)return null
    const c=document.createElement('canvas'); c.width=c.height=size
    fn(c.getContext('2d'),size)
    const texture=new T.CanvasTexture(c); texture.anisotropy=8
    texture.wrapS=texture.wrapT=T.RepeatWrapping; texture.colorSpace=T.SRGBColorSpace
    return texture
  }
  const haze=canvas(128,c=>{
    const g=c.createRadialGradient(64,64,0,64,64,64)
    ;[1,.47,.205,.103,.05,.018,0].forEach((o,i)=>g.addColorStop(i/6,'rgba(255,255,255,'+o+')'))
    c.fillStyle=g;c.fillRect(0,0,128,128)
  })
  function halo(m,x,y,z,w,h,power){
    if(bake)return
    const material=new T.SpriteMaterial({map:haze,color:m.emissive,depthWrite:false,transparent:true,
      opacity:power,blending:T.AdditiveBlending,toneMapped:false})
    const sprite=new T.Sprite(material)
    const initial=m.emissiveIntensity
    sprite.onBeforeRender=()=>{material.opacity=power*Math.min(2,m.emissiveIntensity/initial)}
    sprite.position.set(x,y,z).applyMatrix4(space)
    sprite.scale.set(w,h,1)
    scene.add(sprite)
  }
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
  // Circular passages. The ribs, lights and padded sections each follow an
  // independent arc so the rounded corners meet at the outside of the turn.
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
  function tunnel(short){
    const origin=1.005,R=1.22
    // Cut a circular aperture through the bulkhead.
    const surround=new T.Shape()
    surround.moveTo(-1.7,-1.75);surround.lineTo(1.7,-1.75);surround.lineTo(1.7,1.88);surround.lineTo(-1.7,1.88)
    const hole=new T.Path();hole.absarc(0,0,R,0,tau,true);surround.holes.push(hole)
    add(shell,new T.ShapeGeometry(surround,50),0,origin,.025)
    for(let i=0;i<5;i++)ring([graphite,aluminium,rubber,steel,black][i],0,origin,.03+i*.008,1.215+i*.062,i===2?.063:.025)
    for(let i=0;i<58;i++){
      const a=tau*i/58
      at(0,origin,.115,0,()=>{
        box(i%3?steel:bronze,0,1.35,0,.019,.13,.036)
        cyl(steel,0,1.443,.01,.019,.032,H)
      },0,a)
    }
    const axis=6.7, depth=short?1.48:7.4
    function bend(t,cb){at(-axis*(1-Math.cos(t/axis)),0,-axis*Math.sin(t/axis),t/axis,cb)}
    const tube=new T.TorusGeometry(axis,1.3,48,60,depth/axis)
    const darkLining=black.clone();darkLining.side=T.BackSide
    add(darkLining,tube,-axis,origin,0,-H)
    for(let j=0;j<depth-.1;j+=1.48){
      bend(j,()=>{
        ring(rubber,0,origin,0,1.159,.071)
        for(let k of [-1,1]) {
          ring(steel,0,origin,.126*k,1.152,.021)
          ring(graphite,0,origin,.151*k,1.137,.025)
        }
        for(let i=-8;i<=8;i++)at(0,origin,0,0,()=>{
          soft(putty,0,1.125,0,.279,.11,.271,.033)
          if(i%4===0)box(graphite,0,1.09,.135,.08,.06,.015)
        },0,i*.257)
      })
      bend(j+.74,()=>{
        for(let i=-4;i<=4;i++){
          const a=i*.512, span=1.48*(1-1.18*Math.sin(a)/axis)
          at(0,origin,0,0,()=>{
            soft(tan,0,1.241,0,.619,.158,span-.13,.048)
            if(Math.abs(i)===2){
              for(let k=-2;k<=2;k++){
                const z=k*(span-.46)/5
                cyl(graphite,0,1.147,z,.071,.04)
                ring(aluminium,0,1.141,z,.072,.004,H)
                for(let i of [-1,1])box(steel,i*.029,1.116,z,.008,.039,.009)
                ring(white,0,1.122,z,.048,.009,H)
                halo(white,0,1.049,z,.31,.31,.235)
                cyl(brass,0,1.11,z,.027,.061,0,0,.038,16)
                cyl(steel,0,1.073,z,.019,.024,0,0,.019,15)
              }
            }
          },0,a)
        }
      })
    }
    for(let j=.13;j<depth;j+=.26)bend(j,()=>{
      // Taper the plates to the bend, avoiding overlapping faces.
      const tile=new T.BoxGeometry(1.65,.07,.26,8,1,2)
      const p=tile.attributes.position
      for(let i=0;i<p.count;i++)p.setZ(i,p.getZ(i)*(1+p.getX(i)/axis)*.999)
      add(floorGloss,tile,0,.025,0)
      for(const sign of [-1,1]){
        box(graphite,sign*.718,.056,0,.142,.022,.31)
        for(let i=0;i<5;i++)box(white,sign*.718,.069,(i-2)*.052*(1+sign*.718/axis),.113,.006,.017)
      }
    })
    bend(depth-.02,()=>{
      for(let i of [-1,1]){
        box(black,i*.847,origin,.081,.073,1.491,.142)
        for(let j=0;j<5;j++)cyl(steel,i*.749,.449+j*.302,.185,.017,.031,H)
      }
      box(black,0,origin,.157,.034,1.945,.05)
      cyl(skin,0,origin,0,1.32,.16,H)
      ring(steel,0,origin,.12,1.10,.031)
      for(let i=-2;i<=2;i++)soft(putty,i*.36,origin,.135,.352,2*Math.sqrt(1.06-i*i*.135),.083,.035)
      for(let i of [-1,1]){
        box(graphite,i*.17,1.235,.178,.252,.221,.033)
        box(slate,i*.17,1.235,.19,.235,.19,.032)
        for(let j=0;j<4;j++){
          cyl(steel,i*.196,.793+j*.032,.189,.012,.019,H)
          box(aluminium,i*.128,.793+j*.032,.185,.071,.011,.008)
        }
        for(let j=0;j<4;j++)box(j!==1?ice:cherry,i*.17+j*.031-.043,1.235,.218,.016,.054,.019)
      }
    })
    box(graphite,0,.024,.089,1.48,.082,.33)
    for(let i=0;i<9;i++)box(white,(i-4)*.148,.036,.256,.137,.039,.012)
    illuminate(0,1.56,-.87,0xffc271,5.922,3.9)
    if(!short)bend(4.3,()=>illuminate(0,1.6,0,0xffb865,7.51,4.4))
  }
  at(.38,0,-3.75,0,()=>tunnel(false))
  at(-1.58,0,3.75,PI,()=>tunnel(true))
  // Segmented padded banquette with the alternating outer wedges and the
  // smaller inner ring of the dejarik board. The switches sit in its rim.
  const checker=mat(0xdad2b6,.11,.51)
  at(-1.36,0,-1.12,.91,()=>{
    for(let i=-5;i<=5;i++)at(0,0,0,i*.329,()=>{
      const low=i===-5||i===5
      box(skin,0,.215,-1.04,.395,.428,.595)
      box(steel,0,.055,-.742,.255,.033,.023)
      for(let k=-2;k<=2;k++)box(black,k*.047,.171,-.737,.025,.106,.015)
      soft(i%3===0?tan:putty,0,.437,-1.023,.326,.16,.494,.045)
      soft(putty,0,.435,-.822,.263,.15,.138,.04)
      box(graphite,0,.46,-1.316,.44,.91,.098)
      box(shell,0,low?.33:.807,-1.333,.44,low?.62:.912,.104)
      if(low) {
        box(steel,0,.65,-1.333,.44,.022,.108)
        for(let k=-3;k<=3;k++)box(k<0?aluminium:graphite,k*.047,.664,-1.333,.042,.018,.06)
      }
      box(steel,0,.054,-1.392,.456,.035,.031)
      if(!low){
        soft(putty,0,.726,-1.184,.394,.477,.158,.052,-.133)
        soft(tan,0,.982,-1.202,.393,.116,.141,.036)
        soft(putty,0,1.123,-1.197,.393,.182,.174,.044)
        soft(black,0,1.134,-1.107,.087,.118,.031,.013)
        for(const j of [-1,1])for(let k=-1;k<=1;k++)cyl(k===0?brass:steel,.021*j,1.134+k*.028,-1.088,.008,.009,H)
        at(0,1.292,-1.256,0,()=>{
          box(steel,0,0,0,.421,.21,.083)
          box(slate,0,0,.043,.406,.191,.022)
          for(let j=0;j<2;j++){
            const x=j*.184-.092
            if((i+j+2)%4===0){
              cyl(graphite,x,0,.056,.076,.042,H)
              cyl(aluminium,x,0,.084,.059,.031,H)
              cyl(black,x,0,.106,.042,.022,H)
              cyl(brass,x,.023,.124,.012,.021,H)
            }else{
              for(let k=0;k<4;k++){
                box(i%3===0?led():k%2?enamel:steel,x-.06+k*.04,.031,.06,.031,.054,.023)
                box(rnd()>.57?led():rubber,x-.06+k*.04,-.032,.06,.025,.015,.013)
              }
              box(steel,x,-.057,.061,.15,.005,.005)
            }
          }
        },-.77)
      }
    })
    for(let k of [-1,1])at(0,0,0,k*1.497,()=>{
      box(steel,k*.023,.895,-1.26,.033,.92,.216)
      for(let j=0;j<3;j++){
        box(graphite,0,.613+j*.247,-1.108,.036,.035,.125)
        cyl(bronze,0,.613+j*.247,-1.052,.026,.038)
      }
      wire(aluminium,.02,[[k*.02,.47,-1.048],[k*.02,1.189,-1.048],[k*.02,1.292,-1.084],[k*.02,1.377,-1.32]])
    })
    cyl(steel,0,.025,0,.298,.05)
    cyl(black,0,.098,0,.238,.098,0,0,.269)
    cyl(shell,0,.356,0,.152,.5,0,0,.178)
    for(let j=0;j<4;j++)cyl(graphite,0,.531+j*.027,0,.186,.015)
    cyl(graphite,0,.63,0,.456,.07,0,0,.201)
    cyl(steel,0,.669,0,.498,.026)
    cyl(black,0,.715,0,.501,.083)
    ring(graphite,0,.733,0,.473,.036,H)
    ring(aluminium,0,.76,0,.413,.011,H)
    cyl(black,0,.76,0,.407,.015,0,0,.407,96)
    cyl(checker,0,.769,0,.089,.005)
    for(let i=0;i<12;i++)for(let j=0;j<2;j++)if((i+j)%2===0){
      add(checker,new T.RingGeometry(.095+j*.154,.249+j*.154,10,1,tau*i/12+.007,tau/12-.012),0,.769,0,-H)
    }
    for(let i=0;i<6;i++)at(0,0,0,tau*i/6,()=>{
      for(let j=-4;j<=4;j++)at(0,0,0,j*.086,()=>{
        box(steel,0,.722,.495,.036,.037,.018)
        box(j===0?enamel:j%3===1?slate:graphite,0,.726,.502,.031,.025,.016)
        box(graphite,0,.756,.476,.038,.022,.038,-.31)
        soft(i%3===0?cherry:(i===1?yellow:red),0,.767,.476,.029,.018,.03,.004,-.31)
        cyl(aluminium,0,.755,.436,.004,.018)
      })
      cyl(steel,.211,.715,.461,.011,.012,H)
    })
  })
  // Instrument panels use actual toggles, machined rings and luminous lenses.
  const monitors=canvas(1024,(c,s)=>{
    c.fillStyle='#070c10'; c.fillRect(0,0,s,s)
    c.strokeStyle='#0d424d'; c.lineWidth=3
    for(let i=0;i<=32;i++){
      c.beginPath();c.moveTo(i*32,0);c.lineTo(i*32,s);c.moveTo(0,i*32);c.lineTo(s,i*32);c.stroke()
    }
    for(let j=0;j<6;j++){
      c.strokeStyle=j%3?'#72e3ff':'#e58b51'
      c.lineWidth=j%2?4:9
      c.beginPath();c.arc(512,512,104+j*64,j*2.54,3.7+j*2.54);c.stroke()
    }
    c.strokeStyle='#51c8df'; c.lineWidth=6
    for(let i=0;i<64;i++){
      c.fillStyle=i%4?'#bcf1ff':'#ff5522'
      c.fillRect(18,31+i*15,22+42*Math.abs(Math.sin(i)),6)
      c.fillRect(902,31+i*15,55+40*Math.cos(i),6)
      c.beginPath();c.moveTo(512+Math.sin(i*PI/32)*338,512+Math.cos(i*PI/32)*338)
      c.lineTo(512+Math.sin(i*PI/32)*362,512+Math.cos(i*PI/32)*362);c.stroke()
    }
    c.fillStyle='#eac983';c.font='42px monospace';c.fillText('120.68',102,91)
    c.fillText('07',829,946)
    c.strokeRect(416,459,192,110)
    for(let i=0;i<60;i++){c.fillStyle='#070c1050';c.fillRect(0,i*18,s,3)}
  })
  const screen=glow(0xbbf4ff,2.2);screen.emissiveMap=monitors
  function panel(w,h,kind){
    box(black,0,0,0,w,h,.045)
    box(slate,0,0,.026,w-.019,h-.017,.022)
    for(let i of [-1,1]){
      box(graphite,0,i*(h/2-.009),.04,w-.021,.009,.007)
      for(let j of [-1,1])cyl(steel,i*(w/2-.022),j*(h/2-.024),.04,.007,.008,H)
    }
    if(kind===0){
      box(graphite,0,0,.043,w*.84,h*.85,.017)
      add(screen,new T.PlaneGeometry(w*.777,h*.735),0,0,.054)
      for(let i=0;i<5;i++)box(i===2?cherry:cool,(i-2)*.027,-h*.425,.06,.02,.01,.009)
      return
    }
    const cols=Math.max(3,Math.floor(w/.069)),rows=Math.max(2,Math.floor(h/.073))
    for(let i=0;i<cols;i++)for(let j=0;j<rows;j++){
      const x=(i-(cols-1)/2)*(w-.053)/cols,y=(j-(rows-1)/2)*(h-.054)/rows
      const pick=rnd()
      if(pick<.14){
        cyl(steel,x,y,.044,.025,.019,H)
        cyl(pick<.08?rubber:aluminium,x,y,.066,.02,.028,H,0,.018)
        box(black,x,y+.012,.082,.005,.012,.003)
      }else if(pick<.41){
        box(black,x,y,.045,.05,.062,.014)
        box(pick<.18?led():pick<.23?black:steel,x,y,.055,.032,.041,.017,rnd()*.59-.28)
        box(enamel,x,y+.029,.057,.036,.003,.004)
      }else if(pick<.61){
        cyl(aluminium,x,y,.047,.014,.032,H)
        cyl(black,x,y,.063,.009,.022,H)
        cyl(pick<.55?steel:yellow,x,y+.01,.082,.004,.04,H-.66)
      }else{
        const col=led()
        for(let j=0;j<(pick<.8?1:3);j++)box(rnd()<.48?col:graphite,x,y+j*.016-.013,.048,.04,pick<.8?.033:.01,.015)
      }
    }
  }
  function station(){
    box(shell,0,.373,0,2.48,.75,.74)
    box(black,0,.44,.38,2.23,.53,.041)
    for(let j=0;j<9;j++)box(graphite,0,.24+j*.05,.405,2.18,.016,.037)
    box(graphite,0,1.226,-.095,2.57,1.14,.29)
    for(let i=-2;i<=2;i++){
      at(i*.499,1.379,.061,0,()=>panel(.485,.607,i===0||i===-2?0:1))
      at(i*.495,.889,.337,0,()=>{
        box(graphite,0,0,-.054,.494,.733,.112)
        panel(.482,.681,2)
      },-1.123)
      box(steel,i*.495,1.717,.042,.483,.012,.036)
    }
    for(let i of [-1,1]){
      box(steel,i*1.302,1.065,.04,.05,1.48,.25)
      box(skin,i*1.302,.72,.344,.06,.26,.671)
      wire(rubber,.027,[[i*1.29,1.18,.102],[i*1.36,1.127,.3],[i*1.34,.844,.473],[i*1.28,.78,.539]])
    }
    box(black,0,1.802,-.037,2.69,.104,.44)
    for(let j of [-1,0,1]){
      box(cool,j*.804,1.751,.163,.699,.026,.018)
      halo(cool,j*.804,1.751,.202,1.222,.22,.393)
    }
    at(.018,0,1.171,-.41,()=>{
      cyl(graphite,0,.051,0,.23,.102)
      cyl(aluminium,0,.246,0,.064,.32)
      cyl(black,0,.371,0,.102,.1)
      soft(graphite,0,.456,0,.594,.118,.504,.021)
      soft(putty,0,.543,0,.564,.116,.501,.043)
      soft(graphite,0,.909,.244,.59,.693,.145,.056,.11)
      soft(putty,0,.913,.149,.547,.605,.149,.064,.11)
      for(const s of [-1,1])box(steel,.241*s,.845,.322,.041,.72,.036,.108)
      for(let k=0;k<9;k++)box(skin,0,.639+k*.037,.353+(k-5)*.004,.446,.023,.03)
      cyl(black,0,1.086,.358,.082,.056,H)
      ring(steel,0,1.086,.395,.069,.011)
    })
    illuminate(0,1.43,.624,0x8bc0ff,1.71,2.82)
  }
  at(3.005,0,-2.327,-1.101,station)
  // Cable looms, sleeved pipe ends, switches and recessed ventilation units.
  function conduit(x,y,z,w,r,m,horizontal=true){
    const a=horizontal?H:0
    cyl(m,x,y,z,r,w,0,a)
    const n=Math.floor(w/.71)+2
    for(let i=0;i<n;i++){
      const t=-w*.485+i*w*.97/(n-1)
      cyl(i%3?steel:graphite,x+(horizontal?t:0),y+(horizontal?0:t),z,r*1.22,.036,0,a)
      if(r>.049)cyl(bronze,x+(horizontal?t:0),y+(horizontal?0:t),z,r*1.235,.011,0,a)
    }
  }
  function blower(x,y,z,r){
    cyl(graphite,x,y,z,r,.104,H)
    cyl(black,x,y,z+.061,r*.92,.03,H)
    for(let i=0;i<12;i++){
      at(x,y,z+.089,0,()=>box(steel,0,r*.52,0,r*.219,r*.619,.022,0,.45),0,i*tau/12)
    }
    ring(aluminium,x,y,z+.108,r*.906,.012)
    ring(graphite,x,y,z+.131,r*.666,.009)
    cyl(graphite,x,y,z+.139,r*.232,.054,H)
    for(let i=-1;i<=1;i++)box(steel,x+i*r*.33,y,z+.17,.011,r*1.689,.018)
  }
  function loom(x,y,z,count,drop=1){
    for(let i=0;i<count;i++){
      const xx=x+i*.025
      const t=-drop*.6+rnd()*.57
      const xx2=x+(rnd()-.5)*.355
      wire([rubber,rubber,bronze,black,graphite,red,blue,steel][i%8],.007+rnd()*.008,[
        [xx,y,z],[xx,y-.044,z+.109],[xx2,y+t*.5,z+.082+i*.016],
        [xx2+.047,y-drop*.7,z+.056+rnd()*.20],[xx2,y-drop,z+.126],[x+i*.029,y-drop+.073,z]])
      cyl(steel,xx,y,z+.03,.018,.061,H)
    }
  }
  function rib(x,width){
    const w=width||.235
    box(skin,x,1.386,.143,w,2.77,.29)
    box(graphite,x,1.37,.33,w+.065,2.754,.078)
    box(shell,x,1.304,.381,w-.047,2.416,.048)
    for(let i of [-1,1]){
      box(steel,x+i*(w*.5-.03),1.406,.422,.023,2.77,.026)
      for(let j=0;j<8;j++)cyl(steel,x+i*(w*.5-.03),.14+j*.343,.443,.012,.018,H)
    }
    soft(black,x,1.276,.423,w*.657,.488,.025,.012)
    for(let i=0;i<14;i++)box(graphite,x,1.067+i*.032,.445,w*.558,.011,.026,-.27)
    for(let i of [-1,1]){
      cyl(steel,x,1.276+i*.423,.424,.064,.056,H)
      cyl(graphite,x,1.276+i*.423,.458,.043,.026,H)
      cyl(brass,x,1.276+i*.423,.475,.03,.021,H,0,.03,6)
    }
  }
  function cabinet(x,y,z,w,h){
    box(graphite,x,y,z,w,h,.21)
    box(black,x,y,z+.093,w-.056,h-.043,.056)
    for(let i of [-1,1]){
      box(steel,x+i*(w*.5-.034),y,z+.149,.011,h-.082,.089)
      box(graphite,x,y+i*(h*.5-.025),z+.143,w,.019,.07)
    }
    const n=Math.floor((w-.076)/.115)
    for(let j=0;j<n;j++){
      const u=x+j*.115-(n-1)*.0575
      const c=[aluminium,black,skin,graphite,enamel,steel][Math.floor(rnd()*6)]
      const v=z+.138+rnd()*.085
      box(c,u,y,v,.093,h-.108,.136)
      box(black,u,y+.07,v+.071,.065,.124,.016)
      for(let i=0;i<3;i++)box(i>1&&rnd()<.17?led():steel,u,y+.037+i*.026,v+.084,.046,.009,.011)
      cyl(steel,u,y-.058,v+.087,.017,.025,H)
      cyl(black,u,y-.106,v+.087,.017,.025,H)
    }
  }
  function greebles(x,y,z,w){
    for(let j=0;j<22;j++){
      const u=x+(rnd()-.5)*w,v=y+(rnd()-.5)*1.95
      const m=[steel,shell,graphite,black,rust][Math.floor(rnd()*5)]
      if(rnd()<.66){
        box(m,u,v,z,.02+rnd()*.186,.045+rnd()*.205,.045+rnd()*.074)
        cyl(steel,u,v,z+.06,.013,.032,H)
      }else{
        cyl(m,u,v,z,.036+rnd()*.049,.129,H)
        cyl(black,u,v,z+.07,.027,.048,H)
        ring(steel,u,v,z+.092,.016,.005)
      }
    }
  }
  function hardpipe(x,y,w,z,r){
    wire(graphite,r,[[x,y,z],[x-.02,y+.47,z+.061],[x+.176,y+.556,z+.061],[x+w-.124,y+.556,z+.061],[x+w,y+.71,z+.06],[x+w,y+1.091,z]])
    for(let j=0;j<3;j++)cyl(steel,x+w*(j+1)*.246,y+.556,z+.061,r*1.196,.018,0,H)
  }
  // The short walls tuck behind the circular door frames.
  function doorSides(offset){
    for(const sign of [-1,1]){
      const start=offset+sign*1.665
      const width=3.86-start*sign,center=start+sign*width*.5
      box(skin,center,1.39,-.024,width,2.82,.087)
      if(width<.61)continue
      const x=offset+sign*1.808
      rib(x,.215)
      for(let i=0;i<4;i++)conduit(x-sign*(.174+i*.049),1.48,.102,2.56,.021,[black,steel,bronze,graphite][i],false)
      for(let i=0;i<3;i++)conduit(center,2.53+i*.074,.16,width,.031,[steel,blue,bronze][i])
      if(width>.89 && offset!==1.58){
        const dist=Math.min(1.264,width-.38)
        cabinet(x+sign*(dist*.51+.167),1.587,.142,dist,.541)
        loom(x+sign*.431,1.482,.337,7,1.33)
        blower(x+sign*.426,2.121,.11,.209)
        greebles(x+sign*.51,1.351,.181,.491)
      }
      wire(rubber,.04,[[x,2.609,.314],[x-sign*.284,2.383,.262],[x-sign*.529,2.283,.211],[x-sign*.675,2.036,.098]],62)
      at(x-sign*.496,1.928,.285,0,()=>{
        cyl(bronze,0,0,0,.068,.18)
        cyl(yellow,0,.009,0,.069,.117)
        halo(yellow,0,.009,.096,.82,.76,.535)
        for(let i=0;i<6;i++)at(0,0,0,tau*i/6,()=>cyl(black,0,0,.075,.004,.169))
        for(let i of [-1,1])ring(graphite,0,i*.049,0,.076,.008,H)
      })
    }
  }
  at(0,0,-3.75,0,()=>doorSides(.38))
  at(0,0,3.75,PI,()=>doorSides(1.58))
  at(3.69,0,-2.426,-1.101,()=>{
    box(shell,0,1.439,-.026,3.133,2.857,.13)
    for(let i=0;i<4;i++)conduit(0,1.987+i*.099,.167,2.55,.037,[steel,rust,graphite,bronze][i])
    for(let i of [-1,1])loom(i*.78,2.406,.199,7,.649)
  })
  // Emergency berth in the aft alcove.
  at(1.41,0,3.75,PI,()=>{
    box(graphite,0,1.341,.019,2.616,2.74,.129)
    for(let i of [-1,1])box(skin,i*1.144,1.373,.272,.106,2.735,.654)
    for(let i=-2;i<=2;i++)soft(tan,i*.434,1.41,.178,.426,1.209,.149,.058)
    for(let i of [-1,1]){
      soft(shell,i*1.14,1.344,.267,.295,1.557,.51,.052)
      for(let j=0;j<5;j++)soft(putty,i*.998,.906+j*.25,.297,.137,.241,.506,.037)
      cyl(steel,i*.814,1.746,.263,.066,.034,H)
      cyl(yellow,i*.814,1.746,.284,.051,.038,H)
    }
    box(shell,0,.375,.29,2.501,.75,.808)
    cabinet(0,.4,.706,1.355,.431)
    soft(putty,0,.775,.437,2.076,.159,.811,.065)
    soft(ivory,.619,.919,.421,.527,.143,.568,.073,.11,-.25,-.16)
    soft(shell,0,2.113,.253,2.522,.263,.622,.069)
    soft(white,0,1.984,.317,.714,.048,.086,.012)
    for(let i=-6;i<=6;i++)box(black,i*.09,2.109,.567,.064,.097,.017)
    illuminate(0,1.755,.573,0xffbe6e,1.25,2.4)
  })
  at(2.841,0,3.72,PI,()=>{
    for(let i=0;i<4;i++)conduit(-i*.135,1.295,.20,2.471,.058,[graphite,steel,rust,graphite][i],false)
    cabinet(-.232,1.473,.35,.573,.635)
    loom(-.385,1.377,.521,7,1.25)
    blower(-.182,2.174,.354,.238)
  })
  for(let side of [-1,1])at(side*3.75,0,0,-side*H,()=>{
    box(skin,0,1.391,-.07,7.625,2.793,.141)
    for(let i=0;i<3;i++){
      const x=(i-1)*2.42
      rib(x-1.171)
      if(i===2)rib(x+1.13)
      box(black,x,1.296,.059,2.068,2.395,.126)
      for(let j=0;j<3;j++)conduit(x,2.393+j*.094,.161,2.121,.038,[steel,orange,graphite][j])
      if((side===-1&&i===1)||(side===1&&i===2)){
        for(let j=0;j<3;j++){
          const v=1.26+j*.352
          cyl(shell,x,v,.049,.461,2.007,0,H)
          for(let k of [-1,1])cyl(graphite,x+k*.796,v,.047,.483,.081,0,H)
        }
        box(graphite,x,1.003,.465,2.03,.117,.119)
        box(orange,x+.467,1.631,.526,.443,.093,.022)
        for(let j=0;j<5;j++)box(black,x+.316+j*.047,1.631,.54,.012,.121,.016,0,0,-.47)
        for(let j=0;j<5;j++)conduit(x,.211+j*.106,.276,2.022,.046,j%2?steel:rust)
      }else{
        for(let j=-2;j<=2;j++)conduit(x+j*.169,1.283,.146,2.201,.079,[shell,rust,steel,black,steel][j+2],false)
        cabinet(x,1.379,.356,1.192,.473)
        blower(x-.581,1.946,.216,.26)
        greebles(x-.688,1.365,.233,.518)
        greebles(x+.732,1.365,.212,.425)
        loom(x-.449,1.304,.523,7,1.02)
        hardpipe(x+.24,1.008,.572,.41,.026)
        for(let j=0;j<4;j++)conduit(x+.731+j*.086,1.21,.286,2.054,.035,[steel,red,bronze,graphite][j],false)
        at(x+.278,1.953,.372,0,()=>panel(.753,.454,1))
      }
    }
    conduit(0,2.311,.532,7.369,.034,aluminium)
  })
  // Overhead beams, clipped-on utilities and fluorescent lamp housings.
  box(black,0,2.849,0,7.758,.134,7.758)
  for(let j=-3;j<=3;j++){
    const z=j*1.121
    for(let k=-2;k<=2;k++){
      const x=k*1.505
      box(skin,x,2.762,z,1.478,.093,1.083)
      box(shell,x,2.692,z,1.266,.065,.826)
      for(let sign of [-1,1])box(steel,x+.563*sign,2.651,z,.013,.019,.695)
      if(k===0&&j%2===0){
        soft(graphite,x,2.592,z,1.532,.151,.397,.028)
        for(let i of [-1,1])box(i===1?cool:white,x,2.506,z+i*.071,1.309,.042,.081)
        halo(cool,x,2.423,z,2.24,.683,.372)
        for(let i=-6;i<=6;i++)box(steel,x+i*.104,2.477,z,.011,.035,.335)
      }
      if((k+j)%3===1)for(let i=0;i<9;i++)box(black,x-.281+i*.071,2.652,z,.037,.021,.369)
    }
    if(j%2===0)continue
    for(let k of [-1,1])box(shell,k*3.121,2.251,z,1.298,.182,.234,0,0,-.469*k)
    box(graphite,0,2.593,z,5.368,.218,.241)
    box(steel,0,2.473,z,5.473,.035,.266)
    for(let i of [-1,1]){
      conduit(0,2.593,z+i*.172,5.452,.038,i===1?blue:bronze)
      for(let x of [-2.438,-1.58,-.385,.52,1.37,2.38])box(steel,x,2.593,z+i*.176,.029,.093,.095)
    }
    wire(rubber,.051,[[-3.335,1.96,z+.227],[-2.597,2.311,z+.234],[-2.204,2.394,z+.228],[1.979,2.384,z+.213],[2.636,2.322,z+.216],[3.284,1.934,z+.249]],169)
  }
  for(let s of [-1,1]){
    for(let j=0;j<5;j++)cyl([steel,black,bronze,rust,graphite][j],s*(2.539-.143*j),2.484,0,.068,7.614,H)
    for(let j=-3;j<=3;j++)box(steel,2.258*s,2.408,j*1.12,.808,.025,.079)
  }
  function crate(x,y,z,angle,m=crates){
    at(x,y,z,angle,()=>{
      soft(m,0,.225,0,.654,.434,.513,.033)
      soft(black,0,.389,0,.669,.029,.519,.013)
      soft(m,0,.469,0,.677,.139,.532,.031)
      for(let i of [-1,1]){
        soft(m,i*.192,.528,0,.069,.042,.455,.013)
        for(let j of [-1,1]){
          soft(m,i*.239,.203,j*.259,.088,.396,.054,.019)
          box(steel,i*.216,.392,j*.283,.057,.109,.021)
          box(graphite,i*.216,.43,j*.288,.082,.028,.029)
          box(aluminium,i*.216,.388,j*.299,.031,.062,.014)
          box(rubber,i*.208,.011,j*.16,.139,.022,.081)
        }
        box(black,i*.328,.292,0,.019,.114,.194)
        box(steel,i*.343,.301,0,.011,.028,.186)
      }
      box(graphite,0,.231,.263,.178,.065,.017)
      for(let j=-5;j<=5;j++)box(enamel,j*.012,.232,.274,j%3?.002:.007,.041,.005)
    })
  }
  crate(-2.868,0,1.091,.214)
  crate(-2.836,.554,1.09,.124,skin)
  crate(-2.651,0,1.787,-.095)
  crate(-2.055,0,1.508,.436,skin)
  crate(2.965,0,.012,-1.335,putty)
  crate(2.79,0,1.421,-1.644,putty)
  crate(2.86,.554,1.349,-1.519,shell)
  crate(2.859,0,2.214,-1.226)
  crate(2.154,0,1.874,-1.936)
  crate(2.388,0,.782,-.917,skin)
  function canister(x,z,m){
    at(x,0,z,0,()=>{
      cyl(m,0,.307,0,.199,.585)
      cyl(m,0,.658,0,.139,.124,0,0,.204)
      cyl(graphite,0,.733,0,.152,.054)
      cyl(aluminium,0,.772,0,.115,.023)
      for(let i of [.023,.168,.561])cyl(steel,0,i,0,.214,.041)
      cyl(black,0,.403,.201,.06,.028,H)
      ring(steel,0,.403,.218,.047,.006)
      box(steel,0,.782,0,.36,.032,.041)
    })
  }
  canister(-2.254,.914,putty)
  canister(-2.517,2.297,skin)
  canister(2.293,.155,graphite)
  for(let i=0;i<9;i++){
    const s=i%2?1:-1
    at(s*(1.305+rnd()*.56),.067,.533+rnd()*1.64,PI*rnd(),()=>{
      cyl(rust,0,0,0,.053,.241,H)
      for(let k of [-1,1]){
        cyl(graphite,0,0,k*.108,.067,.042,H)
        cyl(aluminium,0,0,k*.084,.061,.012,H)
        cyl(k===1?red:graphite,0,0,k*.139,.031,.042,H)
      }
    })
  }
  wire(rubber,.02,[[2.53,.32,1.29],[2.136,.032,1.139],[1.91,.024,1.53],[1.385,.022,1.102],[1.812,.027,.785],[2.239,.118,.51]])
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
  const ao=bake?null:new Uint8Array(await aoPromise||0)
  let k=0
  for(const [material,geometries] of batches){
    const g=mergeGeometries(geometries)
    if(ao?.length){
      const n=g.attributes.position.count
      const c=new Uint8Array(n*3)
      for(let i=0;i<n;i++){
        const v=255*Math.pow((ao[k++]??255)/255,.67)
        c[i*3]=v;c[i*3+1]=v;c[i*3+2]=v
      }
      g.setAttribute('color',new T.BufferAttribute(c,3,true))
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
  if(ao?.length&&k!==ao.length)console.warn('Hold lighting needs rebaking')
  const cameras=[
    {name:'Main hold',position:[-.74,1.285,2.725],target:[.04,1.12,-1.561],fov:63},
    {name:'Dejarik table',position:[-1.148,1.33,-.196],target:[-1.506,.799,-1.14],fov:69},
    {name:'Corridor',position:[.27,1.243,-4.658],target:[-.62,1.017,-7.744],fov:77}
  ]
  return {scene,cameras,lights,emissives,setPower(value){lampPower.value=value}}
}
