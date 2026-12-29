import { describe, expect, it } from 'vitest';
import { brief, isPush, isRawCoordDump, skipsHooks, spoken } from './claude.mjs';

describe('the Claude Code hooks', () => {
  it('the brief names the two rule pages, says it is mandatory, and the way to main', () => {
    const text = brief({ branch: 'claude/a-lane' });
    expect(text).toContain('mandatory');
    expect(text).toContain('Phones use Classic only');
    expect(text).toContain('supported tablet');
    expect(text).toContain('docs/SESSION.md');
    expect(text).toContain('docs/DOCUMENTING.md');
    expect(text).toContain('Open a pull request to main');
    expect(text).toContain('On claude/a-lane.');
  });

  it('the brief sends a session to the coordination issue, and to push often', () => {
    const text = brief({ branch: 'claude/a-lane' });
    expect(text).toContain('coordination issue #3001');
    expect(text).toContain('scripts/coord.mjs');
    expect(text).toContain('CLAIM');
    expect(text).toContain('STATE');
    expect(text).toContain('at least every 30 minutes');
    // the five checks hold the pull request, not each push: a push every 30
    // minutes cannot wait for a red tree to go green
    expect(text).toContain('3. Before the pull request is marked ready or merged:');
    expect(text).not.toContain('Before the push');
  });

  it('the brief says so on main, off a branch, behind, with files about, and with another hooks path', () => {
    expect(brief({ branch: 'main' })).toContain('On main: nothing is committed here');
    expect(brief({ branch: '' })).toContain('Not on a branch');
    expect(brief({ branch: 'x', behind: 3 })).toContain('3 commits behind origin/main');
    expect(brief({ branch: 'x', dirty: 1 })).toContain('1 uncommitted file in');
    expect(brief({ branch: 'x', hooks: 'other:.husky' })).toContain('.husky, not .githooks');
    expect(brief({ branch: 'x' })).not.toContain('behind');
  });

  it('knows a push in a command, however it is written', () => {
    for (const c of ['git push', 'git push -u origin claude/x', 'cd repo && git push', 'git -C /repo push origin x', 'npm test; git push', 'git -c http.x=1 push', 'A=1 git push', 'x || git push', 'echo "a b" && git push origin x']) expect(isPush(c), c).toBe(true);
    for (const c of ['git status', 'git log --grep push', 'echo git push', 'git pushx', 'npm run push-assets', 'gh api repos/x/pulls', 'grep -n "git push" docs/SESSION.md', "echo 'cd x && git push'"]) expect(isPush(c), c).toBe(false);
  });

  it('reads no push out of a heredoc’s body or a quoted string', () => {
    const heredoc = "cat > t.mjs <<'EOF'\nexpect(skipsHooks('git push --no-verify origin x')).toBe(true);\ngit push --no-verify\nEOF\nnpx vitest run t.mjs";
    expect(isPush(heredoc)).toBe(false);
    expect(skipsHooks(heredoc)).toBe(false);
    expect(spoken(heredoc)).not.toContain('--no-verify');
    expect(isPush("python3 - <<EOF\nprint('x')\nEOF\ngit push -u origin x")).toBe(true);
  });

  it('refuses a push that skips the hooks, and only that', () => {
    expect(skipsHooks('git push --no-verify origin x')).toBe(true);
    expect(skipsHooks('cd r && git push origin x --no-verify')).toBe(true);
    expect(skipsHooks('git push origin x')).toBe(false);
    expect(skipsHooks('git commit --no-verify -m x && git push')).toBe(false);
  });

  it('catches raw full-comment dumps of #3001 without catching bounded reads', () => {
    expect(isRawCoordDump('gh issue view 3001 --comments')).toBe(true);
    expect(isRawCoordDump('gh issue view 3001 -c')).toBe(true);
    expect(isRawCoordDump('gh api repos/tilakpatell/tilakpatell.com/issues/3001/comments --paginate')).toBe(true);
    expect(isRawCoordDump('gh issue view 3001 --json body')).toBe(false);
    expect(isRawCoordDump('node scripts/coord.mjs --area galaxy')).toBe(false);
    expect(isRawCoordDump('echo "gh issue view 3001 --comments"')).toBe(false);
  });
});
