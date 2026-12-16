import { describe, expect, it } from 'vitest';
import { createShip, damage } from '../../lib/capital/orders';
import { BOARDS, boardOf } from './deckDisplays';
import { readout } from './shipState';

describe('the consoles’ boards', () => {
  const whole = readout(createShip({ length: 1600 }));
  it('prints the ship’s systems, batteries, bay and helm, one board each', () => {
    expect(BOARDS).toEqual(['helm', 'systems', 'batteries', 'bay']);
    expect(boardOf('systems', whole).bars.map((b) => b.label)).toEqual(['SHIELDS', 'BRIDGE', 'ENGINES', 'HANGAR', 'SENSORS', 'TRACTOR']);
    expect(boardOf('systems', whole).bars.every((b) => b.share === 1 && b.state === 'ok')).toBe(true);
    expect(boardOf('batteries', whole).lines[0]).toBe('12 OF 12 BEARING');
    expect(boardOf('bay', whole).lines).toEqual(['BAY DOCKED', '1 OF 1 ABOARD']);
    expect(boardOf('helm', whole).dial).toEqual({ yaw: 0, pitch: 0, throttle: 0 });
    expect(boardOf('helm', whole).lines[1]).toBe('HOLDING STATION');
  });
  it('shows a hit: the system’s bar falls, a knocked-out one reads out, and the board turns red', () => {
    const hurt = readout(damage(damage(createShip({ length: 1600 }), 'engines', 70), 'sensors', 100));
    const board = boardOf('systems', hurt);
    expect(board.bars.find((b) => b.label === 'ENGINES')).toMatchObject({ state: 'low' });
    expect(board.bars.find((b) => b.label === 'SENSORS')).toMatchObject({ share: 0, state: 'out' });
    expect(board.lines[0]).toBe('BATTLE STATIONS');
    expect(board.tone).not.toBe(boardOf('systems', whole).tone);
  });
  it('never prints more battery rows than the board holds', () => {
    expect(boardOf('batteries', whole).bars.length).toBeLessThanOrEqual(12);
  });
});
