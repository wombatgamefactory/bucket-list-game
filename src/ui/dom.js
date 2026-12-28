// Small DOM helpers shared by every screen.

// h('button', { class: 'btn', onclick: fn }, 'Text', node)
export function h(tag, props = {}, ...children) {
  const el = document.createElement(tag);
  for (const [key, value] of Object.entries(props)) {
    if (value === null || value === undefined || value === false) continue;
    if (key.startsWith('on')) el.addEventListener(key.slice(2), value);
    else if (key === 'html') el.innerHTML = value;
    else el.setAttribute(key, value === true ? '' : value);
  }
  el.append(...children.flat().filter(child => child !== null && child !== undefined && child !== false));
  return el;
}

// Phones and upright tablets: one board at a time in the main area. Style.css, section 8,
// uses the same two conditions.
const small = window.matchMedia('(max-width: 899px), (max-height: 559px)');
export const isCompact = () => small.matches;

const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
export const reducedMotion = () => reduced.matches;

// ?fast=1 shortens every pause and animation, for testing
const SPEED = new URLSearchParams(location.search).get('fast') === '1' ? 0.04 : 1;
export const ms = duration => duration * SPEED;
export const wait = duration => new Promise(resolve => setTimeout(resolve, ms(duration)));

// Play a Web Animation and wait for it. Skipped when the player asks for less motion.
export async function animate(el, frames, options) {
  if (reducedMotion()) return;
  const duration = ms(options.duration);
  const animation = el.animate(frames, { easing: 'cubic-bezier(.25,.7,.25,1)', fill: 'both', ...options, duration });
  // The timer is a safety net: a hidden tab may never finish the animation
  await Promise.race([
    animation.finished.catch(() => {}),
    new Promise(resolve => setTimeout(resolve, duration + (options.delay || 0) + 200)),
  ]);
}
