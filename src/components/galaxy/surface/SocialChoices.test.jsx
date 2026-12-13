import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import SocialChoices from './SocialChoices';

describe('the surface social choice panel', () => {
  const person = { key: 'world:worker', name: 'The worker' };
  const options = [{ intent: 'greet', label: 'Greet' }, { intent: 'work', label: 'Ask about work' }];

  it('offers only the current semantic choices and a controller-discoverable way back', () => {
    const html = renderToStaticMarkup(<SocialChoices person={person} options={options} />);
    expect(html).toContain('role="dialog"');
    expect(html).toContain('aria-modal="true"');
    expect(html).toContain('data-pad-menu="npc-social"');
    expect([...html.matchAll(/data-prompt="([^"]+)"/g)].map((m) => m[1])).toEqual(['Greet', 'Ask about work', 'Esc Back']);
    expect(html).not.toContain('Apologise');
  });

  it('closes when there is no eligible person or action, and escapes the person’s name', () => {
    expect(renderToStaticMarkup(<SocialChoices options={options} />)).toBe('');
    expect(renderToStaticMarkup(<SocialChoices person={person} />)).toBe('');
    const html = renderToStaticMarkup(<SocialChoices person={{ ...person, name: '<script>private</script>' }} options={options} />);
    expect(html).not.toContain('<script>');
    expect(html).toContain('&lt;script&gt;');
  });
});
