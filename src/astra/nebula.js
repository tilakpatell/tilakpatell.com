// Four independent turbulent fields share a single trilinear texture lookup.
// Repeat each octave in three dimensions to keep every boundary seamless.
function noiseVolume(T) {
  const n=64, data=new Uint8ClampedArray(n*n*n*4)
  let state=2365
  const random=()=>((state=(Math.imul(1664525,state)+1013904223)>>>0)/4294967296)
  for(let c=0;c<4;c++) {
    const f=new Float32Array(n*n*n)
    for(let cells=4;cells<=64;cells*=2){
      const block=cells*cells, mask=cells-1
      const grid=Float32Array.from({length:block*cells},()=>random()-.5)
      const step=cells/n, amp=191*(4/cells)**.57
      const mix=Float32Array.from({length:n},(_,i)=>{const a=(i*step)%1;return a*a*(3-2*a)})
      let i=0
      for(let k=0;k<n;k++) {
        const z=k*step|0, up=((z+1)&mask)*block, down=z*block
        for(let j=0;j<n;j++){
          const y=j*step|0, next=((y+1)&mask)*cells
          const a=down+y*cells, b=down+next, d=up+y*cells, e=up+next
          const wa=(1-mix[j])*(1-mix[k]), wb=mix[j]*(1-mix[k]), wd=(1-mix[j])*mix[k], we=mix[j]*mix[k]
          for(let h=0;h<n;h++){
            const u=h*step|0,v=(u+1)&mask
            const l=grid[a+u]*wa+grid[b+u]*wb+grid[d+u]*wd+grid[e+u]*we
            const r=grid[a+v]*wa+grid[b+v]*wb+grid[d+v]*wd+grid[e+v]*we
            f[i++]+=amp*(l+(r-l)*mix[h])
          }
        }
      }
    }
    for(let i=0;i<f.length;i++) data[i*4+c]=127.5+f[i]
  }
  const map=new T.Data3DTexture(new Uint8Array(data.buffer),n,n,n)
  map.wrapS=map.wrapT=map.wrapR=T.RepeatWrapping
  map.magFilter=map.minFilter=T.LinearFilter
  map.needsUpdate=true
  return map
}

