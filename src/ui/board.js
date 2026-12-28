// The game table: title bar, market, prompt, the big grid and the players' panels.
// It draws the state it is given and reports what the player does; it never changes the state.

import { getPlayerScore, getRefreshMatches, getValidPlacementCells } from '../engine/game.js';
import { gridBounds } from '../engine/grid.js';
import { getSymbol, WILD } from '../engine/scoring.js';
import { SYMBOL_ICONS, deckBack } from './symbols.js';
import { CARD_RATIO, FULL_FACE_MIN, cardDetails, cardLabel, createCard, symbolName } from './cardRenderer.js';
import { GridView } from './grid-view.js';
import { CardZoom } from './card-zoom.js';
import { flyCard } from './flight.js';
import { openDialog } from './dialog.js';
import { deckInfo, DIFFICULTIES } from './decks.js';
import { ICONS, pointIcon } from './icons.js';
import { animate, h, isCompact, wait } from './dom.js';

const ROUNDS = 20;
const plural = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
const rectOf = el => el.getBoundingClientRect();

// Keyboard players get the focus moved for them; mouse and touch players don't
let byKeyboard = false;
window.addEventListener('keydown', () => { byKeyboard = true; }, true);
window.addEventListener('pointerdown', () => { byKeyboard = false; }, true);

// Points split into habitat, diet and Field Notes, then the total
export function scoreStrip(score, deckType, showNotes) {
  const info = deckInfo(deckType);
  const parts = [['habitat', info.habitat, score.habitatScore], ['diet', info.diet, score.dietScore]];
  if (showNotes) parts.push(['notes', 'Field Notes', score.fieldNotesScore]);
  return h('dl', { class: 'score' },
    parts.map(([type, label, value]) => h('div', { class: `score__part score__part--${type}`, title: `${label}: ${plural(value, 'point')}` },
      h('dt', {}, h('span', { class: 'score__icon', html: pointIcon(type, deckType) }), h('span', { class: 'score__label' }, label)),
      h('dd', { 'data-part': type }, String(value)))),
    h('div', { class: 'score__part score__part--total' },
      h('dt', {}, h('span', { class: 'score__label' }, 'Total')),
      h('dd', { 'data-part': 'total' }, String(score.total))));
}

export function playerTag(state, player) {
  if (!player.isHuman) return `Computer, ${DIFFICULTIES[player.aiDifficulty] || 'Easy'}`;
  return state.players.filter(p => p.isHuman).length === 1 ? 'You' : 'Human';
}

// The same with its icon. Narrow panels drop the word "Computer" and keep the icon.
export function tagHtml(state, player) {
  const [kind, level] = playerTag(state, player).split(', ');
  return `${player.isHuman ? ICONS.person : ICONS.computer}<span>${level ? `<span class="player__kind">${kind}, </span>${level}` : kind}</span>`;
}

const LONG_PRESS = 450;

export class TableView {
  // handlers: onTake(cardId), onCancel(), onPlace(cell, fromRect), onRefresh(), onRules(), onNewGame()
  constructor(root, state, handlers) {
    this.handlers = handlers;
    this.state = state;
    this.deckType = state.deckType;
    this.info = deckInfo(state.deckType);
    this.showNotes = state.fieldNotes.enabled;
    this.focus = 0;       // the person the table is laid out for
    this.shown = 0;       // whose grid is the big one: on small screens it follows the turn
    this.locked = true;   // true while nobody at the screen may act
    this.lastCards = state.players.map(() => null);
    this.marketIds = [null, null, null, null, null];
    this.known = new Map(); // every card seen so far, by id

    root.replaceChildren(this.build());
    this.zoom = new CardZoom(this.el, {
      find: id => {
        const card = this.known.get(id);
        return card && { card, deckType: this.deckType, ticked: this.ticked.has(id), showTicks: this.showNotes };
      },
      avoid: () => [rectOf(this.promptActions), ...(this.state.pendingCard && !this.locked ? [this.gridArea()] : [])],
    });
    this.onKey = event => {
      if (event.key === 'Escape' && !document.querySelector('dialog[open]') && this.state.pendingCard && !this.locked) handlers.onCancel();
    };
    window.addEventListener('keydown', this.onKey);
    // Turning the phone changes which board belongs in the main area
    this.onTurn = () => { if (!this.locked) this.draw(this.state); };
    window.addEventListener('resize', this.onTurn);
    this.sideObserver = new ResizeObserver(() => this.fitGuide());
    this.sideObserver.observe(this.side);
  }

