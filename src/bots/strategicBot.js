// Bucket List: Strategic AI Bot
// Core principle: Always extend sequences. Every placement should match a neighbor.
// Strategy adapts by game phase, but productivity always comes first.

import {
  getValidPlacementCells, tryPlacement, scoreGain, neighbourCards, isProductive,
  extensionCount, runLength, bestBy,
} from './common.js';
import { cardsMatch, getSymbol, RUN_TYPES, WILD } from '../engine/scoring.js';
import { gridBounds, toCell } from '../engine/grid.js';

function getGamePhase(totalCards, cardsPlaced) {
  const percentComplete = cardsPlaced / totalCards;
  if (percentComplete < 0.35) return 'early';
  if (percentComplete < 0.70) return 'mid';
  return 'late';
}

const isWildCard = card => RUN_TYPES.some(type => getSymbol(card, type) === WILD);

// Evaluate a placement on the core hierarchy
function evaluatePlacement(card, grid, cell, gamePhase) {
  const { after: testGrid, before, index } = tryPlacement(card, grid, cell);

  // ===== TIER 1: PRODUCTIVITY (Always prioritize) =====
  const productive = isProductive(card, before, index);
  if (!productive) {
    // Non-productive placement: only acceptable in early game for flexibility
    if (gamePhase === 'early') {
      // Prefer cells near the middle of the grid for future connectivity
      const { row, col } = toCell(index);
      const { rows, cols } = gridBounds(testGrid);
      const distance = Math.abs(row - (rows - 1) / 2) + Math.abs(col - (cols - 1) / 2);
      return 10 + (10 - distance); // Lower distance = higher score
    }
    // Mid/late game: non-productive is bad
    return -1000;
  }

  // ===== TIER 2: SEQUENCE QUALITY (Immediate > Imminent > Potential) =====
  const scoreDelta = scoreGain(before, testGrid);

  let baseScore = 500; // Start high for all productive placements

  // Immediate: completes a 4-run (+1 point now)
  if (scoreDelta > 0) {
    baseScore += 500 + (scoreDelta * 100);
    return baseScore;
  }

  // Imminent: creates a 3-run (will likely score next turn)
  // Check if this placement creates a sequence of length 3+
  let createsThreeRun = false;

  for (const neighbour of neighbourCards(before, index)) {
    for (const type of RUN_TYPES) {
      if (!cardsMatch(card, neighbour, type)) continue;
      const seqLen = runLength(testGrid, index, type);
      if (seqLen >= 3) {
        createsThreeRun = true;
        baseScore += 200 + (seqLen * 20);
      }
    }
  }

  // Potential: extends existing sequences (2-run)
  const extendedCount = neighbourCards(before, index).filter(n => cardsMatch(card, n)).length;
  baseScore += 100 + (extendedCount * 30);

  // ===== TIER 3: PHASE-SPECIFIC ADJUSTMENTS =====
  if (gamePhase === 'early') {
    // Early game: prefer flexibility (spread out)
    // Avoid densifying around one cluster
    const filledNeighbors = neighbourCards(before, index).length;
    if (filledNeighbors <= 1) {
      baseScore += 50; // Prefer cells with fewer neighbors (more spread)
    } else {
      baseScore -= 30; // Penalize adding to already-dense areas
    }
  } else if (gamePhase === 'late') {
    // Late game: prioritize sure wins
    // 3-runs are now critical
    if (createsThreeRun || extendedCount > 1) {
      baseScore += 100;
    }
  }

  // Wildcard bonus: versatile, worth a small premium
  if (isWildCard(card)) {
    baseScore += 10;
  }

  return baseScore;
}

function evaluateCardForDraft(card, grid, validCells, gamePhase) {
  const best = Math.max(...validCells.map(cell => evaluatePlacement(card, grid, cell, gamePhase)));
  // Wildcard draft bonus: always valuable
  return isWildCard(card) ? best + 20 : best;
}

export function strategicDraft(gameState) {
  const market = gameState.market;
  if (market.length === 0) {
    throw new Error('No cards in market');
  }

  const grid = gameState.players[gameState.currentPlayerIndex].grid;
  const gamePhase = getGamePhase(20, gridBounds(grid).count);
  const validCells = getValidPlacementCells(gameState);

  return bestBy(market.map((_, i) => i), i => [evaluateCardForDraft(market[i], grid, validCells, gamePhase)]);
}

export function strategicPlace(gameState, validCells) {
  const card = gameState.pendingCard;
  if (!card || validCells.length === 0) {
    throw new Error('Invalid placement state');
  }

  const grid = gameState.players[gameState.currentPlayerIndex].grid;
  const gamePhase = getGamePhase(20, gridBounds(grid).count);

  return bestBy(validCells, cell => [evaluatePlacement(card, grid, cell, gamePhase)]);
}
