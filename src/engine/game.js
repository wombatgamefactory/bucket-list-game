// Bucket List: Game Engine
// Pure game state and rules (no DOM, fully testable)

import { AUSTRALIAN_BIRDS, BRITISH_BIRDS, LONDON_TRAVEL } from './cards.js';
import { calculateRunScore, calculateFieldNotesScore, getSymbol, RUN_TYPES, WILD } from './scoring.js';
import { emptyGrid, gridBounds, placeInGrid, validCellsFor } from './grid.js';

export { gridBounds, placeInGrid };

// Cards that can never be ticked: the Paradise Parrot is extinct
export const UNTICKABLE = {
  australian: AUSTRALIAN_BIRDS.filter(card => card.name === 'Paradise Parrot').map(card => card.id),
};

const DECKS = { australian: AUSTRALIAN_BIRDS, british: BRITISH_BIRDS, london: LONDON_TRAVEL };

// Fisher-Yates, on a copy
function shuffle(items, rng) {
  const result = [...items];
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
}

// Create and initialize a new game.
// fieldNotes: a number (that many random ticks from the whole deck) or { ids: [...] }
// options.rng: a replacement for Math.random
export function createGame(playerConfigs, fieldNotes = 0, deckType = 'australian', options = {}) {
  // Validate input
  if (playerConfigs.length < 1 || playerConfigs.length > 5) {
    throw new Error('Game requires 1-5 players');
  }

  const rng = options.rng || Math.random;
  const cards = DECKS[deckType] || DECKS.australian;

  // Build the card deck: exactly 20 cards per player
  const gameDeck = shuffle(cards, rng).slice(0, 20 * playerConfigs.length);

  // Field Notes belong to the whole deck of 100, not just to the cards in this game
  const untickable = new Set(UNTICKABLE[deckType] || []);
  const tickable = cards.map(card => card.id).filter(id => !untickable.has(id));
  let ticked = [];
  if (typeof fieldNotes === 'number') {
    if (fieldNotes > 0) ticked = shuffle(tickable, rng).slice(0, fieldNotes);
  } else if (fieldNotes?.ids) {
    const wanted = new Set(fieldNotes.ids);
    ticked = tickable.filter(id => wanted.has(id));
  }
  const tickedCardIds = new Set(ticked);

  // Initialize players
  const players = playerConfigs.map((config, idx) => ({
    id: idx,
    name: config.name || `Player ${idx + 1}`,
    isHuman: config.isHuman !== false,
    aiDifficulty: config.aiDifficulty || null,
    grid: emptyGrid(),
    score: 0,
    fieldNotesScore: 0,
  }));

  // Create initial market (5 cards from deck)
  const market = [];
  for (let i = 0; i < 5 && gameDeck.length > 0; i++) {
    market.push(gameDeck.pop());
  }

  const gameState = {
    players,
    market,
    deck: gameDeck,
    currentPlayerIndex: 0,
    gamePhase: 'draft', // draft | place | gameover
    gameOver: false,
    turnsCompleted: 0,
    totalTurns: 20,
    pendingCard: null,
    lastPlacement: null,
    deckType,
    fieldNotes: {
      enabled: tickedCardIds.size > 0,
      tickedCardIds,
    },
    canRefreshMarket: false,
    marketRefreshed: false, // once a turn
  };

  updateMarketRefreshFlag(gameState);
  return gameState;
}

// A copy that shares nothing with the original; the Set of ticks stays a Set
export function cloneState(gameState) {
  return structuredClone(gameState);
}

// The symbols that three or more market cards share: [{ type, symbol, count }].
// Wild stars don't count; a wild card's other symbol does.
export function getRefreshMatches(market) {
  const matches = [];
  for (const type of RUN_TYPES) {
    const counts = new Map();
    for (const card of market) {
      const symbol = getSymbol(card, type);
      if (symbol !== WILD) counts.set(symbol, (counts.get(symbol) || 0) + 1);
    }
    for (const [symbol, count] of counts) {
      if (count >= 3) matches.push({ type, symbol, count });
    }
  }
  return matches;
}

// Update the canRefreshMarket flag based on current state
function updateMarketRefreshFlag(gameState) {
  gameState.canRefreshMarket =
    gameState.gamePhase === 'draft' &&
    !gameState.marketRefreshed &&
    gameState.deck.length >= 5 &&
    getRefreshMatches(gameState.market).length > 0;
}

// Refresh the market: the five go to the bottom of the deck, then five are dealt
export function refreshMarket(gameState) {
  if (!gameState.canRefreshMarket) {
    throw new Error('Cannot refresh market');
  }

  // The deck is drawn with pop(), so the bottom is the front of the array
  gameState.deck.unshift(...gameState.market);
  gameState.market = [];
  for (let i = 0; i < 5; i++) {
    gameState.market.push(gameState.deck.pop());
  }

  gameState.marketRefreshed = true;
  updateMarketRefreshFlag(gameState);
}

