// What a placement has just scored, worked out by comparing the grid before and after.

import { calculateRunScore, getFieldNotesLines } from '../engine/scoring.js';
import { cardAt } from '../engine/grid.js';

const lineIndex = run => (run.direction === 'row' ? run.cells[0].row : run.cells[0].col);

function uniqueCells(lists) {
  const seen = new Map();
  for (const cell of lists.flat()) seen.set(`${cell.row},${cell.col}`, cell);
  return [...seen.values()];
}

// Returns [{ type: 'habitat' | 'diet' | 'notes', points, cells }] in the new grid's cells.
export function newAwards(before, after, tickedIds, placement) {
  const runKey = (grid, run) => `${run.type}:${run.cells.map(cell => cardAt(grid, cell).id).join('-')}`;
  const oldRuns = new Set(calculateRunScore(before).runs.map(run => runKey(before, run)));

  // Runs in the same line are shown together: filling a gap can score two at once
  const groups = new Map();
  for (const run of calculateRunScore(after).runs) {
    if (oldRuns.has(runKey(after, run))) continue;
    const key = `${run.type}:${run.direction}:${lineIndex(run)}`;
    if (!groups.has(key)) groups.set(key, { type: run.type, points: 0, lists: [] });
    const group = groups.get(key);
    group.points += 1;
    group.lists.push(run.cells);
  }

  // The grid may have shifted when the card was placed, and its line numbers with it
  const shift = { row: placement.shiftRows, column: placement.shiftCols };
  const oldLines = new Set(getFieldNotesLines(before, tickedIds).map(line => `${line.kind}:${line.index + shift[line.kind]}`));
  for (const line of getFieldNotesLines(after, tickedIds)) {
    if (oldLines.has(`${line.kind}:${line.index}`)) continue;
    // The very first card is a row and a column of its own: one "+2", not two badges on one card
    const key = line.cells.length === 1 ? 'notes:single' : `notes:${line.kind}:${line.index}`;
    if (!groups.has(key)) groups.set(key, { type: 'notes', points: 0, lists: [] });
    const group = groups.get(key);
    group.points += 1;
    group.lists.push(line.cells);
  }

  return [...groups.values()].map(({ type, points, lists }) => ({ type, points, cells: uniqueCells(lists) }));
}

// Scoring runs joined into lines, for the marks that stay on the board:
// [{ type, direction, from: cell, to: cell }]
export function runLines(grid) {
  const lines = new Map();
  for (const run of calculateRunScore(grid).runs) {
    const key = `${run.type}:${run.direction}:${lineIndex(run)}`;
    const from = run.cells[0];
    const to = run.cells[3];
    const line = lines.get(key);
    // Two runs in one line of six always overlap, so one mark per line is enough
    if (line) line.to = to;
    else lines.set(key, { type: run.type, direction: run.direction, from, to });
  }
  return [...lines.values()];
}