  destroy() {
    this.zoom.destroy();
    this.sideObserver.disconnect();
    window.removeEventListener('keydown', this.onKey);
    window.removeEventListener('resize', this.onTurn);
    this.bigDialog?.close();
    for (const view of [this.big, ...this.panels.map(p => p.view)]) view.destroy();
    this.el.remove();
  }

  get ticked() { return this.state.fieldNotes.tickedCardIds; }

  // ---------- building ----------

  build() {
    const { state, handlers, deckType } = this;
    const others = state.players.length - 1;

    this.roundEl = h('div', { class: 'bar__round' });
    this.deckEl = h('div', { class: 'bar__deck' });
    const bar = h('header', { class: 'bar' },
      h('div', { class: 'bar__brand' },
        h('span', { class: 'bar__badge', style: `background-image:url(${deckBack(deckType)})` }),
        h('h1', { class: 'bar__title' }, 'Bucket List', h('span', {}, this.info.title))),
      h('div', { class: 'bar__status' }, this.roundEl, this.deckEl),
      h('div', { class: 'bar__actions' },
        h('button', { class: 'btn btn--quiet', type: 'button', 'aria-label': 'Rules', html: `${ICONS.rules}<span>Rules</span>`, onclick: handlers.onRules }),
        h('button', { class: 'btn btn--quiet', type: 'button', 'aria-label': 'New game', html: `${ICONS.restart}<span>New game</span>`, onclick: handlers.onNewGame })));

    this.marketSlots = this.marketIds.map(() => h('div', { class: 'market__slot' }));
    this.pile = h('div', { class: 'market__pile', 'aria-hidden': 'true' },
      h('img', { src: deckBack(deckType), alt: '', draggable: 'false' }), h('span', { class: 'market__count' }));
    this.market = h('section', { class: 'market', 'aria-label': 'Market' }, this.marketSlots, this.pile);
    this.market.addEventListener('pointerdown', event => { this.startDrag(event); this.startPress(event); });
    this.market.addEventListener('contextmenu', event => { if (this.touching) event.preventDefault(); });

    this.promptText = h('div', { class: 'prompt__text', role: 'status' });
    this.promptCard = h('div', { class: 'prompt__card' });
    this.promptActions = h('div', { class: 'prompt__actions' });
    this.prompt = h('section', { class: 'prompt', 'aria-label': 'What to do now' }, this.promptCard, this.promptText, this.promptActions);

    const showCard = card => this.openCard(card);
    this.big = new GridView({ deckType, onCard: showCard, onSlot: cell => handlers.onPlace(cell) });
    this.gridEl = h('section', { class: 'table__grid' }, this.big.el);

    this.nowEl = h('section', { class: 'now panel', 'aria-label': 'The grid shown' });

    this.panels = state.players.map((player, index) => {
      const view = new GridView({ deckType, mode: 'mini' });
      const score = h('div', { class: 'player__score' });
      const board = h('button', {
        class: 'player__board', type: 'button', 'aria-label': `Open ${player.name}’s grid`, onclick: () => this.openGrid(index),
      }, view.el, h('span', { class: 'player__expand', html: ICONS.expand }));
      const el = h('section', { class: 'player panel', 'aria-label': `${player.name}, ${playerTag(state, player)}` },
        h('div', { class: 'player__info' },
          h('div', { class: 'player__head' },
            h('h2', { class: 'player__name' }, player.name),
            h('span', { class: 'player__tag', html: tagHtml(state, player) })),
          score),
        board);
      return { el, view, score, board };
    });
    this.guide = this.buildGuide();
    this.side = h('aside', { class: 'table__side', 'data-others': others, 'aria-label': 'Players' }, this.panels.map(p => p.el), this.guide);

    this.el = h('div', { class: `table table--${deckType}` }, bar,
      h('main', { class: 'table__main' }, this.market, this.prompt, this.gridEl, this.nowEl), this.side);
    return this.el;
  }

  // The symbols and their names, when the side column has room to spare
  buildGuide() {
    const column = type => h('div', { class: 'guide__column' },
      h('h3', {}, this.info[type]),
      h('ul', {}, Object.entries(SYMBOL_ICONS[this.deckType][type]).map(([name, src]) => h('li', {},
        h('img', { src, alt: '' }), name === WILD ? 'Wild: any' : name))));
    return h('section', { class: 'guide', 'aria-label': 'The symbols' }, column('habitat'), column('diet'));
  }

