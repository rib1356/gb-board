import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// The settings are read once, when the file loads, so each test loads it afresh.
const load = () => import('./boardConfig');

beforeEach(() => vi.resetModules());
afterEach(() => vi.unstubAllEnvs());

describe('boardConfig', () => {
  it("uses the site's own title and owner when they're set", async () => {
    vi.stubEnv('VITE_BOARD_TITLE', 'THE CAVE');
    vi.stubEnv('VITE_BOARD_OWNER', 'Sam');
    const { BOARD_TITLE, BOARD_OWNER } = await load();
    expect(BOARD_TITLE).toBe('THE CAVE');
    expect(BOARD_OWNER).toBe('Sam');
  });

  it('keeps the original board as it was when they are missing or blank', async () => {
    vi.stubEnv('VITE_BOARD_TITLE', '');
    vi.stubEnv('VITE_BOARD_OWNER', undefined);
    const { BOARD_TITLE, BOARD_OWNER } = await load();
    expect(BOARD_TITLE).toBe('THE BOARD');
    expect(BOARD_OWNER).toBe('Rob');
  });

  it('has the injury log unless it is turned off', async () => {
    vi.stubEnv('VITE_INJURY_LOG', undefined);
    const { INJURY_LOG } = await load();
    expect(INJURY_LOG).toBe(true);
  });

  it('has no injury log when the site turns it off', async () => {
    vi.stubEnv('VITE_INJURY_LOG', 'off');
    const { INJURY_LOG } = await load();
    expect(INJURY_LOG).toBe(false);
  });
});
