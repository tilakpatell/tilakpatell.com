// The sourced plants (sourced.js): a stand's tree takes the grown form
// nearest its height, the level its distance asks, the map size its quality
// reads; and every packed species' index lists what the loader reads.
import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync,existsSync} from 'node:fs'
import {SOURCED,LEVELS,sourcedLevel,sourcedForm,sourcedMapSize,sourcedPieces} from '../sourced.js'
import {treeForms} from '../woodland.js'

const root=new URL('../../../public/',import.meta.url)
const index=folder=>JSON.parse(readFileSync(new URL('.'+folder+'/index.json',root),'utf8'))

test('Each sourced kind names a packed species with every file the loader reads',()=>{
 for(const [form,species] of Object.entries(SOURCED)){
  assert.ok(treeForms[form],'form '+form)
  const info=index(species)
  assert.ok(info.author&&info.licence,species+' is credited')
  for(const name of Object.keys(info.forms).filter(n=>/^(forest|open)-/.test(n)))
   for(const level of LEVELS)assert.ok(existsSync(new URL(`.${species}/${name}.${level}.glb`,root)),`${species} ${name} ${level}`)
  for(const p of sourcedPieces(info))for(const q of [1,.4]){
   const size=sourcedMapSize(p.sizes,q)
   if(p.colour)assert.ok(p.colour.length===3&&p.normal,`${p.name}: a flat colour and a normal map`)
   else assert.ok(existsSync(new URL(`.${species}/maps/${p.name}.${size}.webp`,root)),`${p.name} ${size}`)
   if(p.normal)assert.ok(existsSync(new URL(`.${species}/maps/${p.name}_n.${size}.webp`,root)),`${p.name} normal ${size}`)
  }
 }
})
test('A tree takes the grown form nearest its height, open ground the open-grown one',()=>{
 const {forms}=index('/astra/plants/red-oak')
 assert.equal(sourcedForm(forms,5).name,'forest-1')
 assert.equal(sourcedForm(forms,15).name,'forest-2')
 assert.equal(sourcedForm(forms,26).name,'forest-5')
 assert.equal(sourcedForm(forms,15,true).name,'open-5')
 assert.equal(sourcedForm(forms,5,true).name,'forest-1','a sapling in the open is still a sapling')
 // Every height a stand plants (0.045 to 1.28 of the form, grove.js) is drawn within 1.7 times its form’s height either way: the widest gap is between the 5.5 m sapling and the 14.9 m young tree.
 for(let h=6;h<=30;h+=.5){const p=sourcedForm(forms,h);assert.ok(p.scale>.59&&p.scale<1.7,h+' '+JSON.stringify(p))}
 assert.ok(['snag','stump'].every(n=>![5,10,20].some(h=>sourcedForm(forms,h).name===n)),'dead forms are not living trees')
})
test('Levels go by distance and down one under Mid; maps the largest at High and Ultra',()=>{
 assert.deepEqual([0,35,36,79,80,200].map(r=>sourcedLevel(r)),[0,0,1,1,2,2])
 assert.deepEqual([0,50,100].map(r=>sourcedLevel(r,.4)),[1,2,2])
 assert.equal(sourcedMapSize([4096,2048],1),4096)
 assert.equal(sourcedMapSize([4096,2048],.4),2048)
 assert.equal(sourcedMapSize([2048],.4),2048)
 assert.equal(sourcedMapSize([1024],.4),1024)
})
test('A world’s own herbs are packed, every living form at every level, and stand where their row says',async()=>{
 const {HERBS,herbForm,herbAt,herbSpacing}=await import('../sourced.js')
 for(const [species,folder] of Object.entries(HERBS)){
  const info=index(folder)
  assert.ok(info.author&&info.licence,species+' is credited')
  const names=Object.keys(info.forms).filter(herbForm)
  assert.ok(names.length>=2,species+' has forms')
  for(const name of names)for(const level of LEVELS)assert.ok(existsSync(new URL(`.${folder}/${name}.${level}.glb`,root)),`${species} ${name} ${level}`)
  for(const p of sourcedPieces(info))assert.ok(existsSync(new URL(`.${folder}/maps/${p.name}.${sourcedMapSize(p.sizes,1)}.webp`,root)),`${species} ${p.name}`)
 }
 assert.equal(herbForm('snag'),false);assert.equal(herbForm('rosette-flower-1'),true)
 const rule={species:'yucca-rostrata',per100m2:.15,where:{dry:[.6,1],slope:[0,.3]}}
 assert.ok(herbAt(rule,.8,.1)&&!herbAt(rule,.4,.1)&&!herbAt(rule,.8,.5))
 assert.ok(herbAt({species:'x'},.1,2),'a rule with no where stands anywhere')
 assert.ok(Math.abs(herbSpacing(.15)-25.82)<.01,'0.15 a hundred square metres is one every 25.8 m')
})
test('A leaf map is read the glTF way up: its triangles land on the leaf, not the gaps between leaves',async()=>{
 // three's TextureLoader flips a picture by default and glTF's UVs do not: read flipped, a quarter of the oak's
 // leaf triangles fell on transparent texels and the bark ran upside down
 assert.match(readFileSync(new URL('../sourced.js',import.meta.url),'utf8'),/t\.flipY=false/)
 const [{NodeIO},{ALL_EXTENSIONS},{MeshoptDecoder},{default:sharp}]=await Promise.all([
  import('@gltf-transform/core'),import('@gltf-transform/extensions'),import('meshoptimizer'),import('sharp')])
 await MeshoptDecoder.ready
 const io=new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({'meshopt.decoder':MeshoptDecoder})
 for(const species of new Set(Object.values(SOURCED))){
  const info=index(species),leaf=sourcedPieces(info).filter(p=>p.cutout&&/leaf|needle/.test(p.name))
  const form=Object.keys(info.forms).find(n=>/^forest-/.test(n)),doc=await io.read(new URL(`.${species}/${form}.mid.glb`,root).pathname)
  for(const p of leaf){
   const {data,info:px}=await sharp(new URL(`.${species}/maps/${p.name}.${p.sizes.at(-1)}.webp`,root).pathname).ensureAlpha().raw().toBuffer({resolveWithObject:true})
   const opaque=(u,v)=>data[(Math.min(px.height-1,Math.floor((v-Math.floor(v))*px.height))*px.width+Math.min(px.width-1,Math.floor((u-Math.floor(u))*px.width)))*4+3]>128
   let n=0,on=0,flipped=0
   for(const prim of doc.getRoot().listMeshes().flatMap(m=>m.listPrimitives())){
    if(prim.getMaterial()?.getName()!==p.name)continue
    const uv=prim.getAttribute('TEXCOORD_0'),idx=prim.getIndices().getArray(),a=[]
    for(let t=0;t<idx.length;t+=3){
     let u=0,v=0
     for(let k=0;k<3;k++){uv.getElement(idx[t+k],a);u+=a[0]/3;v+=a[1]/3}
     n++;if(opaque(u,v))on++;if(opaque(u,1-v))flipped++
    }
   }
   if(n<500)continue
   assert.ok(on/n>.95&&on>flipped,`${species} ${p.name}: ${on} of ${n} on the leaf read the glTF way, ${flipped} read flipped`)
  }
 }
})
test('A generated world plants its habitat’s herbs, a named world only its row’s, each light enough by distance',async()=>{
 const {HERBS,BIOME_HERBS,herbsFor,herbLevel}=await import('../sourced.js')
 for(const [biome,rules] of Object.entries(BIOME_HERBS))for(const r of rules)assert.ok(HERBS[r.species],biome+' '+r.species+' is packed')
 assert.equal(herbsFor({k:1},null)[0].species,'male-fern','a forest floor has its fern')
 assert.equal(herbsFor({k:1},'')[0].species,'male-fern','grove.js names a forest by an empty habitat')
 assert.deepEqual(herbsFor({k:1,named:'hoth'},null),[],'a named world plants only what its row names')
 const own=[{species:'yucca-rostrata',per100m2:.15}]
 assert.equal(herbsFor({k:2,named:'gazorpazorp',cover:{herbs:own}},'desert'),own)
 assert.deepEqual(herbsFor({k:2},'desert'),[],'no habitat herbs where none are listed')
 assert.deepEqual([0,11,12,27,28,60].map(r=>herbLevel(r)),[0,0,1,1,2,2])
 assert.deepEqual([0,20,40].map(r=>herbLevel(r,.4)),[1,2,2])
 // a fern clump is light: its near level is at most 24,000 triangles
 const info=index(HERBS['male-fern'])
 for(const [name,f] of Object.entries(info.forms))assert.ok(f.triangles.near<=24000,name)
})