  fitGuide() {
    this.guide.hidden = false;
    this.guide.hidden = isCompact() || this.state.players.length > 2 || this.side.scrollHeight > this.side.clientHeight + 1;
  }

  // ---------- drawing ----------

  // Whose table it is: the person whose turn it is. While computers play it stays with the
  // last person, and with nobody at the screen it follows the turn. On a small screen the big
  // grid leaves for the computer that is playing, as there is no room to see its own board.
  setFocus(index) {
    this.focus = index;
  }

  draw(state, { locked = false, active = state.currentPlayerIndex, message = null } = {}) {
    this.state = state;
    this.locked = locked;
    this.active = active;
    this.shown = isCompact() ? active : this.focus;
    this.el.classList.toggle('is-away', this.shown !== this.focus);
    for (const card of [...state.market, state.pendingCard, ...state.players.flatMap(p => p.grid)]) if (card) this.known.set(card.id, card);
    this.zoom.hide();
    this.drawBar();
    this.drawMarket();
    this.drawPrompt(message);
    this.drawGrids();
    this.drawScores();
    this.fitGuide();
  }

  drawBar() {
    const { state } = this;
    const round = Math.min(ROUNDS, Math.floor(state.turnsCompleted / state.players.length) + 1);
    this.roundEl.innerHTML = `<b>${round === ROUNDS ? 'Last round' : `<span class="bar__word">Round </span>${round} of ${ROUNDS}`}</b>
      <span class="bar__track" aria-hidden="true"><i style="width:${(round / ROUNDS) * 100}%"></i></span>`;
    const left = state.deck.length;
    this.deckEl.innerHTML = `${ICONS.cards}<span>${left ? `${left}<span class="bar__long"> ${left === 1 ? 'card' : 'cards'} left</span>` : `<span class="bar__long">Deck </span>empty`}</span>`;
    this.pile.classList.toggle('is-empty', left === 0);
    this.pile.dataset.depth = left > 12 ? 3 : left > 4 ? 2 : 1;
    this.pile.querySelector('.market__count').textContent = left || '';
  }

  drawMarket() {
    const { state, marketIds } = this;
    const pendingId = state.pendingCard?.id ?? null;
    const present = [...state.market.map(card => card.id), pendingId].filter(id => id !== null);
    const isNew = present.filter(id => !marketIds.includes(id));
    let deal = 0;
    this.marketIds = marketIds.map(id => (present.includes(id) ? id : isNew.shift() ?? null));
    this.marketIds.forEach((id, index) => {
      const slot = this.marketSlots[index];
      if (id !== marketIds[index] || (id && !slot.firstChild)) {
        slot.replaceChildren();
        if (id !== null) {
          const card = this.known.get(id);
          const button = h('button', { class: 'market__card', type: 'button', 'data-zoom': id, 'data-id': id },
            createCard(card, { deckType: this.deckType, ticked: this.ticked.has(id), showBox: this.showNotes }));
          button.addEventListener('click', () => this.clickMarket(id));
          slot.append(button);
          // Dealt from the pile at the right-hand end
          const shift = isCompact() ? 16 : (this.marketSlots.length - index) * 40;
          animate(button, [{ opacity: 0, transform: `translateX(${shift}px)` }, { opacity: 1, transform: 'none' }], { duration: 300, delay: deal++ * 50 })
            .then(() => button.getAnimations().forEach(a => a.cancel()));
        }
      }
      const button = slot.firstChild;
      if (!button) return;
      const card = this.known.get(id);
      const chosen = id === pendingId;
      button.classList.toggle('is-chosen', chosen);
      button.classList.toggle('is-aside', pendingId !== null && !chosen);
      button.setAttribute('aria-pressed', String(chosen));
      button.setAttribute('aria-disabled', String(this.locked));
      button.setAttribute('aria-label', `${chosen ? 'Put back' : 'Take'} ${cardLabel(card, this.deckType, this.ticked.has(id))}`);
      setTileFace(button, this.market.clientWidth);
    });
    this.market.classList.toggle('is-open', !this.locked && !pendingId);
    this.market.classList.toggle('is-locked', this.locked);
  }

