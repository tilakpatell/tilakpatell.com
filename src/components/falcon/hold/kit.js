// The hold's builder. Every part adds its pieces through one kit, so the
// seeded random numbers and the order of the batches stay as the baked
// vertex lighting (public/falcon/hold/ambient.bin) was made from: a byte a
// vertex, in the order the parts add them. Dimensions are in metres with Y
// up. Local +Z is the face of a bulkhead.
//
//   createKit({ bake }) → the scene, its lights and emissives, the seeded
//     rnd(), the material makers and the shape makers, each placed in the
//     space `at()` is in
//   bake: no document (Node): no canvas, no sprites, plain maps
import * as T from 'three'
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js'

export const PI=Math.PI, H=PI/2, tau=2*PI
export const V=(...a)=>new T.Vector3(...a)
export const SEED=87481

// The same generator the lighting was baked with.
export function seeded(seed=SEED){
  return ()=>{seed=(1664525*seed+1013904223)>>>0;return seed/4294967296}
}

export function place(x,y,z,rx,ry,rz){
  return new T.Matrix4().makeRotationFromEuler(new T.Euler(rx,ry,rz,'YXZ')).setPosition(x,y,z)
}

export function createKit({bake=typeof document==='undefined'}={}){
  const scene=new T.Scene(), lights=[], emissives=[]
  const rnd=seeded()
  const mat=(color,metalness=.38,roughness=.6,other={})=>new T.MeshStandardMaterial({color,metalness,roughness,...other})
  function glow(color,power){
    const m=mat(0x121315,.03,.24,{emissive:color,emissiveIntensity:power})
    emissives.push(m)
    return m
  }
  const batches=new Map()
  let space=new T.Matrix4()
  const kit={bake,scene,lights,emissives,rnd,mat,glow,batches,plate:null}
  function illuminate(x,y,z,color,power,range){
    const l=new T.PointLight(color,power,range,1.65)
    l.position.set(x,y,z).applyMatrix4(space)
    lights.push(l);scene.add(l)
    return l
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
  // The plates repeat every 1.75 m and the other scans every 0.68 m, each
  // piece from its own corner of the map. kit.plate is the plates' map.
  function uv(g,w,h,m){
    if(m.map){
      const u=g.attributes.uv, scale=m.map===kit.plate?1.75:.68, a=rnd(),b=rnd()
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
  return Object.assign(kit,{illuminate,at,add,uv,box,soft,cyl,ring,wire,canvas,halo})
}
