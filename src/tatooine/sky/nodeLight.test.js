import { describe, expect, it } from 'vitest'
import { portBase } from './nodeLight.js'

describe('portBase', () => {
  it('defaults to the production bucket and honors an explicit build root', () => {
    const page = new URL('https://tilakpatell.com/?port=https://untrusted.example')
    expect(portBase(page, '')).toBe('https://assets.tilakpatell.com/tatooine/port')
    expect(portBase(page, '/fixture/')).toBe('/fixture')
  })

  it('allows local query and hash overrides on development hosts only', () => {
    for (const page of ['http://localhost:4180/?port=http://localhost:5178/', 'http://127.0.0.1/#planet?port=http://localhost:5178']) {
      expect(portBase(new URL(page), '/fixture')).toBe('http://localhost:5178')
    }
    expect(portBase(new URL('http://localhost/?port=file:///tmp'), '/fixture')).toBe('/fixture')
  })
})
