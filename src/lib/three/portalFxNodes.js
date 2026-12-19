// What the portal gun does to someone it kills, for the node renderer: the
// same swallow as portalFx.js (portalFxCore.js's, whose header says what it
// does), its face Rick’s one portal on the node renderer
// (lib/three/portal/faceNodes.js, the twin of the classic face: no GLSL),
// with the same flags and the same uniforms under the swallow’s names, t,
// seed, open and flash, on `material.uniforms`, so the swallow's
// `u.open.value = …` writes them as before.
//
// createPortalFx({ parent }) → { swallow(fig, opts), update(dt), count, dispose }
// meshyJoints(model, unit, tall) → ragdoll.js's [{ obj, len }]

import { createPortalFaceNodeMaterial } from './portal/faceNodes';
import { ALIASES, DISC_RADIUS, createPortalFx as createWith, meshyJoints } from './portalFxCore';

const portalMat = () => createPortalFaceNodeMaterial({ radius: DISC_RADIUS, aliases: ALIASES }).material;

export const createPortalFx = ({ parent }) => createWith({ parent, portalMat });
export { meshyJoints };
