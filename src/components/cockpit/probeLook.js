// The openings seen from each pilot's eye, in cabin axes. Each pane has its own
// orientation and angular extent so a polished lip reflects the break between
// neighbouring panes. Rougher paint integrates several panes in the PMREM.
function pane(yaw, pitch, halfWidth, halfHeight) {
  const cy = Math.cos(yaw);
  const sy = Math.sin(yaw);
  const cp = Math.cos(pitch);
  const sp = Math.sin(pitch);
  return {
    normal: [sy * cp, sp, -cy * cp],
    right: [cy, 0, sy],
    up: [-sy * sp, cp, cy * sp],
    width: Math.tan(halfWidth),
    height: Math.tan(halfHeight),
  };
}

const PILOTS = {
  falcon: {
    // Forward wedge and the side of the radial canopy, separated by its ribs.
    panes: [-1.23, -0.43, 0.43, 1.23].map((yaw) => pane(yaw, 0.26, 0.35, 0.39)),
    sky: [0.32, 0.41, 0.58], wall: [0.056, 0.049, 0.043], glow: [0.23, 0.13, 0.054],
  },
  xwing: {
    panes: [pane(0, 0.37, 0.54, 0.46), pane(-1.22, 0.48, 0.52, 0.54), pane(1.22, 0.48, 0.52, 0.54), pane(0, 1.44, 0.54, 0.43)],
    sky: [0.29, 0.45, 0.68], wall: [0.047, 0.049, 0.054], glow: [0.20, 0.091, 0.024],
  },
  cruiser: {
    // A single bubble. There are no vertical mullions across Rick's view.
    glass: { dir: [0, 1, -0.22], spread: -0.2 },
    sky: [0.26, 0.32, 0.39], wall: [0.06, 0.069, 0.065], glow: [0.034, 0.19, 0.073],
  },
  rv: {
    panes: [pane(0, 0.1, 0.81, 0.33), pane(-1.51, 0.03, 0.45, 0.37), pane(1.48, 0.03, 0.51, 0.33)],
    sky: [0.42, 0.32, 0.25], wall: [0.085, 0.059, 0.039], glow: [0.13, 0.093, 0.043],
  },
};

export function pilotProbeLook(kind, region, rig, eye = [0, 0, 0]) {
  const profile = PILOTS[kind] ?? PILOTS.falcon;
  // The region changes the skylight through the glass, never the tungsten
  // fittings. Keep the probe's radiance bounded even in a saturated nebula.
  const weight = Math.min(1, Math.max(0, region?.k ?? 0)) * 0.55;
  const peak = Math.max(...profile.sky);
  const sky = profile.sky.map((v, i) => v + weight * ((region?.colour?.[i] ?? 1) * peak - v));
  const fixtures = (rig?.practicals ?? []).filter((light) => light?.intensity > 0).map((light) => {
    return { at: light.position.toArray(), colour: light.color.toArray().map((v) => v * Math.min(2, light.intensity)) };
  });
  return { front: { dir: [0, -0.56, -1], spread: 0.88 }, ...profile, sky, lamps: fixtureReflections(fixtures, eye) };
}

function fixtureReflections(fixtures, eye) {
  return fixtures.map(({ at, colour }) => {
    const dir = at.map((v, i) => v - eye[i]);
    const above = dir[1] > 0;
    // A broad ceiling fixture and a narrow luminous bank on the panel leave
    // different shapes in polished metal, even at the same illuminance.
    return { dir, colour, size: above ? 0.16 : 0.085, aspect: above ? 1 : 2.5 };
  });
}

export function stationProbeLook({ envLook, eye, rig }) {
  // Each station has its own view through the open hatch, well or bubble.
  return { ...envLook, sky: envLook.sky.map((v) => v * 5), lamps: fixtureReflections(rig.probeLamps, eye) };
}
