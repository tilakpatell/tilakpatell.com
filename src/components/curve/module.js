// The Central Finite Curve, the world module: ./scene.js (a scene written
// for lib/three/useScene) on the world runtime, through fromScene, on the
// classic renderer as the universe map is ('glsl': its sky, wall and worlds
// are shaders of their own). It is drawn through the universe map's lens
// (universe/post.js), so when frames run late it softens through that
// chain and its canvas keeps its size (`sharpness: 'own'`), and the canvas
// is the screen's own pixels (`canvas: 'screen'`), the scene folded down or
// brought up to it by the lens's finish, as the galaxy's is. What it tells
// the page comes out as rt.events; the page reaches the scene's own calls
// (jump, home, land…) as rt.current.world.scene. pages/Curve.jsx shows it.

import { fromScene } from '../../runtime/module';

export default fromScene('curve', (canvas, ctx) => import('./scene').then((m) => m.create(canvas, ctx)), {
  mb: 24, // WORLD_MB['/curve'] includes the ten worlds' maps, the Citadel, the cruiser and its exhaust.
  ratio: 2,
  sharpness: 'own', // (the pace's steps are the lens's: scene.js's lowerQuality)
  canvas: 'screen',
  calibrateAs: 'curve-lens', // (a level kept from the plain canvas says nothing of this one)
  label: 'The Central Finite Curve: Rick’s cruiser among the Citadel and the Curve’s worlds',
});
