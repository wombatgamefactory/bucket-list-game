// One player's grid on the screen. The same view serves the big grid, the small boards
// and the end screen; `mode` decides how the cards are sized:
//   fit:    cards as large as the box allows for the rows and columns in use (the big grid)
//   mini:   cards sized for a full 6 x 5, so nothing ever changes size (small boards)
//   auto:   as mini, but the view sets its own height from its width (end screen, dialogs)
// Cards keep their elements between updates, so they glide when the grid grows.

import { GRID_COLS, GRID_ROWS, cardAt, toCell } from '../engine/grid.js';
import { getFieldNotesLines } from '../engine/scoring.js';
import { CARD_RATIO, FULL_FACE_MIN, cardLabel, createCard, setFace } from './cardRenderer.js';
import { runMarks } from './awards.js';
import { ICONS } from './icons.js';
import { animate, h, wait } from './dom.js';

const clamp = (min, value, max) => Math.min(max, Math.max(min, value));
const place = (el, box) => {
  el.style.left = `${box.x}px`;
  el.style.top = `${box.y}px`;
  el.style.width = `${box.w}px`;
  el.style.height = `${box.h}px`;
};

export class GridView {
  // onCard(card): a card was chosen for a closer look
  // onSlot(cell): a space was chosen
  constructor({ deckType, mode = 'fit', showNotes = false, rows = GRID_ROWS, maxCard = 178, onCard = null, onSlot = null }) {
    Object.assign(this, { deckType, mode, showNotes, frameRows: rows, maxCard, onCard, onSlot });
    this.el = h('div', { class: `grid grid--${mode}` });
    this.lines = h('div', { class: 'grid__lines', 'aria-hidden': 'true' });
    this.el.append(this.lines);
    this.cards = new Map(); // card id -> { el, card, cell }
    this.slots = [];
    this.data = null;
    this.origin = { x: 0, y: 0, w: 0, h: 0, gap: 0 };
    this.observer = new ResizeObserver(() => this.layout(true));
    this.observer.observe(this.el);
    this.el.addEventListener('keydown', event => this.onKey(event));
  }

  destroy() {
    this.observer.disconnect();
    this.el.remove();
  }

  // slots: cells where a card may go. choosing: whether they can be chosen now.
  // hideCard: id of a card that is still flying in.
  update({ grid, ticked, showBox, slots = [], choosing = false, pending = null, hideCard = null, lastCard = null }) {
    const first = this.data === null;
    this.data = { grid, ticked, showBox, choosing, pending };

    const present = new Set();
    grid.forEach((card, index) => {
      if (!card) return;
      present.add(card.id);
      const cell = toCell(index);
      let entry = this.cards.get(card.id);
      if (!entry) {
        const face = createCard(card, { deckType: this.deckType, ticked: ticked.has(card.id), showBox });
        const el = this.onCard
          ? h('button', { class: 'grid__card', type: 'button', tabindex: '-1', 'aria-label': cardLabel(card, this.deckType, ticked.has(card.id)), onclick: () => this.onCard(card) }, face)
          : h('div', { class: 'grid__card' }, face);
        el.dataset.zoom = card.id;
        entry = { el, face, card };
        this.cards.set(card.id, entry);
        this.el.append(el);
      }
      entry.cell = cell;
      entry.el.classList.toggle('is-arriving', card.id === hideCard);
      entry.el.classList.toggle('is-last', card.id === lastCard);
    });
    for (const [id, entry] of this.cards) {
      if (present.has(id)) continue;
      entry.el.remove();
      this.cards.delete(id);
    }

    this.updateSlots(slots, choosing);
    this.runs = runMarks(grid);
    this.notes = this.showNotes ? getFieldNotesLines(grid, ticked) : [];
    this.layout(first);
    this.updateTabStop();
  }

  updateSlots(slots, choosing) {
    const key = cells => cells.map(c => `${c.row},${c.col}`).join(' ');
    const cardKey = [...this.cards.keys()].join(' ');
    if (key(slots) === key(this.slots.map(s => s.cell)) && cardKey === this.slotCards) {
      // Same spaces: keep the elements, and the focus if one has it
      for (const slot of this.slots) this.setSlotState(slot, choosing);
      return;
    }
    this.slotCards = cardKey;
    for (const slot of this.slots) slot.el.remove();
    this.slots = slots.map(cell => {
      const el = h('button', { class: 'grid__slot', type: 'button', 'data-row': cell.row, 'data-col': cell.col, html: `${this.cards.size ? '' : '<span class="grid__hint">Your grid starts here</span>'}${ICONS.plus}` });
      const slot = { el, cell };
      el.addEventListener('click', () => { if (this.data.choosing) this.onSlot?.(cell); });
      el.addEventListener('pointerenter', event => { if (event.pointerType === 'mouse') this.preview(slot); });
      el.addEventListener('pointerleave', () => this.preview(null));
      el.addEventListener('focus', () => { if (el.matches(':focus-visible')) this.preview(slot); });
      el.addEventListener('blur', () => this.preview(null));
      this.setSlotState(slot, choosing);
      this.el.append(el);
      return slot;
    });
  }

