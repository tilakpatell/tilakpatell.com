import { describe, expect, it, vi } from 'vitest';
import { createSocialSession } from './socialSession';

function fixture() {
  const actor = { key: 'local:one', spec: { name: 'Keeper' } };
  let aimed = actor;
  let allowed = true;
  const options = [{ intent: 'work', label: 'Ask about their day' }];
  const life = { socialOptions: vi.fn(() => options), engage: vi.fn(() => true), social: vi.fn(() => ({ who: 'Keeper', text: 'Working.' })) };
  const emit = vi.fn();
  const onOpen = vi.fn();
  const onClose = vi.fn();
  const onReply = vi.fn();
  const session = createSocialSession({ life, target: () => aimed ? { kind: 'talk', actor: aimed } : null, context: () => ({ zone: null }), allowed: () => allowed, emit, onOpen, onClose, onReply });
  return { session, actor, life, emit, onOpen, onClose, onReply, aim: (a) => { aimed = a; }, allow: (v) => { allowed = v; } };
}

describe('deliberate conversation session', () => {
  it('offers without engaging and speaks only after a validated deliberate choice', () => {
    const f = fixture();
    f.session.update();
    expect(f.life.engage).not.toHaveBeenCalled();
    expect(f.emit).toHaveBeenCalledWith(expect.objectContaining({ type: 'socialOffer', person: { key: f.actor.key, name: 'Keeper' } }));
    expect(f.session.open()).toBe(true);
    expect(f.onOpen).toHaveBeenCalledOnce();
    expect(f.session.choose('work', f.actor.key)).toBe(true);
    expect(f.onReply).toHaveBeenCalledWith(f.actor, { who: 'Keeper', text: 'Working.' });
    expect(f.session.active).toBe(false);
    expect(f.onClose).toHaveBeenCalledOnce();
  });
  it('cannot redirect an old panel to a different person or spend a hidden option', () => {
    const f = fixture();
    f.session.open();
    expect(f.session.choose('apologise', f.actor.key)).toBe(false);
    f.aim({ key: 'other', spec: {} });
    expect(f.session.choose('work', f.actor.key)).toBe(false);
    expect(f.life.social).not.toHaveBeenCalled();
  });
  it('revalidates danger, range and presence while the world continues', () => {
    const f = fixture();
    f.session.open();
    f.life.socialOptions.mockReturnValue([]);
    f.session.update();
    expect(f.session.active).toBe(false);
    expect(f.life.social).not.toHaveBeenCalled();
    f.allow(false);
    expect(f.session.open()).toBe(false);
  });
  it('never allows a queued attack to open or submit a conversation', () => {
    const f = fixture();
    f.session.open();
    f.allow(false);
    expect(f.session.choose('work', f.actor.key)).toBe(false);
    expect(f.life.social).not.toHaveBeenCalled();
    expect(f.session.open()).toBe(false);
  });
  it('does not renew attention by reopening an already open panel', () => {
    const f = fixture();
    f.session.open();
    expect(f.session.open()).toBe(false);
    expect(f.life.engage).toHaveBeenCalledOnce();
    f.session.close();
    expect(f.session.choose('work', f.actor.key)).toBe(false);
  });
});
