// What the portal gun does to someone it kills, as the show has it: a
// portal opens on the ground just behind them, tilted up at them; they're
// pulled off their feet toward its eye, tumbling (ragdoll.js over the pose
// they died in), sinking into the green as they cross its plane (the
// materials clip there, so nothing shows behind the face); somewhere between
// the waist and the shoulders it snaps shut with a flash of the lip, and
// what was still on this side stays cut at that plane, drops to the ground
// and lies there. Nothing comes out the other side. World-agnostic: the
// universe map's foot combat and the galaxy's worlds both draw it.
//
// createPortalFx({ parent }) → { swallow(fig, opts), update(dt), dispose }
//   parent: the Object3D the portals go under; every figure swallowed must
//     be a child of it (positions are in its space, sizes in its units).
//   swallow({ root, tall, up, push, joints, ground, seed, on }) → handle
//     root: the figure's Object3D (its origin at the feet, +y its up);
//     tall: its height; up and push: unit vectors in `parent`'s space (the
//     ground's normal there, and the way the shot sent them); joints:
//     ragdoll.js's [{ obj, len }], as many as the figure has; ground(p):
//     the point on the ground under p (default: the plane through the
//     feet); on(event): 'open' as it opens, 'cut' as it shuts.
//     handle: { done (the fall's over), cut (it's shut), dispose() }.
//   update(dt): once a frame after the figures' clips have posed them (the
//     ragdoll and the swallow own the root and the joints from then on).
//
// (The swallow itself is portalFxCore.js's; this is its face on the classic
// renderer, Rick's one portal: lib/three/portal/face.js's Houdini fluid on
// its funnel, with no shader of its own. The node renderer's is
// portalFxNodes.js.)

import { createPortalFaceMaterial } from './portal/face';
import { ALIASES, DISC_RADIUS, PAD, createPortalFx as createWith, meshyJoints } from './portalFxCore';

// (the face opens from a point and winds up with `open`, and goes to the
// lip's light over all of it with `flash` as it snaps shut; drawn to the
// screen, so the output transform is applied in it)
const portalMat = () => createPortalFaceMaterial({ light: false, radius: DISC_RADIUS, aliases: ALIASES }).material;

export const createPortalFx = ({ parent }) => createWith({ parent, portalMat });
// (the face alone, for a portal that swallows nobody: the planet flight's walk opens one where a shot lands.
// Drawn on a mesh DISC_RADIUS in radius scaled to PAD times the rim, its lip on the rim; its uniforms written each frame)
export { portalMat as portalDiscMaterial, PAD as PORTAL_PAD };
export { meshyJoints };
