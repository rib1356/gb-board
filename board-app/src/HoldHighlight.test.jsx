import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import HoldHighlight from './HoldHighlight';
import { HOLD_COLORS, USUAL_HOLDS } from './lib/holdStyle';
import { recolourImage } from './lib/recolourImage';

vi.mock('./lib/recolourImage', () => ({ recolourImage: vi.fn() }));
const PINK_START = { ...USUAL_HOLDS, colours: { ...HOLD_COLORS, start: '#FF4FB0' } };

beforeEach(() => {
  vi.clearAllMocks();
  URL.revokeObjectURL = vi.fn();
});

describe('HoldHighlight', () => {
  it('shows the saved picture as it is on the usual look, however dim the photo', () => {
    render(<HoldHighlight src="p1.png" look={{ ...USUAL_HOLDS, dim: 40 }} />);
    expect(screen.getByTestId('hold-highlight')).toHaveAttribute('src', 'p1.png');
    expect(recolourImage).not.toHaveBeenCalled();
  });

  it('shows it in your colours, and tidies up after', async () => {
    recolourImage.mockResolvedValue('blob:mine');
    const { unmount } = render(<HoldHighlight src="p1.png" look={PINK_START} />);
    expect(screen.queryByTestId('hold-highlight')).not.toBeInTheDocument();
    expect(await screen.findByTestId('hold-highlight')).toHaveAttribute('src', 'blob:mine');
    expect(recolourImage).toHaveBeenCalledWith('p1.png', PINK_START);
    unmount();
    expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:mine');
  });

  it("falls back to the saved picture when it can't be redrawn", async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    recolourImage.mockRejectedValue(new Error('offline'));
    render(<HoldHighlight src="p1.png" look={PINK_START} />);
    expect(await screen.findByTestId('hold-highlight')).toHaveAttribute('src', 'p1.png');
  });
});
