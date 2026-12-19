// Tatooine is built from scratch (the owner's ruling, #3001 7775362922): its
// files import three.js, each other, and Astra's world-generation functions,
// and nothing else of the site's.
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { dirname, join, relative, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'

const here = dirname(fileURLToPath(import.meta.url))
const src = resolve(here, '..')

const files = (dir) =>
  readdirSync(dir).flatMap((name) => {
    const p = join(dir, name)
    return statSync(p).isDirectory() ? files(p) : /\.(m?js|jsx)$/.test(name) ? [p] : []
  })

const specifiers = (code) => [...code.matchAll(/(?:import|export)[^'"`]*?from\s*['"]([^'"]+)['"]|import\(\s*['"]([^'"]+)['"]\s*\)|import\.meta\.glob\(\s*['"]([^'"]+)['"]/g)].map((m) => m[1] ?? m[2] ?? m[3])

export function allowed(file, spec) {
  if (spec === 'three' || spec === 'three/webgpu' || spec === 'three/tsl' || spec.startsWith('three/addons/') || spec.startsWith('three/examples/jsm/')) return true
  if (spec.startsWith('node:') || spec === 'vitest') return /\.test\.m?js$/.test(file)
  if (!spec.startsWith('.')) return false
  const target = relative(src, resolve(dirname(file), spec))
  return target.startsWith('tatooine/') || target.startsWith('tatooine\\') || /^astra[/\\]/.test(target) || /^character[/\\]/.test(target)
}

describe('the Tatooine import fence', () => {
  it('lets in three, Tatooine itself and Astra’s generators, and nothing else', () => {
    const f = join(here, 'land', 'ground.js')
    expect(allowed(f, 'three')).toBe(true)
    expect(allowed(f, './field.js')).toBe(true)
    expect(allowed(f, '../../astra/drylands.js')).toBe(true)
    expect(allowed(f, '../../astra/sky/sky.js')).toBe(true)
    expect(allowed(f, 'three/webgpu')).toBe(true)
    expect(allowed(f, 'three/tsl')).toBe(true)
    expect(allowed(f, '../../components/galaxy/shared/index.js')).toBe(false)
    expect(allowed(f, '../../lib/three/picture.js')).toBe(false)
    expect(allowed(f, 'react')).toBe(false)
  })
  it('holds for every file under src/tatooine/', () => {
    const broken = []
    for (const f of files(here)) {
      for (const s of specifiers(readFileSync(f, 'utf8'))) if (!allowed(f, s)) broken.push(`${relative(src, f)} → ${s}`)
    }
    expect(broken).toEqual([])
  })
})
