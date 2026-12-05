import { describe, expect, it } from 'vitest';
import { MODE_KEY, modeChoice, resolveMode } from './mode.js';

describe('light, dark or the system’s', () => {
  it('is kept under the key index.html reads before paint', () => {
    expect(MODE_KEY).toBe('tp-mode');
  });

  it('reads a kept pick, and anything else as System', () => {
    expect(modeChoice('dark')).toBe('dark');
    expect(modeChoice('light')).toBe('light');
    expect(modeChoice(null)).toBe('system');
    expect(modeChoice('system')).toBe('system');
    expect(modeChoice('"dark"')).toBe('system');
  });

  it('follows the system only when asked to', () => {
    expect(resolveMode('system', true)).toBe('dark');
    expect(resolveMode('system', false)).toBe('light');
    expect(resolveMode('light', true)).toBe('light');
    expect(resolveMode('dark', false)).toBe('dark');
  });
});
