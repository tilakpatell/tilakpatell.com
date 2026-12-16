// What each quality level spends on Tatooine's light and air. Every level
// draws the same sky, both suns and both shadows; a lower level only takes
// smaller tables, fewer steps and smaller shadow maps (RULES.md, "Low and Mid
// are the same picture, made to run"). Pure.

export const LEVELS = Object.freeze({
  ultra: Object.freeze({ lut: [384, 192], steps: 40, shadowMap: 4096, shadowExtent: 160, envSize: 256, envEverySec: 1 }),
  high: Object.freeze({ lut: [256, 128], steps: 32, shadowMap: 4096, shadowExtent: 140, envSize: 256, envEverySec: 2 }),
  mid: Object.freeze({ lut: [256, 128], steps: 24, shadowMap: 2048, shadowExtent: 120, envSize: 128, envEverySec: 3 }),
  low: Object.freeze({ lut: [192, 96], steps: 16, shadowMap: 2048, shadowExtent: 100, envSize: 128, envEverySec: 4 }),
})

/** The settings for a level name; unknown names get High. */
export function levelOf(name) {
  return LEVELS[name] ?? LEVELS.high
}
