import {asset} from './asset.js'
import * as T from 'three'
import {MeshoptDecoder as decoder} from 'three/addons/libs/meshopt_decoder.module.js'
const loadTexture = file => new T.TextureLoader().loadAsync('art/'+file+'.jpg')
// The hull file: three counts (vertices, indices, the vertex block's bytes),
// then meshopt's vertex and index streams. A vertex is 16 bytes: a position
// in 1/3400 m as three int16, the surface id and its tint, a normal as three
// int8, and the baked cavity.
export function readHull(buffer,decoder){
  const [count,length,offset]=new Uint32Array(buffer,0,3)
  const verts=new Uint8Array(count*16), index=new Uint32Array(length)
  decoder.decodeVertexBuffer(verts,count,16,new Uint8Array(buffer,12,offset))
  decoder.decodeIndexBuffer(new Uint8Array(index.buffer),length,4,new Uint8Array(buffer,12+offset))
  const pos=new Float32Array(count*3),normal=new Int8Array(count*3),surface=new Uint8Array(count*3)
  const xyz=new Int16Array(verts.buffer)
  for(let i=0;i<count;i++){
    for(let j=0;j<3;j++){
      pos[3*i+j]=xyz[8*i+j]/3400
      normal[3*i+j]=verts[16*i+8+j]
    }
    surface[3*i]=verts[16*i+6];surface[3*i+1]=verts[16*i+7];surface[3*i+2]=verts[16*i+11]
  }
  const geo=new T.BufferGeometry()
  geo.setAttribute('position',new T.BufferAttribute(pos,3))
  geo.setAttribute('normal',new T.BufferAttribute(normal,3,true))
  geo.setAttribute('surface',new T.BufferAttribute(surface,3))
  geo.setIndex(new T.BufferAttribute(index,1))
  return geo
}
async function hull(){
  const [buffer] = await Promise.all([fetch(asset('art/ship.bin')).then(r=>r.arrayBuffer()),decoder.ready])
  return readHull(buffer,decoder)
}

export async function starField(){
  const sky=await loadTexture('galaxy')
  sky.colorSpace=T.SRGBColorSpace
  sky.wrapS=T.RepeatWrapping
  const mat=new T.ShaderMaterial({
    uniforms:{sky:{value:sky}},
    vertexShader:`
      varying vec3 dir;
      void main(){
        dir = position;
        gl_Position=projectionMatrix*vec4(mat3(viewMatrix)*dir,1.);
        gl_Position.z=gl_Position.w;
      }
    `,
    fragmentShader:`
      varying vec3 dir;
      uniform sampler2D sky;
      void main(){
        vec3 d=normalize(dir);
        vec3 forward=normalize(vec3(.965,-.96,1.));
        vec3 right=normalize(cross(forward,vec3(0.,1.,0.)));
        vec3 up=cross(right,forward);
        vec3 local=vec3(dot(d,right),-dot(d,up),dot(d,forward));
        vec2 tuv=vec2(atan(local.x,local.z)/6.2831853+.408,asin(clamp(local.y,-1.,1.))/3.14159265+.526);
        gl_FragColor=texture2D(sky,tuv)*vec4(.48,.46,.44,1.);
        #include <colorspace_fragment>
      }`,
    depthWrite:false,side:T.BackSide,toneMapped:false
  })
  return ()=>{
    const bg=new T.Mesh(new T.SphereGeometry(1,48,24),mat)
    bg.frustumCulled=false; bg.renderOrder=100
    return bg
  }
}

export function glowTexture(){
  const c=document.createElement('canvas')
  c.width=c.height=256
  const g=c.getContext('2d'),grad=g.createRadialGradient(128,128,0,128,128,128)
  for(const [r,a] of [[0,1],[.045,.97],[.11,.7],[.25,.32],[.5,.095],[.78,.023],[1,0]]) grad.addColorStop(r,'rgba(255,255,255,'+a+')')
  g.fillStyle=grad; g.fillRect(0,0,256,256)
  return new T.CanvasTexture(c)
}

