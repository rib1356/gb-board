import { describe, it, expect, beforeEach } from 'vitest';
import {
  HOLD_CHOICES, HOLD_COLORS, HOLD_TYPES, USUAL_HOLDS, isUsual, loadHoldStyle, pickHoldColour, recolourPixels, saveHoldStyle,
} from './holdStyle';

beforeEach(() => localStorage.clear());

const PINK = '#FF4FB0';

describe('the saved hold style', () => {
  it('is the usual look until you change it', () => {
    expect(loadHoldStyle()).toEqual(USUAL_HOLDS);
    expect(isUsual(loadHoldStyle())).toBe(true);
  });

  it('comes back as you left it', () => {
    const mine = { colours: { ...HOLD_COLORS, start: PINK }, strength: 90, dim: 40 };
    saveHoldStyle(mine);
    expect(loadHoldStyle()).toEqual(mine);
    expect(isUsual(mine)).toBe(false);
  });

  it('ignores anything it can\'t use', () => {
    localStorage.setItem('board-app:holds', '{nope');
    expect(loadHoldStyle()).toEqual(USUAL_HOLDS);
    localStorage.setItem('board-app:holds', JSON.stringify({ colours: { ...HOLD_COLORS, start: HOLD_COLORS.finish }, strength: 5, dim: 'lots' }));
    expect(loadHoldStyle()).toEqual(USUAL_HOLDS);
  });

  it('can be put back by hand: every usual colour is one of the choices', () => {
    for (const t of HOLD_TYPES) expect(HOLD_CHOICES.map((c) => c.hex)).toContain(HOLD_COLORS[t]);
  });
});

describe('pickHoldColour', () => {
  it('changes only that type', () => {
    expect(pickHoldColour(HOLD_COLORS, 'start', PINK)).toEqual({ ...HOLD_COLORS, start: PINK });
  });

  it('swaps with the type that already has it', () => {
    expect(pickHoldColour(HOLD_COLORS, 'start', HOLD_COLORS.finish))
      .toEqual({ ...HOLD_COLORS, start: HOLD_COLORS.finish, finish: HOLD_COLORS.start });
  });
});

describe('recolourPixels', () => {
  const style = { colours: { start: PINK, hold: '#2F7BFF', foot: '#FFD21F', finish: '#EDEAE3' }, strength: 65, dim: 0 };

  it('swaps every type, and its darker edge, and leaves the gaps clear', () => {
    const out = recolourPixels(new Uint8ClampedArray([
      0x2E, 0x6B, 0x3E, 166, // start
      0x23, 0xC6, 0xC1, 166, // hold, a touch off as a PNG gives it back
      21, 48, 28, 230, // start's edge
      0, 0, 0, 0,
    ]), style);
    expect([...out]).toEqual([
      255, 79, 176, 166,
      47, 123, 255, 166,
      115, 36, 79, 230,
      0, 0, 0, 0,
    ]);
  });

  it('makes the fill more solid, up to fully', () => {
    const at = (strength) => recolourPixels(new Uint8ClampedArray([0x2E, 0x6B, 0x3E, 166]), { ...style, strength })[3];
    expect(at(100)).toBe(255);
    expect(at(40)).toBe(102);
  });
});
