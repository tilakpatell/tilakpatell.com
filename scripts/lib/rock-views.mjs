/* global window */
// One rock in the frame, for scripts/universe-check.mjs: the views a named
// pose cannot give, since the belt turns on the page's own clock while a pose
// is held (a software frame takes seconds, and the rock has gone by the time
// it is drawn). Each view holds the `belt` pose first, stops its field
// turning, then puts the ship beside one chosen rock and the eye sunward of
// it, a little aside and above, so the rock fills about a third of the frame
// with its lit face and its terminator in view.
//
// ROCK_VIEWS: the names (--poses belt-rock,belt-boulder,debris-rock)
// rockView(name) → { field, pick, widths } (pure: which rock, from how far)
// rockViewScript() → the page's side, as text: window.__rockView({ field, pick, widths }) → { size, shape }

export const ROCK_VIEWS = Object.freeze({
  // the third largest plain rock of the home belt, and the third largest boulder (one in forty, cratered)
  'belt-rock': { field: 'belt', pick: 'plain', nth: 2, widths: 6.5 },
  'belt-boulder': { field: 'belt', pick: 'boulder', nth: 2, widths: 6.5 },
  // the second largest rock of a deep-space debris stream
  'debris-rock': { field: 'debris', pick: 'any', nth: 1, widths: 9 },
});

export const rockView = (name) => ROCK_VIEWS[name] ?? null;

// (run in the page: no imports, the scene's own three through the camera's classes)
function page() {
  window.__rockView = async ({ field, pick, nth, widths }) => {
    const d = window.__universeDebug;
    const f = d.rockFields.find((x) => x.id === field);
    if (!f) throw new Error(`no rock field ${field}`);
    if (f.field.update && !f.field.__still) {
      const turn = f.field.update;
      f.field.update = (t, ...rest) => turn(0, ...rest);
      f.field.__still = true;
    }
    const V = d.camera.position.constructor;
    const Q = d.camera.quaternion.constructor;
    const M = d.camera.matrixWorld.constructor;
    const kind = (r) => pick === 'any' || (pick === 'boulder' ? r.shape === 3 : r.shape !== 3);
    const rock = f.field.rocks.filter(kind).sort((a, b) => b.r - a.r)[nth];
    const { x, y, z } = rock;
    const len = Math.hypot(x, z);
    const [ux, uz] = [x / len, z / len];
    const back = rock.r * widths;
    const eye = new V(x - ux * back * 0.8 + uz * back * 0.6, y + back * 0.25, z - uz * back * 0.8 - ux * back * 0.6);
    const look = new V(x, y, z);
    const ship = [x - ux * rock.r * 2.2 - uz * rock.r * 1.2, y - rock.r * 0.6, z - uz * rock.r * 2.2 + ux * rock.r * 1.2];
    d.teleport(ship[0], ship[1], ship[2], Math.atan2(-(x - ship[0]), -(z - ship[2])), 0);
    d.state.held.view = { target: look, quat: new Q().setFromRotationMatrix(new M().lookAt(eye, look, new V(0, 1, 0))), dist: eye.distanceTo(look) };
    await window.__universe().frames(4);
    return { size: rock.r, shape: rock.shape ?? null };
  };
}

export const rockViewScript = () => `(${page.toString()})()`;
