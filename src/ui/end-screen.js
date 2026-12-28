// The finish: who won and why, everybody's points and their final grids.

import { getPlayerScore, getWinner } from '../engine/game.js';
import { gridBounds } from '../engine/grid.js';
import { CARD_RATIO } from './cardRenderer.js';
import { GridView } from './grid-view.js';
import { openGridDialog, playerTag, scoreStrip } from './board.js';
import { deckInfo } from './decks.js';
import { ICONS } from './icons.js';
import { h } from './dom.js';

const names = players => {
  const list = players.map(p => p.name);
  return list.length < 2 ? list.join('') : `${list.slice(0, -1).join(', ')} and ${list.at(-1)}`;
};
const points = n => `${n} ${n === 1 ? 'point' : 'points'}`;

export function renderEndScreen(root, state, { onAgain, onSetup }) {
  const info = deckInfo(state.deckType);
  const showNotes = state.fieldNotes.enabled;
  const ticks = player => player.grid.filter(card => card && state.fieldNotes.tickedCardIds.has(card.id)).length;
  const winner = getWinner(state);
  const results = state.players
    .map((player, index) => ({ player, index, score: getPlayerScore(state, index), ticks: ticks(player), won: winner.players.includes(player) }))
    .sort((a, b) => b.score.total - a.score.total || b.ticks - a.ticks || a.index - b.index);
  const solo = results.length === 1;

  let title;
  let line;
  if (solo) {
    title = `Your grid scores ${winner.score}`;
    line = 'All 20 cards placed.';
  } else if (winner.isTie) {
    title = `${names(winner.players)} share the win`;
    line = `Level on ${points(winner.score)}${showNotes ? ' and on ticked cards' : ''}.`;
  } else {
    const [first] = winner.players;
    title = playerTag(state, first) === 'You' ? 'You win' : `${first.name} wins`;
    const next = results.find(r => !r.won);
    if (winner.tiebreak === 'ticks') {
      const level = results.filter(r => r.score.total === winner.score);
      line = `${names(level.map(r => r.player))} each scored ${winner.score}. The tie goes to the most ticked cards: ${level.map(r => r.ticks).join(' to ')}.`;
    } else {
      line = `${points(winner.score)}, ${winner.score - next.score.total} ahead of ${next.player.name}.`;
    }
  }

  const rows = Math.max(...state.players.map(player => gridBounds(player.grid).rows));
  // Small enough that the grids fit the window under the heading, where it can be done
  const maxCard = Math.min(150, Math.max(92, (window.innerHeight - (solo ? 470 : 455)) / rows * CARD_RATIO));
  const views = [];
  const cards = results.map(({ player, index, score, won, ticks: ticked }) => {
    const view = new GridView({ deckType: state.deckType, mode: 'auto', showNotes, rows, maxCard });
    views.push(view);
    const board = h('button', { class: 'result__board well', type: 'button', 'aria-label': `Open ${player.name}’s grid`, onclick: () => openGridDialog(state, index) }, view.el);
    const el = h('section', { class: `result panel${won && !solo ? ' is-winner' : ''}`, 'aria-label': player.name },
      h('div', { class: 'result__head' },
        h('div', {},
          h('h2', { class: 'player__name' }, player.name),
          h('span', { class: 'player__tag', html: `${player.isHuman ? ICONS.person : ICONS.computer}<span>${playerTag(state, player)}</span>` })),
        won && !solo && h('span', { class: 'chip chip--gold', html: `${ICONS.trophy}<span>${winner.isTie ? 'Shares the win' : 'Winner'}</span>` })),
      scoreStrip(score, state.deckType, showNotes),
      board,
      showNotes && h('p', { class: 'result__note' }, `${ticked} of the 20 ${info.nouns} ticked`));
    return { el, view, player };
  });

  const again = h('button', { class: 'btn btn--primary btn--large', type: 'button', onclick: onAgain }, 'Play again');
  const screen = h('div', { class: 'end', 'data-players': results.length },
    h('header', { class: 'end__head' },
      h('p', { class: 'eyebrow' }, `Bucket List: ${info.title}`),
      h('h1', { class: 'end__title', tabindex: '-1' }, title),
      h('p', { class: 'end__line' }, line),
      h('div', { class: 'end__actions' }, again,
        h('button', { class: 'btn btn--secondary btn--large', type: 'button', onclick: onSetup }, 'Change setup'))),
    h('main', { class: 'end__results' }, cards.map(c => c.el)),
    h('p', { class: 'end__key', html: `
      <span><i class="key key--habitat"></i>${info.habitat} runs</span>
      <span><i class="key key--diet"></i>${info.diet} runs</span>
      ${showNotes ? `<span><i class="key key--notes">${ICONS.notes}</i>Field Notes lines</span>` : ''}` }));
  root.replaceChildren(screen);
  window.scrollTo(0, 0);
  for (const { view, player } of cards) view.update({ grid: player.grid, ticked: state.fieldNotes.tickedCardIds, showBox: showNotes });
  screen.querySelector('.end__title').focus({ preventScroll: true });
  return { destroy: () => views.forEach(view => view.destroy()) };
}
