import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import LoadingVeil from './LoadingVeil';
import { STEP_WORDS, stageAt, waitingLine } from './loadingSteps';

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
  it('shows nothing when it was never shown', () => {
    expect(renderToStaticMarkup(<LoadingVeil shown={false} />)).toBe('');
  });
  it('draws a world’s own: what’s coming, the wait’s stages with the one it’s in lit, and a word for after', () => {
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
    const html = renderToStaticMarkup(<LoadingVeil shown progress={0.3} step="shaders" title="The universe" kicker="The Falcon" art={<img src="/ship.webp" alt="" />} stages={stages} hint="W S throttle" />);
    expect(html).toContain('The Falcon');
    expect(html).toContain('/ship.webp');
    expect(html).toContain('W S throttle');
    expect(html).toMatch(/data-state="done">Charts<.*data-state="now">Shaders<.*data-state="next">Your ship</);
    // (done, every stage is: the bar runs on to its end as the veil fades)
    expect(renderToStaticMarkup(<LoadingVeil shown progress={1} stages={stages} />)).not.toMatch(/data-state="(now|next)"/);
    // (and a world that gives none draws none)
    const plain = renderToStaticMarkup(<LoadingVeil shown progress={0.3} title="A world" />);
    expect(plain).not.toContain('loading-veil-stages');
    expect(plain).not.toContain('loading-veil-art');
    expect(plain).not.toContain('is-full');
  });
  it('says why once a step has held, and offers the way in anyway', () => {
    expect(waitingLine('load', 'https://x.supabase.co/a1/models/galaxy/bf2017/crew/luke.glb?v=2')).toBe('Waiting for luke.glb');
    expect(waitingLine('pictures')).toBe('Still sending pictures to the graphics chip');
    const html = renderToStaticMarkup(<LoadingVeil shown progress={0.33} step="pictures" waiting="Waiting for luke.glb" onSkip={() => {}} />);
    expect(html).toContain('Waiting for luke.glb');
    expect(html).toContain('Go in anyway');
    expect(renderToStaticMarkup(<LoadingVeil shown progress={0.33} step="pictures" />)).not.toContain('Go in anyway');
  });
});