  drawPrompt(message) {
    const { state, locked } = this;
    const player = state.players[this.active];
    const soleHuman = state.players.filter(p => p.isHuman).length === 1;
    const card = state.pendingCard;
    let title;
    let detail = '';
    const actions = [];

    if (message) {
      ({ title, detail = '' } = message);
    } else if (locked) {
      title = `${player.name} is choosing`;
    } else if (card) {
      const first = gridBounds(player.grid).count === 0;
      title = first ? `Place your first card` : `Choose a space<span class="prompt__named"> for ${card.name}</span>`;
      detail = `<b class="prompt__name">${card.name}</b>`;
      detail += ['habitat', 'diet'].map(type => `<span class="prompt__symbol"><img src="${SYMBOL_ICONS[this.deckType][type][getSymbol(card, type)]}" alt="">${symbolName(getSymbol(card, type), type, this.deckType)}</span>`).join('');
      actions.push(h('button', { class: 'btn btn--secondary', type: 'button', onclick: () => this.handlers.onCancel() }, 'Cancel'));
    } else {
      title = soleHuman ? 'Your turn' : `${player.name}’s turn`;
      detail = `Take one of the ${plural(state.market.length, this.info.noun, this.info.nouns).replace(/^1 .*/, `${this.info.nouns}`)}.`;
      if (state.market.length === 1) detail = `Take the last ${this.info.noun}.`;
      detail += ' <span class="prompt__touch">Hold a card to read it.</span>';
      if (state.canRefreshMarket) {
        const matches = getRefreshMatches(state.market);
        const why = matches.map(({ type, symbol, count }) =>
          `<span class="prompt__symbol">${count} share <img src="${SYMBOL_ICONS[this.deckType][type][symbol]}" alt="">${symbol}</span>`).join('');
        actions.push(h('span', { class: 'prompt__why', html: why }));
        actions.push(h('button', { class: 'btn btn--secondary', type: 'button', html: `${ICONS.deal}<span>Deal 5 new cards</span>`, onclick: () => this.handlers.onRefresh() }));
      }
    }
    const html = `<strong>${title}</strong>${detail ? `<span class="prompt__detail">${detail}</span>` : ''}`;
    if (this.promptHtml !== html) this.promptText.innerHTML = html;
    this.promptHtml = html;
    this.promptActions.replaceChildren(...actions);
    this.promptCard.replaceChildren(...(card ? [h('button', {
      class: 'prompt__view', type: 'button', 'aria-label': `Larger view of ${card.name}`, onclick: () => this.openCard(card),
    }, createCard(card, { deckType: this.deckType, ticked: this.ticked.has(card.id), showBox: this.showNotes }),
    h('span', { class: 'prompt__expand', html: ICONS.expand }))] : []));
    this.prompt.classList.toggle('is-waiting', locked);
    this.prompt.classList.toggle('is-placing', Boolean(card) && !locked);
  }

  drawGrids({ hide = null } = {}) {
    const { state, locked } = this;
    const choosing = !locked && Boolean(state.pendingCard);
    state.players.forEach((player, index) => {
      const shared = {
        grid: player.grid, ticked: this.ticked, showBox: this.showNotes, hideCard: hide, lastCard: this.lastCards[index],
      };
      const panel = this.panels[index];
      const isFocus = index === this.focus;
      panel.el.classList.toggle('is-focus', isFocus);
      panel.el.classList.toggle('is-active', index === this.active && !state.gameOver);
      panel.board.hidden = isFocus;
      if (index === this.shown) {
        this.big.update({ ...shared, slots: getValidPlacementCells(state, index), choosing, pending: state.pendingCard });
        if (this.lastShown !== index) {
          this.lastShown = index;
          animate(this.gridEl, [{ opacity: 0 }, { opacity: 1 }], { duration: 250 });
        }
      }
      panel.view.update(shared);
      if (this.bigDialog?.index === index) this.bigDialog.view.update(shared);
    });
  }

  drawScores() {
    this.drawNow();
    this.state.players.forEach((_, index) => {
      const score = getPlayerScore(this.state, index);
      const strip = scoreStrip(score, this.deckType, this.showNotes);
      const { score: box } = this.panels[index];
      const old = Object.fromEntries([...box.querySelectorAll('dd')].map(dd => [dd.dataset.part, dd.textContent]));
      box.replaceChildren(strip);
      for (const dd of strip.querySelectorAll('dd')) {
        if (old[dd.dataset.part] !== undefined && old[dd.dataset.part] !== dd.textContent) {
          animate(dd, [{ transform: 'scale(1)' }, { transform: 'scale(1.45)' }, { transform: 'scale(1)' }], { duration: 380 });
        }
      }
    });
  }

