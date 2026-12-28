// Bucket List: the flow of the game, from the start page to the end screen.

import { cloneState, createGame, draftCard, getValidPlacementCells, getWinner, placeCard, refreshMarket } from '../engine/game.js';
import { TableView } from './board.js';
import { renderEndScreen } from './end-screen.js';
import { renderSetup } from './setup.js';
import { openRules } from './rules-dialog.js';
import { openDialog } from './dialog.js';
import { newAwards } from './awards.js';
import { cardImage } from './symbols.js';
import { DIFFICULTIES, titlePage } from './decks.js';
import { wait } from './dom.js';
import { randomDraft, randomPlace } from '../bots/randomBot.js';
import { basicDraft, basicPlace } from '../bots/basicBot.js';
import { hardDraft, hardPlace } from '../bots/hardBot.js';
import { expertDraft, expertPlace } from '../bots/expertBot.js';
import { strategicDraft, strategicPlace } from '../bots/strategicBot.js';

const BOTS = {
  easy: [randomDraft, randomPlace],
  medium: [basicDraft, basicPlace],
  hard: [hardDraft, hardPlace],
  expert: [expertDraft, expertPlace],
  strategic: [strategicDraft, strategicPlace],
};

// A computer player's turn, in ms: look at the market, point at a card, fly it over, pause
const THINK = 250;
const POINT = 280;
const SETTLE = 120;

const app = document.getElementById('app');
const seedText = new URLSearchParams(location.search).get('seed');

const track = (...args) => window.gtag?.(...args);

// ?seed=123 makes a game repeatable, for testing (mulberry32)
function seededRandom(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

let state = null;
let beforeDraft = null; // the state before the pending card was taken, for Cancel
let table = null;
let endScreen = null;
let config = null;
let startedAt = 0;
let session = 0;        // goes up when a game is left, so its timers stop

function clearScreen() {
  session += 1;
  table?.destroy();
  endScreen?.destroy();
  table = null;
  endScreen = null;
}

function showSetup() {
  clearScreen();
  renderSetup(app, { onStart: startGame, last: config });
}

// config: see setup.js. fieldNotes may be a number or { ids: [...] }.
function startGame(newConfig) {
  clearScreen();
  config = newConfig;
  const { playerConfigs, fieldNotes = 0, deck = 'australian' } = config;
  const options = seedText ? { rng: seededRandom(Number(seedText)) } : {};
  state = createGame(playerConfigs, fieldNotes, deck, options);
  startedAt = Date.now();
  titlePage(deck);

  const computers = playerConfigs.filter(p => !p.isHuman);
  track('event', 'game_start', {
    player_count: playerConfigs.length,
    ai_players: computers.length,
    ai_difficulties: computers.map(p => p.aiDifficulty).join(','),
    field_notes_enabled: state.fieldNotes.enabled,
    deck,
  });

  table = new TableView(app, state, {
    onTake: take,
    onCancel: cancel,
    onPlace: place,
    onRefresh: refresh,
    onRules: () => openRules(state.deckType),
    onNewGame: confirmNewGame,
  });
  window.scrollTo(0, 0);
  // With no person to begin, the big grid follows the turn; otherwise it starts with the first person
  table.setFocus(Math.max(0, state.players.findIndex(p => p.isHuman)));
  nextTurn();
}

function confirmNewGame() {
  if (state.turnsCompleted === 0) { showSetup(); return; }
  openDialog({
    title: 'Start a new game?',
    body: '<p>This game will be lost.</p>',
    className: 'dialog--small',
    actions: [{ label: 'Keep playing', kind: 'secondary', autofocus: true }, { label: 'New game', kind: 'primary', onClick: showSetup }],
  });
}

// Fetch the next few pictures before they are dealt
function preload() {
  for (const card of state.deck.slice(-6)) new Image().src = cardImage(state.deckType, card.id);
}

function nextTurn() {
  preload();
  const index = state.currentPlayerIndex;
  const player = state.players[index];
  if (player.isHuman || !state.players.some(p => p.isHuman)) table.setFocus(index);
  table.draw(state, { locked: !player.isHuman });
  if (player.isHuman) table.moveFocus();
  else computerTurn(player);
}

async function computerTurn(player) {
  const mine = session;
  const [chooseCard, chooseCell] = BOTS[player.aiDifficulty] || BOTS.easy;
  await wait(THINK);
  if (mine !== session) return;
  const choice = chooseCard(state);
  const card = state.market[choice];
  draftCard(state, choice);
  table.pick(state, card, player);
  await wait(POINT);
  if (mine !== session) return;
  const cell = chooseCell(state, getValidPlacementCells(state));
  await finishTurn(cell, table.marketRect(card.id));
  if (mine !== session) return;
  await wait(SETTLE);
  if (mine === session) goOn();
}

// Place the pending card and show it
function finishTurn(cell, from) {
  const player = state.currentPlayerIndex;
  const card = state.pendingCard;
  const before = state.players[player].grid;
  placeCard(state, cell);
  beforeDraft = null;
  const awards = newAwards(before, state.players[player].grid, state.fieldNotes.tickedCardIds, state.lastPlacement);
  return table.showPlacement(state, { player, card, from, awards, hold: state.players.length > 1 || state.gameOver });
}

function goOn() {
  if (state.gameOver) finishGame();
  else nextTurn();
}

// ---------- the person at the screen ----------

const personMayAct = () => table && !table.locked && !state.gameOver;

function take(cardId) {
  if (!personMayAct()) return;
  if (state.pendingCard) state = beforeDraft; // changed their mind: put the first one back
  beforeDraft = cloneState(state);
  draftCard(state, state.market.findIndex(card => card.id === cardId));
  table.draw(state);
  table.moveFocus();
}

function cancel() {
  if (!personMayAct() || !state.pendingCard) return;
  state = beforeDraft;
  beforeDraft = null;
  table.draw(state);
  table.moveFocus();
}

async function place(cell, from) {
  if (!personMayAct() || !state.pendingCard) return;
  const mine = session;
  await finishTurn(cell, from || table.marketRect(state.pendingCard.id));
  if (mine === session) goOn();
}

async function refresh() {
  if (!personMayAct() || !state.canRefreshMarket) return;
  const mine = session;
  table.locked = true;
  refreshMarket(state);
  await table.sweepMarket();
  if (mine !== session) return;
  table.draw(state);
  table.moveFocus();
}

async function finishGame() {
  const mine = session;
  const winner = getWinner(state);
  const first = winner.players[0];
  track('event', 'game_complete', {
    duration_seconds: Math.round((Date.now() - startedAt) / 1000),
    winner_name: `${first.name} (${first.isHuman ? 'Human' : `AI ${DIFFICULTIES[first.aiDifficulty]}`})`,
    winner_score: winner.score,
    player_count: state.players.length,
  });
  table.draw(state, { locked: true, message: { title: 'That was the last card', detail: 'Adding up the points.' } });
  await wait(1100);
  if (mine !== session) return;
  const finished = state;
  clearScreen();
  endScreen = renderEndScreen(app, finished, { onAgain: () => startGame(config), onSetup: showSetup });
}

// Reloading or leaving would lose a game: let the browser ask first
window.addEventListener('beforeunload', event => {
  if (table && !state.gameOver && (state.turnsCompleted > 0 || state.pendingCard)) event.preventDefault();
});

showSetup();
