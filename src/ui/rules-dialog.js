// The rules, in the words of rule book v4, with diagrams made from the deck's own cards.
// The points under a diagram are counted by the game's own scorer, never typed in.

import { openDialog } from './dialog.js';
import { deckInfo } from './decks.js';
import { DECK_CARDS } from './field-notes.js';
import { createCard, symbolName } from './cardRenderer.js';
import { SYMBOL_ICONS } from './symbols.js';
import { calculateRunScore, getFieldNotesLines, getSymbol, RUN_TYPES, WILD } from '../engine/scoring.js';
import { emptyGrid } from '../engine/grid.js';
import { h } from './dom.js';

const other = type => (type === 'habitat' ? 'diet' : 'habitat');
const isWild = card => RUN_TYPES.some(type => getSymbol(card, type) === WILD);

// Pick cards for one row. Each spec asks for a symbol on `type` (or anything but it), or
// null for a gap. No two cards share the other symbol, so only the row in question scores.
export function exampleRow(cards, type, specs) {
  const used = new Set();
  const others = new Set();
  return specs.map(spec => {
    if (spec === null) return null;
    const card = cards.find(c => !used.has(c.id)
      && (spec.wild ? getSymbol(c, type) === WILD : !isWild(c) && (spec.not ? getSymbol(c, type) !== spec.not : getSymbol(c, type) === spec.is))
      && !others.has(getSymbol(c, other(type))));
    used.add(card.id);
    others.add(getSymbol(card, other(type)));
    return card;
  });
}

export function rulesExamples(deckType) {
  const cards = DECK_CARDS[deckType];
  // The first symbol of each kind: every deck has plenty of cards with it
  const [h1] = Object.keys(SYMBOL_ICONS[deckType].habitat);
  const [, d2] = Object.keys(SYMBOL_ICONS[deckType].diet);
  const same = (symbol, n) => Array.from({ length: n }, () => ({ is: symbol }));
  return {
    habitat: h1,
    diet: d2,
    four: exampleRow(cards, 'habitat', [...same(h1, 4), { not: h1 }]),
    five: exampleRow(cards, 'diet', same(d2, 5)),
    wild: exampleRow(cards, 'habitat', [{ is: h1 }, { wild: true }, { is: h1 }, { is: h1 }]),
    gap: exampleRow(cards, 'diet', [...same(d2, 2), null, ...same(d2, 2)]),
  };
}

const asGrid = row => Object.assign(emptyGrid(), row);

function cell(card, deckType, { ticked = false, ring = false } = {}) {
  if (!card) return h('div', { class: 'rules__cell rules__cell--gap' }, 'gap');
  return h('div', { class: `rules__cell${ring ? ' is-ringed' : ''}` }, createCard(card, { deckType, ticked, face: 'tile' }));
}

const bar = (type, from, length) => {
  const el = h('span', { class: `rules__run rules__run--${type}` });
  el.style.gridColumn = `${from + 1} / span ${length}`;
  return el;
};

// A row of real cards, its runs marked, and the points it scores
function figure(row, deckType, caption) {
  const { runs, total } = calculateRunScore(asGrid(row));
  const text = row.map(card => card?.name ?? 'an empty space').join(', ');
  return h('figure', { class: 'rules__figure', 'aria-label': `${caption} ${total} ${total === 1 ? 'point' : 'points'}. Cards: ${text}.` },
    h('div', { class: 'well' },
      h('div', { class: 'rules__row' }, row.map(card => cell(card, deckType, { ring: Boolean(card) && getSymbol(card, 'habitat') === WILD }))),
      runs.length > 0 && h('div', { class: 'rules__runs' }, runs.map(run => bar(run.type, run.cells[0].col, 4)))),
    h('figcaption', {},
      h('span', { class: `gain gain--${runs[0]?.type || 'none'}` }, total === 1 ? '1 point' : `${total} points`), ' ', caption));
}

function notesFigure(cards, deckType, noun) {
  const row = cards.slice(0, 3);
  const ticked = new Set(row.map(card => card.id));
  const lines = getFieldNotesLines(asGrid(row), ticked).filter(line => line.kind === 'row');
  return h('figure', { class: 'rules__figure' },
    h('div', { class: 'well' },
      h('div', { class: 'rules__row' }, row.map(card => cell(card, deckType, { ticked: true }))),
      h('div', { class: 'rules__runs' }, lines.map(() => bar('notes', 0, row.length)))),
    h('figcaption', {}, h('span', { class: 'gain gain--notes' }, `${lines.length} point`), ` for the row: it holds three cards and every one is a ticked ${noun}. Each column would be checked in the same way.`));
}