  // Small screens: the name and points that go with the big grid
  drawNow() {
    const player = this.state.players[this.shown];
    this.nowEl.replaceChildren(
      h('div', {}, h('h2', { class: 'player__name' }, player.name), h('span', { class: 'player__tag', html: tagHtml(this.state, player) })),
      scoreStrip(getPlayerScore(this.state, this.shown), this.deckType, this.showNotes));
    this.nowEl.classList.toggle('is-active', this.shown === this.active && !this.state.gameOver);
  }

  viewOf(index) {
    return index === this.shown ? this.big : this.panels[index].view;
  }

  // ---------- movement ----------

  marketRect(cardId) {
    const button = this.market.querySelector(`[data-id="${cardId}"]`);
    return button && rectOf(button);
  }

  // Point out the card a computer player has picked
  async pick(state, card, player) {
    this.draw(state, { locked: true, message: { title: `${player.name} takes ${card.name}` } });
  }

  // The state already holds the placed card: fly it in, then show what it scored.
  // hold: wait for the score to be shown before the game goes on
  async showPlacement(state, { player, card, from, awards, hold = true }) {
    this.state = state;
    this.locked = true;
    this.lastCards[player] = card.id;
    const slot = this.marketIds.indexOf(card.id);
    if (slot >= 0) {
      this.marketIds[slot] = null;
      this.marketSlots[slot].replaceChildren();
    }
    for (const button of this.market.querySelectorAll('.is-aside')) button.classList.remove('is-aside');
    this.promptActions.replaceChildren();
    this.drawGrids({ hide: card.id });
    const view = this.viewOf(player);
    await flyCard(card, from, view.rectOf(card.id), {
      deckType: this.deckType, ticked: this.ticked.has(card.id), showBox: this.showNotes, face: view.face,
    }, from?.dropped ? 180 : 420);
    view.reveal(card.id);
    this.drawScores();
    this.sayAwards(state.players[player], card, awards);
    const shown = view.flash(awards);
    if (hold) await shown;
  }

  sayAwards(player, card, awards) {
    if (!awards.length) return;
    const name = { habitat: `${this.info.habitat} run`, diet: `${this.info.diet} run`, notes: 'Field Notes' };
    const detail = ['habitat', 'diet', 'notes'].map(type => {
      const sum = awards.filter(a => a.type === type).reduce((total, a) => total + a.points, 0);
      return sum && `<span class="gain gain--${type}">${name[type]} +${sum}</span>`;
    }).filter(Boolean).join('');
    this.promptHtml = null;
    const who = playerTag(this.state, player) === 'You' ? '' : `${player.name}: `;
    this.promptText.innerHTML = `<strong>${who}${card.name}</strong><span class="prompt__detail">${detail}</span>`;
  }

  async sweepMarket() {
    await Promise.all(this.marketSlots.map((slot, index) => slot.firstChild && animate(slot.firstChild,
      [{ opacity: 1, transform: 'none' }, { opacity: 0, transform: 'translateY(-26px) scale(.94)' }], { duration: 220, delay: index * 30 })));
    this.marketSlots.forEach(slot => slot.replaceChildren());
    this.marketIds = this.marketIds.map(() => null);
  }

  // Put the keyboard where the player needs it next
  moveFocus() {
    if (!byKeyboard || this.locked || document.querySelector('dialog[open]')) return;
    if (this.state.pendingCard) this.big.focus();
    else this.market.querySelector('.market__card')?.focus();
  }

  // ---------- input ----------

  clickMarket(id) {
    if (this.dragged || this.pressed) { this.dragged = false; this.pressed = false; return; }
    if (this.locked) return;
    if (this.state.pendingCard?.id === id) this.handlers.onCancel();
    else this.handlers.onTake(id);
  }

  // A finger held on a market card opens the large view, without taking the card
  startPress(event) {
    this.pressed = false;
    this.touching = event.pointerType === 'touch';
    const button = event.target.closest('.market__card');
    if (!button || !this.touching) return;
    const stop = () => {
      clearTimeout(timer);
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', stop);
      window.removeEventListener('pointercancel', stop);
    };
    const move = e => { if (Math.hypot(e.clientX - event.clientX, e.clientY - event.clientY) > 10) stop(); };
    const timer = setTimeout(() => {
      stop();
      if (!button.isConnected) return;
      this.pressed = true;
      this.openCard(this.known.get(Number(button.dataset.id)));
    }, LONG_PRESS);
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', stop);
    window.addEventListener('pointercancel', stop);
  }

