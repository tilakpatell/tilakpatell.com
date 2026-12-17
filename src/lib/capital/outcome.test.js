import { describe, expect, it } from 'vitest';
import { createSystems, hit } from './systems';
import { createOutcome, ENDS, ENGAGE, refusal, shipLost, stepOutcome, systemChanges } from './outcome';

const at = (x) => [x, 0, 0];
const step = (state, facts) => stepOutcome(state, { t: 0, dt: 0.1, at: [0, 0, 0], capitals: [], lost: null, ...facts });
const allOut = () => Object.keys(createSystems()).reduce((s, id) => hit(s, id, 1000), createSystems());

describe('when the flown ship is lost', () => {
  it('is lost with two of three hull sections broken, and not with one', () => {
    expect(shipLost({ systems: createSystems(), broken: ['section-fore'], sections: 3 })).toBe(null);
    expect(shipLost({ systems: createSystems(), broken: ['section-fore', 'section-aft'], sections: 3 })).toBe('sections');
  });

  it('is lost with every core system out at once, and not while one still works', () => {
    expect(shipLost({ systems: allOut() })).toBe('systems');
    const one = { ...allOut(), engines: { health: 10, max: 100, out: false } };
    expect(shipLost({ systems: one })).toBe(null);
  });

  it('counts a battery out as no core system', () => {
    const s = hit(createSystems({ batteries: ['a'] }), 'battery:a', 1000);
    expect(shipLost({ systems: s })).toBe(null);
  });
});

describe('the engagement’s phase', () => {
  it('is quiet with nobody in sight, approach once a capital is, exchange once one is in range', () => {
    let s = createOutcome();
    let r = step(s, { capitals: [{ id: 'a', at: at(ENGAGE.sight + 1), state: 'fighting' }] });
    expect(r.state.phase).toBe('quiet');
    expect(r.events).toEqual([]);
    r = step(r.state, { t: 1, capitals: [{ id: 'a', at: at(ENGAGE.sight - 1), state: 'fighting' }] });
    expect(r.state.phase).toBe('approach');
    expect(r.events).toEqual([{ type: 'phase', t: 1, from: 'quiet', to: 'approach' }]);
    r = step(r.state, { t: 2, capitals: [{ id: 'a', at: at(ENGAGE.range - 1), state: 'fighting' }] });
    expect(r.state.phase).toBe('exchange');
    s = r.state;
    expect(s.end).toBe(null);
  });

  it('goes to decision once a capital stops fighting while another still does', () => {
    let r = step(createOutcome(), { capitals: [{ id: 'a', at: at(5000), state: 'fighting' }, { id: 'b', at: at(6000), state: 'fighting' }] });
    r = step(r.state, { t: 3, capitals: [{ id: 'b', at: at(6000), state: 'fighting' }] });
    expect(r.state.phase).toBe('decision');
    expect(r.events[0]).toMatchObject({ type: 'phase', from: 'exchange', to: 'decision' });
  });
});

