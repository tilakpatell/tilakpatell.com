// A material's polygon offset the right way round under a reversed depth
// buffer. Every decal on the node renderer (a road's ribbon, a scorch, a
// puddle, a crack's glow) says "a little nearer than what I lie on" as a
// negative polygonOffsetFactor and polygonOffsetUnits: right for the
// standard buffer, where nearer is smaller. With three's reversedDepthBuffer
// (runtime/webgpu.js turns it on for every WebGPU device) nearer is larger,
// three flips the depth test but not the offset (0.186: WebGPUPipelineUtils
// hands the two numbers to the pipeline as they are, and WebGLState to
// gl.polygonOffset), so each decal was pushed under its ground instead and
// came and went with the slope: the Road's ribbon through the turf. Here
// the two numbers are flipped while a pipeline is made (WebGPU) or set for
// a draw (WebGL 2 under a reversed buffer, the fixture's), and put back at
// once, so the material says the same everywhere else.
//
//   flipDepthBias(renderer, reversed) → undo()   (nothing to undo when not reversed)

export function flipDepthBias(renderer, reversed) {
  const backend = renderer?.backend;
  if (!reversed || !backend) return () => {};
  const undos = [];
  const utils = backend.pipelineUtils;
  if (typeof utils?.createRenderPipeline === 'function') {
    const make = utils.createRenderPipeline;
    utils.createRenderPipeline = function (renderObject, promises) {
      const m = renderObject?.material;
      if (!m?.polygonOffset) return make.call(this, renderObject, promises);
      const { polygonOffsetFactor: factor, polygonOffsetUnits: units } = m;
      m.polygonOffsetFactor = -factor;
      m.polygonOffsetUnits = -units;
      try {
        // (the descriptor is read from the material before anything is awaited)
        return make.call(this, renderObject, promises);
      } finally {
        m.polygonOffsetFactor = factor;
        m.polygonOffsetUnits = units;
      }
    };
    undos.push(() => (utils.createRenderPipeline = make));
  }
  const state = backend.state;
  if (backend.isWebGLBackend && typeof state?.setPolygonOffset === 'function') {
    const set = state.setPolygonOffset;
    state.setPolygonOffset = function (on, factor, units) {
      return set.call(this, on, -factor, -units);
    };
    undos.push(() => (state.setPolygonOffset = set));
  }
  return () => {
    for (const undo of undos) undo();
  };
}
