// Manual check, not in npm test (needs Chromium): node src/astra/tests/streams-gpu.mjs
// The shader's trStreams against the CPU's cut at points round two land
// sites of Pelara, from the windows the shader reads (streams.js's window()).
// Both are asked at the same float directions. The shader places a point on
// its window's tangent plane in floats, a few decimetres on a world of
// Earth's size, so it fails (exit 1) over 0.5 m of depth or of the nearest
// channel's distance, and reports the 95th percentile beside the worst.
const S=new URL('../',import.meta.url).href
const {terrainHeight}=await import(S+'terrain.js')
const {createStreams,streamsGLSL,LEVELS}=await import(S+'streams.js')
const {lookup}=await import(S+'expedition.js')
const {chromium}=await import('playwright-core')
const o=lookup('u1:mw:0:2'),R=o.r*1000
const raw=(x,y,z)=>terrainHeight({x,y,z},1,o.seed,o.r,false,o.eq,0,true)*R
const st=createStreams(raw,o.seed,R)
const norm=v=>{const l=Math.hypot(...v);return v.map(c=>c/l)}
let s=21;const rnd=()=>((s=Math.imul(s^(s>>>15),0x2c1b3c6d)+0x9e3779b9>>>0)/4294967296)
const W=64,runs=[]
// Whether a direction is where every level's window cuts in full: its cell
// at least 3 + W/8 cells from the window's edges, on the window's face.
const FACES=[[[1,0,0],[0,0,-1],[0,1,0]],[[-1,0,0],[0,0,1],[0,1,0]],[[0,1,0],[1,0,0],[0,0,-1]],[[0,-1,0],[1,0,0],[0,0,1]],[[0,0,1],[1,0,0],[0,1,0]],[[0,0,-1],[-1,0,0],[0,1,0]]]
function inside(win,u){
 const m=u.map(Math.abs),f=m[0]>=m[1]&&m[0]>=m[2]?(u[0]>0?0:1):m[1]>=m[2]?(u[1]>0?2:3):(u[2]>0?4:5),[n,a,b]=FACES[f]
 const d=u[0]*n[0]+u[1]*n[1]+u[2]*n[2],x=Math.atan((u[0]*a[0]+u[1]*a[1]+u[2]*a[2])/d)/(Math.PI/4),y=Math.atan((u[0]*b[0]+u[1]*b[1]+u[2]*b[2])/d)/(Math.PI/4)
 return win.frames.every(fr=>{if(fr.f!==f)return false;const i=Math.floor((x+1)*.5*fr.F)-fr.i,j=Math.floor((y+1)*.5*fr.F)-fr.j;return Math.min(i,j,W-1-i,W-1-j)>=3+W/8+1})
}
for(let site=0;runs.length<2;site++){
 const c=norm([rnd()*2-1,rnd()*2-1,rnd()*2-1])
 if(raw(...c)<300)continue
 const win=st.window(c,W)
 // Points within 27 cells of level 3 round the site: inside every window.
 const span=27*st.spacing[LEVELS.length-1]/R,cases=[]
 const e=norm([c[1],-c[0],0]),f=[c[1]*e[2]-c[2]*e[1],c[2]*e[0]-c[0]*e[2],c[0]*e[1]-c[1]*e[0]]
 while(cases.length<160){
  const a=(rnd()*2-1)*span,b=(rnd()*2-1)*span
  const u=norm([c[0]+e[0]*a+f[0]*b,c[1]+e[1]*a+f[1]*b,c[2]+e[2]*a+f[2]*b]).map(Math.fround)
  const g=raw(...u)
  if(g<=0||!inside(win,u))continue
  const r=st.cut(...u,g)
  cases.push({u,g,depth:r.depth,bank:r.bank,distance:r.distance,width:r.width})
 }
 runs.push({win,cases})
}
const frag=`#version 300 es
precision highp float;precision highp int;
${streamsGLSL}
uniform vec3 U0;uniform float G0,RAD;
out vec4 o;
void main(){o=trStreams(U0,G0,RAD,0.);}`
const b=await chromium.launch({executablePath:process.env.CHROME??'/opt/pw-browsers/chromium',args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']})
const page=await b.newPage()
const results=await page.evaluate(({frag,runs,R,levels})=>{
 const c=document.createElement('canvas');c.width=c.height=1
 const gl=c.getContext('webgl2');gl.getExtension('EXT_color_buffer_float')
 const sh=(t,src)=>{const s=gl.createShader(t);gl.shaderSource(s,src);gl.compileShader(s);if(!gl.getShaderParameter(s,gl.COMPILE_STATUS))throw new Error(gl.getShaderInfoLog(s));return s}
 const pr=gl.createProgram();gl.attachShader(pr,sh(gl.VERTEX_SHADER,`#version 300 es
 void main(){gl_Position=vec4(0.,0.,0.,1.);gl_PointSize=1.;}`));gl.attachShader(pr,sh(gl.FRAGMENT_SHADER,frag));gl.linkProgram(pr)
 if(!gl.getProgramParameter(pr,gl.LINK_STATUS))throw new Error(gl.getProgramInfoLog(pr))
 gl.useProgram(pr)
 const fb=gl.createFramebuffer(),rt=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,rt);gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA32F,1,1,0,gl.RGBA,gl.FLOAT,null)
 gl.bindFramebuffer(gl.FRAMEBUFFER,fb);gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,rt,0)
 const t=gl.createTexture()
 gl.viewport(0,0,1,1);gl.uniform1f(gl.getUniformLocation(pr,'RAD'),R)
 const at=n=>gl.getUniformLocation(pr,n),out=[],buf=new Float32Array(4)
 for(const run of runs){
  const {W,frames,data}=run.win
  gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D,t)
  gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA32F,W,2*W*levels,0,gl.RGBA,gl.FLOAT,new Float32Array(data))
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.NEAREST);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.NEAREST)
  gl.uniform1i(at('uStreams'),0)
  gl.uniform4fv(at('uStreamCell'),frames.flatMap(f=>[f.f,f.i,f.j,W]))
  gl.uniform3fv(at('uStreamC'),frames.flatMap(f=>f.centre))
  gl.uniform3fv(at('uStreamE1'),frames.flatMap(f=>f.e1))
  gl.uniform3fv(at('uStreamE2'),frames.flatMap(f=>f.e2))
  const res=[]
  for(const k of run.cases){
   gl.uniform3fv(at('U0'),k.u);gl.uniform1f(at('G0'),k.g)
   gl.drawArrays(gl.POINTS,0,1);gl.readPixels(0,0,1,1,gl.RGBA,gl.FLOAT,buf);res.push([...buf])
  }
  out.push(res)
 }
 return out
},{frag,runs:runs.map(r=>({win:{W:r.win.W,frames:r.win.frames,data:Array.from(r.win.data)},cases:r.cases})),R,levels:LEVELS.length})
await b.close()
const depth=[],reach=[];let cut=0
runs.forEach((run,i)=>run.cases.forEach((k,j)=>{
 const [g,,d]=results[i][j]
 if(k.depth>.01)cut++
 depth.push(Math.abs(g-k.depth))
 if(k.bank<1.68)reach.push(Math.abs(d-k.distance))
}))
const q=(a,p)=>{const b=[...a].sort((x,y)=>x-y);return b[Math.min(b.length-1,Math.floor(p*b.length))]}
console.log(cut,'of',depth.length,'points cut; |gpu-cpu| depth (m): p95',q(depth,.95).toFixed(3),'worst',q(depth,1).toFixed(3))
console.log('|gpu-cpu| distance to the nearest channel, on its floor (m): p95',q(reach,.95)?.toFixed(3),'worst',q(reach,1)?.toFixed(3),'over',reach.length)
if(q(depth,1)>.5||reach.length&&q(reach,1)>.5||cut<40)process.exit(1)
