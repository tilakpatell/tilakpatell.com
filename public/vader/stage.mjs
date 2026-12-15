import * as T from './runtime.mjs'
const {min,max,abs,sin,cos,PI,exp} = Math
export function studio(id){
 const w=1024,h=w/2,buffer=new Uint16Array(w*h*4)
 // Angular position, size, soft edge, and incident linear RGB of each light bank.
 const banks=[
  [-.96,.58,.62,.79,.05,[9.2,11.4,14.2]],[-1.34,.56,.08,.98,.018,[4,5.9,7.7]],
  [.92,.34,.35,.93,.018,[12.5,12.4,12.3]],[1.15,.36,.049,.88,.007,[5.6,5.8,6.2]],
  [.23,.09,.19,.94,.028,[1.82,1.9,2]],[-.14,.87,.77,.105,.013,[3,3.4,4]],
  [2.38,.22,.45,1.65,.045,[8.1,12.6,18.9]],[2.88,.91,2.02,.34,.05,[11.8,14.1,17.2]],
  [-2.24,.04,.57,1.85,.045,[13,.26,.21]],[-1.7,.28,.11,1.7,.03,[3.6,.18,.14]],
  [1.75,-.56,.41,.13,.02,[1.2,1.5,1.8]],[-.34,-.54,1.8,.3,.10,[.39,.43,.56]],
  [-2.62,-.14,.26,2,.14,[1.5,1.3,1.2]]
 ]
 const sat=t=>min(1,max(0,t))
 for(let j=0;j<h;j++){
  let y=(j/h-.5)*PI,top=sat(y+.24)
  for(let i=0;i<w;i++){
   let x=(.75-i/w)*2*PI,off=(j*w+i)*4
   if(x>PI)x-=2*PI
   let r=.021+.092*top,g=.027+.129*top,b=.04+.169*top
   for(let k=0;k<banks.length;k++){
     let [a,e,s,t,d,rgb]=banks[k],diff=abs(x-a),u=min(diff,2*PI-diff)/s,v=abs(y-e)/t
     if(u>.5+d||v>.5+d)continue
     let f=sat((.5-u)/d+.5)*sat((.5-v)/d+.5)*(.86+.14*cos(v*PI))
     if(id===1){let factor=k===8||k===9?.39:.85; r+=rgb[0]*f*factor;g+=rgb[0]*f*factor;b+=rgb[0]*f*factor}
     else if(id===2){let factor=k<6?.36:1;r+=rgb[0]*f*factor;g+=rgb[1]*f*factor*(k>=6?.017:.67);b+=rgb[2]*f*factor*(k>=6?.016:.68)}
     else{r+=rgb[0]*f;g+=rgb[1]*f;b+=rgb[2]*f}
   }
   buffer[off]=T.DataUtils.toHalfFloat(r);buffer[off+1]=T.DataUtils.toHalfFloat(g);buffer[off+2]=T.DataUtils.toHalfFloat(b);buffer[off+3]=15360
  }
 }
 let tx=new T.DataTexture(buffer,w,h,T.RGBAFormat,T.HalfFloatType)
 tx.mapping=T.EquirectangularReflectionMapping;tx.minFilter=tx.magFilter=T.LinearFilter;tx.needsUpdate=true
 return tx
}
export function surround(scene){
 let uniforms={aspect:{value:1},a:{value:0},mode:{value:0},saber:{value:1}}
 const backing=new T.ShaderMaterial({
   uniforms,depthTest:false,depthWrite:false,
   vertexShader:`varying vec2 pos;void main(){pos=uv;gl_Position=vec4(position.xy,0.9999,1.);}`,
   fragmentShader:`varying vec2 pos;uniform float aspect,a,mode;
   float rnd(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
   float noise(vec2 p){
     vec2 b=floor(p),f=fract(p);f=f*f*(3.-2.*f);
     return mix(mix(rnd(b),rnd(b+vec2(1,0)),f.x),mix(rnd(b+vec2(0,1)),rnd(b+vec2(1,1)),f.x),f.y);
   }
   void main(){
    vec2 p=pos-vec2(.5,.53);p.x*=aspect;
    float g=rnd(gl_FragCoord.xy)-.5;
    vec2 q=mat2(.93,-.36,.36,.93)*p*vec2(2.1,3.9)+vec2(.06*sin(a),8.);
    float n=.53*noise(q)+.27*noise(q*2.1)+.12*noise(q*4.22)+.06*noise(q*9.)+.02*noise(q*19.);
    float glow=exp(-dot(p*vec2(1.55,1.36),p*vec2(1.55,1.36))*1.76);
    float light=exp(-4.*length((p-vec2(.22,.22))*vec2(1.,.74)));
    float beam=exp(-7.*abs(p.x-.47*p.y-.17))*(p.y+.55);
    float fill=(.24+.63*n)*glow+.38*light+.22*beam;
    vec3 c=vec3(.021,.03,.043)+vec3(.32,.413,.506)*fill;
    c+=vec3(.146,.014,.01)*exp(-5.*length(p+vec2(.33,.21)))*(.52+n);
    if(mode==1.)c=vec3(.095,.10,.11)+vec3(.376,.391,.412)*(.69*glow+.5*light);
    if(mode==2.)c=vec3(.042,.014,.018)+vec3(.72,.11,.085)*(fill*.81+.155*beam);
    vec2 square=pos*2.-1.;
    c*=1.-.28*dot(square,square);
    if(mode!=1.){
      vec2 z=(p+vec2(.025*sin(a),.13))*57.,i=floor(z),f=fract(z);
      float seed=rnd(i),faint=step(.958,seed)*rnd(i-12.);
      float dist=length(f-vec2(rnd(i+3.),rnd(i+8.)));
      c+=vec3(.66,.76,.95)*faint*.42*exp(-dist*dist*(280.+1900.*rnd(i-5.)))*glow;
    }
    gl_FragColor=vec4(c+g*.018,1.);
   }`
 })
 let bg=new T.Mesh(new T.PlaneGeometry(2,2),backing);bg.frustumCulled=false;bg.renderOrder=-100;scene.add(bg)
 const mat=new T.ShaderMaterial({transparent:true,depthWrite:false,uniforms,
 vertexShader:`varying vec3 world;void main(){vec4 w=modelMatrix*vec4(position,1.);world=w.xyz;gl_Position=projectionMatrix*viewMatrix*w;}`,
 fragmentShader:`uniform float mode,saber;varying vec3 world;
 float shadow(vec2 x,float r){return exp(-dot(x,x)/r);}
 void main(){
   vec2 p=world.xz;float radius=length(p);
   float angle=atan(p.x,p.y);
   float lum=exp(-abs(radius-.87)*720.)+.48*exp(-abs(radius-.898)*850.);
   float r=.096+.065*exp(-4.*abs(radius-.8))+.12*lum;
   float noise=fract(dot(fract(vec2(.08517,.0134)*floor(gl_FragCoord.xy)),vec2(46.7,182.3)));
   vec3 col=vec3(.74,.85,1.)*r;
   if(mode==1.)col=vec3(r*1.17);if(mode==2.)col=vec3(1.,.38,.36)*r;
   float leftSide=length((p-vec2(-.366,.543))*vec2(1.,.56));
   col+=vec3(1.,.06,.04)*saber*(.32*exp(-5.*leftSide)+.63*exp(-23.*leftSide));
   float dark=shadow((p+vec2(0,.12))*vec2(.83,1.),.314);
   vec2 f=vec2(abs(p.x)-.25,p.y-.082);
   dark+=.66*shadow(f*vec2(1.28,.59),.028);
   col*=max(.08,1.-dark);
   gl_FragColor=vec4(col+.019*(noise-.5),1.-smoothstep(1.,2.8,radius));
 }`})
 let floor=new T.Mesh(new T.PlaneGeometry(7,7),mat);floor.rotation.x=-PI/2;floor.position.y=-.001;floor.renderOrder=-2;scene.add(floor)
 return uniforms
}
export function addGlow(scene,lamps){
 function tex(){
  let c=document.createElement('canvas');c.width=c.height=160
  let ctx=c.getContext('2d'),g=ctx.createRadialGradient(80,80,0,80,80,80)
  for(let [u,v] of [[0,1],[.14,.76],[.27,.33],[.56,.073],[1,0]])g.addColorStop(u,'rgba(255,255,255,'+v+')')
  ctx.fillStyle=g;ctx.fillRect(0,0,160,160)
  return new T.CanvasTexture(c)
 }
 let map=tex()
 for(let [name,x,y,z,col] of lamps){
  let a=new T.Sprite(new T.SpriteMaterial({map,color:col,blending:T.AdditiveBlending,opacity:name.includes('Coin')?.38:.76,depthWrite:false,toneMapped:false}));a.position.set(x*.01,y*.01,z*.01+.008);a.scale.setScalar(name.includes('pilot')?.023:name.includes('Coin')?.042:.088);a.renderOrder=3;scene.add(a)
 }
 const from=new T.Vector3(-.31465,.83514,.18613),to=new T.Vector3(-.366,.0538,.543)
 let g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute([0,0,0,0,0,0,0,0,0,0,0,0],3));g.setIndex([0,1,2,0,2,3]);g.setAttribute('uv',new T.Float32BufferAttribute([0,0,1,0,1,1,0,1],2))
 let mat=new T.ShaderMaterial({transparent:true,depthWrite:false,blending:T.AdditiveBlending,side:T.DoubleSide,
  uniforms:{start:{value:from},end:{value:to}},
  vertexShader:`uniform vec3 start,end;varying vec2 coord;varying float len;
  void main(){
   vec3 axis=normalize(end-start);len=distance(start,end);
   vec3 side=normalize(cross(cameraPosition-(start+end)*.5,axis));
   coord=vec2((uv.x-.5)*.34,uv.y*(len+.34)-.17);
   vec3 p=start+axis*coord.y+side*coord.x+normalize(cameraPosition-start)*.014;
   gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
  }`,
  fragmentShader:`varying vec2 coord;varying float len;
  void main(){
    float d=length(vec2(coord.x,max(0.,max(-coord.y,coord.y-len))));
    float bloom=.85*exp(-d*24.)+1.75*exp(-d*71.);
    gl_FragColor=vec4(vec3(bloom,bloom*.009,bloom*.006),1.-smoothstep(.06,.17,d));
  }`})
 let band=new T.Mesh(g,mat);band.frustumCulled=false;band.renderOrder=3;scene.add(band)
 return band
}
