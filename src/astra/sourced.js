// Sourced plants: species modelled branch by branch by other authors, packed
// ahead into public/astra/plants/<species>/ by scripts/astra-plants.mjs
// (docs/assets/astra-plants.md, where each is credited). A stand draws a
// sourced species where its kind has one packed and loaded; Astra's own form
// stands everywhere else, and in its place until the files arrive or if they
// fail. Only with the 'plants' elevation (grove.js).
import * as T from 'three'

// Astra's form (woodland.js's treeForms index) to the packed species' folder.
export const SOURCED={0:'/astra/plants/black-spruce',2:'/astra/plants/red-oak'}
export const LEVELS=['near','mid','far']
// A world's own ground herbs, named by its row's cover (Astra's world object: cover.herbs, each
// { species, per100m2, where: { dry: [from, to], slope: [from, to] } }), packed as the trees are; grove.js plants them.
export const HERBS={'yucca-rostrata':'/astra/plants/yucca-rostrata','male-fern':'/astra/plants/male-fern'}
// A generated world's herbs by the habitat under the eye (grove.js's habitat; none is a forest): the male fern
// on a forest's floor and on moist temperate ground, where it replaces Astra's own fern (`replaces`). `reach`
// is how far out a herb is planted, in metres.
export const BIOME_HERBS={
 forest:[{species:'male-fern',per100m2:3,reach:40,replaces:'fern',where:{dry:[0,.55],slope:[0,.7]}}],
 temperate:[{species:'male-fern',per100m2:.5,reach:40,replaces:'fern',where:{dry:[0,.4],slope:[0,.7]}}],
}
// the herbs a world plants: its row's own, else (on a generated world) its habitat's
export function herbsFor(world,biome){
 if(world?.cover?.herbs)return world.cover.herbs
 return world?.named?[]:BIOME_HERBS[biome||'forest']??[]
}
// a herb's level by distance: near to 12 m, mid to 28 m, far beyond; a level down under Mid
export function herbLevel(range,quality=1){
 const level=range<12?0:range<28?1:2
 return Math.min(2,level+(quality<.5?1:0))
}
// a stand's tree is a grown form (forest-, open-); a herb is every living form of its species
export const treeForm=name=>/^(forest|open)-/.test(name)
export const herbForm=name=>!/^(snag|stump)/.test(name)
// the spacing in metres a herb's density asks (one a cell of that side), and whether a spot takes it
export const herbSpacing=per100m2=>Math.sqrt(100/Math.max(.001,per100m2))
export function herbAt(rule,dry,slope){
 const d=rule.where?.dry??[0,1],s=rule.where?.slope??[0,9]
 return dry>=d[0]&&dry<=d[1]&&slope>=s[0]&&slope<=s[1]
}
// The level a tree is drawn at by its distance in metres: the author's model
// to 36 m (where grove.js hands its own near form over), leaves first to 80 m,
// the widened sprays past it. Under Mid quality every tree goes a level down.
export function sourcedLevel(range,quality=1){
 const level=range<36?0:range<80?1:2
 return Math.min(2,level+(quality<.5?1:0))
}
// The grown form for a tree of `height` metres: the one nearest in height by
// ratio, so a stand's young trees are saplings and its tallest mature trees,
// each scaled by under its own height's spread. In open ground a tall tree is
// the open-grown form, as wide as it is tall. Returns {name,scale}.
export function sourcedForm(forms,height,open=false){
 let best=null,miss=Infinity
 const wide=open&&!!forms['open-5']&&height>=.6*forms['open-5'].height
 for(const [name,form] of Object.entries(forms)){
  if(!/^(forest|open)-/.test(name)||name.startsWith('open-')!==wide)continue
  const m=Math.abs(Math.log(height/form.height))
  if(m<miss){miss=m;best=name}
 }
 return best&&{name:best,scale:height/forms[best].height}
}
// The map size a level of quality reads: the largest packed at High and
// Ultra, else the smallest that is still at least 2048 px when there is one.
export function sourcedMapSize(sizes,quality=1){
 const sorted=[...sizes].sort((a,b)=>b-a)
 if(quality>=.75)return sorted[0]
 return sorted.filter(s=>s>=2048).pop()??sorted[sorted.length-1]
}
// Materials a pool keeps apart: wood and twigs are bark (opaque, no wind of
// a leaf's own), leaves are cut out by their alpha.
export function sourcedPieces(info){
 return Object.entries(info.materials).map(([name,m])=>({name,cutout:!!m.cutout,roughness:m.roughness??.85,normal:!!m.normal,sizes:m.sizes,colour:m.colour??null}))
}
// Load a species: its index, every grown form at its three levels, and its
// maps at the quality's size. Resolves to {info,forms:{name:[level][piece]
// geometry}, maps:{piece:{map,normal}}}; rejects on any failed file.
export async function loadSourced(folder,quality=1,anisotropy=8,keep=treeForm){
 const [{GLTFLoader},{MeshoptDecoder}]=await Promise.all([
  import('three/examples/jsm/loaders/GLTFLoader.js'),
  import('three/examples/jsm/libs/meshopt_decoder.module.js')])
 const root=folder+'/'
 const info=await (await fetch(root+'index.json')).json()
 const loader=new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)
 const pieces=sourcedPieces(info),textures=new T.TextureLoader()
 // (a glTF's UVs read a picture from its top-left corner: three's GLTFLoader sets flipY off, so do these)
 const map=(file,colour)=>textures.loadAsync(root+'maps/'+file).then(t=>{
  t.flipY=false;t.wrapS=t.wrapT=T.RepeatWrapping;t.anisotropy=anisotropy
  if(colour)t.colorSpace=T.SRGBColorSpace
  return t
 })
 const maps={}
 await Promise.all(pieces.map(async p=>{
  const size=sourcedMapSize(p.sizes,quality)
  // a piece with no colour map (a cut face) is its colour factor (`colour`) and its normal map alone
  const [colour,normal]=await Promise.all([p.colour?null:map(`${p.name}.${size}.webp`,true),p.normal?map(`${p.name}_n.${size}.webp`,false):null])
  maps[p.name]={map:colour,normal}
 }))
 const forms={}
 const names=Object.keys(info.forms).filter(keep)
 await Promise.all(names.map(async name=>{
  forms[name]=await Promise.all(LEVELS.map(async level=>{
   const gltf=await loader.loadAsync(`${root}${name}.${level}.glb`)
   const byPiece={}
   gltf.scene.updateMatrixWorld(true)
   gltf.scene.traverse(o=>{
    if(!o.isMesh)return
    const g=o.geometry.clone().applyMatrix4(o.matrixWorld)
    g.computeBoundingSphere();g.computeBoundingBox()
    byPiece[o.material.name]=g
   })
   return byPiece
  }))
 }))
 return {info,forms,maps,pieces}
}
