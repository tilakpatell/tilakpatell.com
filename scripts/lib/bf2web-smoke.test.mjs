import { describe, expect, it } from 'vitest';
import { EventEmitter } from 'node:events';
import { observeSmokePage, optionalPlayPath } from './bf2web-smoke.mjs';

describe('publication smoke optional resources', () => {
  it('allows optional profile and backdrop misses, including a redirected versioned backdrop', () => {
    for (const path of ['/profile/options', '/ui-data/backdrop/main.jpg', '/battlefront/engine/r1035-177d10ea/ui-data/backdrop/main.jpg'])
      expect(optionalPlayPath(path), path).toBe(true);
  });

  it('still rejects missing pages, modules, rulebooks, fonts and unrecognized build resources', () => {
    for (const path of ['/universe', '/ui/main.js', '/ui-data/screens.json', '/export/fonts/font.ttf',
      '/battlefront/engine/b1/index.html', '/battlefront/engine/b1/original-frame-graph.wasm',
      '/battlefront/engine/b1/ui-data/screens.json', '/battlefront/engine/b1/ui/main.js',
      '/battlefront/engine/b1/export/fonts/font.ttf', '/battlefront/engine/b1/profile/options',
      '/battlefront/engine/b1/ui-data/backdrop-private/key', '/battlefront/engine/b1/ui-data/backdrop'])
      expect(optionalPlayPath(path), path).toBe(false);
  });
});

describe('publication smoke browser lifecycle', () => {
  const instanceDropped = "Failed to execute 'mapAsync' on 'GPUBuffer': A valid external Instance reference no longer exists.";
  const response = (path, status) => ({ url: () => 'http://127.0.0.1:8622' + path, status: () => status });

  it('fails every page error and required HTTP failure observed before close, including an instance shutdown error', async () => {
    const page = new EventEmitter();
    let time = 100;
    const observation = observeSmokePage(page, { now: () => time });
    time = 120;
    const error = new Error(instanceDropped);
    page.emit('pageerror', error);
    page.emit('pageerror', new Error('ordinary runtime failure'));
    page.emit('response', response('/ui/main.js', 404));
    page.emit('response', response('/ui-data/screens.json', 503));
    page.emit('response', response('/profile/options', 404));
    page.emit('response', response('/ui-data/backdrop/main.jpg', 404));
    page.emit('response', response('/ui/main.js', 200));
    await observation.close({ close: async () => {} });
    expect(observation.failures).toEqual([
      'page error: ' + instanceDropped, 'page error: ordinary runtime failure',
      '404 /ui/main.js', '503 /ui-data/screens.json',
    ]);
    expect(observation.diagnostics).toHaveLength(4);
    expect(observation.diagnostics.every((event) => event.phase === 'observing')).toBe(true);
    expect(observation.diagnostics[0]).toEqual({ phase: 'observing', elapsedMs: 20, kind: 'pageerror', message: 'page error: ' + instanceDropped, stack: error.stack });
  });

  it('retains events caused by deliberate close as teardown diagnostics without hiding preceding failures', async () => {
    const page = new EventEmitter();
    const observation = observeSmokePage(page);
    page.emit('pageerror', new Error(instanceDropped));
    await observation.close({ close: async () => {
      page.emit('pageerror', new Error(instanceDropped));
      await Promise.resolve();
      page.emit('pageerror', new Error('different shutdown error'));
      page.emit('response', response('/ui/main.js', 500));
    } });
    expect(observation.failures).toEqual(['page error: ' + instanceDropped]);
    expect(observation.diagnostics.map(({ phase, message }) => ({ phase, message }))).toEqual([
      { phase: 'observing', message: 'page error: ' + instanceDropped },
      { phase: 'teardown', message: 'page error: ' + instanceDropped },
      { phase: 'teardown', message: 'page error: different shutdown error' },
      { phase: 'teardown', message: '500 /ui/main.js' },
    ]);
    expect(page.listenerCount('pageerror')).toBe(0);
    expect(page.listenerCount('response')).toBe(0);
  });

  it('passes a successful observation when errors arise only from deliberate close', async () => {
    const page = new EventEmitter(), observation = observeSmokePage(page);
    page.emit('response', response('/ui/main.js', 200));
    await observation.close({ close: async () => { page.emit('pageerror', new Error(instanceDropped)); } });
    expect(observation.failures).toEqual([]);
    expect(observation.diagnostics).toHaveLength(1);
    expect(observation.diagnostics[0].phase).toBe('teardown');
  });

  it.each(['throw', 'reject'])('fails and detaches listeners when browser.close %s fails', async (kind) => {
    const page = new EventEmitter(), observation = observeSmokePage(page);
    const close = kind === 'throw' ? () => { throw new Error('close failed'); } : () => Promise.reject(new Error('close failed'));
    await observation.close({ close });
    expect(observation.failures).toEqual(['browser close: close failed']);
    expect(observation.diagnostics[0]).toMatchObject({ phase: 'teardown', kind: 'closeerror', message: 'browser close: close failed' });
    expect(page.listenerCount('pageerror')).toBe(0);
    expect(page.listenerCount('response')).toBe(0);
  });
});
