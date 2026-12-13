import { afterEach, describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import Cutscene from './Cutscene';
import Scene from './Scene';
import { cutscene, endCutscene, playCutscene } from './store';
import script from './worlds/hogwarts/script';

// (the overlay as the host draws it once its file is in: the host itself is lazy, which a static render can't wait on)
const html = () => {
  const scene = cutscene();
  return renderToStaticMarkup(<MemoryRouter initialEntries={['/universe']}>{scene ? <Scene key={scene.id} scene={scene} /> : <Cutscene />}</MemoryRouter>);
};

afterEach(() => endCutscene());

describe('the cutscene’s overlay, drawn', () => {
  it('is nothing with no scene playing', () => {
    expect(html()).toBe('');
  });

  it('is the scene’s colour at once, a stage for the canvas the thread is handed', () => {
    playCutscene({ to: '/hogwarts', script, way: 'dive', firstVisit: true, dress: { kind: 'xwing' } });
    const out = html();
    expect(out).toContain('class="cutscene"');
    expect(out).toContain('background:#b8c8e8');
    expect(out).toContain('--cutscene-dissolve:400ms');
    // (the canvas itself is made by the effect, one for each run: none is drawn here)
    expect(out).toContain('<div class="cutscene-stage"></div>');
    expect(out).not.toContain('data-shown');
    // (no card, choice or skip before the first beat)
    expect(out).not.toContain('way-card');
    expect(out).not.toContain('cutscene-choice');
    expect(out).not.toContain('cutscene-skip');
  });

  it('lays its prompts in the HUD kit’s layer, where they take their glass and ink', () => {
    playCutscene({ to: '/hogwarts', script, way: 'dive', firstVisit: true, dress: { kind: 'xwing' } });
    // (hud.css sets the kit’s variables on .hud: a prompt outside one is drawn bare)
    expect(html()).toContain('<div class="hud cutscene-hud">');
  });
});
