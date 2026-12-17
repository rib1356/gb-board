// The app on a board with VITE_INJURY_LOG=off: the login still guards the board
// setup tools, but there's no sign of the injury log.
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor, act } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

vi.mock('./lib/boardConfig', () => ({
  BOARD_TITLE: 'THE CAVE', BOARD_OWNER: 'Sam', INJURY_LOG: false, BOARD_COLOUR: 'teal', BOARD_BACKGROUND: 'navy',
}));
vi.mock('./lib/supabaseClient', () => ({ supabase: {}, tweaksSupabase: {} }));
vi.mock('./lib/board');
vi.mock('./lib/tweaks', async (importOriginal) => ({
  ...(await importOriginal()),
  getTweaksSession: vi.fn(), signInToTweaks: vi.fn(), listInjuries: vi.fn(), listCheckins: vi.fn(),
}));
vi.mock('./lib/segment', () => ({ loadSegmenter: vi.fn().mockRejectedValue(new Error('not in tests')) }));

import * as board from './lib/board';
import { getTweaksSession, signInToTweaks, listInjuries, listCheckins } from './lib/tweaks';
import { LONG_PRESS_MS } from './tweaks/useLongPress';
import App from './App';

beforeEach(() => {
  vi.clearAllMocks();
  localStorage.clear();
  Object.entries(board).forEach(([name, fn]) => { if (name.startsWith('list')) fn.mockResolvedValue([]); });
  board.getOrCreateBoard.mockResolvedValue({ id: 'b1', name: 'Home Board', photo_url: 'https://cdn.example/b1.jpg' });
  getTweaksSession.mockResolvedValue({ user: { id: 'u1' } });
});

async function holdTitle() {
  const title = await screen.findByText('THE CAVE');
  fireEvent.pointerDown(title, { clientX: 5, clientY: 5, pointerId: 1 });
  await act(() => new Promise((resolve) => setTimeout(resolve, LONG_PRESS_MS + 20)));
  fireEvent.pointerUp(title, { clientX: 5, clientY: 5, pointerId: 1 });
  fireEvent.click(document.body);
}

describe('App with the injury log off', () => {
  it('shows only the board setup tools, and never asks for injuries', async () => {
    render(<App />);
    await holdTitle();
    expect(screen.getByRole('heading', { name: 'SETTINGS' })).toBeInTheDocument();
    expect(screen.getByLabelText('New photo')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Volumes' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Sign out' })).toBeInTheDocument();
    expect(screen.queryByText(/injur|tweak/i)).not.toBeInTheDocument();
    expect(listInjuries).not.toHaveBeenCalled();
    expect(listCheckins).not.toHaveBeenCalled();
  });

  it('asks for the password without a word about injuries', async () => {
    getTweaksSession.mockResolvedValue(null);
    signInToTweaks.mockResolvedValue(true);
    render(<App />);
    const user = userEvent.setup();
    await holdTitle();
    expect(screen.getByRole('dialog', { name: 'Board password' })).toBeInTheDocument();
    expect(screen.queryByText(/injur|tweak/i)).not.toBeInTheDocument();
    await user.type(screen.getByLabelText('Password'), 'hunter2');
    await user.click(screen.getByRole('button', { name: 'Unlock' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(screen.getByRole('heading', { name: 'SETTINGS' })).toBeInTheDocument();
  });

  it('goes back to Settings from Volumes', async () => {
    render(<App />);
    const user = userEvent.setup();
    await holdTitle();
    await user.click(screen.getByRole('button', { name: 'Volumes' }));
    await user.click(await screen.findByRole('button', { name: 'Settings' }));
    expect(screen.getByRole('heading', { name: 'SETTINGS' })).toBeInTheDocument();
  });

  it('has no injury log in the menu, even signed in', async () => {
    render(<App />);
    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: 'Menu' }));
    expect(screen.getByRole('button', { name: 'Settings' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /injur/i })).not.toBeInTheDocument();
  });

  it("starts on the board's own colours", () => {
    render(<App />);
    expect(document.documentElement.style.getPropertyValue('--accent')).toBe('#2BB8AE');
    expect(document.documentElement.style.getPropertyValue('--bg')).toBe('#111827');
  });
});
