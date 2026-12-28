// Field Notes: the ticks kept in this browser, and the page where you tick them.
//
// Storage: 'bucket-list-ticks-<deck>' holds a JSON array of card ids. Anything unknown or
// untickable is dropped on reading. If the browser blocks storage, the ticks are kept in
// memory until the page is closed.

import { AUSTRALIAN_BIRDS, BRITISH_BIRDS, LONDON_TRAVEL } from '../engine/cards.js';
import { UNTICKABLE } from '../engine/game.js';
import { getSymbol, RUN_TYPES } from '../engine/scoring.js';
import { createCard, cardDetails, cardLabel, symbolName } from './cardRenderer.js';
import { SYMBOL_ICONS } from './symbols.js';
import { deckInfo } from './decks.js';
import { openDialog } from './dialog.js';
import { h, reducedMotion } from './dom.js';
import { ICONS } from './icons.js';

export const DECK_CARDS = { australian: AUSTRALIAN_BIRDS, british: BRITISH_BIRDS, london: LONDON_TRAVEL };

const ticksKey = deck => `bucket-list-ticks-${deck}`;
const memory = {};

export function storageWorks() {
  try {
    localStorage.setItem('bucket-list-probe', '1');
    localStorage.removeItem('bucket-list-probe');
    return true;
  } catch { return false; }
}

export const canTick = (deck, id) => !(UNTICKABLE[deck] || []).includes(id);
export const tickableCount = deck => DECK_CARDS[deck].filter(card => canTick(deck, card.id)).length;

export function loadTicks(deck) {
  let ids = memory[deck];
  if (!ids) {
    try { ids = JSON.parse(localStorage.getItem(ticksKey(deck))); } catch { ids = null; }
  }
  const wanted = new Set(Array.isArray(ids) ? ids : []);
  return new Set(DECK_CARDS[deck].map(card => card.id).filter(id => wanted.has(id) && canTick(deck, id)));
}

export function saveTicks(deck, ticks) {
  memory[deck] = [...ticks];
  try {
    localStorage.setItem(ticksKey(deck), JSON.stringify(memory[deck]));
    delete memory[deck]; // stored: read it from there, so another tab's ticks are seen
  } catch { /* blocked or full: the copy in memory serves */ }
}

// The words for this page
export function tickWords(deck) {
  const london = deck === 'london';
  return {
    seen: london ? 'visited' : 'seen',
    choice: london ? 'Places I’ve really visited' : 'Birds I’ve really seen',
    button: london ? 'Tick your places' : 'Tick your birds',
    intro: london
      ? 'Tap a card when you have really visited the place. A row or column of your grid scores 1 if every card in it is ticked.'
      : 'Tap a card when you have seen the bird in real life, in the wild. A row or column of your grid scores 1 if every card in it is ticked.',
  };
}

const TICK_DRAWN = ICONS.tick.replace(/<path /g, '<path pathLength="1" ');

