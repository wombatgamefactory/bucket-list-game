// A larger view of the card under the mouse, after a short pause. It never covers that
// card, and never the grid while the player is choosing a space.

import { h, ms } from './dom.js';
import { cardDetails } from './cardRenderer.js';

const PAUSE = 450;
const EDGE = 12;

// find(id) returns { card, deckType, ticked, showTicks }; avoid() returns rectangles to keep clear
export class CardZoom {
  constructor(root, { find, avoid }) {
    Object.assign(this, { root, find, avoid });
    this.el = h('div', { class: 'zoom', 'aria-hidden': 'true' });
    this.timer = null;
    this.over = event => {
      if (event.pointerType !== 'mouse' || event.buttons) return;
      const target = event.target.closest('[data-zoom]');
      if (target === this.target) return;
      this.hide();
      this.target = target;
      if (target) this.timer = setTimeout(() => this.show(target), ms(PAUSE));
    };
    this.hide = () => {
      clearTimeout(this.timer);
      this.target = null;
      this.el.remove();
    };
    root.addEventListener('pointerover', this.over);
    root.addEventListener('pointerleave', this.hide);
    root.addEventListener('pointerdown', this.hide);
    window.addEventListener('scroll', this.hide, { passive: true });
  }

  destroy() {
    this.hide();
    window.removeEventListener('scroll', this.hide);
  }

  show(target) {
    const found = target.isConnected && this.find(Number(target.dataset.zoom));
    if (!found) return;
    this.el.replaceChildren(cardDetails(found.card, found.deckType, found.ticked, found.showTicks));
    this.el.style.visibility = 'hidden';
    document.body.append(this.el);

    const { width, height } = this.el.getBoundingClientRect();
    const a = target.getBoundingClientRect();
    const right = window.innerWidth - width - EDGE;
    const bottom = window.innerHeight - height - EDGE;
    const alongX = Math.min(Math.max(EDGE, a.left + a.width / 2 - width / 2), right);
    const alongY = Math.min(Math.max(EDGE, a.top + a.height / 2 - height / 2), bottom);
    const spots = [
      [a.right + EDGE, alongY], [a.left - width - EDGE, alongY],
      [alongX, a.bottom + EDGE], [alongX, a.top - height - EDGE],
      [right, bottom], [right, EDGE], [EDGE, bottom], [EDGE, EDGE],
    ];
    const keepClear = [a, ...this.avoid()];
    const clear = ([x, y]) => x >= EDGE - 1 && y >= EDGE - 1 && x <= right + 1 && y <= bottom + 1
      && keepClear.every(r => x >= r.right || x + width <= r.left || y >= r.bottom || y + height <= r.top);
    const spot = spots.find(clear);
    if (!spot) { this.el.remove(); return; }
    Object.assign(this.el.style, { left: `${spot[0]}px`, top: `${spot[1]}px`, visibility: '' });
  }
}
