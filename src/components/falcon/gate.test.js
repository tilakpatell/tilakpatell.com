import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it, vi } from 'vitest';
import { AWAY, FAILED, enter } from './gate';

const read = (rel) => readFileSync(fileURLToPath(new URL(rel, import.meta.url)), 'utf8');

describe('the way into the explorer', () => {
  it('sends a phone to the site’s larger-screen prompt and starts nothing', () => {
    const away = vi.fn();
    const start = vi.fn();
    expect(enter({ handheld: () => true, away, start, fail: vi.fn() })).toBe('away');
    expect(away).toHaveBeenCalledWith(AWAY);
    expect(AWAY).toBe('/#/universe');
    expect(start).not.toHaveBeenCalled();
  });

  it('starts the viewer on anything bigger', async () => {
    const away = vi.fn();
    const start = vi.fn(() => Promise.resolve());
    await expect(enter({ handheld: () => false, away, start, fail: vi.fn() })).resolves.toBe('started');
    expect(away).not.toHaveBeenCalled();
    expect(start).toHaveBeenCalledOnce();
  });

  it('says so when the viewer will not start', async () => {
    const fail = vi.fn();
    const error = new Error('no chunk');
    await expect(enter({ handheld: () => false, away: vi.fn(), start: () => Promise.reject(error), fail })).resolves.toBe('failed');
    expect(fail).toHaveBeenCalledWith(FAILED, error);
  });

  it('is all the entry loads before it knows the device: the viewer, its faces and the ship wait behind it', () => {
    const entry = read('./enter.js');
    // (one static import of the site’s phone rule and one of the gate; the viewer by import())
    expect(entry.match(/^import .*$/gm)).toEqual(["import {handheld} from '../../lib/handheld'", "import {enter} from './gate'"]);
    expect(entry).toContain("import('./viewer.js')");
    expect(read('./gate.js')).not.toMatch(/^import /m);
    const page = read('../../../falcon/index.html');
    expect(page.match(/<script[^>]*>/g)).toEqual(['<script type="module" src="/src/components/falcon/enter.js">']);
    // (no font, model or map is asked for by the page itself)
    expect(page).not.toMatch(/\.(woff2?|glb|bin|jpg|webp)\b/);
  });
});
