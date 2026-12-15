// View-dependent emission and extinction in a model-space disk. The aperture
// integrates starlight along the line of sight, including views from inside it.
const apertureVertex = `
  varying vec3 vPoint;
  varying vec3 vEye;
  void main() {
    vPoint=position;
    vEye=inverse(modelViewMatrix)[3].xyz;
    gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
  }
`
const medium = `
  uniform float pitch,phase,arms,bar,oval,irregular;
  uniform vec2 noiseOffset;
  uniform sampler2D turbulence;
  mat2 rotate2(float a){
    float c=cos(a),s=sin(a);
    return mat2(c,s,-s,c);
  }
  vec4 cloud(vec2 p, float r, float lod) {
    float angle=phase+pitch*log(1.+9.*r);
    vec2 q=rotate2(-angle)*p;
    vec2 uv=q*.79+noiseOffset;
    vec3 n=textureLod(turbulence,uv,lod).rgb-.5;
    vec2 warp=textureLod(turbulence,p*.96+noiseOffset.yx,lod).rg-.5;
    vec3 f=textureLod(turbulence,uv*3.7+warp*.029,lod+1.25).bgr-.5;
    float u=arms*atan(q.y,q.x)+n.x*1.3+warp.y*.6+.32*sin(6.*r+phase)
             +.21*sin(13.*r-phase)+irregular*warp.x*6.;
    float a=cos(u);
    float secondary=cos(2.*u+1.7+3.5*warp.x);
    float arm=pow(max(0.,.5+.5*a),3.8);
    float wisps=pow(max(0.,.5+.5*secondary),4.)*.32;
    float fine=1.7*n.x+1.42*n.z+1.53*f.y+.78*f.x;
    float clumps=exp(clamp(fine,-2.,1.9));
    float band=(.125+arm+wisps)*clumps;
    float lane=pow(.5001+.5*cos(u+.72),6.);
    float dust=(.08+lane+.25*arm+.3*wisps)*exp(clamp(2.8*warp.x+1.93*n.y+1.11*f.z,-2.,2.));
    float hydrogen=smoothstep(.37,.84,f.z+n.z*.83+warp.x*.64)*(.13+arm+wisps);
    return vec4(band,dust,hydrogen,warp.x);
  }
`
const apertureFragment=medium+`
  varying vec3 vPoint;
  varying vec3 vEye;
  // Per-ray jitter suppresses banding in optically thick parts of the disk.
  float hash(vec2 p){
    uint h=uint(p.x)*1597334677u ^ uint(p.y)*3812015801u;
    h=(h^(h>>16u))*2246822519u;
    h=(h^(h>>13u))*3266489917u;
    return float(h^(h>>16u))/4294967296.;
  }
  void main(){
    vec3 d=normalize(vPoint-vEye);
    vec3 axis=vec3(1.,1.,oval>0.?oval:1.86);
    vec3 eye=vEye*axis;
    vec3 dir=d*axis;
    float t=max(0.,-dot(eye,dir)/dot(dir,dir));
    vec3 focus=eye+t*dir;
    float h=length(focus);
    if(oval>0.){
      float fall=exp(-5.48*pow(h,.59))*(1.-smoothstep(.68,1.08,h));
      vec3 amber=mix(vec3(.81,.65,.55),vec3(1.,.83,.6),exp(-h*3.));
      vec3 radiance=(fall*5.2+.74*exp(-16.*h)+1.45*exp(-90.*h))*amber;
      gl_FragColor=vec4(1.-exp(-radiance),1.);
      return;
    }
    float rad=max(0.,-dot(vEye.xy,d.xy)/max(.00001,dot(d.xy,d.xy)));
    float impact=length(vEye.xy+rad*d.xy);
    vec3 rays=(step(vec3(0.),d)*2.-1.)/max(abs(d),vec3(.000001));
    vec3 t0=(vec3(-1.05,-1.05,-.119)-vEye)*rays;
    vec3 t1=(vec3( 1.05, 1.05, .119)-vEye)*rays;
    vec3 tmin=min(t0,t1),tmax=max(t0,t1);
    float start=max(max(tmin.x,tmin.y),max(0.,tmin.z));
    float end=min(min(tmax.x,tmax.y),tmax.z);
    vec3 glow=vec3(0.),transmit=vec3(1.);
    vec3 core=vec3(1.,.719,.47)*(1.78*exp(-11.*h)+1.21*exp(-30.*h));
    core+=vec3(1.,.86,.68)*4.1*exp(-h*124.);
    core*=1.-irregular*.96;
    vec3 halo=vec3(.42,.435,.56)*.28*exp(-4.2*h)*(1.-smoothstep(.66,1.04,h));
    if(end>start && impact<1.09){
      float span=end-start;
      float count=clamp(17.+span*56.,28.,98.);
      float stepSize=span/count;
      float flicker=hash(gl_FragCoord.xy);
      float lod=max(-.2,log2(max(.01,.87*start)));
      for(int i=0;i<98;++i) {
        float s=float(i)+.5;
        if(s>count) break;
        float sampleT=start+(s+.096*(flicker-.5))*stepSize;
        vec3 p=vEye+d*sampleT;
        float r=length(p.xy);
        if(r>1.) continue;
        float rim=1.-smoothstep(.62,1.,r);
        float warp=.054*r*r*sin(atan(p.y,p.x)*2.+phase);
        vec4 field=cloud(p.xy,r,lod);
        float z=p.z-warp-.011*field.w;
        vec2 drift=vec2(z*2.8,z*1.42);
        vec3 swirls=textureLod(turbulence,p.xy*2.2+drift+noiseOffset,lod).xyz-.5;
        z+=.013*swirls.y;
        float layer=z*z;
        float mid=exp(-layer*1200.);
        float thin=exp(-layer*4200.);
        float thick=exp(-layer*258.);
        float onset=smoothstep(.03+.092*bar,.2+.052*bar,r);
        float stars=field.x*onset*mid*exp(.94*swirls.x);
        float warm=exp(-5.45*r)*(1.-.77*irregular);
        float young=exp(-1.58*r);
        vec3 diffuse=vec3(.78,.622,.50)*warm*thick*4.6;
        diffuse+=mix(vec3(1.,.80,.64),vec3(.45,.69,1.),smoothstep(.1,.52,r))*young*stars*16.7;
        diffuse+=vec3(1.,.136,.27)*field.z*onset*thin*young*62.;
        diffuse+=vec3(.30,.41,.64)*young*thick*.44;
        if(bar>.0){
          vec2 b=rotate2(-phase-pitch*1.1)*p.xy;
          diffuse+=vec3(1.,.76,.57)*mid*23.*exp(-dot(b*b,vec2(18.,610.)));
        }
        float obscuration=(field.y+.06)*exp(2.74*swirls.y+1.65*swirls.z-2.4*r)*rim*thin*82.*smoothstep(.01,.15,r);
        vec3 absorption=exp(-obscuration*vec3(.68,1.,1.27)*stepSize);
        glow+=transmit*diffuse*rim*stepSize*sqrt(absorption);
        transmit*=absorption;
        if(sampleT<t) core*=absorption;
      }
      // Thin filamentary dust at the disk crossing. Fade at grazing angles
      // where finite thickness is much more important than surface detail.
      if(abs(d.z)>.105){
        float tplane=-vEye.z/d.z;
        vec2 q=vEye.xy+d.xy*tplane;
        tplane+=.054*dot(q,q)*sin(2.*atan(q.y,q.x)+phase)/d.z;
        q=vEye.xy+d.xy*tplane;
        float r=length(q);
        if(tplane>0. && r<1.) {
          float weight=smoothstep(.105,.46,abs(d.z))*smoothstep(.04,.16,r)*(1.-smoothstep(.72,1.,r));
          vec2 uv=rotate2(-phase-pitch*log(1.+9.*r))*q;
          vec3 threads=textureLod(turbulence,uv*2.16+noiseOffset,lod+.57).rgb-.5;
          vec3 soot=textureLod(turbulence,q*6.82+threads.rg*.026,lod+1.41).rgb-.5;
          float contrast=clamp(.74*threads.x+.83*soot.z+.59*threads.y,-.6,.57);
          glow*=exp(contrast*weight);
          float peel=smoothstep(.11,.49,threads.x+soot.x*.63-threads.z*.45);
          glow*=1.-peel*weight*vec3(.39,.56,.72);
        }
      }
    }
    vec3 luminance=glow+core+halo;
    gl_FragColor=vec4(1.-exp(-max(vec3(0.),luminance)),1.);
  }
`
// A tileable, mipmapped turbulence field keeps the ray integrator independent
// of the number of octaves used for gas and dust structure.
function turbulenceMap(T) {
  const n=512, pixels=new Uint8Array(n*n*4)
  let x=31635
  const rand=()=>((x=(Math.imul(1664525,x)+1013904223)>>>0)/4294967296)
  for(let c=0;c<3;c++) {
    const values=new Float32Array(n*n)
    const weights=c===2?[0,0,0,.20,.26,.29,.25]:[.36,.244,.19,.14,.095,.074,.046]
    for(let l=0;l<weights.length;l++) {
      const cells=8<<l
      const a=Float32Array.from({length:cells*cells},()=>rand()-.5)
      const scale=cells/n
      for(let j=0;j<n;j++){
        let v=j*scale
        const y0=Math.floor(v)*cells,y1=(y0+cells)%a.length
        v%=1; v*=v*(3-2*v)
        for(let i=0;i<n;i++){
          let u=i*scale
          const x0=Math.floor(u),x1=(x0+1)%cells
          u%=1; u*=u*(3-2*u)
          values[j*n+i]+=weights[l]*((1-v)*(a[x0+y0]*(1-u)+a[x1+y0]*u)+v*(a[x0+y1]*(1-u)+a[x1+y1]*u))
        }
      }
    }
    for(let i=0;i<n*n;i++) pixels[4*i+c]=Math.max(0,Math.min(255,127.5+values[i]*350))
  }
  const map=new T.DataTexture(pixels,n,n)
  map.wrapS=map.wrapT=T.RepeatWrapping
  map.magFilter=T.LinearFilter
  map.minFilter=T.LinearMipmapLinearFilter
  map.generateMipmaps=map.needsUpdate=true
  return map
}

