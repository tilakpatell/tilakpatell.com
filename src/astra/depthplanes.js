// The planes Astra's depth lies between. Astra writes the depth of what it draws
// (its ground in shader.js, its trees, stones, ice, splashes, ash and rain) as a
// camera with a near and a far plane would, so its own things hide behind its
// hills and in front of them. Alone, Astra keeps its own planes (0.045 m to
// 5.5 km on most worlds; on a molten one, out to 125 km), each pass as it always
// has. A host that draws its own things into Astra's frame (the site's hosted
// flight) gives its camera's planes as v.depth, [near, far] in metres, and with
// the elevation 'host-depth' every pass that writes or reads depth takes them,
// so the host's things are hidden by what Astra drew with no ground of their own.
// The ground's own depth is handed to the host's hook too, as v.groundDepth
// ({ texture, planes, size }: render.js), for a pass of its own that reads it.
//
//   planesOf(v, near, far) → [near, far] (m): the host's, or the pass's own
//   windowDepth([near, far], z) → the depth (0…1) a point z metres ahead is written at
import {elevated} from './elevate.js'

const given=d=>Array.isArray(d)&&d[0]>0&&d[1]>d[0]

export const planesOf=(v,near,far)=>elevated('host-depth')&&given(v?.depth)?[v.depth[0],v.depth[1]]:[near,far]

export const windowDepth=([near,far],z)=>Math.min(1,Math.max(0,far/(far-near)*(1-near/Math.max(z,near))))
