// Bucket List: Scoring engine
// Runs of four and Field Notes. The one place where symbol matching is defined.

import { GRID_ROWS, GRID_COLS, cardAt, toIndex } from './grid.js';

export const RUN_TYPES = ['habitat', 'diet'];
export const WILD = 'WILD';

// London cards use location / category in place of habitat / diet
export function getSymbol(card, type) {
  if (type === 'habitat') return card.habitat ?? card.location;
  return card.diet ?? card.category;
}

// A wild matches anything, including another wild
export function symbolsMatch(a, b) {
  return a === WILD || b === WILD || a === b;
}

// Do two cards match on the given symbol type, or on either if none is given?
export function cardsMatch(a, b, type) {
  if (type) return symbolsMatch(getSymbol(a, type), getSymbol(b, type));
  return RUN_TYPES.some(t => cardsMatch(a, b, t));
}

// Can these cards all count as the same symbol? (at most one distinct ordinary symbol)
export function shareSymbol(cards, type) {
  let first = null;
  for (const card of cards) {
    const symbol = getSymbol(card, type);
    if (symbol === WILD) continue;
    if (first !== null && symbol !== first) return false;
    first = symbol;
  }
  return true;
}

// Every window of four neighbouring cells in a row or column
const WINDOWS = [];
for (const [direction, dr, dc] of [['row', 0, 1], ['column', 1, 0]]) {
  for (let row = 0; row + 3 * dr < GRID_ROWS; row++) {
    for (let col = 0; col + 3 * dc < GRID_COLS; col++) {
      WINDOWS.push({ direction, cells: [0, 1, 2, 3].map(i => ({ row: row + i * dr, col: col + i * dc })) });
    }
  }
}

// One entry in runs per scoring window; symbol is 'WILD' if all four are wild
export function calculateRunScore(grid) {
  const runs = [];
  let habitatScore = 0;
  let dietScore = 0;

  for (const { direction, cells } of WINDOWS) {
    const cards = cells.map(c => grid[toIndex(c)]);
    if (cards.some(card => !card)) continue;
    for (const type of RUN_TYPES) {
      if (!shareSymbol(cards, type)) continue;
      const symbol = cards.map(card => getSymbol(card, type)).find(s => s !== WILD) ?? WILD;
      runs.push({ type, direction, cells: cells.map(c => ({ ...c })), symbol });
      if (type === 'habitat') habitatScore++;
      else dietScore++;
    }
  }

  return { habitatScore, dietScore, total: habitatScore + dietScore, runs };
}

// Field Notes: every row and column that has a card and whose cards are all ticked.
// Gaps are ignored.
export function getFieldNotesLines(grid, tickedIds) {
  const ticked = tickedIds instanceof Set ? tickedIds : new Set(tickedIds);
  const lines = [];

  for (const [kind, count, length, at] of [
    ['row', GRID_ROWS, GRID_COLS, (line, i) => ({ row: line, col: i })],
    ['column', GRID_COLS, GRID_ROWS, (line, i) => ({ row: i, col: line })],
  ]) {
    for (let index = 0; index < count; index++) {
      const cells = Array.from({ length }, (_, i) => at(index, i)).filter(c => cardAt(grid, c));
      if (cells.length && cells.every(c => ticked.has(cardAt(grid, c).id))) {
        lines.push({ kind, index, cells });
      }
    }
  }

  return lines;
}

export function calculateFieldNotesScore(grid, tickedIds) {
  return getFieldNotesLines(grid, tickedIds).length;
}

// Get highlighted cells for run visualization
// Returns array of { cellIndex, types: ['habitat', 'diet', or both] }
export function getHighlightedCells(grid) {
  const highlighted = new Map(); // cellIndex -> Set of types

  for (const run of calculateRunScore(grid).runs) {
    for (const cell of run.cells) {
      const index = toIndex(cell);
      if (!highlighted.has(index)) highlighted.set(index, new Set());
      highlighted.get(index).add(run.type);
    }
  }

  return Array.from(highlighted, ([cellIndex, types]) => ({ cellIndex, types: Array.from(types) }));
}

// Get preview of current score (for UI display during turn)
export function previewScore(grid, tickedCardIds = new Set()) {
  const runs = calculateRunScore(grid);
  const fieldNotes = calculateFieldNotesScore(grid, tickedCardIds);
  return {
    habitatScore: runs.habitatScore,
    dietScore: runs.dietScore,
    runTotal: runs.total,
    fieldNotesScore: fieldNotes,
    total: runs.total + fieldNotes,
  };
}
