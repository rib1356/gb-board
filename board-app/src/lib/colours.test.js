import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// A board's starting colours are read once, when the file loads.
const load = () => import('./colours');

beforeEach(() => { vi.resetModules(); localStorage.clear(); });
afterEach(() => { vi.unstubAllEnvs(); document.documentElement.removeAttribute('style'); });

const lum = (hex) => {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
    .map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const contrast = (a, b) => {
  const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
};

describe('colours', () => {
  it("starts on the original board's orange and charcoal", async () => {
    const { loadColours, colourVars } = await load();
    expect(loadColours()).toEqual({ accent: 'orange', background: 'charcoal' });
    expect(colourVars(loadColours())).toEqual({
      '--accent': '#D9552B', '--accent-soft': '#D9552B22', '--accent-band': '#D9552B33', '--link': '#C08552',
      '--bg': '#17181A', '--bg-glass': '#17181Aee', '--card': '#232427', '--line': '#3A3B3E',
      '--line-soft': '#2A2B2E', '--sheet': '#1E1F22', '--raised': '#2B2C30', '--grid': '#34353A',
    });
  });

  it("starts on a board's own colours when its site sets them", async () => {
    vi.stubEnv('VITE_BOARD_COLOUR', ' Teal');
    vi.stubEnv('VITE_BOARD_BACKGROUND', 'navy');
    const { loadColours } = await load();
    expect(loadColours()).toEqual({ accent: 'teal', background: 'navy' });
  });

  it("ignores a starting colour it doesn't know", async () => {
    vi.stubEnv('VITE_BOARD_COLOUR', 'beige');
    const { loadColours } = await load();
    expect(loadColours().accent).toBe('orange');
  });

  it('remembers what you pick, and goes back to the board\'s own on reset', async () => {
    vi.stubEnv('VITE_BOARD_COLOUR', 'teal');
    const { loadColours, saveColours, resetColours } = await load();
    saveColours({ accent: 'pink', background: 'plum' });
    expect(loadColours()).toEqual({ accent: 'pink', background: 'plum' });
    expect(resetColours()).toEqual({ accent: 'teal', background: 'charcoal' });
    expect(loadColours()).toEqual({ accent: 'teal', background: 'charcoal' });
  });

  it('falls back when what was saved is broken or gone from the list', async () => {
    const { loadColours } = await load();
    localStorage.setItem('board-app:colours', 'not json');
    expect(loadColours()).toEqual({ accent: 'orange', background: 'charcoal' });
    localStorage.setItem('board-app:colours', 'null');
    expect(loadColours()).toEqual({ accent: 'orange', background: 'charcoal' });
    localStorage.setItem('board-app:colours', JSON.stringify({ accent: 'beige', background: 'navy' }));
    expect(loadColours()).toEqual({ accent: 'orange', background: 'navy' });
  });

  it('still works when the browser blocks storage', async () => {
    const { loadColours, saveColours } = await load();
    const get = vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => { throw new Error('blocked'); });
    const set = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('blocked'); });
    expect(loadColours()).toEqual({ accent: 'orange', background: 'charcoal' });
    expect(() => saveColours({ accent: 'pink', background: 'plum' })).not.toThrow();
    get.mockRestore(); set.mockRestore();
  });

  it('puts them on the page', async () => {
    const { applyColours } = await load();
    applyColours({ accent: 'lime', background: 'navy' });
    expect(document.documentElement.style.getPropertyValue('--accent')).toBe('#B5D33D');
    expect(document.documentElement.style.getPropertyValue('--bg')).toBe('#111827');
  });

  it('stays readable whichever two you put together', async () => {
    const { ACCENTS, BACKGROUNDS, colourVars } = await load();
    const INK = '#17181A'; // the dark text on a button
    for (const a of ACCENTS) {
      expect(contrast(a.hex, INK), `${a.name} button`).toBeGreaterThanOrEqual(4);
      for (const b of BACKGROUNDS) {
        const v = colourVars({ accent: a.id, background: b.id });
        // The original orange on a charcoal card is 3.9.
        expect(contrast(v['--accent'], v['--card']), `${a.name} on ${b.name}`).toBeGreaterThanOrEqual(3.5);
        expect(contrast(v['--link'], v['--bg']), `${a.name} link on ${b.name}`).toBeGreaterThanOrEqual(4.5);
      }
    }
    for (const b of BACKGROUNDS) expect(contrast('#8b8d91', b.card), `grey text on ${b.name}`).toBeGreaterThanOrEqual(4);
  });
});
