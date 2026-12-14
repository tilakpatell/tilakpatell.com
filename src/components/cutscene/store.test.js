import { afterEach, describe, expect, it, vi } from 'vitest';
import { cutscene, endCutscene, onCutscene, playCutscene } from './store';

const scene = (to = '/hogwarts') => ({ to, script: { colour: '#b8c8e8' }, way: 'dive', firstVisit: true, dress: { kind: 'xwing' } });

afterEach(() => endCutscene());

describe('the cutscene playing', () => {
  it('plays one at a time, the latest wins', () => {
    const heard = vi.fn();
    const off = onCutscene(heard);
    const a = playCutscene(scene('/hogwarts'));
    const b = playCutscene({ ...scene('/middle-earth'), colour: '#c9b38a' });
    expect(b).not.toBe(a);
    expect(cutscene()).toMatchObject({ id: b, to: '/middle-earth', colour: '#c9b38a', firstVisit: true });
    expect(heard).toHaveBeenCalledTimes(2);
    off();
  });

  it('takes the script’s colour when none is given', () => {
    playCutscene(scene());
    expect(cutscene().colour).toBe('#b8c8e8');
  });

  it('ends by id, and only its own', () => {
    const a = playCutscene(scene());
    const b = playCutscene(scene());
    endCutscene(a);
    expect(cutscene()?.id).toBe(b);
    endCutscene(b);
    expect(cutscene()).toBeNull();
    endCutscene(b); // (harmless with none)
    expect(cutscene()).toBeNull();
  });

  it('keeps the page a scene is played from: the router’s address as it is, under the hash, unless given', () => {
    const was = globalThis.location;
    globalThis.location = { hash: '#/universe?quality=low' };
    try {
      playCutscene(scene());
      expect(cutscene().from).toBe('/universe');
    } finally {
      globalThis.location = was;
    }
    playCutscene({ ...scene(), from: '/somewhere' });
    expect(cutscene().from).toBe('/somewhere');
  });
});
