// Bucket List: Hard AI Bot
// Strategy: as Medium, but between equal places take the one matching the most neighbours

import { greedyDraft, greedyPlace, extensionCount } from './common.js';

export const hardDraft = greedyDraft;

export function hardPlace(gameState, validCells) {
  return greedyPlace(gameState, validCells, (card, t) => extensionCount(card, t.before, t.index));
}
