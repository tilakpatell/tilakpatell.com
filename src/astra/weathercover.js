// What stands over the ground round the camera, seen from above, so rain and
// snow never fall under a tree (OpenMW's method: an orthographic depth render
// of the casters over the player, read by the weather's particles).
//
// The grove's trees are drawn into a depth target from straight above,
// HALF metres each way of the point under the camera, every few frames; the
// weather's vertex stage (weather.js, under the 'weather' switch) reads it
// and drops a drop or flake that is under a canopy. The grove's own scene is
// drawn as it stands (its own frame: the ground under the camera, `up` along
// the eye, its level axes from the terrain patch, as grove.js's prepare sets
// them), with every material swapped for depth only; nothing in grove.js is
// changed.
//
//   createWeatherCover(T, { size }) → { update(gl, v, scenes) → cover | null, dispose() }   (scenes: the grove's and the rocks')
//   cover: { map (depth texture), rot (vec4: the weather's east/across to the grove's two axes),
//            top (m over the datum where depth 0 lies), span (m from top to depth 1), half (m) }
//   coverFrame(patch, eye) → { rot, ex, ez }   the 2 × 2 turn from the weather's frame to the grove's
import {terrainPatch} from './terrain.js'

export const COVER=Object.freeze({half:64,above:60,below:20,every:4})

export function coverFrame(patch,eye){
  const {up,i}=patch
  // (the grove's level axes: patch axis i on the ground plane, and up × it. terrainPatch names the axis by its
  // letter, 'x' or 'z', and grove.js's prepare sets ex[i]=1; a number is taken as its letter)
  const ex=up.clone().set(0,0,0);ex[typeof i==='number'?'xyz'[i]:i]=1;ex.projectOnPlane(up).normalize()
  const ez=up.clone().cross(ex).normalize()
  // (the weather's: east from the eye, across = up × east; weather.js's draw)
  const u=eye.clone().normalize()
  const east=u.clone().set(-u.z,0,u.x)
  if(east.lengthSq()<1e-10)east.set(0,0,1)
  east.normalize()
  const across=u.clone().cross(east)
  return {rot:[ex.dot(east),ex.dot(across),ez.dot(east),ez.dot(across)],ex,ez}
}

// The camera the map is drawn with: straight down from COVER.above, its picture's right the grove's +x
// and its up the grove's -z, so a point (x, z) lies at st = (.5 + x / 2 half, .5 - z / 2 half), as
// weather.js reads it (tests/weathercover.mjs projects through it to hold the two together).
export function coverCamera(T){
  const cam=new T.OrthographicCamera(-COVER.half,COVER.half,COVER.half,-COVER.half,.1,COVER.above+COVER.below+.1)
  cam.position.set(0,COVER.above,0)
  cam.up.set(0,0,-1)
  cam.lookAt(0,0,0)
  cam.updateMatrixWorld()
  return cam
}

export function createWeatherCover(T,{size=256}={}){
  const target=new T.WebGLRenderTarget(size,size,{depthBuffer:true})
  target.depthTexture=new T.DepthTexture(size,size)
  target.depthTexture.type=T.UnsignedIntType
  target.texture.generateMipmaps=false
  const cam=coverCamera(T)
  const depth=new T.MeshDepthMaterial()
  let frame=0,cover=null
  return {
    // scenes: one scene or a list (the grove's, the rocks'), each in the same patch frame; null ones skipped.
    // A transparent mesh (the rocks' contact shadows) and a hidden one (an empty pool) cast nothing.
    update(gl,v,scenes){
      const list=(Array.isArray(scenes)?scenes:[scenes]).filter(Boolean)
      if(!list.length)return null
      const altitude=v.clearance*v.obj.r*1000
      const patch=terrainPatch(v)
      // (the grove's frame, and the rocks', the same: their ground under the camera at y 0 there, the camera at altitude)
      const top=COVER.above
      if(cover&&frame++%COVER.every)return {...cover,rot:coverFrame(patch,v.eye).rot}
      const prev=gl.getRenderTarget(),auto=gl.autoClear
      gl.setRenderTarget(target)
      gl.clear()
      gl.autoClear=false
      for(const scene of list){
        const over=scene.overrideMaterial,hidden=[]
        scene.traverse(o=>{if(o.isMesh&&o.visible&&o.material?.transparent){o.visible=false;hidden.push(o)}})
        scene.overrideMaterial=depth
        gl.render(scene,cam)
        scene.overrideMaterial=over
        for(const o of hidden)o.visible=true
      }
      gl.setRenderTarget(prev)
      gl.autoClear=auto
      cover={map:target.depthTexture,rot:coverFrame(patch,v.eye).rot,top:top-.1,span:COVER.above+COVER.below,half:COVER.half,altitude}
      return cover
    },
    dispose(){target.dispose();depth.dispose()}
  }
}
