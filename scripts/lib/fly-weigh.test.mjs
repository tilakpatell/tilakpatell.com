import { describe, expect, it } from 'vitest';
import { MB, createMeter, mb } from './fly-weigh.mjs';

// a clock the test moves by hand
const clock = (t = 0) => {
  const now = () => t;
  now.go = (ms) => (t += ms);
  return now;
};
const sent = (requestId, url = `/${requestId}`, type = 'Fetch') => ['Network.requestWillBeSent', { requestId, request: { url }, type }];
const got = (requestId, type) => ['Network.responseReceived', { requestId, type }];
const done = (requestId, encodedDataLength) => ['Network.loadingFinished', { requestId, encodedDataLength }];
const lost = (requestId) => ['Network.loadingFailed', { requestId, errorText: 'net::ERR_FAILED' }];

describe('what the planet flight downloads on a phone', () => {
  it('adds up the bytes that came over the wire, the code apart from the files', () => {
    const m = createMeter(clock());
    for (const e of [sent('a', '/src/main.jsx', 'Script'), sent('b', '/models/albuquerque/walt.glb'), sent('c', '/textures/rock.ktx2'), got('a', 'Script'), got('b', 'Fetch'), done('a', 1200), done('b', 463_700), done('c', 80_000)]) m.see(...e);
    expect(m.bytes()).toEqual({ all: 544_900, code: 1200, files: 543_700 });
  });

  it('reads the kind a response says over the one its request guessed', () => {
    const m = createMeter(clock());
    for (const e of [sent('a', '/x', 'Other'), got('a', 'Script'), done('a', 500)]) m.see(...e);
    expect(m.bytes()).toEqual({ all: 500, code: 500, files: 0 });
  });

  it('counts a request in flight from its asking to its end, a redirect once, a failure as an end', () => {
    const m = createMeter(clock());
    m.see(...sent('a'));
    m.see(...sent('b'));
    m.see(...sent('b', '/b-moved')); // (a redirect: the same id asked again)
    expect(m.inFlight()).toBe(2);
    m.see(...done('a', 10));
    m.see(...lost('b'));
    expect(m.inFlight()).toBe(0);
    expect(m.bytes().all).toBe(10);
  });

  it('lists what came, in the order it came', () => {
    const m = createMeter(clock());
    for (const e of [sent('a', '/src/main.jsx', 'Script'), sent('b', '/models/albuquerque/walt.glb'), done('b', 463_700), lost('c'), done('a', 1200)]) m.see(...e);
    expect(m.came()).toEqual([
      { url: '/models/albuquerque/walt.glb', bytes: 463_700, code: false },
      { url: '/src/main.jsx', bytes: 1200, code: true },
    ]);
  });

  it('lets go of a request another watcher saw end, as a worker’s script, which the page never hears end', () => {
    const now = clock();
    const m = createMeter(now);
    m.see(...sent('w', '/flight/terrain.worker.js?worker_file&type=module', 'Script'));
    m.see(...sent('v', '/flight/terrain.worker.js?worker_file&type=module', 'Script'));
    now.go(10);
    m.settle('/flight/terrain.worker.js?worker_file&type=module');
    expect(m.inFlight()).toBe(1); // (one at a time: two workers, two scripts)
    m.settle('/flight/terrain.worker.js?worker_file&type=module');
    m.settle('/never-asked');
    expect(m.inFlight()).toBe(0);
    expect(m.bytes().all).toBe(0);
    now.go(1999);
    expect(m.quiet(2000)).toBe(false); // (an end is a change: quiet counts from it)
    now.go(1);
    expect(m.quiet(2000)).toBe(true);
  });

  it('still counts the bytes of a request let go before they came', () => {
    const m = createMeter(clock());
    m.see(...sent('a', '/models/albuquerque/walt.glb'));
    m.settle('/models/albuquerque/walt.glb');
    m.see(...done('a', 463_700));
    expect(m.bytes().files).toBe(463_700);
    expect(m.came()).toEqual([{ url: '/models/albuquerque/walt.glb', bytes: 463_700, code: false }]);
    expect(m.inFlight()).toBe(0);
  });

  it('names what is still in flight', () => {
    const m = createMeter(clock());
    m.see(...sent('a', 'https://bucket.example/chewie.glb'));
    m.see(...sent('b', '/ok'));
    m.see(...done('b', 1));
    expect(m.open()).toEqual(['https://bucket.example/chewie.glb']);
  });

  it('is quiet only with nothing in flight for as long as asked', () => {
    const now = clock(1000);
    const m = createMeter(now);
    expect(m.quiet(2000)).toBe(false); // (nothing yet seen since it began: 2 s from its start)
    now.go(2000);
    expect(m.quiet(2000)).toBe(true);
    m.see(...sent('a'));
    now.go(5000);
    expect(m.quiet(2000)).toBe(false); // (in flight, however long)
    m.see(...done('a', 1));
    now.go(1999);
    expect(m.quiet(2000)).toBe(false);
    now.go(1);
    expect(m.quiet(2000)).toBe(true);
  });

  it('ignores the events it has no use for, and a length that is missing', () => {
    const m = createMeter(clock());
    m.see('Network.dataReceived', { requestId: 'a', dataLength: 99, encodedDataLength: 99 });
    m.see(...sent('a'));
    m.see('Network.loadingFinished', { requestId: 'a' });
    expect(m.bytes()).toEqual({ all: 0, code: 0, files: 0 });
    expect(m.inFlight()).toBe(0);
  });

  it('says megabytes of a million bytes, to one decimal', () => {
    expect(MB).toBe(1e6);
    expect(mb(0)).toBe('0.0');
    expect(mb(21_950_000)).toBe('22.0');
    expect(mb(1_449_999)).toBe('1.4');
  });
});
