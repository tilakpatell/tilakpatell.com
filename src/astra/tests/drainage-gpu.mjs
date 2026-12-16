// Manual check, not in npm test (needs Chromium): node src/astra/tests/drainage-gpu.mjs
// The shader's trDrainage against the CPU's drainageCut at points along rivers
// (depth, bank, and the nearest reach's distance and width), and its
// trChannelCover against channelCover over 128 streams and pixels. It fails
// (exit 1) over 8 cm of depth or 1e-3 of cover (a quarter of a display step:
// a float holds a 5 cm pixel beside a kilometre of river no closer).
globalThis.__ASTRA_ELEVATE__='drainage'
const S=new URL('../',import.meta.url).href
const {drainageSampler}=await import(S+'terrain.js')
const D=await import(S+'drainage.js')
const {lookup}=await import(S+'expedition.js')
const {chromium}=await import('playwright-core')
const o=lookup('u1:mw:0:2'),R=o.r*1000
const fake={DataTexture:function(d,w,h){this.image={data:d}},RGBAFormat:0,FloatType:0,NearestFilter:0}
const data=drainageSampler(fake,o).image.data
let s=99;const rnd=()=>((s=Math.imul(s^(s>>>15),0x2c1b3c6d)+0x9e3779b9>>>0)/4294967296)
const cases=[],P=[0,0,0]
for(let k=0;cases.length<64;k+=131){
 if(!D.receiverOf(data[k*4+1]))continue
 D.nodeDirection(k,data,P)
 const n=[P[0]+(rnd()-.5)*8000/R,P[1]+(rnd()-.5)*8000/R,P[2]+(rnd()-.5)*8000/R],l=Math.hypot(...n)
 const u=n.map(v=>v/l),groundM=200+1500*rnd(),rise=rnd()
 const c=D.drainageCut(data,...u,groundM,R,0,rise)
 cases.push({u,groundM,rise,depth:c.depth,bank:c.bank,distance:c.distance,width:c.width})
}
// Streams of 1 m to 3 km in pixels of 5 cm to 4 km, centred, astride a bank and clear of it.
const covers=[]
for(let i=0;i<128;i++){
 const width=10**(3.5*rnd()),footprint=10**(-1.3+4.9*rnd()),distance=i%4===0?0:(rnd()*1.2)*(.5*width+.5*footprint)
 covers.push({distance,width,footprint,cover:D.channelCover(distance,width,footprint)})
}
covers[0]={distance:0,width:10,footprint:40,cover:D.channelCover(0,10,40)}
const frag=`#version 300 es
precision highp float;precision highp int;
uniform highp sampler2D uDEM;
${D.drainageGLSL}
uniform vec3 U0;uniform vec2 G0;uniform float RAD;uniform vec4 C0;
out vec4 o;
void main(){o=C0.w>0.?vec4(trChannelCover(C0.x,C0.y,C0.z),0.,0.,1.):trDrainage(U0,G0.x,RAD,0.,G0.y);}`
const b=await chromium.launch({executablePath:process.env.CHROME??'/opt/pw-browsers/chromium',args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']})
const page=await b.newPage()
const {res:out,cov}=await page.evaluate(({frag,data,W,H,cases,covers,R})=>{
 const c=document.createElement('canvas');c.width=c.height=1
 const gl=c.getContext('webgl2');gl.getExtension('EXT_color_buffer_float')
 const sh=(t,src)=>{const s=gl.createShader(t);gl.shaderSource(s,src);gl.compileShader(s);if(!gl.getShaderParameter(s,gl.COMPILE_STATUS))throw new Error(gl.getShaderInfoLog(s));return s}
 const pr=gl.createProgram();gl.attachShader(pr,sh(gl.VERTEX_SHADER,`#version 300 es
 void main(){gl_Position=vec4(0.,0.,0.,1.);gl_PointSize=1.;}`));gl.attachShader(pr,sh(gl.FRAGMENT_SHADER,frag));gl.linkProgram(pr)
 if(!gl.getProgramParameter(pr,gl.LINK_STATUS))throw new Error(gl.getProgramInfoLog(pr))
 gl.useProgram(pr)
 const t=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,t);gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA32F,W,H,0,gl.RGBA,gl.FLOAT,new Float32Array(data))
 gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.NEAREST);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.NEAREST)
 const fb=gl.createFramebuffer(),rt=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,rt);gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA32F,1,1,0,gl.RGBA,gl.FLOAT,null)
 gl.bindFramebuffer(gl.FRAMEBUFFER,fb);gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,rt,0)
 gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D,t);gl.uniform1i(gl.getUniformLocation(pr,'uDEM'),0)
 gl.uniform1f(gl.getUniformLocation(pr,'RAD'),R);gl.viewport(0,0,1,1)
 const res=[],buf=new Float32Array(4)
 for(const k of cases){
  gl.uniform3fv(gl.getUniformLocation(pr,'U0'),k.u);gl.uniform2f(gl.getUniformLocation(pr,'G0'),k.groundM,k.rise)
  gl.drawArrays(gl.POINTS,0,1);gl.readPixels(0,0,1,1,gl.RGBA,gl.FLOAT,buf);res.push([buf[0],buf[1],buf[2],buf[3]])
 }
 const cov=[]
 for(const k of covers){
  gl.uniform4f(gl.getUniformLocation(pr,'C0'),k.distance,k.width,k.footprint,1)
  gl.drawArrays(gl.POINTS,0,1);gl.readPixels(0,0,1,1,gl.RGBA,gl.FLOAT,buf);cov.push(buf[0])
 }
 return {res,cov}
},{frag,data:Array.from(data),W:D.DRAIN_W,H:D.DRAIN_H,cases,covers,R})
await b.close()
let worst=0,cut=0
out.forEach(([g,bank],i)=>{const c=cases[i];if(c.depth>0)cut++;worst=Math.max(worst,Math.abs(g-c.depth));if(i<5)console.log(c.depth.toFixed(2),g.toFixed(2),c.bank.toFixed(3),bank.toFixed(3))})
const w=out.map(([g],i)=>[Math.abs(g-cases[i].depth),i]).sort((a,b)=>b[0]-a[0]).slice(0,4);for(const [e,i] of w)console.log('diff',e.toFixed(2),'cpu',cases[i].depth.toFixed(2),'gpu',out[i][0].toFixed(2),'bank',cases[i].bank.toFixed(3),out[i][1].toFixed(3),'ground',cases[i].groundM.toFixed(0),'rise',cases[i].rise.toFixed(2))
console.log(cut,'of',cases.length,'points cut; worst |gpu-cpu| depth (m):',worst.toFixed(3))
// The nearest reach as the shading reads it: metres to its centre line and its width.
let reach=0,wide=0
out.forEach(([, ,distance,width],i)=>{reach=Math.max(reach,Math.abs(distance-cases[i].distance));wide=Math.max(wide,Math.abs(width-cases[i].width)/Math.max(1,cases[i].width))})
console.log('worst |gpu-cpu| distance to the centre line (m):',reach.toFixed(3),'; width (relative):',wide.toExponential(2))
let cover=0
cov.forEach((g,i)=>{cover=Math.max(cover,Math.abs(g-covers[i].cover))})
console.log('a 10 m stream down the middle of a 40 m pixel covers',cov[0],'of it (CPU',covers[0].cover+')')
console.log('worst |gpu-cpu| cover over',covers.length,'streams and pixels:',cover.toExponential(2))
const fail=[]
if(!(worst<=.08))fail.push('depth '+worst.toFixed(3)+' m over 0.08 m')
if(!(cover<=1e-3))fail.push('cover '+cover.toExponential(2)+' over 1e-3')
if(!(reach<=1))fail.push('distance '+reach.toFixed(3)+' m over 1 m')
if(!(wide<=1e-4))fail.push('width '+wide.toExponential(2)+' over 1e-4')
if(cut<8)fail.push('only '+cut+' points were cut: the check reads too little')
if(fail.length){console.error('FAIL: '+fail.join('; '));process.exit(1)}
console.log('ok')
