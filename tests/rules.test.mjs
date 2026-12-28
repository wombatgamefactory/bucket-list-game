// Rules and engine contract
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createGame, cloneState, draftCard, placeCard, refreshMarket, getRefreshMatches,
  getValidPlacementCells, getWinner, getPlayerScore, getGameStatus, gridBounds, placeInGrid,
  UNTICKABLE,
} from '../src/engine/game.js';
import {
  calculateRunScore, calculateFieldNotesScore, getFieldNotesLines, getHighlightedCells,
} from '../src/engine/scoring.js';
import { AUSTRALIAN_BIRDS } from '../src/engine/cards.js';

let nextId = 1000;
// 'A' = habitat A and a diet of its own; 'W' = wild; 'A/x' sets both
function card(spec) {
  const id = nextId++;
  const [habitat, diet = `diet${id}`] = spec.split('/').map(s => (s === 'W' ? 'WILD' : s));
  return { id, habitat, diet };
}

// Rows of space-separated specs, '.' for a gap
function gridOf(...rows) {
  const grid = Array(30).fill(null);
  rows.forEach((row, r) => row.split(/\s+/).forEach((spec, c) => {
    if (spec !== '.') grid[r * 6 + c] = card(spec);
  }));
  return grid;
}
const total = (...rows) => calculateRunScore(gridOf(...rows)).total;
const column = specs => specs.split(' ');

