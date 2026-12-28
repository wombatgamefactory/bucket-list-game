// Bucket List: the grid.
// A grid is a 30-cell array, 6 wide by 5 tall, row-major, always normalised: the used
// rows start at row 0 and the used columns at column 0. A cell is { row, col } relative
// to that array; row -1 or col -1 means "grow up / left".

export const GRID_COLS = 6;
export const GRID_ROWS = 5;

export const emptyGrid = () => Array(GRID_COLS * GRID_ROWS).fill(null);
export const toIndex = ({ row, col }) => row * GRID_COLS + col;
export const toCell = index => ({ row: Math.floor(index / GRID_COLS), col: index % GRID_COLS });
export const neighbourCells = ({ row, col }) => [
  { row: row - 1, col }, { row: row + 1, col }, { row, col: col - 1 }, { row, col: col + 1 },
];

// The card at a cell, or null (also for cells outside the array)
export function cardAt(grid, { row, col }) {
  if (row < 0 || row >= GRID_ROWS || col < 0 || col >= GRID_COLS) return null;
  return grid[row * GRID_COLS + col] || null;
}

function extent(cells) {
  if (cells.length === 0) return { minRow: 0, minCol: 0, rows: 0, cols: 0 };
  const rows = cells.map(c => c.row);
  const cols = cells.map(c => c.col);
  const minRow = Math.min(...rows);
  const minCol = Math.min(...cols);
  return { minRow, minCol, rows: Math.max(...rows) - minRow + 1, cols: Math.max(...cols) - minCol + 1 };
}

const usedCells = grid => grid.flatMap((card, i) => (card ? [toCell(i)] : []));

export function gridBounds(grid) {
  const used = usedCells(grid);
  const { rows, cols } = extent(used);
  return { rows, cols, count: used.length };
}

// Would the used area still be at most 6 wide and 5 tall with a card in this cell?
export function fitsGrid(grid, cell) {
  const { rows, cols } = extent([...usedCells(grid), cell]);
  return rows <= GRID_ROWS && cols <= GRID_COLS;
}

// Empty cells that touch a card edge to edge and keep the grid within 6 x 5
export function validCellsFor(grid) {
  if (grid.every(card => !card)) return [{ row: 0, col: 0 }];
  const valid = [];
  for (let row = -1; row <= GRID_ROWS; row++) {
    for (let col = -1; col <= GRID_COLS; col++) {
      const cell = { row, col };
      if (cardAt(grid, cell)) continue;
      if (neighbourCells(cell).some(n => cardAt(grid, n)) && fitsGrid(grid, cell)) valid.push(cell);
    }
  }
  return valid;
}

// A new normalised grid with the card added. Pure: the given grid is not touched.
// Adjacency is not checked here (see getValidPlacementCells).
export function placeInGrid(grid, cell, card) {
  if (cardAt(grid, cell)) throw new Error('Cell is already filled');
  const entries = usedCells(grid).map(c => ({ ...c, card: cardAt(grid, c) }));
  entries.push({ row: cell.row, col: cell.col, card });
  const { minRow, minCol, rows, cols } = extent(entries);
  if (rows > GRID_ROWS || cols > GRID_COLS) throw new Error('Grid would be larger than 6 x 5');
  const next = emptyGrid();
  for (const e of entries) next[toIndex({ row: e.row - minRow, col: e.col - minCol })] = e.card;
  return next;
}