export async function buildExterior(){
  const [geo,top,base,wear]=await Promise.all([hull(),loadTexture('plate1'),loadTexture('plate-1'),loadTexture('wear')])
  const scene=new T.Scene()
  for (const tex of [top,base,wear]){tex.flipY=false;tex.anisotropy=4}
  wear.wrapS=wear.wrapT=T.RepeatWrapping
  const mat=new T.MeshStandardMaterial({side:T.DoubleSide,roughness:.65,metalness:.19})
  const power={value:1}
  mat.onBeforeCompile=s=>{
    Object.assign(s.uniforms,{upperDeck:{value:top},lowerDeck:{value:base},wearMap:{value:wear},power})
    const vars='varying vec3 vHull, vSurface, vAxis;\n'
    s.vertexShader='attribute vec3 surface;\n'+vars+s.vertexShader.replace('#include <begin_vertex>',`
      #include <begin_vertex>
      vHull = position; vAxis=normal;
      vSurface=vec3(surface.x,surface.yz/255.);
    `)
    s.fragmentShader=vars+'uniform sampler2D upperDeck, lowerDeck, wearMap; uniform float power;\n'+s.fragmentShader
    .replace('#include <color_fragment>',`
      vec3 p=vHull;
      int id=int(vSurface.x+.5);
      vec2 xy=vec2(p.x/12.+.5,(p.z+8.5)/15.);
      vec3 coat=mix(texture2D(lowerDeck,xy).rgb,texture2D(upperDeck,xy).rgb,step(0.,p.y));
      float flatness=smoothstep(.03,.65,abs(normalize(vAxis).y));
      float tint=vSurface.y;
      float cavity=vSurface.z;
      vec2 tile=(p.xz+p.y*vec2(.65,1.15))*.26;
      float wear=texture2D(wearMap,tile).r-.285;
      vec3 edge=vec3(.58,.56,.53)*(.55+tint*.58);
      float details=(id>=11 && id<=16 || id==23 || id==24 || id==27 || id==28 || id==4)?1.:0.;
      vec3 paint=mix(edge,coat,flatness);
      paint*=mix(.86+tint*.24,.59+tint*.64,details);
      paint*=clamp(1.-wear*1.55,.42,1.28);
      paint*=mix(.38,1.16,pow(cavity,.64));
      if(id==1)paint=vec3(.025,.041,.065);
      if(id==9||id==10)paint=mix(paint,vec3(.65,.63,.61)*(.57+.58*cavity),.6);
      diffuseColor.rgb=pow(max(paint,vec3(.01)),vec3(2.2));
      float height=dot(paint,vec3(.3,.5,.2));
    `).replace('#include <roughnessmap_fragment>',`
      float roughnessFactor=id==1?.19:clamp(.56+wear*1.55+details*.06,.32,.95);
    `).replace('#include <normal_fragment_maps>',`
      vec3 xdir=normalize(dFdx(-vViewPosition)), ydir=normalize(dFdy(-vViewPosition));
      vec3 rx=cross(ydir,normal),ry=cross(normal,xdir);
      float det=dot(xdir,rx)*faceDirection;
      normal=normalize(normal-sign(det)*.45*(dFdx(height)*rx+dFdy(height)*ry));
    `).replace('#include <emissivemap_fragment>',`
      float rad=length(p.xz-vec2(0.,.53));
      if(p.z>3.7&&abs(p.x)<3.92 && abs(p.y)<.228 && rad>5.06 && rad<5.21){
        float grating=step(.1,fract(atan(p.x,p.z-.53)*91.))*step(.13,fract(p.y*11.));
        totalEmissiveRadiance=power*vec3(.45,2.8,6.)*(.22+.78*grating);
      }
      if(id==2||id==3) totalEmissiveRadiance=power*vec3(6.,.78,.09);
      if(id==1) totalEmissiveRadiance=power*vec3(.004,.015,.027);
    `)
  }
  const model=new T.Mesh(geo,mat)
  model.castShadow=model.receiveShadow=true
  scene.add(model)
  const texture=glowTexture()
  const sprites=[]
  function glow(x,y,z,diameter,color,opacity){
    let m=new T.SpriteMaterial({map:texture,color,opacity,depthWrite:false,transparent:true,blending:T.AdditiveBlending,toneMapped:false})
    const o=new T.Sprite(m)
    o.scale.setScalar(diameter); o.position.set(x,y,z); scene.add(o)
    sprites.push([m,opacity])
  }
  for(let i=-22;i<=22;i++){
    const a=i*.037
    glow(5.42*Math.sin(a),0,.53+5.42*Math.cos(a),2.25,0x329aff,.38)
  }
  const running=new T.MeshBasicMaterial({color:0xffdb8f})
  const bulb=new T.SphereGeometry(.028,12,8)
  function marker(x,y,z,t=1){
    const o=new T.Mesh(bulb,running);o.position.set(x,y,z)
    scene.add(o)
    glow(x,y,z,.46*t,0xff6d20,.95)
    glow(x,y,z,.112,0xffd597,1)
  }
  for(let side of [1,-1]){
    marker(side*.924,0,-8.295)
    marker(side*5.11,.18,.47)
    marker(side*3.59,.12,-2.7)
  }
  const key=new T.DirectionalLight(0xffe8d1,4.65)
  key.position.set(3,6,-13)
  key.castShadow=true
  Object.assign(key.shadow.camera,{left:-8,right:8,top:8,bottom:-8,near:.4,far:38})
  key.shadow.mapSize.set(4096,4096);key.shadow.bias=-.00009;key.shadow.normalBias=.006;key.shadow.radius=1.3
  key.shadow.camera.updateProjectionMatrix()
  const fill=new T.HemisphereLight(0xa2c9ff,0x929fb9,.58)
  const rim=new T.DirectionalLight(0x87beff,3.35)
  rim.position.set(-4,2.2,14)
  const bounce=new T.DirectionalLight(0xb7dbff,1.65)
  bounce.position.set(1,-9,-3)
  scene.add(key,fill,rim,bounce)
  return {scene,model,lights:[key,fill,rim,bounce],emissives:[],setPower(value){
    power.value=value
    for(let [m,a] of sprites)m.opacity=a*value
    running.color.setScalar(value*.86)
  }}
}
