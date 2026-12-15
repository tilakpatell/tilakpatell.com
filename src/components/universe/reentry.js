// The way down into a planet's air (an entry: footScene.js and landing/sceneLanding.js fly the ship
// down its path, entry.js's fxAt and descentFx say how far through the show it is), drawn as what it
// is: the plasma a lit shell round the ship's own hull, swept back into its wake (./entryShell.js), and
// the cloud deck, the murk and the white-out one medium, marched through and lit by the sun and the sky
// (./entryCloud.js). No sprite, card, billboard or sheet over the lens: the owner, 2026-12-15, “No
// horrible 2d and lighting … I want everything to be filmic, movie quality”.
//
// Come down through a generated planet's own air (entry.js's descentFx), the show also holds in the
// cloud while the ground is made: the murk (`fx.murk`) is the cloud thick round the ship, so space and
// the ground past it go into the cloud and the ship is still seen.
//
// Everything is in the planet's own frame (the caller adds `group` to a holder whose middle is the
// planet's), made once and hidden, its programs made by the caller's warm-up before the first entry
// (a hidden copy of each kind sits in `group`), so no shader is made mid-flight. Draws while it plays:
// two for each of the hull's parts it wraps (the shell's layers are one instanced draw), and the
// cloud's two passes; none when it's done. With reduced motion the plasma's flicker and the cloud's
// drift are held still. Cheaper levels march fewer steps and wrap fewer parts in fewer layers: the same
// picture.
//
// createReentry({ small, reduced, level }) → { group, wear(model), start({ cloud, glow, sky }),
//   update(dt, { ship, dir, up, size, cam, fx, t, sun, light }), stop(), dispose() }
// ship: the ship's middle; dir: the way it's going (unit); up: the ground's normal under it (unit);
// size: the ship's length; cam: { pos, look, up }; fx: { burn, cloud, white, murk? }, 0…1 each;
// t: seconds since start(); sun: toward the sun, in the group's frame (unit; overhead if not given); light:
// the key's colour times its strength (a THREE.Color, the picture's unit; the cloud's sun);
// wear(model): the ship's model, whose hull the plasma wraps (`{ group }` or an Object3D).

import * as THREE from 'three';
import { cloudGrainTexture, createEntryCloud } from './entryCloud';
import { createEntryShell } from './entryShell';

// The plasma's outer colour when the air gives none (descentAir's glow is the air's own)
const GLOW = '#ff8a3c';

export function createReentry({ small = false, reduced = false, level = 'mid' } = {}) {
  const group = new THREE.Group();
  group.name = 'reentry';
  group.visible = false;

  const grain = cloudGrainTexture();
  const shell = createEntryShell({ small, grain });
  const cloud = createEntryCloud({ level, small, grain });
  group.add(shell.group, cloud.far, cloud.near);
  // (the hidden copies the warm-up compiles: the shell's and skin's programs on a scrap, and the cloud's
  // two, which are themselves; parked here so the group alone readies every program the show draws)
  shell.group.remove(shell.warm);
  group.add(shell.warm);

  let glow = GLOW;
  const sunAt = new THREE.Vector3();

  const hideAll = () => {
    group.visible = false;
    shell.hide();
    cloud.hide();
  };

  return {
    group,
    level,
    steps: cloud.steps,
    wear: (model) => shell.wear(model),
    parts: () => shell.parts(),

    // cloud: the cloud deck's colour (the landing sky's horizon, or the cover a generated planet wears);
    // glow: the plasma's outer colour (the air's own); sky: the light in the cloud's shade (its deck's if
    // not given)
    start({ cloud: colour = '#ffffff', glow: g = GLOW, sky = null } = {}) {
      glow = g ?? GLOW;
      cloud.start({ colour, sky });
      group.visible = true;
    },

    update(dt, { ship, dir, up, size, cam, fx, t, sun = null, light = null }) {
      // (the planet's frame in the world as it is this frame: its holder was moved just now)
      group.updateWorldMatrix(true, false);
      const to = group.matrixWorld;
      const now = reduced ? 0 : t;
      shell.update({ ship, dir, size, burn: fx.burn ?? 0, glow, t: now, to });
      sunAt.copy(sun ?? up ?? ship).normalize();
      cloud.update({ ship, size, cam, fx, sun: sunAt, light, burn: fx.burn ?? 0, glow, t: now });
      group.visible = shell.group.visible || cloud.far.visible;
    },

    // everything gone at once
    stop() {
      hideAll();
    },

    dispose() {
      hideAll();
      group.removeFromParent();
      shell.dispose();
      cloud.dispose();
      grain.dispose();
    },
  };
}
