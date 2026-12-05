import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import QuestLine from './QuestLine';

const line = (props) => renderToStaticMarkup(<QuestLine name="Bounty: stormtroopers" text="Bring down the stormtroopers at their camp (1/4)" far={{ current: null }} time={{ current: null }} {...props} />);

describe('the line for what you are on', () => {
  it('says its name and its step, with a place for how far it is', () => {
    const html = line();
    expect(html).toContain('Bounty: stormtroopers');
    expect(html).toContain('(1/4)');
    expect(html).toContain('class="surface-quest-far"');
    expect(html).not.toContain('surface-quest-time');
    expect(html).not.toContain('Drop it');
  });

  it('has a clock only on a timed step, a job’s word over a job, and a way to give it up where there is one', () => {
    const html = line({ left: 82, job: 'job', onDrop: () => {} });
    expect(html).toContain('<span class="surface-quest-time">82s</span>');
    expect(html).toContain('Job · ');
    expect(html).toContain('Drop it');
  });
});
