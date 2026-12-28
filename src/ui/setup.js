// The start page. It calls onStart(config) when the player starts a game:
//   config.playerConfigs: [{ name, isHuman, aiDifficulty }]
//   config.fieldNotes:    0 (play without), a number (that many ticks at random) or { ids: [...] }
//   config.deck:          'australian' | 'british' | 'london'
// `last`, if given, is the config of the game just played: the page opens on it.

import { deckBack } from './symbols.js';
import { DECK_INFO, DIFFICULTIES, deckInfo } from './decks.js';
import { openRules } from './rules-dialog.js';
import { UNTICKABLE } from '../engine/game.js';

const CARDS_IN_DECK = 100;
const tickable = deck => CARDS_IN_DECK - (UNTICKABLE[deck]?.length || 0);

export function renderSetup(root, { onStart, last = null }) {
  let deck = last?.deck || 'australian';
  const seats = Array.from({ length: 5 }, (_, i) => last?.playerConfigs[i] || { isHuman: i === 0, aiDifficulty: 'medium' })
    .map(seat => ({ isHuman: seat.isHuman, aiDifficulty: seat.aiDifficulty || 'medium' }));
  const ticks = typeof last?.fieldNotes === 'number' ? last.fieldNotes : 25;

  root.innerHTML = `
    <div class="setup">
      <header class="setup__hero">
        <h1 class="setup__title"><img id="heroArt" src="${deckBack(deck)}" alt=""></h1>
        <p class="setup__tagline" id="heroTagline"></p>
      </header>
      <section class="setup__panel panel" aria-label="Set up a game">
        <div class="field">
          <span class="field__label">Deck</span>
          <div class="setup__decks" id="deckGrid">
            ${Object.values(DECK_INFO).map(d => `
              <button type="button" class="deck-choice" data-deck="${d.id}">
                <img src="${deckBack(d.id)}" alt=""><span>${d.title}</span>
              </button>`).join('')}
          </div>
        </div>
        <div class="field">
          <label class="field__label" for="playerCount">Players</label>
          <select id="playerCount" class="select">
            ${[1, 2, 3, 4, 5].map(n => `<option value="${n}">${n === 1 ? '1 player (solo)' : `${n} players`}</option>`).join('')}
          </select>
        </div>
        <div class="field" id="playerSetup"></div>
        <div class="field">
          <label class="check"><input type="checkbox" id="fieldNotesToggle"><span>Field Notes: tick some cards at random</span></label>
          <div class="setup__ticks" id="fieldNotesCountGroup">
            <input type="range" id="fieldNotesCount" min="1" aria-label="How many cards to tick">
            <output id="countDisplay" for="fieldNotesCount"></output>
          </div>
        </div>
        <div class="setup__actions">
          <button class="btn btn--secondary btn--large" id="rulesButton" type="button">Rules</button>
          <button class="btn btn--primary btn--large" id="startButton" type="button">Start Game</button>
        </div>
      </section>
      <footer class="setup__foot">
        A game by Dean Morris, <a href="https://www.wombatgamefactory.com" target="_blank" rel="noopener">Wombat Game Factory</a>.
        © 2026 Dean Morris. All rights reserved. Prototype art: a tabletop game in development.
      </footer>
    </div>`;

  const $ = id => root.querySelector(`#${id}`);
  const count = $('playerCount');
  const slider = $('fieldNotesCount');
  const toggle = $('fieldNotesToggle');
  count.value = last?.playerConfigs.length || 2;
  toggle.checked = last ? last.fieldNotes !== 0 : true;
  slider.value = ticks || 25;

  function drawDeck() {
    for (const button of root.querySelectorAll('.deck-choice')) button.setAttribute('aria-pressed', String(button.dataset.deck === deck));
    $('heroArt').src = deckBack(deck);
    $('heroArt').alt = deckInfo(deck).alt;
    $('heroTagline').textContent = deckInfo(deck).tagline;
    slider.max = tickable(deck);
    drawTicks();
  }

  function drawTicks() {
    $('fieldNotesCountGroup').hidden = !toggle.checked;
    $('countDisplay').textContent = `${slider.value} of the deck’s ${CARDS_IN_DECK} cards`;
  }

  function drawSeats() {
    $('playerSetup').innerHTML = seats.slice(0, Number(count.value)).map((seat, i) => `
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

  $('deckGrid').addEventListener('click', event => {
    const button = event.target.closest('.deck-choice');
    if (button) { deck = button.dataset.deck; drawDeck(); }
  });
  $('playerSetup').addEventListener('click', event => {
    const button = event.target.closest('button[data-type]');
    if (!button) return;
    seats[button.dataset.seat].isHuman = button.dataset.type === 'human';
    drawSeats();
    root.querySelector(`button[data-seat="${button.dataset.seat}"][data-type="${button.dataset.type}"]`).focus();
  });
  $('playerSetup').addEventListener('change', event => { seats[event.target.dataset.seat].aiDifficulty = event.target.value; });
  count.addEventListener('change', drawSeats);
  toggle.addEventListener('change', drawTicks);
  slider.addEventListener('input', drawTicks);
  $('rulesButton').addEventListener('click', () => openRules(deck));
  $('startButton').addEventListener('click', () => onStart({
    playerConfigs: seats.slice(0, Number(count.value)).map((seat, i) => ({
      name: `Player ${i + 1}`, isHuman: seat.isHuman, aiDifficulty: seat.isHuman ? null : seat.aiDifficulty,
    })),
    fieldNotes: toggle.checked ? Number(slider.value) : 0,
    deck,
  }));

  drawDeck();
  drawSeats();
  window.scrollTo(0, 0);
}
