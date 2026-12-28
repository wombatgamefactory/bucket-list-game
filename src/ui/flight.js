// A card that visibly moves from one place on the screen to another.

import { createCard } from './cardRenderer.js';
import { animate, h, reducedMotion } from './dom.js';

// from, to: { left, top, width, height } on the screen. options: as for createCard.
export async function flyCard(card, from, to, options, duration = 420) {
  if (reducedMotion() || !from || !to) return;
  const ghost = h('div', { class: 'flight', 'aria-hidden': 'true' }, createCard(card, options));
  Object.assign(ghost.style, { left: `${to.left}px`, top: `${to.top}px`, width: `${to.width}px`, height: `${to.height}px` });
  document.body.append(ghost);
  const scale = from.width / to.width;
  const dx = from.left + from.width / 2 - (to.left + to.width / 2);
  const dy = from.top + from.height / 2 - (to.top + to.height / 2);
  const start = `translate(${dx}px, ${dy}px) scale(${scale})`;
  await animate(ghost, [
    { transform: start },
    { transform: `translate(${dx * 0.45}px, ${dy * 0.45 - 14}px) scale(${1 + (scale - 1) * 0.5})`, offset: 0.5 },
    { transform: 'none' },
  ], { duration, easing: 'cubic-bezier(.4,0,.2,1)' });
  ghost.remove();
}
