// Bucket List: what the computer players share. The rules themselves come from the engine.

import { calculateRunScore, cardsMatch, shareSymbol } from '../engine/scoring.js';
import { getValidPlacementCells } from '../engine/game.js';
import {
  cardAt, toIndex, toCell, neighbourCells, fitsGrid, placeInGrid, validCellsFor,
} from '../engine/grid.js';

export { getValidPlacementCells };

// Try a card in a cell. Placing can move the whole grid, so both grids returned are in
// the new coordinates: after (with the card), before (without), and the card's index.
export function tryPlacement(card, grid, cell) {
  const after = placeInGrid(grid, cell, card);
  const index = toIndex({ row: cell.row + Math.max(0, -cell.row), col: cell.col + Math.max(0, -cell.col) });
  const before = [...after];
  before[index] = null;
  return { after, before, index };
}

export function scoreGain(before, after) {
  return calculateRunScore(after).total - calculateRunScore(before).total;
}

export function neighbourCards(grid, index) {
  return neighbourCells(toCell(index)).map(c => cardAt(grid, c)).filter(Boolean);
}

// Neighbour matches, counting habitat and diet separately
export function extensionCount(card, grid, index) {
  return neighbourCards(grid, index).reduce(
    (sum, other) => sum + cardsMatch(card, other, 'habitat') + cardsMatch(card, other, 'diet'), 0);
}

export function isProductive(card, grid, index) {
  return neighbourCards(grid, index).some(other => cardsMatch(card, other));
}

// Empty spaces beside this one that could still be used
export function flexibility(after, index) {
  return neighbourCells(toCell(index)).filter(c => !cardAt(after, c) && fitsGrid(after, c)).length;
}

// Length of the matching cards running outwards from a card, in all four directions
function sequenceLength(grid, start, matchesWith) {
  let length = 1;
  for (const [dr, dc] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) {
    let { row, col } = toCell(start);
    for (;;) {
      row += dr;
      col += dc;
      const card = cardAt(grid, { row, col });
      if (!card || !cardsMatch(card, matchesWith)) break;
      length++;
    }
  }
  return length;
}

// How much a card that matches nothing beside it gets in the way
export function placementDamage(card, grid, index) {
  let damage = 0;
  for (const cell of neighbourCells(toCell(index))) {
    const other = cardAt(grid, cell);
    if (other && !cardsMatch(card, other)) damage += sequenceLength(grid, toIndex(cell), other);
  }
  return damage;
}

// Longest row or column stretch through this card that could still count as one symbol
export function runLength(grid, index, type) {
  const here = toCell(index);
  let best = 1;
  for (const [dr, dc] of [[0, 1], [1, 0]]) {
    const stretch = [cardAt(grid, here)];
    const at = i => cardAt(grid, { row: here.row + i * dr, col: here.col + i * dc });
    for (const step of [-1, 1]) {
      for (let i = step; at(i) && shareSymbol([...stretch, at(i)], type); i += step) stretch.push(at(i));
    }
    best = Math.max(best, stretch.length);
  }
  return best;
}

// The first entry with the highest key; keys are arrays compared left to right
export function bestBy(items, keyOf) {
  let best;
  let bestKey;
  for (const item of items) {
    const key = keyOf(item);
    const i = bestKey ? key.findIndex((v, k) => v !== bestKey[k]) : 0;
    if (!bestKey || (i >= 0 && key[i] > bestKey[i])) {
      best = item;
      bestKey = key;
    }
  }
  return best;
}

function productiveTries(card, grid, cells) {
  const isEmpty = grid.every(c => c === null);
  return cells
    .map(cell => ({ cell, ...tryPlacement(card, grid, cell) }))
    .filter(t => isEmpty || isProductive(card, t.before, t.index));
}

// Draft the card that can score the most at once (Medium, Hard and Expert)
export function greedyDraft(gameState) {
  const { market } = gameState;
  if (market.length === 0) throw new Error('No cards in market');
  const grid = gameState.players[gameState.currentPlayerIndex].grid;
  const cells = validCellsFor(grid);

  return bestBy(market.map((_, i) => i), i => {
    const gains = productiveTries(market[i], grid, cells).map(t => scoreGain(t.before, t.after));
    return [gains.length ? Math.max(...gains) : 0];
  });
}

// Place for points if a neighbour matches, else where it does least harm.
// The two tie-break functions are what tell Medium, Hard and Expert apart.
export function greedyPlace(gameState, validCells, tieBreak = () => 0, harmTieBreak = () => 0) {
  const card = gameState.pendingCard;
  if (!card || validCells.length === 0) throw new Error('Invalid placement state');
  const grid = gameState.players[gameState.currentPlayerIndex].grid;

  const productive = productiveTries(card, grid, validCells);
  if (productive.length) {
    return bestBy(productive, t => [scoreGain(t.before, t.after), tieBreak(card, t)]).cell;
  }

  const tries = validCells.map(cell => ({ cell, ...tryPlacement(card, grid, cell) }));
  return bestBy(tries, t => [-placementDamage(card, t.before, t.index), harmTieBreak(card, t)]).cell;
}
