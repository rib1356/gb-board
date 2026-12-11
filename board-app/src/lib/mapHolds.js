// Goes through every hand tap no outline covers yet, outlines its hold with
// SAM, applies the guards and saves each outline. Dependencies are injected
// so it runs without the model or the network.

import { maskToOutline, circleOutline } from './outline';
import { tapsToMap, holdForTap, checkOutline, FALLBACK_RADIUS } from './holdMap';

export async function mapHolds({
  boardId, photoUrl, problems, outlines, segment, addHold,
  onProgress, isCancelled = () => false, save = true,
}) {
  const segmenter = await segment.loadSegmenter();
  const embedding = await segment.computeEmbedding(segmenter, photoUrl);
  const aspect = embedding.height / embedding.width;
  const taps = tapsToMap(problems, photoUrl, outlines, aspect);

  const added = [];
  let done = 0;
  try {
    for (const tap of taps) {
      if (isCancelled()) return { added, cancelled: true };
      if (!holdForTap([...outlines, ...added], tap, aspect)) {
        const mask = await segment.maskAtPoint(segmenter, embedding, tap.x, tap.y);
        let outline = maskToOutline(mask, tap);
        if (!outline || checkOutline(outline, problems, photoUrl, aspect) !== 'ok') {
          outline = circleOutline(tap.x, tap.y, FALLBACK_RADIUS);
        }
        added.push(save
          ? await addHold(boardId, photoUrl, outline)
          : { id: `preview-${added.length + 1}`, outline });
      }
      done += 1;
      onProgress?.({ done, total: taps.length });
    }
  } catch (cause) {
    // Rows already saved must reach the caller, or a rerun would duplicate them.
    const err = new Error(cause?.message ?? 'Mapping holds failed', { cause });
    err.added = added;
    throw err;
  }
  return { added, cancelled: false };
}
