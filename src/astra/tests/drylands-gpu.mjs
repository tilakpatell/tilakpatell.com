// Manual check, not in npm test (needs Chromium): node src/astra/tests/drylands-gpu.mjs
// The shader's trReliefDetail against the CPU's reliefAt on a dry world under 'landforms': strata.js's mesas
// and canyons and drylands.js's dry lakes, at random points, most of them on laid ground. A cliff stands
// steeper than 60 degrees, where float32 places the ground to about a millimetre: the check holds the 95th
// percentile to 2 cm and the worst to 30 m (a point a ulp across a cliff's foot).
globalThis.__ASTRA_ELEVATE__='relief,landforms'
const R=new URL('../',import.meta.url).href
const {createTerrainTexture}=await import(R+'terrain.js')
const {reliefGLSL,reliefPhase,reliefAt,RELIEF_OCTAVES}=await import(R+'relief.js')
const {formUniforms}=await import(R+'landforms.js')
const {chromium}=await import('playwright-core')
const tex=createTerrainTexture({DataTexture:function(d){this.image={data:d}},RepeatWrapping:0,LinearMipmapLinearFilter:0,LinearFilter:0,RGBAFormat:0})
const px=tex.image.data,lattice=(i,j)=>px[((i&511)+(j&511)*512)*4]/255
let s=12345;const rnd=()=>((s=Math.imul(s^(s>>>15),0x2c1b3c6d)+0x9e3779b9>>>0)/4294967296)
const forms={craters:.08,ice:0,seed:9001,rills:1,strata:.9,playa:.6}
const U=formUniforms(forms)
const cases=[],M=5200000
let bedded=0
for(let i=0;i<128;i++){
 const y=2*rnd()-1,a=6.283*rnd(),h=Math.sqrt(1-y*y),up=[h*Math.cos(a),y,h*Math.sin(a)]
 const x0=up.map(v=>v*M)
 const t=[rnd()-.5,rnd()-.5,rnd()-.5],d=t[0]*up[0]+t[1]*up[1]+t[2]*up[2]
 const rel=t.map((v,k)=>(v-d*up[k])*6000*rnd())
 const ch=[10+90*rnd(),.35-1.1*rnd()*.5,.8+.3*rnd()]
 const p=x0.map((v,k)=>v+rel[k]),l=Math.hypot(...p),u=p.map(v=>v/l)
 const character={amp:ch[0],crease:ch[1],fine:ch[2]}
 const cpu=reliefAt(reliefPhase(...p),lattice,{...character,forms},u)
 const plain=reliefAt(reliefPhase(...p),lattice,{...character,forms:{...forms,strata:0,playa:0}},u)
 if(Math.abs(cpu-plain)>.01)bedded++
 cases.push({phase:Array.from(reliefPhase(...x0)),rel,up:u,ch,cpu})
}
const frag=`#version 300 es
precision highp float;precision highp int;
uniform sampler2D uTerrainNoise;
${reliefGLSL}
uniform vec3 R0,U0,C0;
out vec4 o;
void main(){o=vec4(trReliefDetail(R0,U0,C0,0.,0.),0.,0.,1.);}`
const b=await chromium.launch({executablePath:process.env.CHROME??'/opt/pw-browsers/chromium',args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']})
const page=await b.newPage()
const out=await page.evaluate(({frag,px,cases,N,U})=>{
 const c=document.createElement('canvas');c.width=c.height=1
 const gl=c.getContext('webgl2');gl.getExtension('EXT_color_buffer_float')
 const sh=(t,src)=>{const s=gl.createShader(t);gl.shaderSource(s,src);gl.compileShader(s);if(!gl.getShaderParameter(s,gl.COMPILE_STATUS))throw new Error(gl.getShaderInfoLog(s));return s}
 const pr=gl.createProgram();gl.attachShader(pr,sh(gl.VERTEX_SHADER,`#version 300 es
 void main(){gl_Position=vec4(0.,0.,0.,1.);gl_PointSize=1.;}`));gl.attachShader(pr,sh(gl.FRAGMENT_SHADER,frag));gl.linkProgram(pr)
 if(!gl.getProgramParameter(pr,gl.LINK_STATUS))throw new Error(gl.getProgramInfoLog(pr))
 gl.useProgram(pr)
 const t=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,t);gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA8,512,512,0,gl.RGBA,gl.UNSIGNED_BYTE,new Uint8Array(px))
 gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.NEAREST);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.NEAREST)
 const fb=gl.createFramebuffer(),rt=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,rt);gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA32F,1,1,0,gl.RGBA,gl.FLOAT,null)
 gl.bindFramebuffer(gl.FRAMEBUFFER,fb);gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,rt,0)
 gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D,t);gl.uniform1i(gl.getUniformLocation(pr,'uTerrainNoise'),0)
 gl.viewport(0,0,1,1)
 const res=[],buf=new Float32Array(4)
 for(const k of cases){
  gl.uniform3fv(gl.getUniformLocation(pr,'uReliefPhase'),new Float32Array(k.phase))
  gl.uniform3fv(gl.getUniformLocation(pr,'R0'),k.rel);gl.uniform3fv(gl.getUniformLocation(pr,'U0'),k.up);gl.uniform3fv(gl.getUniformLocation(pr,'C0'),k.ch)
  gl.uniform4fv(gl.getUniformLocation(pr,'uLandform'),U.uLandform);gl.uniform3fv(gl.getUniformLocation(pr,'uIcePoles'),U.uIcePoles);gl.uniform4fv(gl.getUniformLocation(pr,'uDryland'),U.uDryland);gl.uniform1f(gl.getUniformLocation(pr,'uStrata'),U.uStrata)
  gl.drawArrays(gl.POINTS,0,1);gl.readPixels(0,0,1,1,gl.RGBA,gl.FLOAT,buf);res.push(buf[0])
 }
 return res
},{frag,px:Array.from(px),cases,N:RELIEF_OCTAVES,U})
await b.close()
const errors=out.map((g,i)=>Math.abs(g-cases[i].cpu)).sort((a,b)=>a-b)
out.slice(0,6).forEach((g,i)=>console.log(cases[i].cpu.toFixed(3),g.toFixed(3)))
const p95=errors[Math.floor(.95*errors.length)],worst=errors[errors.length-1]
console.log(`${bedded} of ${cases.length} points on laid ground; |gpu-cpu| median ${errors[errors.length>>1].toExponential(2)} m, 95th ${p95.toExponential(2)} m, worst ${worst.toExponential(2)} m`)
if(!(p95<=.02)||!(worst<=30)||bedded<20){console.error('FAIL');process.exit(1)}
console.log('ok')
