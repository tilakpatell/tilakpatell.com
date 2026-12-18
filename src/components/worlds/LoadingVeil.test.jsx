import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import LoadingVeil from './LoadingVeil';
import { HELD_WORDS, STEP_WORDS, stageAt, stageFills, waitingLine } from './loadingSteps';
import { GateAsk } from './gateAsk';

describe('the loading veil', () => {
  it('says what the world is doing and how far along it is', () => {
    const html = renderToStaticMarkup(<LoadingVeil shown progress={0.42} step="shaders" title="The universe" />);
    expect(html).toContain('The universe');
    expect(html).toContain(STEP_WORDS.shaders);
    expect(html).toContain('42%');
    expect(html).toContain('scaleX(0.42)');
  });
  it('keeps the bar inside its track whatever it is told', () => {
    expect(renderToStaticMarkup(<LoadingVeil shown progress={3} />)).toContain('scaleX(1)');
    expect(renderToStaticMarkup(<LoadingVeil shown progress={Number.NaN} />)).toContain('scaleX(0)');
  });
  it('gives a pastime the art’s place, where a screen reader still finds it', () => {
    const html = renderToStaticMarkup(<LoadingVeil shown progress={0.1} title="The Road" pastime={<button type="button">Blow a ring</button>} />);
    expect(html).toMatch(/class="loading-veil-card is-full"/);
    expect(html).toMatch(/<div class="loading-veil-pastime"><button type="button">Blow a ring<\/button><\/div>/);
    expect(html).not.toMatch(/aria-hidden="true"><button/);
  });
  it('over a held world says it waits for the visitor, and carries the gate’s ask: no figure, no held step, no way in anyway', () => {
    const gate = { body: <button type="button">Install · 48 MB</button>, up: () => {} };
    const html = renderToStaticMarkup(
      <GateAsk.Provider value={gate}>
        <LoadingVeil shown progress={0} step="load" title="Hogwarts" waiting="Still fetching the world" onSkip={() => {}} stages={[{ id: 'a', label: 'Charts', at: 0 }]} />
      </GateAsk.Provider>,
    );
    expect(html).toContain(HELD_WORDS);
    expect(html).toContain('<div class="loading-veil-ask"><button type="button">Install · 48 MB</button></div>');
    for (const gone of [STEP_WORDS.load, '0%', 'Still fetching the world', 'Go in anyway', 'is-waiting', 'loading-veil-stages']) expect(html, gone).not.toContain(gone);
    // (a world not held, or a gate with nothing to ask, is the veil as it was)
    const free = renderToStaticMarkup(
      <GateAsk.Provider value={{ body: null, up: () => {} }}>
        <LoadingVeil shown progress={0} step="load" title="Hogwarts" onSkip={() => {}} />
      </GateAsk.Provider>,
    );
    expect(free).toContain(STEP_WORDS.load);
    expect(free).toContain('class="btn btn-ghost loading-veil-skip"');
  });
  it('shows nothing when it was never shown', () => {
    expect(renderToStaticMarkup(<LoadingVeil shown={false} />)).toBe('');
  });
  it('draws a world’s own: the wait’s stages with the one it’s in lit, a segment of the bar each, a word for after, and a brief beside it', () => {
    const stages = [
      { id: 'a', label: 'Charts', at: 0 },
      { id: 'b', label: 'Shaders', at: 0.15 },
      { id: 'c', label: 'Your ship', at: 0.45 },
    ];
    expect(stageAt(stages, 0)).toBe(0);
    expect(stageAt(stages, 0.15)).toBe(1);
    expect(stageAt(stages, 0.44)).toBe(1);
    expect(stageAt(stages, 2)).toBe(2);
    expect(stageAt(stages, Number.NaN)).toBe(0);
    expect(stageAt(null, 0.5)).toBe(-1);
    expect(stageAt([], 0.5)).toBe(-1);
    const html = renderToStaticMarkup(<LoadingVeil shown progress={0.3} step="shaders" title="The universe" kicker="Welcome back" stages={stages} hint="W S throttle" brief={<img src="/ship.webp" alt="" />} />);
    expect(html).toContain('Welcome back');
    expect(html).toContain('W S throttle');
    expect(html).toMatch(/data-state="done">.*Charts<.*data-state="now">.*Shaders<.*data-state="next">.*Your ship</);
    // (each stage with its own segment of the bar, filled as far as the wait is through it, for a sheet that draws the bar as them)
    expect(html).toMatch(/data-state="done"><i class="loading-veil-seg"><span style="transform:scaleX\(1\)">/);
    expect(html).toMatch(/data-state="now"><i class="loading-veil-seg"><span style="transform:scaleX\(0.5\)">/);
    expect(html).toContain('scaleX(0.3)');
    // (the brief, beside the card rather than in it, and still read out)
    expect(html).toMatch(/<\/div><aside class="loading-veil-brief"><img src="\/ship.webp" alt=""\/><\/aside>/);
    // (done, every stage is: the bar runs on to its end as the veil fades)
    const done = renderToStaticMarkup(<LoadingVeil shown progress={1} stages={stages} />);
    expect(done).not.toMatch(/data-state="(now|next)"/);
    expect(done).not.toMatch(/scaleX\(0/);
    // (and a world that gives none draws none)
    const plain = renderToStaticMarkup(<LoadingVeil shown progress={0.3} title="A world" />);
    expect(plain).not.toContain('loading-veil-stages');
    expect(plain).not.toContain('loading-veil-brief');
    expect(plain).not.toContain('is-full');
  });
  it('fills each stage’s segment from its start to the next one’s, the last to the end', () => {
    const stages = [
      { id: 'a', at: 0 },
      { id: 'b', at: 0.2 },
      { id: 'c', at: 0.6 },
    ];
    expect(stageFills(stages, 0)).toEqual([0, 0, 0]);
    expect(stageFills(stages, 0.1)).toEqual([0.5, 0, 0]);
    expect(stageFills(stages, 0.4)).toEqual([1, 0.5, 0]);
    expect(stageFills(stages, 0.8)).toEqual([1, 1, 0.5]);
    expect(stageFills(stages, 1)).toEqual([1, 1, 1]);
    // (whatever it is told, each stays in its track)
    expect(stageFills(stages, 3)).toEqual([1, 1, 1]);
    expect(stageFills(stages, -1)).toEqual([0, 0, 0]);
    expect(stageFills(stages, Number.NaN)).toEqual([0, 0, 0]);
    // (a stage with no room of its own is full once it's reached)
    expect(stageFills([{ at: 0 }, { at: 0.5 }, { at: 0.5 }], 0.5)).toEqual([1, 1, 0]);
    expect(stageFills(null, 0.5)).toEqual([]);
  });
  it('says why once a step has held, and offers the way in anyway', () => {
    expect(waitingLine('load', 'https://x.supabase.co/a1/models/galaxy/bf2017/crew/luke.glb?v=2')).toBe('Waiting for luke.glb');
    expect(waitingLine('pictures')).toBe('Still sending pictures to the graphics chip');
    const html = renderToStaticMarkup(<LoadingVeil shown progress={0.33} step="pictures" waiting="Waiting for luke.glb" onSkip={() => {}} />);
    expect(html).toContain('Waiting for luke.glb');
    expect(html).toContain('Go in anyway');
    expect(renderToStaticMarkup(<LoadingVeil shown progress={0.33} step="pictures" />)).not.toContain('Go in anyway');
  });

  it('marks the bar as a progressbar and scopes live status announcements to the step words', () => {
    const html = renderToStaticMarkup(<LoadingVeil shown progress={0.42} step="shaders" title="The universe" />);
    expect(html).toContain('role="progressbar"');
    expect(html).toContain('aria-valuenow="42"');
    expect(html).toMatch(/class="loading-veil-words" role="status" aria-live="polite"/);
    expect(html).not.toMatch(/class="loading-veil"[^>]*role="status"/);
  });
});
