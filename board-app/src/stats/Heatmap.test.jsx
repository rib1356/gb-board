import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent, within, act } from '@testing-library/react';
import Heatmap from './Heatmap';
import BoardStatsScreen from './BoardStatsScreen';
import { needsMapping } from '../lib/holdMap';

// The real rules, watched, so a test can count how often they run.
vi.mock('../lib/holdMap', async (importOriginal) => {
  const real = await importOriginal();
  return { ...real, needsMapping: vi.fn(real.needsMapping) };
});

const P = (id, holds, photo_url = 'photo-1') => ({ id, created_at: `2026-10-0${id}T00:00:00Z`, photo_url, holds });
const H = (x, y, type = 'hold') => ({ x, y, type });

const bands = () => within(screen.getByTestId('heat-legend')).getAllByTestId('heat-band').map((b) => b.textContent);

const loadPhoto = (width = 1000, height = 1000) => {
  const img = screen.getByRole('img', { name: 'Board heatmap' });
  Object.defineProperty(img, 'naturalWidth', { value: width, configurable: true });
  Object.defineProperty(img, 'naturalHeight', { value: height, configurable: true });
  fireEvent.load(img);
};

describe('Heatmap', () => {
  it('draws a glow for each spot once the photo has loaded', () => {
    const problems = [
      P('1', [H(0.2, 0.2), H(0.8, 0.8)]),
      P('2', [H(0.2, 0.2), H(0.5, 0.5)]),
    ];
    render(<Heatmap problems={problems} photoUrl="photo-1" />);
    expect(screen.queryAllByTestId('heat-spot')).toHaveLength(0);
    loadPhoto();
    expect(screen.queryAllByTestId('heat-spot')).toHaveLength(3);
    expect(bands()).toEqual(['1', '2']);
    expect(screen.getByTestId('heat-legend')).toHaveTextContent(/^Used by.*problems$/);
    expect(screen.getByText('No glow: never used as a handhold')).toBeInTheDocument();
  });

  it('shows just "1 problem" when no hold is used twice', () => {
    render(<Heatmap problems={[P('1', [H(0.1, 0.1), H(0.9, 0.9)])]} photoUrl="photo-1" />);
    loadPhoto();
    expect(screen.getAllByTestId('heat-spot')).toHaveLength(2);
    expect(bands()).toEqual(['1']);
    expect(screen.getByTestId('heat-legend')).toHaveTextContent(/problem$/);
  });

  it('colours holds by band, so 3 and 4 match but 2 and 3 differ', () => {
    // Four problems share the first hold, three the second, two the third.
    const problems = ['1', '2', '3', '4'].map((id, i) => P(id, [
      H(0.2, 0.2),
      ...(i < 3 ? [H(0.5, 0.5)] : []),
      ...(i < 2 ? [H(0.8, 0.8)] : []),
    ]));
    render(<Heatmap problems={problems} photoUrl="photo-1" />);
    loadPhoto();
    const [four, three, two] = screen.getAllByTestId('heat-spot').map((c) => c.getAttribute('fill'));
    expect(four).toBe(three);
    expect(three).not.toBe(two);
    expect(bands()).toEqual(['1', '2', '3–4']);
  });

  it('shows the bare photo when every hold is a foot', () => {
    render(<Heatmap problems={[P('1', [H(0.1, 0.1, 'foot'), H(0.9, 0.9, 'foot')])]} photoUrl="photo-1" />);
    loadPhoto();
    expect(screen.getByRole('img', { name: 'Board heatmap' })).toBeInTheDocument();
    expect(screen.queryAllByTestId('heat-spot')).toHaveLength(0);
    expect(screen.queryByTestId('heat-legend')).toBeNull();
    expect(screen.getByText('No glow: never used as a handhold')).toBeInTheDocument();
  });

  it('keeps glows round on a portrait photo', () => {
    render(<Heatmap problems={[P('1', [H(0.5, 0.5)])]} photoUrl="photo-1" />);
    loadPhoto(500, 1000);
    expect(screen.getByTestId('heat-spot').closest('svg')).toHaveAttribute('viewBox', '0 0 1000 2000');
    expect(screen.getByTestId('heat-spot')).toHaveAttribute('cy', '1000');
  });

  it('gives a hotter spot a different gradient from a cooler one', () => {
    const problems = [P('1', [H(0.2, 0.2), H(0.8, 0.8)]), P('2', [H(0.2, 0.2)])];
    render(<Heatmap problems={problems} photoUrl="photo-1" />);
    loadPhoto();
    const fills = screen.getAllByTestId('heat-spot').map((c) => c.getAttribute('fill'));
    expect(fills).toHaveLength(2);
    expect(fills[0]).not.toBe(fills[1]);
  });

  it('redraws from scratch when the board photo changes', () => {
    const props = { ticks: [], votes: [], climberCount: 1, today: '2026-10-22', onOpenProblem: () => {} };
    const old = [P('1', [H(0.5, 0.5)], 'photo-1')];
    const next = [P('2', [H(0.5, 0.5)], 'photo-2')];
    const { rerender } = render(<BoardStatsScreen {...props} problems={old} photoUrl="photo-1" />);
    loadPhoto();
    expect(screen.getAllByTestId('heat-spot')).toHaveLength(1);
    rerender(<BoardStatsScreen {...props} problems={next} photoUrl="photo-2" />);
    expect(screen.queryAllByTestId('heat-spot')).toHaveLength(0);
    loadPhoto();
    expect(screen.getAllByTestId('heat-spot')).toHaveLength(1);
  });

  it('ignores problems set on an older photo', () => {
    render(<Heatmap problems={[P('1', [H(0.5, 0.5)], 'photo-old')]} photoUrl="photo-1" />);
    loadPhoto();
    expect(screen.queryAllByTestId('heat-spot')).toHaveLength(0);
  });

  describe('hold search', () => {
    const jug = { id: 'jug', outline: { kind: 'shape', points: [[0.4, 0.4], [0.5, 0.4], [0.5, 0.5], [0.4, 0.5]] } };
    const ring = { id: 'ring', outline: { kind: 'circle', x: 0.8, y: 0.2, r: 0.03 } };
    const G = (id, grade, holds) => ({ ...P(id, holds), name: `Prob ${id}`, grade });
    const onJug = [
      G('1', 'V5', [H(0.42, 0.42)]),
      G('2', 'V3', [H(0.46, 0.46)]),
      G('3', 'V4', [H(0.44, 0.48)]),
    ];
    const wrapper = () => screen.getByRole('img', { name: 'Board heatmap' }).parentElement;
    const click = (x, y) => {
      const w = wrapper();
      w.getBoundingClientRect = () => ({ left: 0, top: 0, width: 1000, height: 1000, right: 1000, bottom: 1000 });
      fireEvent.click(w, { clientX: x * 1000, clientY: y * 1000 });
    };
    const setup = (props = {}) => {
      const fns = { onPickPoint: vi.fn(), onOpenProblem: vi.fn(), onSplitHold: vi.fn(() => Promise.resolve()), onMapHolds: vi.fn(() => Promise.resolve()) };
      render(<Heatmap problems={onJug} photoUrl="photo-1" outlines={[jug]} pickedPoint={null} {...fns} {...props} />);
      loadPhoto();
      return fns;
    };

    it('draws one glow for a hold tapped by three problems, and picking it reports the point', () => {
      const { onPickPoint } = setup();
      expect(screen.getAllByTestId('heat-spot')).toHaveLength(1);
      click(0.45, 0.45);
      expect(onPickPoint).toHaveBeenCalledWith({ x: 0.45, y: 0.45 });
    });

    it('does nothing on a click before the photo has loaded', () => {
      const onPickPoint = vi.fn();
      render(<Heatmap problems={onJug} photoUrl="photo-1" outlines={[jug]} pickedPoint={null} onPickPoint={onPickPoint} />);
      click(0.45, 0.45);
      expect(onPickPoint).not.toHaveBeenCalled();
    });

    it('highlights the picked outline and lists its problems, easiest first', () => {
      const { onOpenProblem } = setup({ pickedPoint: { x: 0.45, y: 0.45 } });
      expect(screen.getByTestId('hold-highlight').tagName.toLowerCase()).toBe('polygon');
      expect(screen.getByText('Used by 3 problems')).toBeInTheDocument();
      const rows = screen.getAllByRole('button').filter((b) => /^V\d/.test(b.textContent));
      expect(rows.map((r) => r.textContent)).toEqual(['V3Prob 2', 'V4Prob 3', 'V5Prob 1']);
      fireEvent.click(rows[0]);
      expect(onOpenProblem).toHaveBeenCalledWith('2');
    });

    it('rings a picked volume side', () => {
      const face = { volumeId: 'v1', faceId: 'f1', label: 'Vol', points: [] };
      const problems = [G('9', 'V2', [{ x: 0.2, y: 0.7, type: 'hold', face }])];
      setup({ problems, outlines: [], pickedPoint: { x: 0.2, y: 0.7 } });
      expect(screen.getByTestId('hold-highlight').tagName.toLowerCase()).toBe('circle');
      expect(screen.getByText('Used by 1 problem')).toBeInTheDocument();
    });

    it('says so for a mapped hold only a deleted problem used', () => {
      // Deleted problems never reach the heatmap, so the ring outline has no live taps.
      setup({ outlines: [jug, ring], pickedPoint: { x: 0.8, y: 0.2 } });
      expect(screen.getAllByTestId('heat-spot')).toHaveLength(1);
      expect(screen.getByTestId('hold-highlight').tagName.toLowerCase()).toBe('circle');
      expect(screen.getByText('No problems use this hold yet')).toBeInTheDocument();
    });

    it('clears the pick on empty wall or on the picked hold', () => {
      const { onPickPoint } = setup({ pickedPoint: { x: 0.45, y: 0.45 } });
      click(0.1, 0.9);
      expect(onPickPoint).toHaveBeenLastCalledWith(null);
      click(0.41, 0.49);
      expect(onPickPoint).toHaveBeenLastCalledWith(null);
      expect(onPickPoint).toHaveBeenCalledTimes(2);
    });

    it('offers "Wrong shape?" for a shape but not for a circle', () => {
      setup({ pickedPoint: { x: 0.45, y: 0.45 } });
      expect(screen.getByText('Wrong shape?')).toBeInTheDocument();
    });

    it('does not offer "Wrong shape?" for a round fallback', () => {
      const problems = [G('8', 'V1', [H(0.8, 0.2)])];
      setup({ problems, outlines: [ring], pickedPoint: { x: 0.8, y: 0.2 } });
      expect(screen.getByText('Used by 1 problem')).toBeInTheDocument();
      expect(screen.queryByText('Wrong shape?')).toBeNull();
    });

    it('cancels a split without calling anything', () => {
      const { onSplitHold } = setup({ pickedPoint: { x: 0.45, y: 0.45 } });
      fireEvent.click(screen.getByText('Wrong shape?'));
      expect(screen.getByText('Split into separate holds?')).toBeInTheDocument();
      fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
      expect(onSplitHold).not.toHaveBeenCalled();
      expect(screen.queryByText('Split into separate holds?')).toBeNull();
    });

    it('splits the hold once confirmed', () => {
      const { onSplitHold } = setup({ pickedPoint: { x: 0.45, y: 0.45 } });
      fireEvent.click(screen.getByText('Wrong shape?'));
      fireEvent.click(screen.getByRole('button', { name: 'Split' }));
      expect(onSplitHold).toHaveBeenCalledWith('jug');
    });

    it('shows "Map the holds" while a tap is uncovered, and not once all are covered', () => {
      const problems = [...onJug, G('4', 'V1', [H(0.1, 0.1)])];
      const { rerender } = render(<Heatmap problems={problems} photoUrl="photo-1" outlines={[jug]} onMapHolds={() => Promise.resolve()} />);
      loadPhoto();
      expect(screen.getByRole('button', { name: 'Map the holds' })).toBeInTheDocument();
      expect(screen.getByText('Best on a computer: this outlines every hold in one go.')).toBeInTheDocument();
      rerender(<Heatmap problems={problems} photoUrl="photo-1" outlines={[jug, { id: 'x', outline: { kind: 'circle', x: 0.1, y: 0.1, r: 0.03 } }]} onMapHolds={() => Promise.resolve()} />);
      expect(screen.queryByRole('button', { name: 'Map the holds' })).toBeNull();
    });

    it('works out whether to offer "Map the holds" only when its inputs change', () => {
      const props = { problems: onJug, photoUrl: 'photo-1', outlines: [jug], onMapHolds: () => Promise.resolve() };
      const { rerender } = render(<Heatmap {...props} pickedPoint={null} />);
      loadPhoto();
      const runs = needsMapping.mock.calls.length;
      expect(runs).toBeGreaterThan(0);
      rerender(<Heatmap {...props} pickedPoint={{ x: 0.45, y: 0.45 }} />);
      expect(screen.getByText('Used by 3 problems')).toBeInTheDocument();
      expect(needsMapping.mock.calls.length).toBe(runs);
    });

    it('shows progress while mapping', async () => {
      let report;
      let finish;
      const onMapHolds = vi.fn((cb) => { report = cb; return new Promise((r) => { finish = r; }); });
      render(<Heatmap problems={onJug} photoUrl="photo-1" outlines={[]} onMapHolds={onMapHolds} />);
      loadPhoto();
      fireEvent.click(screen.getByRole('button', { name: 'Map the holds' }));
      expect(onMapHolds).toHaveBeenCalledTimes(1);
      // No count until the run knows how many taps it has.
      expect(screen.getByText('Mapping holds…')).toBeInTheDocument();
      expect(screen.queryByText(/0 of 0/)).toBeNull();
      act(() => report({ done: 2, total: 5 }));
      expect(screen.getByText('Mapping holds… 2 of 5')).toBeInTheDocument();
      await act(async () => finish());
    });

    it('shows the error copy when mapping fails', async () => {
      const onMapHolds = vi.fn(() => Promise.reject(new Error('boom')));
      render(<Heatmap problems={onJug} photoUrl="photo-1" outlines={[]} onMapHolds={onMapHolds} />);
      loadPhoto();
      fireEvent.click(screen.getByRole('button', { name: 'Map the holds' }));
      expect(await screen.findByText("Couldn't finish mapping. Try again.")).toBeInTheDocument();
    });

    it('drops an open split prompt when a different hold is picked', () => {
      const jug2 = { id: 'jug2', outline: { kind: 'shape', points: [[0.6, 0.6], [0.7, 0.6], [0.7, 0.7], [0.6, 0.7]] } };
      const problems = [...onJug, G('5', 'V2', [H(0.65, 0.65)])];
      const props = { problems, photoUrl: 'photo-1', outlines: [jug, jug2], onSplitHold: vi.fn() };
      const { rerender } = render(<Heatmap {...props} pickedPoint={{ x: 0.45, y: 0.45 }} />);
      loadPhoto();
      fireEvent.click(screen.getByText('Wrong shape?'));
      expect(screen.getByText('Split into separate holds?')).toBeInTheDocument();
      rerender(<Heatmap {...props} pickedPoint={{ x: 0.65, y: 0.65 }} />);
      expect(screen.queryByText('Split into separate holds?')).toBeNull();
      expect(screen.getByText('Wrong shape?')).toBeInTheDocument();
    });

    it('cannot split twice while a split is running', async () => {
      let finish;
      const onSplitHold = vi.fn(() => new Promise((r) => { finish = r; }));
      setup({ onSplitHold, pickedPoint: { x: 0.45, y: 0.45 } });
      fireEvent.click(screen.getByText('Wrong shape?'));
      fireEvent.click(screen.getByRole('button', { name: 'Split' }));
      expect(screen.queryByRole('button', { name: 'Split' })).toBeNull();
      expect(screen.queryByText('Wrong shape?')).toBeNull();
      expect(onSplitHold).toHaveBeenCalledTimes(1);
      await act(async () => finish());
    });

    it('shows an error and lets the user retry when a split fails', async () => {
      const onSplitHold = vi.fn(() => Promise.reject(new Error('boom')));
      setup({ onSplitHold, pickedPoint: { x: 0.45, y: 0.45 } });
      fireEvent.click(screen.getByText('Wrong shape?'));
      fireEvent.click(screen.getByRole('button', { name: 'Split' }));
      expect(await screen.findByText("Couldn't split that hold. Try again.")).toBeInTheDocument();
      fireEvent.click(screen.getByText('Wrong shape?'));
      fireEvent.click(screen.getByRole('button', { name: 'Split' }));
      expect(onSplitHold).toHaveBeenCalledTimes(2);
      await screen.findByText("Couldn't split that hold. Try again.");
    });
  });
});
