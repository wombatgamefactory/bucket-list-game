// One dialog for the whole site, on the browser's own <dialog>: it traps the focus,
// closes on Escape and gives the focus back.
//
// openDialog({ title, body, actions, className, onClose }) returns { el, body, close }.
// body: an HTML string or a node. actions: [{ label, kind, onClick }], kind as in .btn--<kind>.

import { h } from './dom.js';
import { ICONS } from './icons.js';

export function openDialog({ title, body, actions = [], className = '', onClose }) {
  const bodyEl = h('div', { class: 'dialog__body' });
  if (typeof body === 'string') bodyEl.innerHTML = body;
  else if (body) bodyEl.append(body);

  const titleId = `dialog-title-${Math.random().toString(36).slice(2, 8)}`;
  const el = h('dialog', { class: `dialog ${className}`, 'aria-labelledby': titleId },
    h('header', { class: 'dialog__head' },
      h('h2', { class: 'dialog__title', id: titleId }, title),
      h('button', { class: 'btn btn--icon btn--on-cream', type: 'button', 'aria-label': 'Close', html: ICONS.close, onclick: () => el.close() }),
    ),
    bodyEl,
    actions.length > 0 && h('footer', { class: 'dialog__foot' }, actions.map(action => h('button', {
      class: `btn btn--${action.kind || 'secondary'}`,
      type: 'button',
      autofocus: action.autofocus,
      onclick: () => { el.close(); action.onClick?.(); },
    }, action.label))),
  );

  // A click on the backdrop lands on the <dialog> itself. It must start there too: the end
  // of the long press that opened the dialog is no reason to close it.
  let pressed = false;
  el.addEventListener('pointerdown', event => { pressed = event.target === el; });
  el.addEventListener('click', event => { if (event.target === el && pressed) el.close(); });
  el.addEventListener('close', () => { el.remove(); onClose?.(); });
  document.body.append(el);
  el.showModal();
  return { el, body: bodyEl, close: () => el.close() };
}
