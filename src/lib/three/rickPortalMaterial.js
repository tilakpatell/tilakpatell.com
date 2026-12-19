import { createPortalFaceMaterial } from './portal/face';

// Rick’s portal face as a material alone, for a caller with a mesh of its
// own: lib/three/portal/face.js’s Houdini fluid, no shader of its own. It is
// drawn for the funnel (portal/geometry.js’s createPortalFunnelGeometry, its
// `radius` lip × PORTAL_HALF, the same `radius` handed in here), the
// nominal lip at `radius` / PORTAL_HALF from the middle and the splashes and
// the glow out to `radius`; a caller that wants the funnel and its drops as
// well takes face.js’s createPortalFace. Its uniforms are face.js’s (uTime in
// seconds, uOpen, uSeed, uFlash …).
// `light`: the portal as light, for a scene drawn through a lens that
// exposes it: linear, premultiplied, no transfer of its own.
export function createRickPortalMaterial({ light = false, ...opts } = {}) {
  return createPortalFaceMaterial({ light, ...opts }).material;
}
