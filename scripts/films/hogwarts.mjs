// Hogwarts’ film table (scripts/cutscene-film.mjs): where its shots are, the hour its film is lit at
// (the world’s own opening hour, early afternoon, held), where each clip stands on the world’s clock
// (seconds after T0), where T0 is, and the save it is opened with (sorted, arrived: the lawn, not
// the arrival). Its own, in frame(): the Express’s steam over `dive-station`, the same puffs as the
// cloud tinted, filling the frame from 0.3 s before the camera’s cut to 0.3 s after it, and clearing
// on the arrival’s first shot (the arrival’s own station set, opened on its first shot, its veil put
// away: devFilm.js’s act('station')).

const smooth = (k) => k * k * (3 - 2 * k);
const ramp = (t, a, b) => smooth(Math.min(1, Math.max(0, (t - a) / (b - a))));

// the steam’s cover over `dive-station`: up before the cut, full across it, gone on the arrival’s shot
export const steamLevel = (t) => Math.min(ramp(t, 2.2, 2.65), 1 - ramp(t, 3.2, 3.4));

// a point 6 m ahead of the camera along its look
const ahead = (cam, at = cam.at) => {
  const d = [0, 1, 2].map((k) => cam.look[k] - cam.at[k]);
  const l = Math.hypot(...d);
  return at.map((v, k) => v + (d[k] / l) * 6);
};

export default {
  shots: '/src/components/cutscene/worlds/hogwarts/shots.js',
  url: '/?quality=high&calibrate=off#/hogwarts?at=lawn', // (calibrate=off: the frames are drawn at the sharpest step, not a level this chip measured)
  runtime: true,
  hour: 13, // (rules/clock.js’s ARRIVE: the hand-over into the world is at its own hour)
  t0: 40,
  starts: { 'dive-in': 0, 'dive-towers': 3, 'dive-water': 3, 'dive-hold': 6, 'dive-station': 6, 'dive-lawn': 6 },
  save: { key: 'tp-hogwarts', value: { v: 1, data: { arrived: 1, house: 'gryffindor', sorted: 1 } } },
  cloud: { clip: 'dive-in' },
  // the arrival films (scripts/arrival-film.mjs): the stock Falcon down onto the Quidditch pitch, its
  // metal reflecting the grounds as they stand over the pitch
  arrivals: {
    shots: '/src/components/cutscene/worlds/hogwarts/arrivals.js',
    ship: '/models/universe/arrivals/falcon.glb',
    file: (id) => `public/films/arrivals/${id}.mp4`,
    env: [296, 30, -30],
    cloud: 0.8,
  },
  async frame({ clip, t, cam, cameraAt, look, puffs, act, once }) {
    if (clip.id !== 'dive-station') return false;
    // past the camera’s cut the arrival’s own station set is the picture
    if (t >= 3 - 1e-6) {
      await once('station', async () => {
        await puffs(false, { kind: 'steam' });
        await act('station');
      });
      // (the steam in the set, clearing on the shot: round the eye the arrival puts there, the set’s
      // shot in the frame of the set that stands 900 m under the grounds, world/arrival.js’s SETS)
      await puffs(true, { kind: 'steam', around: ahead(cam, [cam.at[0], cam.at[1] - 900, cam.at[2]]), level: steamLevel(t) });
      await act('opening');
      return true;
    }
    await puffs(true, { kind: 'steam', around: ahead(cameraAt(clip, 2.8)), level: steamLevel(t) });
    await look(cam);
    return true;
  },
};
