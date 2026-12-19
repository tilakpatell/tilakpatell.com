// Manual check, not in npm test (needs Chromium): node src/astra/tests/landforms-gpu.mjs
// The shader's trForms and trBasins against the CPU's formsAt and basinsAt at random points, on rock and on ice.
// Both fail over their tolerance: 5 cm of the detail forms (float32 places a 70 m ridge to about 2 cm), 1e-4 of the deepest floor for the large craters.
globalThis.__ASTRA_ELEVATE__='relief,landforms'
const R=new URL('../',import.meta.url).href
const {reliefGLSL,reliefPhase}=await import(R+'relief.js')
const {formsAt,basinsAt,formUniforms}=await import(R+'landforms.js')
const {chromium}=await import('playwright-core')
let s=12345;const rnd=()=>((s=Math.imul(s^(s>>>15),0x2c1b3c6d)+0x9e3779b9>>>0)/4294967296)
const worlds=[{craters:.6,ice:0,seed:4242,rills:0,maria:.33,ridgePole:[.36,.48,.8]},{craters:.15,ice:1,seed:977,rills:0,wind:.8,stretch:[.6,.48,.64]}]
const cases=[],M=2425840
for(let i=0;i<96;i++){
 const forms=worlds[i%2],y=2*rnd()-1,a=6.283*rnd(),h=Math.sqrt(1-y*y),up=[h*Math.cos(a),y,h*Math.sin(a)]
 const x0=up.map(v=>v*M)
 const t=[rnd()-.5,rnd()-.5,rnd()-.5],d=t[0]*up[0]+t[1]*up[1]+t[2]*up[2]
 const reach=i%3===0?60:6000,rel=t.map((v,k)=>(v-d*up[k])*reach*rnd())
 const amp=i%4===1?8*rnd():60*rnd(),p=x0.map((v,k)=>v+rel[k]),l=Math.hypot(...p),u=p.map(v=>v/l)
 // a slope along the ground up to 0.4 (22 degrees): ice flows, cracks and falls on it
 const g=[rnd()-.5,rnd()-.5,rnd()-.5],gu=g[0]*u[0]+g[1]*u[1]+g[2]*u[2],fall=g.map((v,k)=>(v-gu*u[k])*.8*rnd())
 const uniforms=formUniforms(forms)
 cases.push({phase:Array.from(reliefPhase(...x0)),rel,up:u,amp,land:uniforms.uLandform,poles:uniforms.uIcePoles,cold:uniforms.uCold,mare:uniforms.uMare,
  fall,cpu:formsAt(reliefPhase(...p),u,forms,amp,0,0,null,fall),basin:basinsAt(...u,forms,M/1000)})
}
const frag=`#version 300 es
precision highp float;precision highp int;
uniform sampler2D uTerrainNoise;
${reliefGLSL}
uniform vec3 R0,U0,G0;uniform float A0,M0;
out vec4 o;
void main(){o=vec4(trForms(R0,U0,A0,0.,0.,G0),trBasins(U0,M0),0.,1.);}`
const b=await chromium.launch({executablePath:process.env.CHROME??'/opt/pw-browsers/chromium',args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']})
const page=await b.newPage()
const out=await page.evaluate(({frag,cases,M})=>{
 const c=document.createElement('canvas');c.width=c.height=1
 const gl=c.getContext('webgl2');gl.getExtension('EXT_color_buffer_float')
 const sh=(t,src)=>{const s=gl.createShader(t);gl.shaderSource(s,src);gl.compileShader(s);if(!gl.getShaderParameter(s,gl.COMPILE_STATUS))throw new Error(gl.getShaderInfoLog(s));return s}
 const pr=gl.createProgram();gl.attachShader(pr,sh(gl.VERTEX_SHADER,`#version 300 es
 void main(){gl_Position=vec4(0.,0.,0.,1.);gl_PointSize=1.;}`));gl.attachShader(pr,sh(gl.FRAGMENT_SHADER,frag));gl.linkProgram(pr)
 if(!gl.getProgramParameter(pr,gl.LINK_STATUS))throw new Error(gl.getProgramInfoLog(pr))
 gl.useProgram(pr)
 const fb=gl.createFramebuffer(),rt=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,rt);gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA32F,1,1,0,gl.RGBA,gl.FLOAT,null)
 gl.bindFramebuffer(gl.FRAMEBUFFER,fb);gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,rt,0)
 gl.viewport(0,0,1,1)
 const at=n=>gl.getUniformLocation(pr,n),res=[],buf=new Float32Array(4)
 for(const k of cases){
  gl.uniform3fv(at('uReliefPhase'),new Float32Array(k.phase))
  gl.uniform3fv(at('R0'),k.rel);gl.uniform3fv(at('G0'),k.fall);gl.uniform3fv(at('U0'),k.up);gl.uniform1f(at('A0'),k.amp);gl.uniform1f(at('M0'),M/1000)
  gl.uniform4fv(at('uLandform'),k.land);gl.uniform3fv(at('uIcePoles'),k.poles);gl.uniform4fv(at('uCold'),k.cold);gl.uniform4fv(at('uMare'),k.mare)
  gl.drawArrays(gl.POINTS,0,1);gl.readPixels(0,0,1,1,gl.RGBA,gl.FLOAT,buf);res.push([buf[0],buf[1]])
 }
 return res
},{frag,cases,M})
await b.close()
let worst=0,basin=0,deep=0,moved=0
out.forEach(([g,q],i)=>{
 worst=Math.max(worst,Math.abs(g-cases[i].cpu));basin=Math.max(basin,Math.abs(q-cases[i].basin));deep=Math.max(deep,Math.abs(cases[i].basin))
 if(Math.abs(cases[i].cpu)>.05)moved++
 if(i<6)console.log(cases[i].cpu.toFixed(3),g.toFixed(3),'|',cases[i].basin.toFixed(1),q.toFixed(1))
})
console.log('forms: worst |gpu-cpu|',worst.toExponential(2),'m at',cases.length,'points,',moved,'of them on a form')
console.log('large craters: worst |gpu-cpu|',basin.toExponential(2),'m; the deepest',deep.toFixed(0),'m')
if(!(worst<=.05)||!(basin<=1e-4*Math.max(deep,1000))||moved<20){console.error('FAIL');process.exit(1)}
console.log('ok')
