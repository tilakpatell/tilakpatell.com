// The character is written once, new (the owner's ruling for the Tatooine
// example world, #3001 7775362922, and the lane's design, 7801707919): its
// files import three.js and each other, and nothing else of the site's. Its
// rules draw nothing: three.js only in a drawing file, under a `draw/` folder.
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { dirname, join, relative, resolve, sep } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'

const here = dirname(fileURLToPath(import.meta.url))
const src = resolve(here, '..')

const files = (dir) =>
  readdirSync(dir).flatMap((name) => {
    const p = join(dir, name)
    return statSync(p).isDirectory() ? files(p) : /\.(m?js|jsx)$/.test(name) ? [p] : []
  })

const specifiers = (code) =>
  [...code.matchAll(/(?:import|export)[^'"`]*?from\s*['"]([^'"]+)['"]|import\s*['"]([^'"]+)['"]|import\(\s*['"]([^'"]+)['"]\s*\)|import\.meta\.glob\(\s*['"]([^'"]+)['"]/g)].map(
    (m) => m[1] ?? m[2] ?? m[3] ?? m[4],
  )

const isThree = (spec) => spec === 'three' || spec.startsWith('three/')
/** A drawing file: under a `draw/` folder of src/character/. Every other file is a rule. */
export const drawing = (file) => relative(here, file).split(sep).includes('draw')

export function allowed(file, spec) {
  if (isThree(spec)) return drawing(file)
  if (spec.startsWith('node:') || spec === 'vitest') return /\.test\.m?js$/.test(file)
  if (!spec.startsWith('.')) return false
  const target = relative(src, resolve(dirname(file), spec))
  return target.startsWith(`character${sep}`)
}

describe('the character’s fence', () => {
  it('lets a drawing file have three.js and a rule have none', () => {
    const rule = join(here, 'move.js'), draw = join(here, 'draw', 'rig.js')
    expect(allowed(rule, './numbers.js')).toBe(true)
    expect(allowed(rule, 'three')).toBe(false)
    expect(allowed(draw, 'three')).toBe(true)
    expect(allowed(draw, 'three/addons/loaders/GLTFLoader.js')).toBe(true)
    expect(allowed(draw, '../move.js')).toBe(true)
  })

  it('keeps out the site’s old walkers and everything else', () => {
    const rule = join(here, 'move.js'), draw = join(here, 'draw', 'rig.js')
    expect(allowed(rule, '../lib/footCamera.js')).toBe(false)
    expect(allowed(draw, '../../components/universe/foot.js')).toBe(false)
    expect(allowed(rule, '../tatooine/land/ground.js')).toBe(false)
    expect(allowed(rule, 'react')).toBe(false)
    expect(allowed(rule, 'node:fs')).toBe(false)
  })

  it('holds for every file under src/character/', () => {
    const broken = []
    for (const f of files(here)) {
      for (const s of specifiers(readFileSync(f, 'utf8'))) if (!allowed(f, s)) broken.push(`${relative(src, f)} → ${s}`)
    }
    expect(broken).toEqual([])
  })
})
