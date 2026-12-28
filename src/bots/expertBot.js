// Bucket List: Expert AI Bot
// Strategy: as Medium, but between equal places keep the most room to grow

import { greedyDraft, greedyPlace, flexibility } from './common.js';

export const expertDraft = greedyDraft;

export function expertPlace(gameState, validCells) {
  const room = (card, t) => flexibility(t.after, t.index);
  return greedyPlace(gameState, validCells, room, room);
}
