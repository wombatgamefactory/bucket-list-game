// The start page. It calls onStart(config) when the player starts a game:
//   config.playerConfigs: [{ name, isHuman, aiDifficulty }]
//   config.fieldNotes:    0 (play without), a number (that many ticks at random) or { ids: [...] }
//   config.deck:          'australian' | 'british' | 'london'
// `last`, if given, is the config of the game just played.
//
// The choices are remembered in this browser under 'bucket-list-setup':
//   { deck, count: 1-5, seats: [{ isHuman, aiDifficulty } x 5], notes: 'mine'|'random'|'none', random: n }

import { deckBack } from './symbols.js';
import { DECK_INFO, DIFFICULTIES, deckInfo, titlePage } from './decks.js';
import { openRules } from './rules-dialog.js';
import { loadTicks, openFieldNotes, tickableCount, tickWords } from './field-notes.js';

const SETUP_KEY = 'bucket-list-setup';
const CARDS_IN_DECK = 100;
const NOTES = ['mine', 'random', 'none'];

let remembered = null; // for browsers that won't store anything

// The saved choices, with anything odd replaced by the first-visit ones
function readSetup(last) {
  let saved = remembered;
  if (!saved) {
    try { saved = JSON.parse(localStorage.getItem(SETUP_KEY)); } catch { saved = null; }
  }
  if (!saved && last) {
    saved = {
      deck: last.deck,
      count: last.playerConfigs.length,
      seats: last.playerConfigs,
      notes: typeof last.fieldNotes === 'object' ? 'mine' : last.fieldNotes ? 'random' : 'none',
      random: last.fieldNotes,
    };
  }
  const deck = Object.hasOwn(DECK_INFO, saved?.deck) ? saved.deck : 'australian';
  const count = [1, 2, 3, 4, 5].includes(saved?.count) ? saved.count : 2;
  const seats = Array.from({ length: 5 }, (_, i) => {
    const seat = Array.isArray(saved?.seats) ? saved.seats[i] : null;
    return {
      isHuman: typeof seat?.isHuman === 'boolean' ? seat.isHuman : i === 0,
      aiDifficulty: Object.hasOwn(DIFFICULTIES, seat?.aiDifficulty) ? seat.aiDifficulty : 'medium',
    };
  });
  const notes = NOTES.includes(saved?.notes) ? saved.notes : loadTicks(deck).size ? 'mine' : 'random';
  const random = Number.isInteger(saved?.random) && saved.random > 0 ? Math.min(saved.random, tickableCount(deck)) : 25;
  return { deck, count, seats, notes, random };
}

function writeSetup(setup) {
  remembered = setup;
  try { localStorage.setItem(SETUP_KEY, JSON.stringify(setup)); } catch { /* kept in memory */ }
}