// The light from individual stars adds in any order. Attenuation depends on
// the amount of dust between each star and the camera, rather than draw order.
const stellarVertex=medium+`
  uniform float imageHeight;
  attribute vec3 stellar;
  varying vec3 intensity;
  varying float giant;
  void main() {
    vec3 eye=inverse(modelViewMatrix)[3].xyz;
    vec3 dp=eye-position;
    float dist=length(dp);
    vec3 dir=dp/max(dist,.0001);
    vec4 view=modelViewMatrix*vec4(position,1.);
    gl_Position=projectionMatrix*view;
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
    intensity=rgb*l*smoothstep(.002,.023,dist);
  }
`
const stellarFragment=`
  varying vec3 intensity;
  varying float giant;
  void main(){
    vec2 p=gl_PointCoord*2.-1.;
    float r=dot(p,p);
    if(r>=1.) discard;
    float profile=exp(-r*(3.24+32.*giant))+.115*giant*exp(-3.*r);
    profile+=giant*.088*exp(-32.*min(abs(p.x),abs(p.y))-3.*r);
    gl_FragColor=vec4(intensity*profile,1.);
  }
`
function stellarField(T,uniforms) {
  const n=186000
  const geometry=new T.BufferGeometry()
  const positions=new Float32Array(3*n), properties=new Float32Array(3*n)
  geometry.setAttribute('position',new T.BufferAttribute(positions,3))
  geometry.setAttribute('stellar',new T.BufferAttribute(properties,3))
  geometry.boundingSphere=new T.Sphere(new T.Vector3(),1.24)
  const starMaterial=new T.ShaderMaterial({
    uniforms,vertexShader:stellarVertex,fragmentShader:stellarFragment,depthWrite:false,
    transparent:true,toneMapped:false,blending:T.AdditiveBlending
  })
  const stars=new T.Points(geometry,starMaterial)
  const size=new T.Vector2()
  stars.onBeforeRender=renderer=>{
    uniforms.imageHeight.value=renderer.getRenderTarget()?.height||renderer.getDrawingBufferSize(size).y
  }
  function distribute(rand){
    const {pitch,phase,arms,bar,oval,irregular}=uniforms
    const tau=Math.PI*2
    const noise=()=>rand()+rand()+rand()+rand()-2
    const arm=(r,a)=>phase.value+pitch.value*Math.log(1+r*9)+
      (a*tau-.32*Math.sin(6*r+phase.value)-.21*Math.sin(13*r-phase.value))/arms.value
    let x=0,y=0,z=0,w=0,thermal=0,strength=0
    for(let i=0;i<n;i++) {
      let px,py,pz,heat,flux,glow
      const a=tau*rand()
      const b=rand()
      const q=rand()
      const rare=q>.997
      flux=.042+.14*q**4+.37*q**30
      glow=rare ? .85 : .024
      if(oval.value||i<22300){
        const r=.012+Math.pow((rand()+rand())*.5,2.2)*(oval.value ? 1.03 : .533)
        const ct=2*b-1
        const st=Math.sqrt(1-ct*ct)
        px=r*Math.cos(a)*st
        py=r*Math.sin(a)*st
        pz=r*ct*(oval.value ? 1/oval.value : .53)
        heat=.15+rand()*.58
        flux*=.57*(1-.9*irregular.value)
      }else if(bar.value && i<34600){
        const angle=phase.value+pitch.value*1.1
        const along=(b-.5)*.43
        const side=.042*noise()
        px=along*Math.cos(angle)-side*Math.sin(angle)
        py=along*Math.sin(angle)+side*Math.cos(angle)
        pz=.017*noise()
        heat=.18+.56*rand()
        flux*=.62
      }else if(i<143000){
        const diffuse=i<56600
        const r=.046+.871*(rand()+rand()+b)/3+.039*noise()
        const branch=Math.floor(rand()*arms.value)
        const alternate=i%6===0 ? .71*Math.sin(3*r+branch*2) : 0
        const theta=diffuse ? a : arm(r,branch)+alternate+noise()*(.30+.21*rand()+irregular.value)
        px=r*Math.cos(theta)
        py=r*Math.sin(theta)
        pz=noise()*(diffuse ? .064 : .021)+.054*r*r*Math.sin(2*theta+phase.value)
        heat=diffuse ? .07+.83*rand() : .39+.6*rand()
        flux*=(diffuse ? .93 : 1.04)*(1.13-.66*r)
        if(bar.value>0 && !diffuse && r<.20) flux*=.38
      }else{
        if((i-143000)%61===0){
          const r=.114+.787*rand()
          const theta=arm(r,Math.floor(rand()*arms.value))+noise()*(.165+rand()**2*.56+irregular.value*.77)
          x=Math.cos(theta)*r
          y=Math.sin(theta)*r
          z=.054*r*r*Math.sin(2*theta+phase.value)+.008*noise()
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
        if((i-143000)%61===0){ glow=.88; flux=thermal>1 ? .76 : .57 }
        flux*=strength
      }
      positions[i*3]=px; positions[i*3+1]=py; positions[i*3+2]=pz
      properties[i*3]=heat; properties[i*3+1]=flux; properties[i*3+2]=glow
    }
    geometry.attributes.position.needsUpdate=geometry.attributes.stellar.needsUpdate=true
  }
  return {stars,distribute}
}

export function createGalaxy(THREE) {
  const group=new THREE.Group()
  group.name='Resolved galaxy'
  const uniforms={pitch:{value:2.45},phase:{value:0},arms:{value:2},bar:{value:0},oval:{value:0},irregular:{value:0},
    noiseOffset:{value:new THREE.Vector2()},turbulence:{value:turbulenceMap(THREE)}}
  const volume=new THREE.Mesh(new THREE.BoxGeometry(2.24,2.24,2.24),new THREE.ShaderMaterial({
    side:THREE.BackSide,uniforms,vertexShader:apertureVertex,fragmentShader:apertureFragment,
    depthWrite:false,toneMapped:false,transparent:true,blending:THREE.AdditiveBlending
  }))
  uniforms.imageHeight={value:960}
  const {stars,distribute}=stellarField(THREE,uniforms)
  group.add(volume,stars)
  let cache=''
  function update(time,seed=0,aspectRatio=1,type='Sbc') {
    const key=String(seed)+'/'+String(type)
    if(cache===key) return
    cache=key
    let state=2166136261
    for(const c of key) state=Math.imul(16777619,state^c.charCodeAt(0))
    const rand=()=>((state=(Math.imul(1664525,state)+1013904223)>>>0)/4294967296)
    uniforms.noiseOffset.value.set(rand(),rand())
    uniforms.phase.value=rand()*Math.PI*2
    // Preserve case. Sb is a spiral stage, SB is a barred spiral family.
    const morphology=String(type).trim().replace(/^\([^(]+?\)/,'').replace(/\([^)]*\)/g,'')
    const elliptical=/^E|ellipt/i.test(morphology)
    const lenticular=/^S[AB]*0|lenticular/i.test(morphology)
    const barred=/^SA?B/.test(morphology)||/barred/i.test(morphology)
    const irregular=/^I|^Sm|^SBm|irr/i.test(morphology)
    const e=Number(morphology.match(/^E([0-7])/i)?.[1]||2)
    const tight=/^S[AB]*a/.test(morphology)
    const loose=/^S[AB]*[cd]/.test(morphology)
    uniforms.bar.value=barred ? 1 : 0
    uniforms.oval.value=elliptical ? 1/(1-e*.1) : lenticular ? 3.9 : 0
    uniforms.irregular.value=irregular ? 1 : 0
    uniforms.pitch.value=((tight ? 2.84 : loose ? 1.7 : irregular ? .42 : 2.07)+.73*rand())*(rand()>.5 ? 1 : -1)
    uniforms.arms.value=rand()>.77&&!barred ? 3 : 2
    distribute(rand)
  }
  return {group,update}
}
