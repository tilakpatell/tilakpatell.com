import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import WorldTab from './WorldTab';

const tab = (props) => renderToStaticMarkup(<WorldTab world="Tatooine" place="The Jundland Wastes" found={2} places={11} done={1} quests={8} jobs={3} hero="Luke" onList={() => {}} onJobs={() => {}} onModes={() => {}} onLoadout={() => {}} onOrbit={() => {}} {...props} />);

describe('the ground menu’s World tab', () => {
  it('says where you are and how much of it is found and done', () => {
    const html = tab();
    expect(html).toContain('Tatooine');
    expect(html).toContain('The Jundland Wastes');
    expect(html).toContain('2 of 11');
    expect(html).toContain('1 of 8');
  });

  it('holds every way on the corner had, the list’s and the jobs’ with their keys', () => {
    const html = tab();
    for (const word of ['Things to do', 'Jobs', 'Change mode', 'Loadout', 'Back to orbit']) expect(html).toContain(word);
    expect(html).toContain('<kbd class="hud-cap">Q</kbd>');
    expect(html).toContain('<kbd class="hud-cap">J</kbd>');
    expect(html).toContain('Luke');
  });

  it('leaves out the list on a world with nothing listed, and the jobs with none on the board', () => {
    const html = tab({ quests: 0, onList: null, jobs: 0, onJobs: null });
    expect(html).not.toContain('Things to do');
    expect(html).not.toContain('Things done');
    expect(html).not.toContain('Jobs');
    expect(html).toContain('Back to orbit');
  });

  it('takes another world’s words and keys for the same ways on, and leaves out the modes it hasn’t got', () => {
    const html = tab({ onModes: null, listKey: 'M', kit: { label: 'Hangar', key: 'H', note: 'the cruiser' }, orbit: 'Back to space', jobs: 0, onJobs: null });
    expect(html).toContain('<kbd class="hud-cap">M</kbd>');
    expect(html).toContain('<kbd class="hud-cap">H</kbd>');
    expect(html).toContain('Hangar');
    expect(html).toContain('the cruiser');
    expect(html).toContain('Back to space');
    for (const word of ['Change mode', 'Loadout', 'Back to orbit', '>Q<']) expect(html).not.toContain(word);
  });

  it('has the emotes as buttons where it is handed them (a touch screen), and none otherwise', () => {
    expect(tab()).not.toContain('Emote');
    const html = tab({ emotes: [{ id: 'wave', name: 'Wave' }, { id: 'sit', name: 'Sit' }], onEmote: () => {} });
    expect(html).toContain('Emote');
    expect(html).toContain('>Wave</button>');
    expect(html).toContain('>Sit</button>');
  });

  it('says what you are on, while you are on one', () => {
    expect(tab()).not.toContain('On now');
    const html = tab({ quest: { name: 'The lost droid', text: 'Find the droid in the dunes' } });
    expect(html).toContain('On now');
    expect(html).toContain('The lost droid');
  });

  it('says what you have found further out and where you stand for the world’s jobs, where there is either', () => {
    const none = tab();
    expect(none).not.toContain('Found further out');
    expect(none).not.toContain('Standing');
    const html = tab({ out: 3, standing: { rank: 1, name: 'Hired hand', more: 1, next: { name: 'Trusted', left: 1 } } });
    expect(html).toContain('<dt>Found further out</dt><dd>3</dd>');
    expect(html).toContain('Hired hand');
    expect(html).toContain('1 more job to Trusted');
    expect(tab({ standing: { rank: 3, name: 'Known all over', more: 3, next: null } })).toContain('<dd>Known all over</dd>');
  });
});
