import { BOARD_TITLE } from './boardConfig';

// What the database calls a board nobody has named yet. It isn't shown: the
// site's own title is, until someone picks a name in Settings.
const UNNAMED = 'Home Board';

// The most letters that fit beside New problem on a small phone (see FitTitle).
export const MAX_NAME = 14;

export function boardTitle(board) {
  const name = board?.name?.trim();
  return name && name !== UNNAMED ? name.toUpperCase() : BOARD_TITLE;
}

// Saved in capitals, as it's shown, which also keeps a board really called
// "Home Board" apart from one with no name. Cleared, it's unnamed again.
export function nameToSave(typed) {
  return typed.trim().replace(/\s+/g, ' ').toUpperCase() || UNNAMED;
}
