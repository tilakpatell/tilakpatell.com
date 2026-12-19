import { describe, expect, it } from 'vitest'
import { MESHY, ROLES, bonesOf, missingBones } from './rig.js'

describe('the rig’s map', () => {
  it('names every bone the body moves on Meshy’s rig', () => {
    expect(MESHY.hips).toBe('Hips')
    expect(MESHY.left).toEqual({ thigh: 'LeftUpLeg', shin: 'LeftLeg', foot: 'LeftFoot', toe: 'LeftToeBase' })
    expect(MESHY.right.foot).toBe('RightFoot')
    expect(bonesOf(MESHY)).toContain('Head')
  })

  it('says which bones a skeleton lacks', () => {
    expect(missingBones(bonesOf(MESHY), MESHY)).toEqual([])
    expect(missingBones(['Hips', 'LeftUpLeg'], MESHY)).toContain('RightFoot')
  })

  it('gives every gait role a clip, and the one-shots none they lack', () => {
    for (const r of ['idle', 'walk', 'run', 'sprint', 'walkBack', 'runBack', 'walkLeft', 'runLeft', 'walkRight', 'runRight', 'turnLeft', 'turnRight', 'jump', 'fall', 'land']) {
      expect(ROLES[r]?.url, r).toMatch(/\.glb$/)
    }
    expect(ROLES.start).toBeUndefined()
    expect(ROLES.stop).toBeUndefined()
    expect(ROLES.walk.loop && ROLES.idle.loop && !ROLES.turnLeft.loop).toBe(true)
  })
})
