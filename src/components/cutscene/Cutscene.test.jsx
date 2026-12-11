import { afterEach, describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import Cutscene from './Cutscene';
import { endCutscene, playCutscene } from './store';
import script from './worlds/hogwarts/script';

const html = () =>
  renderToStaticMarkup(
    <MemoryRouter initialEntries={['/universe']}>
      <Cutscene />
    </MemoryRouter>,
  );

afterEach(() => endCutscene());

describe('the cutscene’s overlay, drawn', () => {
  it('is nothing with no scene playing', () => {
    expect(html()).toBe('');
  });

  it('is the scene’s colour at once, its canvas waiting for the thread to speak', () => {
    playCutscene({ to: '/hogwarts', script, way: 'dive', firstVisit: true, dress: { kind: 'xwing' } });
    const out = html();
    expect(out).toContain('class="cutscene"');
    expect(out).toContain('background:#b8c8e8');
    expect(out).toContain('--cutscene-dissolve:400ms');
    expect(out).toContain('<canvas class="cutscene-canvas" aria-hidden="true">');
    expect(out).not.toContain('data-shown');
    // (no card, choice or skip before the first beat)
    expect(out).not.toContain('way-card');
    expect(out).not.toContain('cutscene-choice');
    expect(out).not.toContain('cutscene-skip');
  });
});
