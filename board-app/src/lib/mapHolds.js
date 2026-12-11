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
  for (const tap of taps) {
    if (isCancelled()) return { added, cancelled: true };
    if (!holdForTap([...outlines, ...added], tap, aspect)) {
      const mask = await segment.maskAtPoint(segmenter, embedding, tap.x, tap.y);
      let outline = maskToOutline(mask, tap);
      if (!outline || checkOutline(outline, problems, photoUrl, aspect) !== 'ok') {
        outline = circleOutline(tap.x, tap.y, FALLBACK_RADIUS);
      }
      try {
        added.push(save
          ? await addHold(boardId, photoUrl, outline)
          : { id: `preview-${added.length + 1}`, outline });
      } catch (cause) {
        const err = new Error(cause?.message ?? 'Saving a hold failed', { cause });
        err.added = added;
        throw err;
      }
    }
    done += 1;
    onProgress?.({ done, total: taps.length });
  }
  return { added, cancelled: false };
}