// Draft a card from the market
export function draftCard(gameState, cardIndex) {
  if (gameState.gamePhase !== 'draft') {
    throw new Error('Not in draft phase');
  }

  if (cardIndex < 0 || cardIndex >= gameState.market.length) {
    throw new Error('Invalid card index');
  }

  const card = gameState.market[cardIndex];
  gameState.pendingCard = card;
  gameState.market.splice(cardIndex, 1);
  gameState.gamePhase = 'place';
  updateMarketRefreshFlag(gameState);
}

// Cells where the player may place a card: [{ row, col }], row or col -1 meaning grow up / left
export function getValidPlacementCells(gameState, playerIndex = gameState.currentPlayerIndex) {
  return validCellsFor(gameState.players[playerIndex].grid);
}

// Place the pending card
export function placeCard(gameState, cell) {
  if (gameState.gamePhase !== 'place') {
    throw new Error('Not in place phase');
  }

  if (!gameState.pendingCard) {
    throw new Error('No pending card');
  }

  const valid = getValidPlacementCells(gameState);
  if (!cell || !valid.some(c => c.row === cell.row && c.col === cell.col)) {
    throw new Error('Invalid placement cell');
  }

  // Place the card; the grid is re-normalised, which may move the cards already there
  const player = gameState.players[gameState.currentPlayerIndex];
  const shiftRows = Math.max(0, -cell.row);
  const shiftCols = Math.max(0, -cell.col);
  player.grid = placeInGrid(player.grid, cell, gameState.pendingCard);
  gameState.lastPlacement = {
    playerIndex: gameState.currentPlayerIndex,
    cardId: gameState.pendingCard.id,
    row: cell.row + shiftRows,
    col: cell.col + shiftCols,
    shiftRows,
    shiftCols,
  };
  gameState.pendingCard = null;
  gameState.turnsCompleted += 1;

  // Refill market from deck
  while (gameState.market.length < 5 && gameState.deck.length > 0) {
    gameState.market.push(gameState.deck.pop());
  }

  // Check if game is over
  if (gameState.deck.length === 0 && gameState.market.length === 0) {
    gameState.gamePhase = 'gameover';
    gameState.gameOver = true;
    gameState.canRefreshMarket = false;
    calculateScores(gameState);
  } else {
    // Move to next player
    gameState.currentPlayerIndex = (gameState.currentPlayerIndex + 1) % gameState.players.length;
    gameState.gamePhase = 'draft';
    gameState.marketRefreshed = false;
    updateMarketRefreshFlag(gameState);
  }
}

// Calculate final scores
export function calculateScores(gameState) {
  for (const player of gameState.players) {
    const runs = calculateRunScore(player.grid);
    const fieldNotes = calculateFieldNotesScore(player.grid, gameState.fieldNotes.tickedCardIds);

    player.score = runs.total;
    player.fieldNotesScore = fieldNotes;
  }
}

// Utility: Get current game state summary for UI
export function getGameStatus(gameState) {
  const currentPlayer = gameState.players[gameState.currentPlayerIndex];
  return {
    phase: gameState.gamePhase,
    currentPlayer: currentPlayer.name,
    currentPlayerIsHuman: currentPlayer.isHuman,
    turnsCompleted: gameState.turnsCompleted,
    totalTurns: gameState.totalTurns,
    cardsInDeck: gameState.deck.length,
    cardsInMarket: gameState.market.length,
    canRefreshMarket: gameState.canRefreshMarket,
    gameOver: gameState.gameOver,
  };
}

// Utility: Get a player's current score preview
export function getPlayerScore(gameState, playerIndex) {
  const player = gameState.players[playerIndex];
  const runs = calculateRunScore(player.grid);
  const fieldNotes = calculateFieldNotesScore(player.grid, gameState.fieldNotes.tickedCardIds);

  return {
    habitatScore: runs.habitatScore,
    dietScore: runs.dietScore,
    runTotal: runs.total,
    fieldNotesScore: fieldNotes,
    total: runs.total + fieldNotes,
  };
}

// Highest score; a tie goes to the most ticked cards in the grid, then it is shared
export function getWinner(gameState) {
  if (!gameState.gameOver) {
    return null;
  }

  const results = gameState.players.map((player, idx) => ({
    player,
    score: getPlayerScore(gameState, idx).total,
    ticks: player.grid.filter(card => card && gameState.fieldNotes.tickedCardIds.has(card.id)).length,
  }));
  const score = Math.max(...results.map(r => r.score));
  const level = results.filter(r => r.score === score);
  const mostTicks = Math.max(...level.map(r => r.ticks));
  const winners = level.filter(r => r.ticks === mostTicks).map(r => r.player);

  return {
    players: winners,
    score,
    isTie: winners.length > 1,
    tiebreak: winners.length < level.length ? 'ticks' : null,
  };
}
