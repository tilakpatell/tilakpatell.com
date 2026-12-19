import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import StartChoice from './StartChoice';

describe('StartChoice', () => {
  it('uses British phrasing “look round” and offers both site views', () => {
    const html = renderToStaticMarkup(<StartChoice onPick={() => {}} />);
    expect(html).toContain('How would you like to look round?');
    expect(html).not.toContain('look around');
    expect(html).toContain('Fly through the universe');
    expect(html).toContain('Read the classic site');
    expect(html).toContain('Remember my choice');
  });
});