export function renderSetup(root, { onStart, last = null }) {
  const setup = readSetup(last);

  root.innerHTML = `
    <div class="setup">
      <header class="setup__hero">
        <h1 class="setup__title"><img id="heroArt" src="${deckBack(setup.deck)}" alt="" width="1200" height="856"></h1>
        <p class="setup__tagline" id="heroTagline"></p>
        <ul class="setup__facts"><li>1–5 players</li><li>20–30 minutes</li><li>Ages 8+</li></ul>
      </header>
      <form class="setup__panel panel" aria-label="Set up a game" novalidate>
        <fieldset class="field">
          <legend class="field__label">Deck</legend>
          <div class="setup__decks" id="deckGrid">
            ${Object.values(DECK_INFO).map(d => `
              <button type="button" class="deck-choice" data-deck="${d.id}">
                <img src="${deckBack(d.id)}" alt=""><span>${d.title}</span>
              </button>`).join('')}
          </div>
        </fieldset>
        <div class="setup__row">
          <span class="field__label" id="playersLabel">Players</span>
          <div class="toggle setup__count" id="playerCount" role="group" aria-labelledby="playersLabel">
            ${[1, 2, 3, 4, 5].map(n => `<button type="button" data-count="${n}" aria-label="${n === 1 ? '1 player, solo' : `${n} players`}">${n}</button>`).join('')}
          </div>
        </div>
        <div class="setup__seats" id="playerSetup"></div>
        <fieldset class="field setup__notes">
          <legend class="field__label">Field Notes</legend>
          <div class="notes-choices">
            <label class="notes-choice"><input type="radio" name="notes" value="mine"><span id="mineLabel"></span></label>
            <label class="notes-choice"><input type="radio" name="notes" value="random"><span>Tick some at random</span></label>
            <label class="notes-choice"><input type="radio" name="notes" value="none"><span>Play without</span></label>
          </div>
          <div class="notes-detail">
            <div class="notes-detail__part" data-notes="mine">
              <p id="mineCount" role="status"></p>
              <button class="btn btn--secondary" id="tickButton" type="button"></button>
            </div>
            <div class="notes-detail__part" data-notes="random">
              <input type="range" id="fieldNotesCount" min="1" aria-label="How many cards to tick">
              <output id="countDisplay" for="fieldNotesCount"></output>
            </div>
            <div class="notes-detail__part" data-notes="none"><p>Only the runs of four score.</p></div>
          </div>
        </fieldset>
        <div class="setup__actions">
          <button class="btn btn--secondary btn--large" id="rulesButton" type="button">Rules</button>
          <button class="btn btn--primary btn--large" id="startButton" type="submit">Start Game</button>
        </div>
      </form>
      <footer class="setup__foot">
        A game by Dean Morris, <a href="https://www.wombatgamefactory.com" target="_blank" rel="noopener">Wombat Game Factory</a>.
        © 2026 Dean Morris. All rights reserved. Prototype art: a tabletop game in development.
      </footer>
    </div>`;

  const $ = id => root.querySelector(`#${id}`);
  const slider = $('fieldNotesCount');
  const radio = value => root.querySelector(`input[name="notes"][value="${value}"]`);
  radio(setup.notes).checked = true;
  let wanted = setup.random; // the slider's value, kept when a deck has fewer tickable cards

  function drawDeck() {
    const info = deckInfo(setup.deck);
    titlePage(setup.deck);
    for (const button of root.querySelectorAll('.deck-choice')) button.setAttribute('aria-pressed', String(button.dataset.deck === setup.deck));
    $('heroArt').src = deckBack(setup.deck);
    $('heroArt').alt = info.alt;
    $('heroTagline').textContent = info.tagline;
    $('mineLabel').textContent = tickWords(setup.deck).choice;
    $('tickButton').textContent = tickWords(setup.deck).button;
    slider.max = tickableCount(setup.deck);
    slider.value = wanted;
    drawNotes();
  }

  function drawNotes() {
    for (const part of root.querySelectorAll('.notes-detail__part')) part.classList.toggle('is-shown', part.dataset.notes === setup.notes);
    const info = deckInfo(setup.deck);
    const n = loadTicks(setup.deck).size;
    $('mineCount').textContent = n
      ? `${n} ${n === 1 ? info.noun : info.nouns} ticked.`
      : 'Nothing ticked yet: Field Notes won’t score until you tick some.';
    $('countDisplay').textContent = `${slider.value} of the deck’s ${CARDS_IN_DECK} cards`;
  }

  function drawCount() {
    for (const button of root.querySelectorAll('[data-count]')) button.setAttribute('aria-pressed', String(Number(button.dataset.count) === setup.count));
    $('playerSetup').innerHTML = setup.seats.slice(0, setup.count).map((seat, i) => `
      <div class="seat">
        <span class="seat__name">Player ${i + 1}</span>
        <div class="toggle" role="group" aria-label="Player ${i + 1}">
          <button type="button" data-seat="${i}" data-type="human" aria-pressed="${seat.isHuman}">Human</button>
          <button type="button" data-seat="${i}" data-type="ai" aria-pressed="${!seat.isHuman}">Computer</button>
        </div>
        <select class="select" data-seat="${i}" aria-label="Player ${i + 1} difficulty" ${seat.isHuman ? 'hidden' : ''}>
          ${Object.entries(DIFFICULTIES).map(([id, name]) => `<option value="${id}" ${id === seat.aiDifficulty ? 'selected' : ''}>${name}</option>`).join('')}
        </select>
      </div>`).join('');
  }

  const save = () => writeSetup({ ...setup, random: wanted });

  $('deckGrid').addEventListener('click', event => {
    const button = event.target.closest('.deck-choice');
    if (!button) return;
    setup.deck = button.dataset.deck;
    drawDeck();
    save();
  });
  $('playerCount').addEventListener('click', event => {
    const button = event.target.closest('[data-count]');
    if (!button) return;
    setup.count = Number(button.dataset.count);
    drawCount();
    save();
  });
  $('playerSetup').addEventListener('click', event => {
    const button = event.target.closest('button[data-type]');
    if (!button) return;
    const { seat, type } = button.dataset;
    setup.seats[seat].isHuman = type === 'human';
    drawCount();
    save();
    root.querySelector(`button[data-seat="${seat}"][data-type="${type}"]`).focus();
  });
  $('playerSetup').addEventListener('change', event => {
    setup.seats[event.target.dataset.seat].aiDifficulty = event.target.value;
    save();
  });
  root.querySelector('.notes-choices').addEventListener('change', event => {
    setup.notes = event.target.value;
    drawNotes();
    save();
  });
  slider.addEventListener('input', () => { wanted = Number(slider.value); drawNotes(); save(); });
  $('rulesButton').addEventListener('click', () => openRules(setup.deck));
  $('tickButton').addEventListener('click', () => {
    save();
    openFieldNotes(root, setup.deck, {
      onDone: () => {
        renderSetup(root, { onStart, last });
        root.querySelector('#tickButton').focus();
      },
    });
  });
  root.querySelector('form').addEventListener('submit', event => {
    event.preventDefault();
    save();
    const ids = [...loadTicks(setup.deck)];
    onStart({
      playerConfigs: setup.seats.slice(0, setup.count).map((seat, i) => ({
        name: `Player ${i + 1}`, isHuman: seat.isHuman, aiDifficulty: seat.isHuman ? null : seat.aiDifficulty,
      })),
      fieldNotes: setup.notes === 'mine' ? { ids } : setup.notes === 'random' ? Number(slider.value) : 0,
      deck: setup.deck,
    });
  });

  drawDeck();
  drawCount();
  window.scrollTo(0, 0);
}