// Show the page in `root`; `onDone` puts back whatever was there.
export function openFieldNotes(root, deck, { onDone }) {
  const info = deckInfo(deck);
  const words = tickWords(deck);
  const cards = DECK_CARDS[deck];
  const ticks = loadTicks(deck);
  const filter = { text: '', habitat: null, diet: null, tickedOnly: false };

  const count = h('p', { class: 'notes__count', role: 'status' });
  const done = h('button', { class: 'btn btn--primary', type: 'button', onclick: leave }, 'Done');
  const search = h('input', {
    class: 'notes__search', type: 'search', autocomplete: 'off', spellcheck: 'false',
    placeholder: `Search ${info.nouns} by name`, 'aria-label': `Search ${info.nouns} by name`,
  });
  search.addEventListener('input', () => { filter.text = search.value; apply(); });

  const only = h('button', { class: 'btn btn--quiet notes__only', type: 'button', 'aria-pressed': 'false', html: ICONS.notes, onclick: () => {
    filter.tickedOnly = !filter.tickedOnly;
    only.setAttribute('aria-pressed', String(filter.tickedOnly));
    apply();
  } }, 'Ticked only');
  const clear = h('button', { class: 'btn btn--quiet', type: 'button', onclick: confirmClear }, 'Clear ticks');

  const chips = RUN_TYPES.map(type => h('div', { class: 'notes__chips', role: 'group', 'aria-label': `Filter by ${info[type].toLowerCase()}` },
    h('span', { class: 'notes__chips-label' }, info[type]),
    Object.entries(SYMBOL_ICONS[deck][type]).map(([symbol, src]) => h('button', {
      class: 'chip-filter', type: 'button', 'aria-pressed': 'false',
      'aria-label': symbolName(symbol, type, deck), title: symbolName(symbol, type, deck),
      onclick: event => {
        filter[type] = filter[type] === symbol ? null : symbol;
        for (const other of event.currentTarget.parentElement.querySelectorAll('button')) {
          other.setAttribute('aria-pressed', String(other === event.currentTarget && filter[type] !== null));
        }
        apply();
      },
    }, h('img', { src, alt: '' }), h('span', {}, symbol === 'WILD' ? 'Wild' : symbol))),
  ));

  const showing = h('p', { class: 'notes__showing', role: 'status' });
  const reset = h('button', { class: 'btn btn--quiet', type: 'button', onclick: resetFilters }, 'Show every card');
  const empty = h('p', { class: 'notes__empty' });
  const gallery = h('ul', { class: 'notes__gallery' });
  const tiles = cards.map(makeTile);
  gallery.append(...tiles.map(tile => tile.el));

  const page = h('div', { class: 'notes' },
    h('header', { class: 'notes__bar' },
      h('h1', { class: 'notes__title', tabindex: '-1' }, 'Field Notes ', h('span', {}, info.title)),
      count, done),
    h('div', { class: 'notes__body' },
      h('p', { class: 'notes__intro' }, words.intro, ' Your ticks are remembered in this browser.'),
      !storageWorks() && h('p', { class: 'notes__warning' }, 'This browser is not letting the page save, so your ticks will last only until you close it.'),
      h('div', { class: 'notes__tools' }, search, only, clear),
      h('div', { class: 'notes__filters' }, chips),
      h('div', { class: 'notes__result' }, showing, reset),
      empty, gallery,
      h('p', { class: 'notes__foot' }, h('button', { class: 'btn btn--primary btn--large', type: 'button', onclick: leave }, 'Done'))));

  // A card is built only when its tile is near the screen, so only those pictures are fetched
  const seer = new IntersectionObserver(entries => {
    for (const entry of entries) {
      if (!entry.isIntersecting) continue;
      seer.unobserve(entry.target);
      tiles[Number(entry.target.dataset.index)].fill();
    }
  }, { rootMargin: '300px 0px' });

  root.replaceChildren(page);
  window.scrollTo(0, 0);
  for (const tile of tiles) seer.observe(tile.el);
  apply();
  page.querySelector('h1').focus({ preventScroll: true });

  // The page has its own step in the browser's history, so Back returns to the start page.
  // Done takes that step back too, and `popstate` does the leaving.
  history.pushState({ page: 'field-notes' }, '');
  window.addEventListener('popstate', close, { once: true });

  function leave() {
    history.back();
  }

  function close() {
    for (const dialog of document.querySelectorAll('dialog[open]')) dialog.close();
    seer.disconnect();
    onDone();
  }

  function makeTile(card, index) {
    const allowed = canTick(deck, card.id);
    const face = h('span', { class: 'notes__face' });
    const toggle = h('button', {
      class: 'notes__toggle', type: 'button', disabled: !allowed, onclick: () => set(tile, !ticks.has(card.id), true),
    }, face);
    const larger = h('button', {
      class: 'notes__larger', type: 'button', 'aria-label': `Larger view of ${card.name}`, html: ICONS.expand, onclick: () => enlarge(tile),
    });
    const el = h('li', { class: `notes__tile${allowed ? '' : ' is-extinct'}`, 'data-index': index },
      toggle, larger,
      !allowed && h('p', { class: 'notes__extinct' }, h('b', {}, 'Extinct'), ' Last confirmed 1927, so it can’t be ticked.'));
    const tile = {
      card, el, toggle, face,
      fill() {
        if (!face.firstChild) face.append(createCard(card, { deckType: deck, ticked: ticks.has(card.id), face: 'real' }));
      },
      paint() {
        const ticked = ticks.has(card.id);
        el.classList.toggle('is-ticked', ticked);
        const label = cardLabel(card, deck, false);
        if (allowed) {
          toggle.setAttribute('aria-pressed', String(ticked));
          toggle.setAttribute('aria-label', label);
        } else {
          toggle.setAttribute('aria-label', `${label}. Extinct, last confirmed 1927: can’t be ticked`);
        }
        const node = face.querySelector('.card');
        if (node) {
          node.classList.toggle('is-ticked', ticked);
          node.querySelector('.card__box').innerHTML = ticked ? TICK_DRAWN : '';
        }
      },
    };
    tile.paint();
    return tile;
  }

  function set(tile, ticked, celebrate) {
    if (ticked) ticks.add(tile.card.id);
    else ticks.delete(tile.card.id);
    saveTicks(deck, ticks);
    tile.fill();
    tile.paint();
    tile.el.classList.remove('is-marked');
    if (ticked && celebrate && !reducedMotion()) {
      void tile.el.offsetWidth; // restart the animation
      tile.el.classList.add('is-marked');
    }
    // With "Ticked only" on, an unticked card stays until the filter is touched, so a slip can be undone
    updateCount();
  }

  function enlarge(tile) {
    const { card } = tile;
    const allowed = canTick(deck, card.id);
    const actions = [{ label: 'Close', kind: 'secondary' }];
    if (allowed) {
      const ticked = ticks.has(card.id);
      actions.push({ label: ticked ? 'Untick' : 'Tick it', kind: 'primary', onClick: () => set(tile, !ticked, true) });
    }
    openDialog({ title: card.name, body: cardDetails(card, deck, ticks.has(card.id), false), className: 'dialog--card', actions });
  }

  function updateCount() {
    const n = ticks.size;
    count.textContent = `${n} ${n === 1 ? info.noun : info.nouns} ticked`;
    clear.disabled = n === 0;
  }

  function apply() {
    const text = filter.text.trim().toLowerCase().replace(/’/g, '\'');
    let shown = 0;
    for (const { card, el } of tiles) {
      const match = card.name.toLowerCase().includes(text)
        && RUN_TYPES.every(type => !filter[type] || getSymbol(card, type) === filter[type])
        && (!filter.tickedOnly || ticks.has(card.id));
      el.hidden = !match;
      if (match) shown++;
    }
    const filtered = Boolean(text || filter.habitat || filter.diet || filter.tickedOnly);
    const named = RUN_TYPES.filter(type => filter[type]).map(type => symbolName(filter[type], type, deck));
    showing.textContent = filtered ? [`${shown} ${shown === 1 ? 'card' : 'cards'}`, ...named].join(' · ') : '';
    reset.hidden = !filtered;
    empty.hidden = shown > 0;
    empty.textContent = filter.tickedOnly && ticks.size === 0 ? 'You haven’t ticked anything yet.' : 'No cards match.';
    updateCount();
  }

  function resetFilters() {
    Object.assign(filter, { text: '', habitat: null, diet: null, tickedOnly: false });
    search.value = '';
    for (const button of page.querySelectorAll('.chip-filter, .notes__only')) button.setAttribute('aria-pressed', 'false');
    apply();
    search.focus();
  }

  function confirmClear() {
    openDialog({
      title: 'Clear your ticks?',
      body: h('p', {}, `This removes ${ticks.size === 1 ? 'your 1 tick' : `your ${ticks.size} ticks`} for ${info.title} from this browser.`),
      className: 'dialog--small',
      actions: [
        { label: 'Keep them', kind: 'secondary', autofocus: true },
        { label: 'Clear ticks', kind: 'primary', onClick: () => {
          ticks.clear();
          saveTicks(deck, ticks);
          for (const tile of tiles) tile.paint();
          apply();
        } },
      ],
    });
  }
}
