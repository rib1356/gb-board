// Goes through every hand tap no outline strictly contains yet, outlines its
// hold with SAM, applies the guards and saves each outline. Dependencies are
// injected so it runs without the model or the network.

import { maskToOutline } from './outline';
import { tapsToMap, matchTap, outlineToSave } from './holdMap';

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
      // Only an outline that really contains the tap makes it done. One just
      // off a shape's edge gets its mask decoded: it may be a hold of its own.
      const { strict, near } = matchTap([...outlines, ...added], tap, aspect);
      if (!strict) {
        const mask = await segment.maskAtPoint(segmenter, embedding, tap.x, tap.y);
        const outline = outlineToSave(maskToOutline(mask, tap), near, tap, problems, photoUrl, aspect);
        if (outline) {
          added.push(save
            ? await addHold(boardId, photoUrl, outline)
            : { id: `preview-${added.length + 1}`, outline });
        }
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
