import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, act } from '@testing-library/react';
import FitTitle from './FitTitle';

// jsdom lays nothing out, so say how wide the text is at full size, and the room it has.
const layOut = (text, room) => {
  vi.spyOn(HTMLElement.prototype, 'scrollWidth', 'get').mockReturnValue(text);
  vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(room);
};
afterEach(() => vi.restoreAllMocks());

describe('FitTitle', () => {
  it('stays full size when it fits', () => {
    layOut(118, 130);
    render(<FitTitle>THE BOARD</FitTitle>);
    expect(screen.getByRole('heading', { name: 'THE BOARD' })).toHaveStyle({ fontSize: '32px' });
  });

  it('shrinks a longer name to fit', () => {
    layOut(160, 121);
    render(<FitTitle>THE DUNGEON</FitTitle>);
    expect(screen.getByRole('heading')).toHaveStyle({ fontSize: '24px' });
  });

  it('never goes too small to read', () => {
    layOut(400, 121);
    render(<FitTitle>WWWWWWWWWWWWWW</FitTitle>);
    expect(screen.getByRole('heading')).toHaveStyle({ fontSize: '20px' });
  });

  it('fits again when the screen turns', () => {
    layOut(160, 121);
    render(<FitTitle>THE DUNGEON</FitTitle>);
    layOut(160, 400);
    act(() => { window.dispatchEvent(new Event('resize')); });
    expect(screen.getByRole('heading')).toHaveStyle({ fontSize: '32px' });
  });
});
