import { describe, expect, it } from 'vitest';
import { brief } from './session-brief.mjs';

describe('the session brief', () => {
  it('always names the two rule pages and the way to main', () => {
    const text = brief({ branch: 'claude/a-lane' });
    expect(text).toContain('docs/SESSION.md');
    expect(text).toContain('docs/DOCUMENTING.md');
    expect(text).toContain('Open a pull request to main');
    expect(text).toContain('On claude/a-lane.');
  });
  it('says so on main, off a branch, behind and with files left about', () => {
    expect(brief({ branch: 'main' })).toContain('On main: nothing is committed here');
    expect(brief({ branch: '' })).toContain('Not on a branch');
    expect(brief({ branch: 'x', behind: 3 })).toContain('3 commits behind origin/main');
    expect(brief({ branch: 'x', dirty: 1 })).toContain('1 uncommitted file in');
    expect(brief({ branch: 'x' })).not.toContain('behind');
  });
});
