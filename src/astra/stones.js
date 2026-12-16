// Scanned stones: photogrammetry scans packed by scripts/astra-rocks.mjs (credited in docs/assets/astra-rocks.md),
// drawn by rocks.js behind the `plants` switch in the place of its code-built fragments. A stone keeps its scan's
// shape, grain, normal and roughness and wears its world's own stone colour: its map is divided by the scan's mean
// and multiplied by the colour rocks.js gives each placement, so a set serves every world.
import * as T from 'three'

export const STONES='/astra/rocks/granite'
// rocks.js's banks, smallest first: pebbles read the far level, stones the mid, boulders the near
export const STONE_LEVELS=['far','mid','near']
// the larger map from High up (quality over .6), the smaller below
export const stoneMapSize=(sizes,quality=1)=>quality>.6?sizes[0]:sizes[sizes.length-1]
// the material's colour: one over the scan's mean, so the placement's colour is the stone's average
export const stoneGain=mean=>mean.map(c=>1/Math.max(.02,c))

export async function loadStones(folder,quality=1,anisotropy=8){
 const [{GLTFLoader},{MeshoptDecoder}]=await Promise.all([
  import('three/examples/jsm/loaders/GLTFLoader.js'),
  import('three/examples/jsm/libs/meshopt_decoder.module.js')])
 const root=folder+'/'
 const info=await (await fetch(root+'index.json')).json()
 const loader=new GLTFLoader().setMeshoptDecoder(MeshoptDecoder),textures=new T.TextureLoader()
 // (a glTF's UVs read a picture from its top-left corner, so flipY is off, as three's glTF loader has it)
 const map=(file,colour)=>textures.loadAsync(root+'maps/'+file).then(t=>{
  t.flipY=false;t.anisotropy=anisotropy
  if(colour)t.colorSpace=T.SRGBColorSpace
  return t
 })
 return Promise.all(Object.entries(info.stones).map(async([slug,s])=>{
  const file=(key,suffix)=>`${slug}${suffix}.${stoneMapSize(s.maps[key],quality)}.webp`
  const [colour,normal,rough]=await Promise.all([map(file('_c',''),true),map(file('_n','_n'),false),s.maps._r?map(file('_r','_r'),false):null])
  const levels=await Promise.all(STONE_LEVELS.map(async level=>{
   const gltf=await loader.loadAsync(`${root}${slug}.${level}.glb`)
   let geometry=null
   gltf.scene.traverse(o=>{if(o.isMesh&&!geometry)geometry=o.geometry})
   geometry.computeBoundingSphere()
   return geometry
  }))
  return {slug,height:s.height,mean:s.mean,levels,maps:{colour,normal,rough}}
 }))
}

// The scan's own surface under its world's weather: snow lying on its upper faces, the darkening and gloss of a wet
// stone, a desert's dust in its hollows and on its top. `climate` is rocks.js's (cold, wet, desert).
export function scannedMaterial(stone,climate){
 const {colour,normal,rough}=stone.maps
 const material=new T.MeshStandardMaterial({map:colour,normalMap:normal,roughnessMap:rough,roughness:1,metalness:0})
 material.color.setRGB(...stoneGain(stone.mean))
 material.onBeforeCompile=s=>{
  s.uniforms.stoneWeather=climate
  s.vertexShader='varying float stoneUp;\n'+s.vertexShader.replace('#include <begin_vertex>',`
   #include <begin_vertex>
   stoneUp=normalize(mat3(modelMatrix)*mat3(instanceMatrix)*objectNormal).y;
  `)
  s.fragmentShader='varying float stoneUp;\nuniform vec3 stoneWeather;\n'+s.fragmentShader.replace('#include <color_fragment>',`
   #include <color_fragment>
   float shade=dot(diffuseColor.rgb,vec3(.3,.59,.11));
   float stoneCap=smoothstep(.32,.82,stoneUp+.25*(shade-.15))*stoneWeather.x;
   float stoneDust=stoneWeather.z*smoothstep(.1,.9,stoneUp)*(1.-smoothstep(.05,.3,shade));
   diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.42,.246,.113)*.75,.55*stoneDust);
   diffuseColor.rgb*=1.-.37*stoneWeather.y;
   diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.65,.74,.82),stoneCap);
  `).replace('#include <roughnessmap_fragment>',`
   #include <roughnessmap_fragment>
   roughnessFactor=mix(roughnessFactor,.22,.7*stoneWeather.y);
   roughnessFactor=mix(roughnessFactor,.86,stoneCap);
  `)
 }
 material.customProgramCacheKey=()=>'scanned-stone'
 return material
}
