import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent, within, waitFor } from '@testing-library/react';
import SettingsScreen from './SettingsScreen';
import { HOLD_COLORS, USUAL_HOLDS } from '../lib/holdStyle';

function renderSettings(props = {}) {
  const all = {
    colours: { accent: 'orange', background: 'charcoal' }, onColours: vi.fn(), onResetColours: vi.fn(),
    holdLook: USUAL_HOLDS, onHoldLook: vi.fn(), onResetHoldLook: vi.fn(), photoUrl: 'photo.jpg',
    unlocked: false, onUnlock: vi.fn(), boardName: 'THE BOARD', onRename: vi.fn().mockResolvedValue(),
    hasPhoto: true, uploading: false, onPhotoUpload: vi.fn(), onVolumes: vi.fn(),
    moveCount: 0, hasMoved: false, onMoveProblems: vi.fn(), onSignOut: vi.fn(),
    ...props,
  };
  render(<SettingsScreen {...all} />);
  return all;
}

describe('SettingsScreen', () => {
  it('picks a main colour and a background, each on its own', () => {
    const { onColours } = renderSettings({ colours: { accent: 'teal', background: 'navy' } });
    const main = within(screen.getByRole('group', { name: 'Main colour' }));
    const backgrounds = within(screen.getByRole('group', { name: 'Background' }));
    expect(main.getByRole('button', { name: 'Teal' })).toHaveAttribute('aria-pressed', 'true');
    expect(main.getByRole('button', { name: 'Orange' })).toHaveAttribute('aria-pressed', 'false');
    expect(backgrounds.getByRole('button', { name: 'Navy' })).toHaveAttribute('aria-pressed', 'true');

    fireEvent.click(main.getByRole('button', { name: 'Lime' }));
    expect(onColours).toHaveBeenLastCalledWith({ accent: 'lime', background: 'navy' });
    fireEvent.click(backgrounds.getByRole('button', { name: 'Plum' }));
    expect(onColours).toHaveBeenLastCalledWith({ accent: 'teal', background: 'plum' });
  });

  it("offers the board's own colours back only once you've changed them", () => {
    const { onResetColours } = renderSettings({ colours: { accent: 'teal', background: 'charcoal' } });
    fireEvent.click(screen.getByRole('button', { name: "Back to the board's colours" }));
    expect(onResetColours).toHaveBeenCalled();
  });

  it("has nothing to put back while you're on the board's colours", () => {
    renderSettings();
    expect(screen.queryByRole('button', { name: "Back to the board's colours" })).not.toBeInTheDocument();
  });

  it('picks a colour for one hold type at a time', () => {
    const { onHoldLook } = renderSettings();
    fireEvent.click(within(screen.getByRole('group', { name: 'Start colour' })).getByRole('button', { name: 'Pink' }));
    expect(onHoldLook).toHaveBeenLastCalledWith({ ...USUAL_HOLDS, colours: { ...HOLD_COLORS, start: '#FF4FB0' } });
    fireEvent.click(screen.getByRole('button', { name: 'finish' }));
    fireEvent.click(within(screen.getByRole('group', { name: 'Finish colour' })).getByRole('button', { name: 'Red' }));
    expect(onHoldLook).toHaveBeenLastCalledWith({ ...USUAL_HOLDS, colours: { ...HOLD_COLORS, finish: '#F02D3A' } });
  });

  it('sets how solid the highlights are and how dark the photo is', () => {
    const { onHoldLook } = renderSettings();
    fireEvent.change(screen.getByRole('slider', { name: 'Highlight strength' }), { target: { value: '90' } });
    expect(onHoldLook).toHaveBeenLastCalledWith({ ...USUAL_HOLDS, strength: 90 });
    fireEvent.change(screen.getByRole('slider', { name: 'Darken the photo' }), { target: { value: '40' } });
    expect(onHoldLook).toHaveBeenLastCalledWith({ ...USUAL_HOLDS, dim: 40 });
    expect(screen.queryByRole('button', { name: 'Back to the usual holds' })).not.toBeInTheDocument();
  });

  it('puts the holds back to the usual look', () => {
    const { onResetHoldLook } = renderSettings({ holdLook: { ...USUAL_HOLDS, dim: 40 } });
    fireEvent.click(screen.getByRole('button', { name: 'Back to the usual holds' }));
    expect(onResetHoldLook).toHaveBeenCalled();
  });

  it('keeps board setup behind the password', () => {
    const { onUnlock } = renderSettings({ moveCount: 2 });
    expect(screen.queryByLabelText('New photo')).not.toBeInTheDocument();
    expect(screen.queryByLabelText('Board name')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Volumes|Move problems|Sign out/ })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Unlock board setup' }));
    expect(onUnlock).toHaveBeenCalled();
  });

  it('renames the board', async () => {
    const { onRename } = renderSettings({ unlocked: true });
    const name = screen.getByLabelText('Board name');
    expect(name).toHaveValue('THE BOARD');
    expect(name).toHaveAttribute('maxlength', '14');
    expect(screen.getByRole('button', { name: 'Save' })).toBeDisabled();
    fireEvent.change(name, { target: { value: 'The Cave' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    expect(onRename).toHaveBeenCalledWith('The Cave');
    expect(await screen.findByText('Saved')).toBeInTheDocument();
  });

  it("says so when the name doesn't save, and keeps what you typed", async () => {
    renderSettings({ unlocked: true, onRename: vi.fn().mockRejectedValue(new Error('offline')) });
    fireEvent.change(screen.getByLabelText('Board name'), { target: { value: 'The Cave' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    expect(await screen.findByRole('alert')).toHaveTextContent("Couldn't save the name");
    expect(screen.getByLabelText('Board name')).toHaveValue('The Cave');
    await waitFor(() => expect(screen.getByRole('button', { name: 'Save' })).toBeEnabled());
  });

  it("has no name to change when the board didn't load", () => {
    renderSettings({ unlocked: true, boardName: null });
    expect(screen.queryByLabelText('Board name')).not.toBeInTheDocument();
  });

  it('shows the setup tools once unlocked', () => {
    const { onVolumes, onMoveProblems, onSignOut } = renderSettings({ unlocked: true, moveCount: 2 });
    expect(screen.queryByRole('button', { name: 'Unlock board setup' })).not.toBeInTheDocument();
    expect(screen.getByLabelText('New photo')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Volumes' }));
    fireEvent.click(screen.getByRole('button', { name: 'Move problems · 2' }));
    fireEvent.click(screen.getByRole('button', { name: 'Sign out' }));
    expect(onVolumes).toHaveBeenCalled();
    expect(onMoveProblems).toHaveBeenCalled();
    expect(onSignOut).toHaveBeenCalled();
  });
});
