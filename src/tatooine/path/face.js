// Tatooine's land as the character's ground (src/character/ground.js's face):
// its height and normal as the land samples them, and what is underfoot from
// its classes. Sand holds a body to its angle of repose, 32° (as the walk's
// eye has it, world/view.js's WALK.repose); the sandstones to 45°; the hard
// ground between. No solids and no doors yet: the homestead's walls are the
// models lane's to hand on. Pure.

const deg = Math.PI / 180

export const UNDERFOOT = Object.freeze({
  sand: Object.freeze({ kind: 'sand', sink: 0.03, grip: Math.tan(32 * deg) }),
  rock: Object.freeze({ kind: 'rock', sink: 0, grip: Math.tan(45 * deg) }),
  hard: Object.freeze({ kind: 'hardpan', sink: 0, grip: Math.tan(40 * deg) }),
})

const NONE = Object.freeze({ near: () => 0 })

/** The character's ground over a land with `sample(x, z, out)` and `share(name, x, z)`. */
export function faceOf(land) {
  const s = [0, 0, 0, 0]
  return {
    heightAt: (x, z) => land.sample(x, z, s)[0],
    normalAt: (x, z, near, out = [0, 0, 0]) => {
      land.sample(x, z, s)
      out[0] = s[1]
      out[1] = s[2]
      out[2] = s[3]
      return out
    },
    underfoot: (x, z) => {
      if (land.share('sand', x, z) >= 0.5) return UNDERFOOT.sand
      if (land.share('sandstone', x, z) + land.share('softRock', x, z) >= 0.5) return UNDERFOOT.rock
      return UNDERFOOT.hard
    },
    solids: NONE,
    doors: [],
  }
}
