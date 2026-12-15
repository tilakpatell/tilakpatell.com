// Writes a model's maps as PNG and its meshes as raw buffers, for the crew's bakers.
//
//   node scripts/crew-paint/dump.mjs <model.glb> <out dir>     (run from the repository's root)
//
// A crew GLB's maps are KTX2 and its buffers meshopt, which Blender and OpenCV do
// not read: a page in headless Chromium loads it with three's own loaders and
// draws each map to a canvas (<material>.<slot>.png, and its alpha as
// .alpha.png), and writes each mesh's positions as it stands, its normals, UVs
// and indices (<material>.P|N|U|I.bin; a material's second mesh is
// <material>~1) with meta.json, a row a mesh: its slots and the GLB's factors.
import http from 'http'; import fs from 'fs'; import path from 'path'; import { chromium } from 'playwright-core';
const [glb, out] = process.argv.slice(2); const root = process.cwd(); fs.mkdirSync(out, { recursive: true });
const html = `<!doctype html><body><canvas id=c></canvas><script type=importmap>{"imports":{"three":"/node_modules/three/build/three.module.js","three/addons/":"/node_modules/three/examples/jsm/"}}</script><script type=module>
import * as T from 'three'; import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'; import {MeshoptDecoder} from 'three/addons/libs/meshopt_decoder.module.js'; import {KTX2Loader} from 'three/addons/loaders/KTX2Loader.js';
const r=new T.WebGLRenderer({canvas:c,preserveDrawingBuffer:true,alpha:false}); r.outputColorSpace=T.LinearSRGBColorSpace;
const L=new GLTFLoader(); L.setMeshoptDecoder(MeshoptDecoder); L.setKTX2Loader(new KTX2Loader().setTranscoderPath('/node_modules/three/examples/jsm/libs/basis/').detectSupport(r));
const g=await L.loadAsync('/glb'); g.scene.updateMatrixWorld(true);
const texs=new Map(), geo=[]; const b64=a=>{let s='';const u=new Uint8Array(a.buffer,a.byteOffset,a.byteLength);for(let i=0;i<u.length;i+=32768)s+=String.fromCharCode.apply(null,u.subarray(i,i+32768));return btoa(s)};
g.scene.traverse(o=>{ if(!o.isMesh) return; const m=o.material; const slots={};
 for(const k of ['map','normalMap','roughnessMap','metalnessMap','aoMap','emissiveMap']) if(m[k]){ m[k].colorSpace=T.NoColorSpace; if(!texs.has(m[k].uuid)) texs.set(m[k].uuid,{t:m[k],name:m.name+'.'+k}); slots[k]=texs.get(m[k].uuid).name; }
 const ge=o.geometry, n=ge.attributes.position.count, P=new Float32Array(n*3), N=new Float32Array(n*3), U=new Float32Array(n*2), v=new T.Vector3(), nm=new T.Matrix3().getNormalMatrix(o.matrixWorld);
 for(let i=0;i<n;i++){ o.getVertexPosition(i,v); v.applyMatrix4(o.matrixWorld); P.set([v.x,v.y,v.z],i*3); v.fromBufferAttribute(ge.attributes.normal,i).applyMatrix3(nm).normalize(); N.set([v.x,v.y,v.z],i*3); if(ge.attributes.uv) U.set([ge.attributes.uv.getX(i),ge.attributes.uv.getY(i)],i*2); }
 const seen=(window.SEEN??=new Map()); const c=seen.get(m.name)||0; seen.set(m.name,c+1); geo.push({mat:m.name+(c?'~'+c:''),slots,n,P:b64(P),N:b64(N),U:b64(U),I:b64(ge.index?new Uint32Array(ge.index.array):Uint32Array.from({length:n},(_,i)=>i)),color:m.color.toArray(),rough:m.roughness,metal:m.metalness,normalScale:m.normalScale.x,emissive:m.emissive.toArray()}); });
const scene=new T.Scene(), cam=new T.OrthographicCamera(-1,1,1,-1,0,1); const mat=new T.ShaderMaterial({uniforms:{t:{value:null},a:{value:0}},vertexShader:'varying vec2 u;void main(){u=vec2(uv.x,1.-uv.y);gl_Position=vec4(position.xy,0.,1.);}',fragmentShader:'uniform sampler2D t;uniform float a;varying vec2 u;void main(){vec4 c=texture2D(t,u);gl_FragColor=a>.5?vec4(c.aaa,1.):vec4(c.rgb,1.);}'}); scene.add(new T.Mesh(new T.PlaneGeometry(2,2),mat));
window.TEX=[...texs.values()].map(x=>x.name); window.GEO=geo;
window.shot=(i,a)=>{ const {t}=[...texs.values()][i]; r.setSize(t.image.width,t.image.height,false); mat.uniforms.t.value=t; mat.uniforms.a.value=a; r.render(scene,cam); return c.toDataURL('image/png'); };
window.DONE=1;</script>`;
const srv = http.createServer((q, s) => { const u = q.url.split('?')[0]; if (u === '/') { s.setHeader('content-type', 'text/html'); return s.end(html); }
  const f = u === '/glb' ? path.resolve(glb) : path.join(root, u); if (!fs.existsSync(f)) { s.statusCode = 404; return s.end(); }
  s.setHeader('content-type', f.endsWith('.js') ? 'text/javascript' : f.endsWith('.wasm') ? 'application/wasm' : 'application/octet-stream'); fs.createReadStream(f).pipe(s); }).listen(0);
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] }); const p = await b.newPage();
p.on('pageerror', e => console.log('PAGEERR', e.message)); await p.goto(`http://localhost:${srv.address().port}/`); await p.waitForFunction('window.DONE', null, { timeout: 240000 });
const names = await p.evaluate('window.TEX'); for (let i = 0; i < names.length; i++) for (const a of [0, 1]) { const d = await p.evaluate(`window.shot(${i}, ${a})`); fs.writeFileSync(path.join(out, names[i] + (a ? '.alpha' : '') + '.png'), Buffer.from(d.split(',')[1], 'base64')); }
const geo = await p.evaluate('window.GEO'); const meta = [];
for (const g of geo) { for (const k of ['P', 'N', 'U', 'I']) fs.writeFileSync(path.join(out, g.mat + '.' + k + '.bin'), Buffer.from(g[k], 'base64')); meta.push(Object.fromEntries(Object.entries(g).filter(([k]) => !['P', 'N', 'U', 'I'].includes(k)))); }
fs.writeFileSync(path.join(out, 'meta.json'), JSON.stringify(meta, null, 1)); console.log(names.join('\n')); console.log(JSON.stringify(meta)); await b.close(); srv.close();
