// The rig's map and the clips' roles: data. Meshy's skeleton, as the
// universe's own people are rigged (public/models/universe/home/folk/), and
// for each of gait.js's roles the file that plays it, as named in the site's
// clip library (src/lib/three/clipLibrary.js, read for its names and files,
// never imported). Every clip is in place, on the same skeleton, facing +z.
// A rig with other names (the 2017 game's, from the models lane) is another
// map of the same shape.
//
// There is no start and no stop on this rig: those roles are left out, and
// the body starts and stops by the blend (gait.js's call is seen, nothing plays).

const FOLK = '/models/universe/home/folk'
const MESHY_CLIPS = '/games/meshy'

/** Meshy's bones, by what they do. */
export const MESHY = Object.freeze({
  hips: 'Hips',
  spine: ['Spine', 'Spine01', 'Spine02'],
  neck: 'neck',
  head: 'Head',
  left: Object.freeze({ thigh: 'LeftUpLeg', shin: 'LeftLeg', foot: 'LeftFoot', toe: 'LeftToeBase' }),
  right: Object.freeze({ thigh: 'RightUpLeg', shin: 'RightLeg', foot: 'RightFoot', toe: 'RightToeBase' }),
})

/** The figure: quill, one of the universe's own people, 1.78 m. */
export const FIGURE = Object.freeze({ url: `${FOLK}/quill.glb`, lo: `${FOLK}/quilllo.glb`, hq: `${FOLK}/quillhq.glb`, height: 1.78 })

const clip = (file, loop = true) => Object.freeze({ url: `${MESHY_CLIPS}/${file}.glb`, loop })

/** gait.js's roles, each to its clip. */
export const ROLES = Object.freeze({
  idle: clip('rick-idle'),
  walk: Object.freeze({ url: `${FOLK}/quill-walk.glb`, loop: true }),
  // by what they measure on the figure, not their names: the pack's sprint covers 3.5 m/s at
  // its own rate (a run's 3.4), Rick's run 4.6 (the nearest to a sprint's 6)
  run: clip('ual-sprint'),
  sprint: clip('rick-run'),
  walkBack: clip('act-walk.back'),
  runBack: clip('ual-jog.back'),
  walkLeft: clip('ual-walk.left'),
  runLeft: clip('ual-jog.left'),
  walkRight: clip('ual-walk.right'),
  runRight: clip('ual-jog.right'),
  turnLeft: clip('act-turn.left', false),
  turnRight: clip('act-turn.right', false),
  jump: clip('ual-jump.start', false),
  fall: clip('ual-jump.loop'),
  land: clip('ual-jump.land', false),
})

/** Every bone a map names. */
export function bonesOf(rig) {
  return [rig.hips, ...rig.spine, rig.neck, rig.head, ...Object.values(rig.left), ...Object.values(rig.right)]
}

/** The bones of `rig` that `names` (a skeleton's) lacks. */
export function missingBones(names, rig) {
  const have = new Set(names)
  return bonesOf(rig).filter((b) => !have.has(b))
}