  setSlotState(slot, choosing) {
    slot.el.disabled = !choosing;
    slot.el.classList.toggle('is-open', choosing);
    slot.el.setAttribute('aria-label', this.slotLabel(slot.cell));
    if (!choosing) slot.el.querySelector('.card')?.remove();
  }

  slotLabel({ row, col }) {
    const near = [];
    for (const [dr, dc, side] of [[0, -1, 'right of'], [0, 1, 'left of'], [-1, 0, 'below'], [1, 0, 'above']]) {
      const card = this.data && cardAt(this.data.grid, { row: row + dr, col: col + dc });
      if (card) near.push(`${side} ${card.name}`);
    }
    return near.length ? `Space ${near.join(', ')}` : 'Space for your first card';
  }

  // Show the chosen card in a space before it is placed there
  preview(slot) {
    for (const other of this.slots) if (other !== slot) other.el.querySelector('.card')?.remove();
    const { choosing, pending, ticked, showBox } = this.data || {};
    if (!slot || !choosing || !pending || slot.el.querySelector('.card')) return;
    slot.el.append(createCard(pending, { deckType: this.deckType, ticked: ticked.has(pending.id), showBox, face: this.face }));
  }

  previewAt(element) {
    const slot = this.slots.find(s => s.el === element?.closest?.('.grid__slot')) || null;
    this.preview(slot);
    return slot?.cell || null;
  }

  // Work out sizes and put everything in its place
  layout(still = false) {
    if (!this.data) return;
    const width = this.el.clientWidth;
    if (!width) return;

    const used = [...this.cards.values()].map(entry => entry.cell);
    const shown = [...used, ...this.slots.map(slot => slot.cell)];
    const range = (cells, axis) => {
      const values = cells.map(cell => cell[axis]);
      const min = Math.min(...values, Infinity);
      return cells.length ? { min, size: Math.max(...values) - min + 1 } : { min: 0, size: 1 };
    };
    const rows = range(shown, 'row');
    const cols = range(shown, 'col');

    const fit = this.mode === 'fit';
    const gap = fit ? clamp(5, width * 0.0135, 14) : clamp(4, width * 0.018, 9);
    const edge = this.showNotes ? 22 : fit ? 6 : 4;
    const frameCols = fit ? Math.max(5, cols.size) : GRID_COLS;
    const frameRows = fit ? Math.max(4, rows.size) : this.frameRows;
    const roomW = (width - 2 * edge - gap * (frameCols - 1)) / frameCols;
    let height = this.el.clientHeight;
    let w;
    let hgt;
    if (this.mode === 'auto') {
      w = Math.min(roomW, this.maxCard);
      hgt = w / (w >= FULL_FACE_MIN ? CARD_RATIO : 1.15);
      height = 2 * edge + frameRows * hgt + gap * (frameRows - 1);
      this.el.style.height = `${height}px`;
    } else {
      const roomH = (height - 2 * edge - gap * (frameRows - 1)) / frameRows;
      w = Math.min(roomW, roomH * CARD_RATIO, Math.max(this.maxCard, window.innerHeight * 0.19));
      if (w >= FULL_FACE_MIN) {
        hgt = w / CARD_RATIO;
      } else {
        // Tiles may be squarer than a card, to use the room there is
        const ratio = clamp(1, roomW / roomH, CARD_RATIO);
        w = Math.min(roomW, roomH * ratio, FULL_FACE_MIN);
        hgt = w / ratio;
      }
    }
    this.face = w >= FULL_FACE_MIN ? 'full' : 'tile';

    const x0 = (width - cols.size * w - (cols.size - 1) * gap) / 2;
    const y0 = (height - rows.size * hgt - (rows.size - 1) * gap) / 2;
    this.boxOf = cell => ({ x: x0 + (cell.col - cols.min) * (w + gap), y: y0 + (cell.row - rows.min) * (hgt + gap), w, h: hgt });
    this.gap = gap;

    this.el.classList.toggle('is-still', still);
    for (const entry of this.cards.values()) {
      const isNew = !entry.placed;
      entry.placed = true;
      if (isNew) entry.el.classList.add('is-still');
      place(entry.el, this.boxOf(entry.cell));
      setFace(entry.face, this.face);
      if (isNew) requestAnimationFrame(() => entry.el.classList.remove('is-still'));
    }
    for (const slot of this.slots) {
      place(slot.el, this.boxOf(slot.cell));
      const preview = slot.el.querySelector('.card');
      if (preview) setFace(preview, this.face);
    }
    this.drawLines();
  }

