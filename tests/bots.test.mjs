// Computer players: every bot, deck and player count, and a short strength table
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createGame, draftCard, placeCard, getValidPlacementCells, getPlayerScore, getWinner, gridBounds,
} from '../src/engine/game.js';
import { randomDraft, randomPlace } from '../src/bots/randomBot.js';
import { basicDraft, basicPlace } from '../src/bots/basicBot.js';
import { hardDraft, hardPlace } from '../src/bots/hardBot.js';
import { expertDraft, expertPlace } from '../src/bots/expertBot.js';
import { strategicDraft, strategicPlace } from '../src/bots/strategicBot.js';

// The names the game uses for difficulty
const BOTS = {
  easy: [randomDraft, randomPlace],
  medium: [basicDraft, basicPlace],
  hard: [hardDraft, hardPlace],
  expert: [expertDraft, expertPlace],
  strategic: [strategicDraft, strategicPlace],
};
const DECKS = ['australian', 'british', 'london'];
const STRENGTH_GAMES = 150;

function seeded(seed) {
  return () => {
    seed = (seed + 0x6D2B79F5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function play(names, deck, seed, notes = 30) {
  Math.random = seeded(seed + 99991); // the Easy bot draws from Math.random
  const state = createGame(names.map(n => ({ isHuman: false, aiDifficulty: n })), notes, deck, { rng: seeded(seed) });
  while (!state.gameOver) {
    const [draft, place] = BOTS[state.players[state.currentPlayerIndex].aiDifficulty];
    draftCard(state, draft(state));
    placeCard(state, place(state, getValidPlacementCells(state)));
  }
  return state;
}

function assertLegal(grid, label) {
  const { rows, cols, count } = gridBounds(grid);
  assert.equal(count, 20, label);
  assert.ok(rows <= 5 && cols <= 6, label);
  const used = grid.flatMap((card, i) => (card ? [i] : []));
  assert.ok(used.some(i => i < 6) && used.some(i => i % 6 === 0), `${label}: not normalised`);
  assert.equal(new Set(used.map(i => grid[i].id)).size, 20, label);
  const seen = new Set([used[0]]);
  for (const i of seen) {
    for (const j of [i - 6, i + 6, i % 6 ? i - 1 : -1, i % 6 < 5 ? i + 1 : -1]) {
      if (grid[j]) seen.add(j);
    }
  }
  assert.equal(seen.size, 20, `${label}: not connected`);
}

test('every bot finishes every deck at 1-5 players with 20 legal cards each', () => {
  let seed = 1;
  for (const name of Object.keys(BOTS)) {
    for (const deck of DECKS) {
      for (let n = 1; n <= 5; n++) {
        const state = play(Array(n).fill(name), deck, seed++);
        state.players.forEach(p => assertLegal(p.grid, `${name} ${deck} ${n}p`));
        assert.ok(getWinner(state).players.length >= 1);
      }
    }
  }
});

test('strength: all five bots at one table, seats rotated, no Field Notes', () => {
  const names = Object.keys(BOTS);
  const tally = Object.fromEntries(names.map(n => [n, { points: 0, wins: 0 }]));
  for (let g = 0; g < STRENGTH_GAMES; g++) {
    const k = g % names.length;
    const seats = [...names.slice(k), ...names.slice(0, k)];
    const state = play(seats, DECKS[Math.floor(g / names.length) % DECKS.length], 1000 + g, 0);
    state.players.forEach((p, i) => { tally[seats[i]].points += getPlayerScore(state, i).total; });
    const { players } = getWinner(state);
    players.forEach(p => { tally[seats[p.id]].wins += 1 / players.length; });
  }
  console.log(`\nBot strength, ${STRENGTH_GAMES} five-player games over the three decks`);
  console.log('bot         average points   share of wins');
  for (const n of names) {
    const { points, wins } = tally[n];
    console.log(`${n.padEnd(12)}${(points / STRENGTH_GAMES).toFixed(2).padStart(10)}${`${(100 * wins / STRENGTH_GAMES).toFixed(0)}%`.padStart(16)}`);
  }
  for (const n of names.filter(x => x !== 'easy')) {
    assert.ok(tally[n].points > tally.easy.points * 1.5, `${n} should clearly beat Easy`);
  }
});
