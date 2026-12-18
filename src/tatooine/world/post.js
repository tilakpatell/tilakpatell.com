// The post chain on the node renderer: the scene pass (single-sampled, its
// velocity beside it), TRAA where the device runs WebGPU, the Houdini camera
// (filmNode.js), and the output, already display-encoded so the pipeline's own
// transform is off. On the WebGL 2 fallback TRAA does not run (the stack
// page's CANNOT), so the scene pass takes four samples there instead.

import { RenderPipeline } from 'three/webgpu'
import { mrt, output, pass, velocity } from 'three/tsl'
import { traa } from 'three/addons/tsl/display/TRAANode.js'
import { createFilm } from './filmNode.js'

export function createPost(renderer, scene, camera, { temporal, film: filmOn = true }) {
  const pipeline = new RenderPipeline(renderer)
  const scenePass = pass(scene, camera, { samples: temporal ? 0 : 4 })
  let color = scenePass.getTextureNode('output')
  let resolve = null
  if (temporal) {
    scenePass.setMRT(mrt({ output, velocity }))
    // TRAA reads the reversed buffer as it is (the stack page's gotcha)
    resolve = traa(color, scenePass.getTextureNode('depth'), scenePass.getTextureNode('velocity'), camera)
    color = resolve
  }
  const film = createFilm()
  // (a proof may look at the exposed scene through three's own sRGB output instead: ?film=off)
  pipeline.outputNode = filmOn ? film.node(color) : color
  pipeline.outputColorTransform = !filmOn
  return {
    pipeline,
    film,
    scenePass,
    temporal: Boolean(resolve),
    render: () => pipeline.render(),
    /** After a cut (a proof's jump), the history is not this view's. */
    resetHistory: () => resolve?.resetHistory?.(),
    dispose() {
      resolve?.dispose?.()
      scenePass.dispose()
      pipeline.dispose()
    },
  }
}
