import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { HOME_WORDS } from '../words';
import HomeDo from './HomeDo.jsx';
import HomeUse from './HomeUse.jsx';
import { homeDo } from './homeDo';
import { Shell } from './home/terminalSheets';

describe('things to do on the HUD, walking a home station', () => {
  it('shows a chip with the count and its key where the station has a list', () => {
    const h = renderToStaticMarkup(<HomeDo station={{ id: 'terminal', colour: '#5dffa0' }} />);
    expect(h).toContain(HOME_WORDS.todo);
    expect(h).toContain(HOME_WORDS.todoCount(0, homeDo.at('terminal').rows.length));
    expect(h).toContain('aria-keyshortcuts="L"');
    expect(h).toContain('aria-expanded="false"');
  });
  it('names itself whole when it rests as its key alone (J15): what a Tab lands on is read', () => {
    const h = renderToStaticMarkup(<HomeDo station={{ id: 'terminal', colour: '#5dffa0' }} />);
    expect(h).toContain(`aria-label="${HOME_WORDS.todo} ${HOME_WORDS.todoCount(0, homeDo.at('terminal').rows.length)}"`);
    expect(h).toContain('data-says="count"');
  });
  it('shows nothing where there is none, or while something else has the screen', () => {
    expect(renderToStaticMarkup(<HomeDo station={{ id: 'nowhere', colour: '#fff' }} />)).toBe('');
    expect(renderToStaticMarkup(<HomeDo station={{ id: 'terminal', colour: '#5dffa0' }} quiet />)).not.toContain('home-do-chip');
  });
});

describe('a sheet for a thing played or operated', () => {
  it('is a modal in the station’s colour, its body the station’s own', () => {
    const h = renderToStaticMarkup(<HomeUse use={{ id: 'terminal', sheet: 'shell' }} onClose={() => {}} sheets={{}} />);
    expect(h).toContain('role="dialog"');
    expect(h).toContain('aria-modal="true"');
    expect(h).toContain('data-sheet="shell"');
  });
  it('the Terminal’s shell: a log, a field to type in, and its commands as buttons for a controller or a tap', () => {
    const doing = homeDo.at('terminal');
    const keys = renderToStaticMarkup(<Shell doing={doing} hands="keys" close={() => {}} />);
    expect(keys).toContain('role="log"');
    expect(keys).toMatch(/<input[^>]*data-sheet-first/);
    expect(Shell.title).toBe('The shell');
    const pad = renderToStaticMarkup(<Shell doing={doing} hands="pad" close={() => {}} />);
    expect(pad).not.toMatch(/<input[^>]*data-sheet-first/);
    expect(pad).toMatch(/<button[^>]*data-sheet-first[^>]*>help/);
    for (const name of ['about', 'experience', 'projects', 'core']) expect(pad).toContain(`>${name}</button>`);
  });
});
