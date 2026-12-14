// The Central Finite Curve, the world module: ./scene.js (a scene written
// for lib/three/useScene) on the world runtime, through fromScene, on the
// classic renderer as the universe map is ('glsl': its sky, wall and worlds
// are shaders of their own). What it tells the page comes out as
// rt.events; the page reaches the scene's own calls (jump, home, land…)
// as rt.current.world.scene. pages/Curve.jsx shows it.

import { fromScene } from '../../runtime/module';

export default fromScene('curve', (canvas, ctx) => import('./scene').then((m) => m.create(canvas, ctx)), {
  mb: 24, // WORLD_MB['/curve'] includes the ten worlds' maps, the Citadel, the cruiser and its exhaust.
  ratio: 2,
  label: 'The Central Finite Curve: Rick’s cruiser among the Citadel and the Curve’s worlds',
});
