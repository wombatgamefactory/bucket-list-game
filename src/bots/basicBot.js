// Bucket List: Medium AI Bot
// Strategy: take and place whatever scores now; otherwise do the least damage

import { greedyDraft, greedyPlace } from './common.js';

export const basicDraft = greedyDraft;

export function basicPlace(gameState, validCells) {
  return greedyPlace(gameState, validCells);
}
