import { readFileSync } from 'node:fs';
import { describe, expect, it, vi } from 'vitest';
import { canCutscene } from './can';

const FIXTURE = new URL('../../lib/cutscene/fixtures/three.h264', import.meta.url);
const bytes = readFileSync(FIXTURE);

const memory = (start = null) => {
  let v = start;
  return { get: () => v, set: vi.fn((x) => (v = x)) };
};

// a browser with everything, each piece replaceable
function browser({ offscreen = true, webgl2 = true, supported = true, decodes = true } = {}) {
  class Offscreen {
    getContext(kind) {
      return kind === 'webgl2' && webgl2 ? { getExtension: () => ({ loseContext() {} }) } : null;
    }
  }
  class Decoder {
    constructor({ output, error }) {
      this.output = output;
      this.error = error;
      this.state = 'unconfigured';
    }
    static isConfigSupported = vi.fn(async () => ({ supported }));
    configure() {
      this.state = 'configured';
    }
    decode(chunk) {
      this.chunk = chunk;
    }
    async flush() {
      if (decodes) this.output({ close() {} });
      else this.error(new Error('no'));
    }
    close() {
      this.state = 'closed';
    }
  }
  class Chunk {
    constructor(init) {
      Object.assign(this, init);
    }
  }
  return {
    OffscreenCanvas: offscreen ? Offscreen : undefined,
    Worker: function Worker() {},
    VideoDecoder: Decoder,
    EncodedVideoChunk: Chunk,
    fetch: async () => ({ arrayBuffer: async () => bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) }),
  };
}

describe('whether a cutscene can play here', () => {
  it('can, with a canvas to hand over, WebGL 2 on it and a frame of H.264 decoded', async () => {
    const store = memory();
    expect(await canCutscene({ env: browser(), store, fixture: 'x' })).toBe(true);
    expect(store.set).toHaveBeenCalledWith('1');
  });

  it('false with no OffscreenCanvas', async () => {
    expect(await canCutscene({ env: browser({ offscreen: false }), store: memory(), fixture: 'x' })).toBe(false);
  });

  it('false with no WebGL 2 on one', async () => {
    expect(await canCutscene({ env: browser({ webgl2: false }), store: memory(), fixture: 'x' })).toBe(false);
  });

  it('false when H.264 isn’t supported', async () => {
    expect(await canCutscene({ env: browser({ supported: false }), store: memory(), fixture: 'x' })).toBe(false);
  });

  it('false when the fixture’s frame doesn’t decode', async () => {
    expect(await canCutscene({ env: browser({ decodes: false }), store: memory(), fixture: 'x' })).toBe(false);
  });

  it('remembers its answer for the visit', async () => {
    const env = browser();
    expect(await canCutscene({ env, store: memory('0'), fixture: 'x' })).toBe(false);
    expect(env.VideoDecoder.isConfigSupported).not.toHaveBeenCalled();
    expect(await canCutscene({ env: browser({ supported: false }), store: memory('1'), fixture: 'x' })).toBe(true);
  });
});