describe('the end', () => {
  it('is won once no enemy capital is fighting in sight, saying how the last went', () => {
    let r = step(createOutcome(), { capitals: [{ id: 'a', at: at(5000), state: 'fighting' }] });
    r = step(r.state, { t: 9, capitals: [{ id: 'a', at: at(5000), state: 'struck' }] });
    expect(r.state.end).toEqual({ how: 'won', why: 'struck', t: 9 });
    expect(r.events).toContainEqual({ type: 'fight-end', t: 9, how: 'won', why: 'struck', ship: 'flown' });
    expect(r.state.phase).toBe('ended');
  });

  it('counts a capital gone from the battle as broken up, and one that withdrew as withdrawn', () => {
    const r = step(createOutcome(), { capitals: [{ id: 'a', at: at(5000), state: 'fighting' }] });
    expect(step(r.state, { capitals: [] }).state.end).toMatchObject({ how: 'won', why: 'broken' });
    expect(step(r.state, { capitals: [{ id: 'a', at: at(ENGAGE.sight + 10), state: 'withdrawn' }] }).state.end).toMatchObject({ how: 'won', why: 'withdrawn' });
  });

  it('is not won while a capital still fighting is only out of sight', () => {
    let r = step(createOutcome(), { capitals: [{ id: 'a', at: at(5000), state: 'fighting' }] });
    r = step(r.state, { capitals: [{ id: 'a', at: at(ENGAGE.sight + 10), state: 'fighting' }] });
    expect(r.state.end).toBe(null);
    expect(r.state.phase).toBe('quiet');
  });

  it('is not won before any enemy was ever seen', () => {
    expect(step(createOutcome(), { capitals: [] }).state.end).toBe(null);
  });

  it('is lost when the ship is lost, whatever the enemy', () => {
    const r = step(createOutcome(), { t: 4, lost: 'sections', capitals: [{ id: 'a', at: at(5000), state: 'fighting' }] });
    expect(r.state.end).toEqual({ how: 'lost', why: 'sections', t: 4 });
    expect(r.events.at(-1)).toEqual({ type: 'fight-end', t: 4, how: 'lost', why: 'sections', ship: 'flown' });
  });

  it('is broken off once the ship holds past the break-off range for long enough, and not sooner', () => {
    let r = step(createOutcome(), { capitals: [{ id: 'a', at: at(5000), state: 'fighting' }] });
    const far = [{ id: 'a', at: at(ENGAGE.breakOff + 1), state: 'fighting' }];
    // (the foe still fights: it is the ship that left)
    for (let i = 0; i < ENGAGE.hold / 0.5 - 1; i++) r = stepOutcome(r.state, { t: i, dt: 0.5, at: [0, 0, 0], capitals: far, lost: null });
    expect(r.state.end).toBe(null);
    r = stepOutcome(r.state, { t: 99, dt: 0.5, at: [0, 0, 0], capitals: far, lost: null });
    expect(r.state.end).toEqual({ how: 'broken-off', why: 'range', t: 99 });
  });

  it('starts the break-off clock again when the ship comes back in', () => {
    let r = step(createOutcome(), { capitals: [{ id: 'a', at: at(5000), state: 'fighting' }] });
    const far = [{ id: 'a', at: at(ENGAGE.breakOff + 1), state: 'fighting' }];
    r = stepOutcome(r.state, { t: 1, dt: ENGAGE.hold - 1, at: [0, 0, 0], capitals: far, lost: null });
    r = step(r.state, { capitals: [{ id: 'a', at: at(5000), state: 'fighting' }] });
    r = stepOutcome(r.state, { t: 2, dt: 2, at: [0, 0, 0], capitals: far, lost: null });
    expect(r.state.end).toBe(null);
  });

  it('ends once and stays ended', () => {
    let r = step(createOutcome(), { t: 1, lost: 'systems' });
    r = step(r.state, { t: 2, lost: null, capitals: [{ id: 'a', at: at(5000), state: 'fighting' }] });
    expect(r.state.end).toEqual({ how: 'lost', why: 'systems', t: 1 });
    expect(r.events).toEqual([]);
  });
});

describe('systems going out and coming back', () => {
  it('says each system that went out or came back, and nothing else', () => {
    const a = createSystems();
    const b = hit(hit(a, 'engines', 1000), 'sensors', 10);
    expect(systemChanges(a, b, { t: 3 })).toEqual([{ type: 'system-out', t: 3, ship: 'flown', side: 'ours', system: 'engines' }]);
    const c = { ...b, engines: { ...b.engines, health: 60, out: false } };
    expect(systemChanges(b, c, { t: 4 })).toEqual([{ type: 'system-back', t: 4, ship: 'flown', side: 'ours', system: 'engines' }]);
    expect(systemChanges(null, a)).toEqual([]);
  });
});

describe('what each end leaves true', () => {
  it('stands the ship down after a win or a break-off, with more crews on the repairs after a win', () => {
    expect(ENDS.won).toMatchObject({ fire: false, recall: true, crews: 4 });
    expect(ENDS['broken-off']).toMatchObject({ fire: false, recall: true, crews: 2 });
    expect(ENDS.lost).toMatchObject({ fire: false, recall: false, crews: 0 });
  });

  it('refuses every order of a lost ship but a launch, and that only while she can be left', () => {
    const end = { how: 'lost', why: 'sections', t: 10 };
    for (const type of ['course', 'target', 'attack', 'fire', 'land']) expect(refusal(end, type, 11)).toBe('lost');
    expect(refusal(end, 'launch', 10 + ENGAGE.abandon - 1)).toBe(null);
    expect(refusal(end, 'launch', 10 + ENGAGE.abandon)).toBe('lost');
  });

  it('refuses the guns once a fight is won or broken off, and nothing else', () => {
    const end = { how: 'won', why: 'struck', t: 0 };
    expect(refusal(end, 'fire', 1)).toBe('ended');
    expect(refusal(end, 'attack', 1)).toBe('ended');
    for (const type of ['course', 'target', 'launch', 'land']) expect(refusal(end, type, 1)).toBe(null);
    expect(refusal(null, 'fire', 1)).toBe(null);
  });
});

describe('the alarm an end leaves', () => {
  it('is the end’s alarm, standing down after its seconds, and red for good when lost', async () => {
    const { alarmAfter } = await import('./outcome');
    expect(alarmAfter(null, 5)).toBe(null);
    expect(alarmAfter({ how: 'won', t: 10 }, 10 + ENDS.won.standDown - 1)).toBe('alert');
    expect(alarmAfter({ how: 'won', t: 10 }, 10 + ENDS.won.standDown)).toBe('none');
    expect(alarmAfter({ how: 'broken-off', t: 0 }, 1)).toBe('alert');
    expect(alarmAfter({ how: 'lost', t: 0 }, 1e6)).toBe('red');
  });
});
