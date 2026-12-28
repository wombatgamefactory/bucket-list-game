// The rules, in short. The words follow rule book v4.

import { openDialog } from './dialog.js';
import { deckInfo } from './decks.js';

export function openRules(deckType = 'australian') {
  const { noun, nouns, habitat, diet } = deckInfo(deckType);
  const place = habitat.toLowerCase();
  const kind = diet.toLowerCase();
  openDialog({
    title: 'Rules',
    className: 'dialog--rules',
    body: `
      <h3>Your turn</h3>
      <p><b>Take</b> any one card from the market. <b>Place</b> it in your grid, sharing an edge with a card already there. The grid can grow any way, but never wider than 6 or taller than 5. Then the market is topped up to 5 cards.</p>
      <h3>Refresh the market</h3>
      <p>Before you take, if 3 or more market cards share a ${place} or a ${kind}, you may put all 5 on the bottom of the deck and deal 5 new ones. Wild symbols don’t count towards the 3, and the deck must have at least 5 cards. Once a turn only.</p>
      <h3>Runs of four</h3>
      <p>Each run of four cards side by side that share a symbol scores 1 point. ${habitat} and ${kind} are scored separately. Five in a line hold two runs, so they score 2; six score 3. An empty space ends a run, and diagonals never score.</p>
      <p>A wild symbol counts as any ${place}, or any ${kind}.</p>
      <h3>Field Notes</h3>
      <p>Tick the ${nouns} you have seen in real life. At the end, each row and each column scores 1 if every card in it is ticked. Empty spaces are ignored, and a line with just one ticked ${noun} scores.</p>
      <h3>The end</h3>
      <p>Everyone places 20 cards. Most points wins. If tied, the tied player with the most ticked cards in their grid wins. If still tied, share the win.</p>`,
    actions: [{ label: 'Close', kind: 'primary' }],
  });
}