  // Drag and drop with a mouse or pen. Touch taps instead, so that a finger can scroll.
  startDrag(event) {
    const button = event.target.closest('.market__card');
    this.dragged = false;
    if (!button || this.locked || event.button !== 0 || event.pointerType === 'touch') return;
    const id = Number(button.dataset.id);
    const start = { x: event.clientX, y: event.clientY };
    const box = rectOf(button);
    let ghost = null;

    const move = e => {
      if (!ghost) {
        if (Math.hypot(e.clientX - start.x, e.clientY - start.y) < 6) return;
        this.dragged = true;
        if (this.state.pendingCard?.id !== id) this.handlers.onTake(id);
        ghost = h('div', { class: 'flight flight--drag' }, createCard(this.known.get(id), {
          deckType: this.deckType, ticked: this.ticked.has(id), showBox: this.showNotes, face: box.width >= FULL_FACE_MIN ? 'full' : 'tile',
        }));
        Object.assign(ghost.style, { width: `${box.width}px`, height: `${box.height}px` });
        document.body.append(ghost);
        document.documentElement.classList.add('is-dragging');
      }
      ghost.style.left = `${box.left + e.clientX - start.x}px`;
      ghost.style.top = `${box.top + e.clientY - start.y}px`;
      ghost.classList.toggle('is-over', Boolean(this.big.previewAt(document.elementFromPoint(e.clientX, e.clientY))));
    };
    const stop = e => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', stop);
      window.removeEventListener('pointercancel', stop);
      if (!ghost) return;
      document.documentElement.classList.remove('is-dragging');
      const from = rectOf(ghost);
      const cell = e.type === 'pointerup' && this.big.previewAt(document.elementFromPoint(e.clientX, e.clientY));
      ghost.remove();
      // A click follows the drop only if it ends on the card it started from
      setTimeout(() => { this.dragged = false; });
      if (cell) this.handlers.onPlace(cell, { left: from.left, top: from.top, width: from.width, height: from.height, dropped: true });
      else this.handlers.onCancel();
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', stop);
    window.addEventListener('pointercancel', stop);
  }

  gridArea() {
    const cells = [...this.big.el.querySelectorAll('.grid__card, .grid__slot')].map(rectOf);
    return {
      left: Math.min(...cells.map(r => r.left)), top: Math.min(...cells.map(r => r.top)),
      right: Math.max(...cells.map(r => r.right)), bottom: Math.max(...cells.map(r => r.bottom)),
    };
  }

  openCard(card) {
    this.zoom.hide();
    openDialog({
      title: card.name,
      className: 'dialog--card',
      body: cardDetails(card, this.deckType, this.ticked.has(card.id), this.showNotes),
    });
  }

  openGrid(index) {
    this.zoom.hide();
    openGridDialog(this.state, index, {
      lastCard: this.lastCards[index],
      onOpen: (view, close) => { this.bigDialog = { index, view, close }; },
      onClose: () => { this.bigDialog = null; },
    });
  }
}

// A player's grid at a readable size, in a dialog
export function openGridDialog(state, index, { lastCard = null, onOpen, onClose } = {}) {
  const player = state.players[index];
  const showBox = state.fieldNotes.enabled;
  const view = new GridView({
    deckType: state.deckType,
    mode: 'auto',
    maxCard: Math.max(84, (window.innerHeight - 200) / 5 * CARD_RATIO),
    onCard: card => openDialog({
      title: card.name, className: 'dialog--card',
      body: cardDetails(card, state.deckType, state.fieldNotes.tickedCardIds.has(card.id), showBox),
    }),
  });
  const dialog = openDialog({
    title: `${player.name}’s grid`,
    className: 'dialog--grid',
    body: h('div', {}, scoreStrip(getPlayerScore(state, index), state.deckType, showBox), h('div', { class: 'well' }, view.el)),
    onClose: () => { view.destroy(); onClose?.(); },
  });
  view.update({ grid: player.grid, ticked: state.fieldNotes.tickedCardIds, showBox, lastCard });
  onOpen?.(view, dialog.close);
}

// Market cards wear the tile face when they are too narrow for the printed name
function setTileFace(button, marketWidth) {
  const tile = button.clientWidth < FULL_FACE_MIN && marketWidth > 0;
  button.firstChild.classList.toggle('card--tile', tile);
  button.firstChild.classList.toggle('card--full', !tile);
}