function symbolList(deckType, type, title) {
  return h('div', {},
    h('h4', {}, title),
    h('ul', {}, Object.entries(SYMBOL_ICONS[deckType][type]).map(([symbol, src]) => h('li', {},
      h('img', { src, alt: '' }),
      symbol === WILD ? 'Gold star: wild' : symbolName(symbol, type, deckType)))));
}

export function openRules(deckType = 'australian') {
  const info = deckInfo(deckType);
  const { noun, nouns } = info;
  const place = info.habitat.toLowerCase();
  const kind = info.diet.toLowerCase();
  const london = deckType === 'london';
  const cards = DECK_CARDS[deckType] || DECK_CARDS.australian;
  const examples = rulesExamples(DECK_CARDS[deckType] ? deckType : 'australian');
  const wilds = cards.filter(isWild).length;

  const p = (...children) => h('p', {}, ...children);
  const b = text => h('b', {}, text);
  const title = text => h('h3', {}, text);

  const body = h('div', {},
    title('Reading a card'),
    h('div', { class: 'rules__anatomy' },
      createCard(cards[0], { deckType, face: 'real' }),
      h('ul', {},
        h('li', {}, b(`The ${noun}`), ' and its name.'),
        h('li', {}, b(`${info.habitat}, on the left`), london ? ': where it is.' : ': where it lives.'),
        h('li', {}, b(`${info.diet}, on the right`), london ? ': what sort of place it is.' : ': what it eats.'),
        h('li', {}, b('A fact'), ` about the ${noun}.`),
        h('li', {}, b('Tick box'), '. See Field Notes.'))),
    h('div', { class: 'rules__symbols' },
      symbolList(deckType, 'habitat', `${info.habitat} (left)`),
      symbolList(deckType, 'diet', `${info.diet} (right)`)),
    p(`A gold star is wild: it counts as any ${place}, or any ${kind}. ${wilds === 10 ? 'Ten' : wilds} ${nouns} have one star each.`),

    title('Setup'),
    p(`The deck holds 20 cards per player, shuffled from all 100. The rest stay in the box. 5 cards are dealt face up: the market. Each player has room for a grid up to 6 cards wide and 5 high.`),

    title('Your turn'),
    p(b('1. Take'), ' any one card from the market.'),
    p(b('2. Place'), ' it in your grid. Your first card can go anywhere. After that, a card must share an edge with one already there. Corners don’t count. The grid can grow any way, but never wider than 6 or taller than 5.'),
    p('You must place what you take: no passing or discarding. Cards are never moved, turned or removed.'),
    p(b('3. Top up.'), ' The market is dealt back up to 5 cards, while the deck lasts.'),

    title('Optional: refresh the market'),
    p(`Before you take, if 3 or more market cards share a ${place} or a ${kind}, you may put all 5 on the bottom of the deck and deal 5 new ones. Gold stars don’t count towards the 3, and the deck must have at least 5 cards. Once a turn only.`),

    title('Runs of four'),
    p(`Check every row and column. Each run of four cards side by side that share a symbol scores 1 point. ${info.habitat} and ${kind} are scored separately. Diagonals never score.`),
    figure(examples.four, deckType, `Four in a row. The fifth card has a different ${place}, so the run stops.`),
    figure(examples.five, deckType, `Five in a row. Runs overlap: cards 1 to 4, and 2 to 5. Six in a line would score 3.`),
    figure(examples.wild, deckType, `A wild fills the hole. The gold star counts as ${examples.habitat} here.`),
    p(`Judge every run on its own. A wild can be one thing across its row and another down its column. The game counts it whichever way scores.`),
    figure(examples.gap, deckType, `A gap ends a run. The empty space splits the four into two and two.`),

    title('Field Notes'),
    p(`An optional bonus that grows with your list. ${london ? 'When you visit one of these places in real life, tick its card.' : 'When you see one of these birds in real life, in the wild, tick its card.'} Your ticks are kept in this browser, and every player scores from them.`),
    p(`At the end, each row and each column scores +1 if every card in it is ticked. Empty spaces are ignored. A line with just one card scores, if that card is ticked. A line with no cards scores nothing.`),
    notesFigure(examples.four, deckType, noun),
    p(`Before your first game, tick the ${nouns} you already know you’ve ${london ? 'visited' : 'seen'}: choose “${london ? 'Places I’ve really visited' : 'Birds I’ve really seen'}” on the start page. With no ticks, simply score the runs.`),
    deckType === 'australian' && p('The Paradise Parrot is extinct (last confirmed 1927), so it can’t be ticked.'),

    title('End of the game'),
    p(`The game ends when the deck is empty and the market has been taken. Everyone has 20 ${nouns} and 10 empty spaces. Add your runs and your Field Notes. Most points wins. If tied, the tied player with the most ticked cards in their grid wins. If still tied, share the win.`),
  );

  openDialog({ title: 'Rules', className: 'dialog--rules', body, actions: [{ label: 'Close', kind: 'primary' }] });
}
