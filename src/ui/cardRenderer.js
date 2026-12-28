// Cards.
// createCard() builds one element that can wear three faces, so a card can fly from one
// place to another and change face on the way:
//   real: the printed card as it is, with the tick in its own box (large views)
//   full: the card redrawn for small sizes: name, picture, large symbols and tick box
//   tile: picture and symbols only, for small boards and phones; any shape

import { SYMBOL_ICONS, cardImage } from './symbols.js';
import { getSymbol, WILD } from '../engine/scoring.js';
import { h } from './dom.js';
import { ICONS } from './icons.js';
import { deckInfo } from './decks.js';

export const CARD_RATIO = 514 / 369;
export const FULL_FACE_MIN = 96; // narrower than this, a name can't be read

export const symbolIcon = (card, type, deckType) => SYMBOL_ICONS[deckType][type][getSymbol(card, type)];

export function symbolName(symbol, type, deckType) {
  if (symbol !== WILD) return symbol;
  return `Wild: any ${deckInfo(deckType)[type].toLowerCase()}`;
}

// "Galah, Wild: any habitat, Seeds & Grain, ticked", for screen readers
export function cardLabel(card, deckType, ticked = false) {
  const symbols = ['habitat', 'diet'].map(type => symbolName(getSymbol(card, type), type, deckType));
  return [card.name, ...symbols, ticked && 'ticked'].filter(Boolean).join(', ');
}

export function createCard(card, { deckType, ticked = false, showBox = true, face = 'full' }) {
  const el = h('div', {
    class: `card card--${face} card--${deckType}${ticked ? ' is-ticked' : ''}${showBox ? ' has-box' : ''}`,
    'data-card-id': card.id,
  });
  el.innerHTML = `
    <img class="card__art" src="${cardImage(deckType, card.id)}" alt="" draggable="false" decoding="async">
    <span class="card__name"></span>
    <span class="card__foot"></span>
    <img class="card__symbol card__symbol--habitat" src="${symbolIcon(card, 'habitat', deckType)}" alt="" draggable="false">
    <img class="card__symbol card__symbol--diet" src="${symbolIcon(card, 'diet', deckType)}" alt="" draggable="false">
    <span class="card__box">${ticked ? ICONS.tick : ''}</span>`;
  // A quiet placeholder until the picture has arrived
  const art = el.querySelector('.card__art');
  if (!art.complete) {
    el.classList.add('is-loading');
    for (const event of ['load', 'error']) art.addEventListener(event, () => el.classList.remove('is-loading'), { once: true });
  }
  const name = el.querySelector('.card__name');
  name.textContent = card.name;
  name.style.setProperty('--letters', Math.max(12, card.name.length)); // long names are set smaller
  return el;
}

export function setFace(el, face) {
  for (const name of ['real', 'full', 'tile']) el.classList.toggle(`card--${name}`, name === face);
}

// The large view: the printed card with its symbols spelt out underneath
export function cardDetails(card, deckType, ticked, showTicks) {
  const info = deckInfo(deckType);
  const line = type => `
    <li class="card-view__line card-view__line--${type}">
      <img src="${symbolIcon(card, type, deckType)}" alt="">
      <span><b>${info[type]}</b>${symbolName(getSymbol(card, type), type, deckType)}</span>
    </li>`;
  const view = h('div', { class: 'card-view' });
  view.append(createCard(card, { deckType, ticked, face: 'real' }));
  view.insertAdjacentHTML('beforeend', `
    <ul class="card-view__lines">${line('habitat')}${line('diet')}</ul>
    ${showTicks && ticked ? `<p class="card-view__note">${ICONS.notes} Ticked: it counts for Field Notes.</p>` : ''}`);
  return view;
}
