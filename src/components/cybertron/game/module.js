// Cybertron's world as a world module on the runtime (src/runtime/module.js):
// ./scene.js draws on the runtime's renderer, and GameWorld.jsx's frame (the
// controls, the sim's step, the sounds and the HUD, which its own loop ran)
// is handed to the world in `props.frame` and run from the world's draw,
// inside the runtime's loop: the Avengers' HQ games' way (avengers/hq/
// module.js). Its own renderer, loop, lost-context path and pace went with
// the move: the runtime makes the renderer and makes it again when it's
// lost, and its governor tells the scene a level (lowerQuality), each a
// step softer through the post, as the pace had it.
//
// The page sets the world up in `props.setup.current(api)`, awaited from
// the world's prepare, the canvas sized to its box first: the area it
// starts in, ready on the chip, as GameWorld did before it said 'on'. Its
// calls into the scene (setArea at a bridge, the dev hook's) go to
// `world.api`. Still 'glsl': the port to the node renderer is a pull
// request of its own (lane FL3).
//
// One canvas a page (runtime/useWorld.js's header): the city behind the
// page (world/CybertronBackdrop3D.js), the planet and the transformation
// stage (useScene's) and Roll out keep their own until they're views of
// this world's canvas; docs/superpowers/HANDOFF-engine-floor.md says which.

import { budget, device } from '../../../lib/device';

export default {
  id: 'cybertron',
  shading: 'glsl',
  mb: 46, // (WORLD_MB['/cybertron']: the four areas' models and their 2,048 skies, at High; module.test.js holds the two together)
  label: 'Cybertron’s world: Iacon at war, Kaon, Team Prime’s base and the desert outside Jasper, walked and driven as Optimus Prime or Megatron.',
  // (the canvas as it had it: no multisampling, which the post does in its
  // own buffer; the screen's own pixels at the tier's ratio at most, the
  // sharpness inside the post's, never resized for a level; never calibrated)
  antialias: false,
  sharpness: 'own',
  canvas: 'screen',
  calibrate: false,
  get ratio() {
    return budget(device().tier).ratio;
  },
  async create(rt, props = {}) {
    let frame = props.frame ?? { current: null };
    const { createGame } = await import('./scene');
    const api = await createGame(rt.gfx, { tier: device().tier });
    return {
      api,
      resize: (w, h) => api.resize(w, h),
      // the page's frame, run from the runtime's loop (its time, as its own
      // requestAnimationFrame gave it); none while the page isn't playing
      // it (not yet up, or out of view)
      draw: (f) => frame.current?.(f.now),
      wants: () => Boolean(frame.current),
      // (a page that adopted this world, React's second mount among them, hands it its own frame)
      update: (p) => {
        if (p?.frame) frame = p.frame;
      },
      lowerQuality: (level) => api.lowerQuality(level),
      async prepare() {
        // at the box's size first, as the page sized its canvas before its first area
        const r = rt.host?.getBoundingClientRect?.();
        if (r?.width && r?.height) {
          rt.gfx.setSize?.(r.width, r.height);
          api.resize(rt.gfx.size?.w ?? r.width, rt.gfx.size?.h ?? r.height);
        }
        await props.setup?.current?.(api);
      },
      dispose: () => api.dispose(),
    };
  },
};