const gas=`
  uniform highp sampler3D clouds;
  uniform vec3 offset, sourceA, sourceB, sourceC;
  uniform vec3 oxygen, hydrogen, sulfur;
  uniform float shape;
  float sq(vec3 a){return dot(a,a);}
  vec4 cloud(vec3 x){return textureLod(clouds,x,0.)-.5;}

  // Positive front distances are neutral, dusty molecular gas. Negative
  // distances lie in the ionized cavities carved out by the young stars.
  vec4 sampleGas(vec3 p){
    vec3 q=p;
    q.y-=.46*p.x+.10-.36*p.x*p.x;
    q.z+=.13*p.x;
    vec4 a=cloud(q*vec3(.58,.84,.81)+offset);
    vec4 b=cloud(q.yzx*2.13+offset.zyx+.088*a.wxz);
    vec4 c=cloud(p.zxy*7.82+offset+.19*b.zwx);
    vec3 u=q+.32*a.xyz+.09*b.xyz;
    float edge=1.-smoothstep(.34,1.12,sq(u*vec3(.84,1.36,1.40)));
    // Stretch eddies radially out from the main ionizing source. The
    // compressed angular coordinates produce fingers, wakes and dust lanes.
    vec3 radial=p-sourceA;
    vec3 shell=radial*inversesqrt(.021+sq(radial));
    vec4 stream=cloud(shell*1.52+.18*radial+.19*a.xyz+.035*b.yxz+offset);
    float wake=stream.z+.36*b.x+.21*c.x;
    float thread=exp2(-17.*abs(wake-.035));
    float filament=a.x+.37*b.z+.14*c.w+.46*wake;
    float contrast=.85*a.w+.48*b.x+.23*c.y+.43*stream.w+.24*thread-.056;
    float fill=edge*exp2(clamp(5.16*contrast+filament,-4.,2.75));
    float holes=min(length(p-sourceA)-.402,
                    min(length(p-sourceB)-.215,length(p-sourceC)-.184));
    float front=(1.74+shape*.68)*holes+filament+.42*a.z;
    float dust=smoothstep(-.015,.126,front)*fill*(.027+smoothstep(.025,.505,contrast));
    return vec4(front,fill,dust,thread);
  }
`
const cloudVertex=`
  varying vec3 vPoint,vEye;
  void main(){
    vPoint=position;
    vEye=inverse(modelViewMatrix)[3].xyz;
    gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
  }
`
const cloudFragment=gas+`
  varying vec3 vPoint,vEye;
  uniform float quality;
  void main(){
    vec3 dir=normalize(vPoint-vEye);
    float t=-dot(vEye,dir);
    vec3 center=vEye+dir*t;
    float h2=1.69-dot(center,center);
    if(h2<=0.) discard;
    float radius=sqrt(h2);
    float first=max(-radius,-t), span=radius-first;
    if(span<=0.) discard;
    // Keep the samples centered on the cloud as the camera moves. A
    // cubic spacing concentrates the budget near the embedded clusters.
    float count=floor(mix(51.,146.,quality)+.5);
    uint hash=uint(gl_FragCoord.x)*1597334677u ^ uint(gl_FragCoord.y)*3812015801u;
    hash=(hash^(hash>>16u))*2246822519u;
    hash=(hash^(hash>>13u))*3266489917u;
    float jitter=.5+.06*(float(hash)/4294967296.-.5);
    float stepSize=2./count;
    vec3 glow=vec3(0.);
    float transmission=1.;
    for(int i=0;i<146;i++){
      if(float(i)>=count || transmission<.006) break;
      float u=stepSize*(float(i)+jitter)-1.;
      float depth=u*(.75+.55*u*u);
      float ds=stepSize*(.75+1.65*u*u);
      if(depth+ds*.5<first) continue;
      if(depth>=radius) break;
      ds=min(ds,depth+ds*.5-first);
      vec3 p=center+depth*dir;
      float fade=1.-smoothstep(.68,1.69,dot(p,p));
      vec4 gas=sampleGas(p);
      float f=gas.x, density=gas.y*fade, dust=gas.z*fade;
      float a=sq(p-sourceA), b=sq(p-sourceB), c=sq(p-sourceC);
      float light=.106/(.046+a)+.045/(.025+b)+.034/(.019+c)+.101;
      float rim=exp2(-15.*abs(f+.021));
      float wall=exp2(-11.*abs(f-.075));
      float inside=1.-smoothstep(-.34,.016,f);
      vec3 inner=mix(oxygen,vec3(.29,.66,1.),smoothstep(1.55,3.94,light));
      vec3 zone=mix(hydrogen,sulfur,smoothstep(.19,1.,light));
      vec3 emission=inner*(inside*.465+.063)+zone*(wall*.95+rim*(.95+gas.w));
      emission+=hydrogen*(.57*exp2(-2.78*abs(f-.23)));
      // Front-to-back emission and extinction, evaluated at the midpoint.
      float extinction=ds*(3.4*dust+.27*density);
      float halfLight=exp(-.5*extinction);
      glow+=emission*(density*light*ds*transmission*halfLight);
      transmission*=halfLight*halfLight;
    }
    gl_FragColor=vec4(1.-exp(-glow*1.59),1.-transmission);
  }
`
// Each star is a point at a fixed 3D coordinate. Integrate the optical
// depth only up to the star, reddening embedded members of the clusters.
const starsVertex=gas+`
  uniform float height;
  attribute vec3 stellar;
  varying vec3 color;
  varying float flare;
  void main(){
    vec4 view=modelViewMatrix*vec4(position,1.);
    gl_Position=projectionMatrix*view;
    vec3 eye=inverse(modelViewMatrix)[3].xyz;
    vec3 dp=eye-position;
    float distance=length(dp);
    float zoom=height*projectionMatrix[1].y*length(modelViewMatrix[0].xyz)/max(-view.z,.001)/640.;
    float ds=min(distance,2.8)/24.;
    vec3 stepDir=dp*(ds/max(distance,.00001));
    float tau=0.;
    for(int i=0;i<24;i++){
      vec3 p=position+stepDir*(float(i)+.5);
      if(dot(p,p)>1.69) continue;
      vec4 g=sampleGas(p);
      tau+=ds*(3.4*g.z+.27*g.y)*(1.-smoothstep(.68,1.69,dot(p,p)));
    }
    float heat=stellar.x;
    vec3 rgb=mix(vec3(1.,.57,.34),vec3(1.,.95,.86),smoothstep(.03,.48,heat));
    rgb=mix(rgb,vec3(.42,.69,1.),smoothstep(.51,1.,heat));
    float bright=stellar.y;
    // Resolve the diffraction pattern as apparent brightness increases.
    // A soft aureole keeps nearby points from becoming solid discs.
    float resolved=smoothstep(1.1,7.,zoom)*smoothstep(.22,.87,bright);
    flare=max(stellar.z,.32*resolved);
    color=rgb*bright*exp(-tau*vec3(.65,.93,1.21))*smoothstep(.005,.028,distance)*min(2.23,pow(zoom,.53));
    gl_PointSize=clamp((1.95+1.7*bright+58.*flare)*pow(min(7.,zoom),.395),1.,142.);
  }
`
const starsFragment=`
  varying vec3 color;
  varying float flare;
  void main(){
    vec2 p=gl_PointCoord*2.-1.;
    float r=length(p);
    if(r>1.) discard;
    float fl=flare*flare;
    float lum=exp(-r*r*(4.6+580.*fl));
    lum+=flare*(.21*exp(-9.*r)+.041*exp(-4.*r));
    lum+=.18*fl*exp(-53.*min(abs(p.x),abs(p.y))-4.*r);
    gl_FragColor=vec4(color*lum*(1.-smoothstep(.61,1.,r)),1.);
  }
`
export function createNebula(THREE){
  const group=new THREE.Group()
  group.name='Stellar nursery'
  const uniforms={clouds:{value:noiseVolume(THREE)},height:{value:960},shape:{value:1},quality:{value:1}}
  for(const key of ['offset','sourceA','sourceB','sourceC','oxygen','hydrogen','sulfur']){
    uniforms[key]={value:new THREE.Vector3()}
  }
  const settings={uniforms,depthWrite:false,depthTest:false,transparent:true,toneMapped:false}
  const volume=new THREE.Mesh(new THREE.BoxGeometry(2.64,2.64,2.64),new THREE.ShaderMaterial({
    ...settings,vertexShader:cloudVertex,fragmentShader:cloudFragment,
    side:THREE.BackSide,premultipliedAlpha:true
  }))
  const n=3480
  const geometry=new THREE.BufferGeometry()
  const xyz=new THREE.BufferAttribute(new Float32Array(n*3),3)
  const stars=new THREE.BufferAttribute(new Float32Array(n*3),3)
  geometry.setAttribute('position',xyz)
  geometry.setAttribute('stellar',stars)
  geometry.boundingSphere=new THREE.Sphere(new THREE.Vector3(),2.)
  const points=new THREE.Points(geometry,new THREE.ShaderMaterial({
    ...settings,vertexShader:starsVertex,fragmentShader:starsFragment,blending:THREE.AdditiveBlending
  }))
  const size=new THREE.Vector2()
  points.onBeforeRender=renderer=>{
    uniforms.height.value=renderer.getRenderTarget()?.height||renderer.getDrawingBufferSize(size).y
  }
  points.renderOrder=1
  group.add(volume,points)
  let lastSeed
  // Keep the structure fixed on human time scales. The parallax and
  // attenuation are computed from the moving camera on every frame.
  function update(timeSeconds,seed=1,quality=1){
    uniforms.quality.value=Math.min(1,Math.max(0,quality))
    if(lastSeed===seed) return
    lastSeed=seed
    let state=2166136261
    for(const digit of String(seed)) state=Math.imul(16777619,state^digit.charCodeAt(0))
    const random=()=>((state=(Math.imul(1664525,state)+1013904223)>>>0)/4294967296)
    const noise=()=>random()+random()+random()+random()-2
    uniforms.offset.value.set(random(),random(),random())
    const a=uniforms.sourceA.value.set(.11*noise(),.076+.12*noise(),.08+.11*noise())
    const b=uniforms.sourceB.value.set(-.43+.14*noise(),-.17+.13*noise(),-.14+.11*noise())
    const c=uniforms.sourceC.value.set(.51+.14*noise(),.18+.11*noise(),.02+.10*noise())
    const palette=Math.floor(random()*4)
    // Illustrative narrowband palettes for oxygen, hydrogen and sulfur.
    const colors=[
      [[.037,.60,.88],[.87,.096,.16],[1.,.57,.25]],
      [[.062,.55,1.],[.91,.082,.33],[1.,.31,.22]],
      [[.021,.76,.80],[.81,.16,.08],[1.,.62,.24]],
      [[.054,.43,.92],[.54,.13,.44],[.92,.34,.24]]
    ][palette]
    uniforms.oxygen.value.fromArray(colors[0])
    uniforms.hydrogen.value.fromArray(colors[1])
    uniforms.sulfur.value.fromArray(colors[2])
    uniforms.shape.value=random()
    volume.rotation.z=points.rotation.z=(random()-.5)*1.56
    const sources=[a,b,c]
    for(let i=0;i<n;i++){
      const base=sources[i%3]
      const intensity=random()
      let heat=random(), bright=.17+.62*intensity**4, flare=0
      if(i<755){
        const width=i<3 ? 0 : .024+.23*random()**3
        xyz.setXYZ(i,base.x+noise()*width,base.y+noise()*width,base.z+noise()*width)
        heat=.5+.5*random()
        if(i<3){ bright=[2.7,1.98,1.86][i]; flare=[1.7,1.2,1.05][i] }
        else if(intensity>.982){bright=1.3; flare=.36}
      }else{
        const r=.35+1.13*random(), theta=6.283185*random()
        const z=2*random()-1, ring=Math.sqrt(1-z*z)
        xyz.setXYZ(i,r*Math.cos(theta)*ring,r*Math.sin(theta)*ring,r*z)
        if(intensity>.994){bright=1.7; flare=.56}
      }
      stars.setXYZ(i,heat,bright,flare)
    }
    xyz.needsUpdate=stars.needsUpdate=true
  }
  return {group,update}
}
