import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { expect, it } from 'vitest'
import { run } from './index.mjs'

it('initializes once, validates the file and plans all eight stages', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'factory-'))
  try {
    const file = join(dir, 'world.manifest.json')
    const args = ['--world', 'hoth', '--file', file]
    await expect(run(['validate', ...args])).rejects.toThrow(/ENOENT/)
    await run(['init', ...args])
    await expect(run(['init', ...args])).rejects.toThrow(/EEXIST/)
    expect(await run(['validate', ...args])).toEqual({ world: 'hoth', valid: true, source: file })
    expect((await run(['plan', ...args])).stages).toHaveLength(8)
    await expect(run(['validate', '--file', file])).rejects.toThrow(/mismatch/)
    await writeFile(file, '{}')
    await expect(run(['validate', ...args])).rejects.toThrow()
    await expect(run(['audit-ktx2', '--dir', dir])).resolves.toBeDefined()
  } finally {
    await rm(dir, { recursive: true })
  }
})

it('rejects unknown operations, conflicting modes and unsafe world names', async () => {
  await expect(run(['publish'])).rejects.toThrow(/Usage/)
  await expect(run(['audit-ktx2', '--dry-run', '--encode'])).rejects.toThrow(/Choose/)
  await expect(run(['init', '--world', '../elsewhere'])).rejects.toThrow()
})