  // Habitat runs are marked above a row or left of a column, diet runs below or to the right
  drawLines() {
    const size = Math.max(2, Math.round(this.gap * 0.22));
    const nodes = this.runs.map(({ type, direction, from, to, lane, count }) => {
      const a = this.boxOf(from);
      const b = this.boxOf(to);
      const before = type === 'habitat';
      // Overlapping runs lie side by side in the gap between the cards, the first one furthest
      // out. Where the gap is too narrow, the rest go over the cards' edge.
      const slot = Math.min(count, this.face === 'full' ? 2 : 1) - 1 - lane;
      const out = size + (slot >= 0 ? 1 + slot * (size + 1) : 0.5 + slot * (size + 1.5));
      const box = direction === 'row'
        ? { x: a.x + 2, w: b.x + b.w - a.x - 4, y: before ? a.y - out : a.y + a.h + out - size, h: size }
        : { y: a.y + 2, h: b.y + b.h - a.y - 4, x: before ? a.x - out : a.x + a.w + out - size, w: size };
      const el = h('span', { class: `run-mark run-mark--${type}` });
      place(el, box);
      return el;
    });
    // A small tick at the head of each row or column whose cards are all ticked
    for (const { kind, cells } of this.notes) {
      const box = this.boxOf(cells[0]);
      const el = h('span', { class: 'note-mark', html: ICONS.notes });
      place(el, kind === 'row'
        ? { x: box.x - 20, y: box.y + box.h / 2 - 8, w: 16, h: 16 }
        : { x: box.x + box.w / 2 - 8, y: box.y - 20, w: 16, h: 16 });
      nodes.push(el);
    }
    this.lines.replaceChildren(...nodes);
  }

  // Where a card will be on the screen once everything has settled
  rectOf(cardId) {
    const base = this.el.getBoundingClientRect();
    const box = this.boxOf(this.cards.get(cardId).cell);
    return { left: base.left + box.x, top: base.top + box.y, width: box.w, height: box.h };
  }

  reveal(cardId) {
    this.cards.get(cardId)?.el.classList.remove('is-arriving');
  }

  // Show what has just scored, one line at a time
  async flash(awards) {
    const step = awards.length > 3 ? 380 : 560;
    await Promise.all(awards.map(async ({ type, points, cells }, index) => {
      await wait(index * step);
      const boxes = cells.map(this.boxOf);
      const out = Math.max(3, this.gap * 0.6);
      const x = Math.min(...boxes.map(b => b.x)) - out;
      const y = Math.min(...boxes.map(b => b.y)) - out;
      const ring = h('div', { class: `award award--${type}`, 'aria-hidden': 'true' }, h('span', { class: 'award__points' }, `+${points}`));
      place(ring, { x, y, w: Math.max(...boxes.map(b => b.x + b.w)) - x + out, h: Math.max(...boxes.map(b => b.y + b.h)) - y + out });
      this.el.append(ring);
      await animate(ring, [{ opacity: 0, transform: 'scale(1.06)' }, { opacity: 1, transform: 'scale(1)' }], { duration: 200 });
      await wait(620);
      await animate(ring, [{ opacity: 1 }, { opacity: 0 }], { duration: 220 });
      ring.remove();
    }));
  }

  // Keyboard: one stop per grid, arrows move about inside it
  updateTabStop() {
    if (!this.onCard && !this.onSlot) return;
    const targets = this.targets();
    if (targets.includes(document.activeElement)) return;
    for (const entry of this.cards.values()) entry.el.setAttribute('tabindex', '-1');
    for (const slot of this.slots) slot.el.setAttribute('tabindex', '-1');
    targets[0]?.setAttribute('tabindex', '0');
  }

  targets() {
    const open = this.slots.filter(slot => !slot.el.disabled).map(slot => slot.el);
    return open.length ? open : [...this.cards.values()].map(entry => entry.el);
  }

  focus() {
    this.targets()[0]?.focus();
  }

  onKey(event) {
    const direction = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[event.key];
    if (!direction) return;
    const targets = this.targets();
    const from = targets.find(el => el === document.activeElement);
    if (!from) return;
    event.preventDefault();
    const centre = el => [parseFloat(el.style.left), parseFloat(el.style.top)];
    const [fx, fy] = centre(from);
    let best = null;
    for (const el of targets) {
      const [x, y] = centre(el);
      const along = (x - fx) * direction[0] + (y - fy) * direction[1];
      const across = Math.abs((x - fx) * direction[1]) + Math.abs((y - fy) * direction[0]);
      if (along <= 1) continue;
      const cost = along + across * 2;
      if (!best || cost < best.cost) best = { el, cost };
    }
    if (!best) return;
    from.setAttribute('tabindex', '-1');
    best.el.setAttribute('tabindex', '0');
    best.el.focus();
  }
}