function seeded(seed) {
  return () => {
    seed = (seed + 0x6D2B79F5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const humans = n => Array.from({ length: n }, () => ({ isHuman: true }));
const newGame = (n = 2, notes = 0, deck = 'australian', seed = 1) =>
  createGame(humans(n), notes, deck, { rng: seeded(seed) });
const cells = list => list.map(c => `${c.row},${c.col}`).sort();

// ---------- 1. Scoring ----------
test('scoring: four in a row or column scores 1, three or a gap scores 0', () => {
  assert.equal(total('A A A A'), 1);
  assert.equal(total(...column('A A A A')), 1);
  assert.equal(total('A A A'), 0);
  assert.equal(total('A A . A A'), 0);
});

test('scoring: overlapping windows, five in a row = 2, six = 3', () => {
  assert.equal(total('A A A A A'), 2);
  assert.equal(total('A A A A A A'), 3);
  assert.equal(total(...column('A A A A A')), 2);
});

test('scoring: wilds may sit together and serve the runs on both sides', () => {
  assert.equal(total('A A W B B B'), 1);
  assert.equal(total('W W A A'), 1);
  assert.equal(total('A A W W B B'), 2); // AAWW and WWBB
  assert.equal(total('A W A W'), 1);
  assert.equal(total('A W B A'), 0);
});

test('scoring: a window of four wilds scores 1, as the reference scorer does', () => {
  const result = calculateRunScore(gridOf('W W W W'));
  assert.equal(result.habitatScore, 1);
  assert.equal(result.runs[0].symbol, 'WILD');
});

test('scoring: habitat and diet are scored separately', () => {
  const both = calculateRunScore(gridOf('A/x A/x A/x A/x'));
  assert.deepEqual([both.habitatScore, both.dietScore, both.total], [1, 1, 2]);
  assert.equal(total('A/x B/x C/x D/x'), 1);
  // a habitat never matches a diet
  assert.equal(total('A/x A/y x/z A/w'), 0);
});

test('scoring: London cards use location and category', () => {
  const grid = Array(30).fill(null);
  for (let i = 0; i < 4; i++) grid[i] = { id: i, location: 'Viewpoints', category: i < 2 ? 'Markets' : 'WILD' };
  const result = calculateRunScore(grid);
  assert.deepEqual([result.habitatScore, result.dietScore], [1, 1]);
});

test('scoring: run entries and highlighted cells', () => {
  const grid = gridOf('A A A A A');
  const { runs } = calculateRunScore(grid);
  assert.equal(runs.length, 2);
  assert.deepEqual(runs[1], {
    type: 'habitat', direction: 'row', symbol: 'A',
    cells: [1, 2, 3, 4].map(col => ({ row: 0, col })),
  });
  assert.deepEqual(getHighlightedCells(grid),
    [0, 1, 2, 3, 4].map(cellIndex => ({ cellIndex, types: ['habitat'] })));
});

// Written separately from the engine: strings of symbols, four letters at a time
function plainScore(grid) {
  const rows = [0, 1, 2, 3, 4].map(r => [0, 1, 2, 3, 4, 5].map(c => grid[r * 6 + c]));
  const cols = [0, 1, 2, 3, 4, 5].map(c => rows.map(row => row[c]));
  const score = { habitat: 0, diet: 0 };
  for (const line of [...rows, ...cols]) {
    for (let start = 0; start + 4 <= line.length; start++) {
      const four = line.slice(start, start + 4);
      if (four.includes(null)) continue;
      for (const [type, other] of [['habitat', 'location'], ['diet', 'category']]) {
        const kinds = new Set(four.map(x => x[type] || x[other]));
        kinds.delete('WILD');
        if (kinds.size < 2) score[type] += 1;
      }
    }
  }
  return score;
}

test('scoring: agrees with a plain four-card-window scorer on 5000 random grids', () => {
  const rng = seeded(7);
  const pick = list => list[Math.floor(rng() * list.length)];
  let scored = 0;
  for (let n = 0; n < 5000; n++) {
    const alphabet = pick([['A', 'B', 'WILD'], ['A', 'A', 'A', 'B', 'WILD'], ['A', 'WILD'], ['A', 'B', 'C', 'D', 'E', 'WILD']]);
    const fill = pick([0.6, 0.85, 1]);
    const london = rng() < 0.3;
    const grid = Array.from({ length: 30 }, (_, id) => {
      if (rng() > fill) return null;
      const a = pick(alphabet);
      const b = pick(alphabet);
      return london ? { id, location: a, category: b } : { id, habitat: a, diet: b };
    });
    const mine = plainScore(grid);
    const engine = calculateRunScore(grid);
    assert.deepEqual([engine.habitatScore, engine.dietScore], [mine.habitat, mine.diet], `grid ${n}`);
    assert.equal(engine.runs.length, engine.total);
    scored += engine.total;
  }
  assert.ok(scored > 5000, 'the random grids should hold plenty of runs');
});

// ---------- 2. Field Notes ----------
test('field notes: two ticked cards side by side score 3, gaps are ignored', () => {
  const grid = gridOf('A B');
  assert.equal(calculateFieldNotesScore(grid, new Set([grid[0].id, grid[1].id])), 3);
  const gappy = gridOf('A . . B');
  assert.equal(calculateFieldNotesScore(gappy, new Set([gappy[0].id, gappy[3].id])), 3);
});

test('field notes: one unticked card spoils its lines; empty lines never score', () => {
  const grid = gridOf('A B');
  assert.deepEqual(getFieldNotesLines(grid, new Set([grid[0].id])),
    [{ kind: 'column', index: 0, cells: [{ row: 0, col: 0 }] }]);
  assert.equal(calculateFieldNotesScore(Array(30).fill(null), new Set([1])), 0);
});

test('field notes: random ticks come from the whole deck of 100, not the cards in play', () => {
  const state = newGame(2, 30);
  const inPlay = new Set([...state.deck, ...state.market].map(c => c.id));
  const ticked = [...state.fieldNotes.tickedCardIds];
  assert.equal(ticked.length, 30);
  assert.ok(ticked.some(id => !inPlay.has(id)));
  assert.ok(ticked.filter(id => inPlay.has(id)).length < 30);
});

test('field notes: the Paradise Parrot can never be ticked, at random or by hand', () => {
  const [parrot] = UNTICKABLE.australian;
  assert.equal(AUSTRALIAN_BIRDS.find(c => c.id === parrot).name, 'Paradise Parrot');
  for (let seed = 1; seed <= 20; seed++) {
    const all = newGame(2, 100, 'australian', seed).fieldNotes.tickedCardIds;
    assert.equal(all.size, 99);
    assert.ok(!all.has(parrot));
  }
  const chosen = newGame(2, { ids: [parrot, 1, 2, 999] }).fieldNotes;
  assert.deepEqual([...chosen.tickedCardIds].sort(), [1, 2]);
  assert.equal(chosen.enabled, true);
  assert.equal(newGame(2, { ids: [parrot] }).fieldNotes.enabled, false);
  assert.equal(newGame(2, 100, 'london').fieldNotes.tickedCardIds.size, 100);
});

// ---------- 3. Market refresh ----------
function rigged(market, deckSize = 10) {
  const state = newGame(2);
  state.market = market.map(card);
  state.deck = Array.from({ length: deckSize }, (_, i) => card(`h${i}/d${i}`));
  // set the flag by the public path: place a card, so that market[4] is dealt
  state.gamePhase = 'place';
  state.pendingCard = card('z/z');
  state.market = state.market.slice(0, 4);
  state.deck.push(card(market[4]));
  placeCard(state, { row: 0, col: 0 });
  return state;
}

test('refresh: offered for three of one habitat or one diet, not two', () => {
  assert.equal(rigged(['A', 'A', 'A', 'B', 'C']).canRefreshMarket, true);
  assert.equal(rigged(['p/x', 'q/x', 'r/x', 's', 't']).canRefreshMarket, true);
  assert.equal(rigged(['A', 'A', 'B', 'B', 'C']).canRefreshMarket, false);
});

test('refresh: wild stars do not count, but a wild card\'s other symbol does', () => {
  assert.equal(rigged(['A', 'A', 'W', 'B', 'C']).canRefreshMarket, false);
  assert.equal(rigged(['W/y', 'W/z', 'W/q', 'B', 'C']).canRefreshMarket, false);
  assert.equal(rigged(['W/x', 'q/x', 'r/x', 's', 't']).canRefreshMarket, true);
  assert.deepEqual(getRefreshMatches(['W/x', 'q/x', 'r/x'].map(card)), [{ type: 'diet', symbol: 'x', count: 3 }]);
});

test('refresh: works for London location and category', () => {
  const london = (location, category) => ({ location, category });
  assert.equal(getRefreshMatches([london('a', 'b'), london('c', 'd'), london('e', 'f')]).length, 0);
  assert.equal(getRefreshMatches([london('a', 'b'), london('a', 'd'), london('a', 'f')]).length, 1);
});

test('refresh: needs five cards in the deck', () => {
  assert.equal(rigged(['A', 'A', 'A', 'B', 'C'], 5).canRefreshMarket, true);
  assert.equal(rigged(['A', 'A', 'A', 'B', 'C'], 4).canRefreshMarket, false);
});

test('refresh: the five go to the bottom of the deck, once a turn, before taking a card', () => {
  const state = rigged(['A', 'A', 'A', 'B', 'C'], 10);
  state.deck.slice(-3).forEach(c => { c.habitat = 'Z'; }); // the new five will match too
  const old = [...state.market];
  const deck = [...state.deck];
  refreshMarket(state);
  assert.deepEqual(state.market, deck.slice(-5).reverse());
  assert.deepEqual(state.deck, [...old, ...deck.slice(0, -5)]);
  assert.equal(state.canRefreshMarket, false);
  assert.equal(getRefreshMatches(state.market).length, 1);
  assert.throws(() => refreshMarket(state));

  const drafting = rigged(['A', 'A', 'A', 'B', 'C']);
  draftCard(drafting, 0);
  assert.equal(getGameStatus(drafting).canRefreshMarket, false);
  assert.throws(() => refreshMarket(drafting));
});

test('refresh: everyone still places exactly 20 cards', () => {
  const state = newGame(3, 0, 'british', 5);
  let refreshes = 0;
  while (!state.gameOver) {
    if (state.canRefreshMarket) { refreshMarket(state); refreshes++; }
    draftCard(state, 0);
    placeCard(state, getValidPlacementCells(state)[0]);
  }
  assert.ok(refreshes > 0);
  assert.deepEqual(state.players.map(p => gridBounds(p.grid).count), [20, 20, 20]);
});

// ---------- 4. Grid ----------
test('grid: the first card has one cell, the next go on any side', () => {
  const state = newGame();
  assert.deepEqual(getValidPlacementCells(state), [{ row: 0, col: 0 }]);
  draftCard(state, 0);
  placeCard(state, { row: 0, col: 0 });
  assert.deepEqual(cells(getValidPlacementCells(state, 0)), cells([
    { row: -1, col: 0 }, { row: 1, col: 0 }, { row: 0, col: -1 }, { row: 0, col: 1 }]));
  assert.deepEqual(getValidPlacementCells(state), [{ row: 0, col: 0 }]); // player 2
});

test('grid: never wider than 6 or taller than 5, and only edge to edge', () => {
  const state = newGame();
  state.players[0].grid = gridOf('A A A A A A');
  const wide = getValidPlacementCells(state);
  assert.ok(wide.every(c => c.col >= 0 && c.col <= 5 && Math.abs(c.row) === 1));
  assert.equal(wide.length, 12);
  state.players[0].grid = gridOf(...column('A A A A A'));
  const tall = getValidPlacementCells(state);
  assert.ok(tall.every(c => c.row >= 0 && c.row <= 4 && Math.abs(c.col) === 1));
  assert.equal(tall.length, 10);
  state.players[0].grid = gridOf('A');
  state.gamePhase = 'place';
  state.pendingCard = card('A');
  assert.throws(() => placeCard(state, { row: 1, col: 1 }));
  assert.throws(() => placeCard(state, { row: 0, col: 0 }));
  assert.throws(() => placeInGrid(gridOf('A A A A A A'), { row: 0, col: -1 }, card('A')));
});

test('grid: placing up or left re-normalises, records the shift, and is pure', () => {
  const state = newGame();
  const start = gridOf('A B');
  state.players[0].grid = start;
  draftCard(state, 0);
  const up = state.pendingCard;
  placeCard(state, { row: -1, col: 1 });
  const grid = state.players[0].grid;
  assert.deepEqual([grid[1], grid[6], grid[7]], [up, start[0], start[1]]);
  assert.deepEqual(state.lastPlacement, { playerIndex: 0, cardId: up.id, row: 0, col: 1, shiftRows: 1, shiftCols: 0 });

  const left = card('C');
  const before = [...start];
  const next = placeInGrid(start, { row: 0, col: -1 }, left);
  assert.deepEqual(next.slice(0, 3), [left, start[0], start[1]]);
  assert.deepEqual(start, before);
  assert.deepEqual(gridBounds(next), { rows: 1, cols: 3, count: 3 });
  assert.deepEqual(gridBounds(Array(30).fill(null)), { rows: 0, cols: 0, count: 0 });
});

// ---------- 5. Ties ----------
function finished(grids, ticked) {
  const state = newGame(grids.length);
  grids.forEach((grid, i) => { state.players[i].grid = grid; });
  state.fieldNotes.tickedCardIds = new Set(ticked);
  state.gameOver = true;
  return state;
}

test('ties: most ticked cards in the grid wins, else the win is shared', () => {
  // both score 0: ticked cards sit beside unticked ones in every line
  const a = gridOf('A B', 'C D');
  const b = gridOf('E F', 'G H');
  const one = getWinner(finished([a, b], [b[0].id]));
  assert.deepEqual([one.players.map(p => p.id), one.score, one.isTie, one.tiebreak], [[1], 0, false, 'ticks']);
  const shared = getWinner(finished([a, b], [a[0].id, b[0].id]));
  assert.deepEqual([shared.players.map(p => p.id), shared.isTie, shared.tiebreak], [[0, 1], true, null]);
});

test('ties: points come first', () => {
  const runs = gridOf('A A A A A A');
  const ticks = gridOf('E F', 'G H');
  const result = getWinner(finished([runs, ticks], [ticks[0].id]));
  assert.deepEqual([result.players[0].id, result.score, result.tiebreak], [0, 3, null]);
  assert.equal(getWinner(newGame()), null);
});

// ---------- 6. Players and setup ----------
test('players: 1 to 5, with 20 cards each', () => {
  for (let n = 1; n <= 5; n++) {
    const state = newGame(n);
    assert.equal(state.deck.length + state.market.length, 20 * n);
    assert.equal(state.market.length, 5);
  }
  assert.throws(() => newGame(0));
  assert.throws(() => newGame(6));
});

test('setup: the shuffle follows options.rng and uses the whole deck', () => {
  const ids = s => [...s.deck, ...s.market].map(c => c.id);
  assert.deepEqual(ids(newGame(2, 0, 'australian', 3)), ids(newGame(2, 0, 'australian', 3)));
  assert.notDeepEqual(ids(newGame(2, 0, 'australian', 3)), ids(newGame(2, 0, 'australian', 4)));
  assert.equal(new Set(ids(newGame(5))).size, 100);
});

test('cloneState: an independent copy with the Set intact', () => {
  const state = newGame(2, 40);
  const copy = cloneState(state);
  assert.ok(copy.fieldNotes.tickedCardIds instanceof Set);
  assert.deepEqual(copy, state);
  draftCard(state, 0);
  placeCard(state, { row: 0, col: 0 });
  assert.equal(copy.market.length, 5);
  assert.equal(copy.gamePhase, 'draft');
  assert.ok(copy.players[0].grid.every(c => c === null));
});

test('getPlayerScore: runs plus field notes', () => {
  const state = finished([gridOf('A A A A')], []);
  state.fieldNotes.tickedCardIds = new Set(state.players[0].grid.filter(Boolean).map(c => c.id));
  assert.deepEqual(getPlayerScore(state, 0),
    { habitatScore: 1, dietScore: 0, runTotal: 1, fieldNotesScore: 5, total: 6 });
});
