# Bucket List: the browser game

A free browser version of the tabletop card game **Bucket List** by Dean Morris. Take a card, place it in your own grid, and score runs of four that share a habitat or a diet. Tick the birds you have really seen to score more.

**[Play it now](https://www.wombatgamefactory.com/bucket-list-game/)** · [About the game](https://www.wombatgamefactory.com/games/bucket_list.html)

- Three decks: Australian Birds, British Birds and London.
- 1 to 5 players, each a person or a computer player (Easy, Medium, Hard, Expert, Strategic).
- **Field Notes:** tick the birds (or places) you have really seen in a picture gallery. The ticks stay in your browser. You can also tick some at random, or play without.
- Works with a mouse, by touch and by keyboard, on a computer or a phone.

## The rules in short

1. **Take** one of the five face-up cards.
2. **Place** it in your grid, touching the edge of a card already there. The grid can grow any way, up to 6 cards wide and 5 tall.
3. The market is dealt back up to five. If three or more market cards share a habitat or a diet, you may first put all five on the bottom of the deck and deal five new ones (once a turn, with at least five cards in the deck; wilds don't count).

Everyone places 20 cards. Then:

- Every run of four side by side, in a row or column, that shares a habitat scores 1. The same goes for diet. Runs overlap, so five in a row score 2. A gold star is wild.
- Every row or column in which each card is ticked scores 1. Empty spaces are ignored.
- Most points wins. A tie goes to the player with the most ticked cards in their grid, then it is shared.

The full rules, with diagrams, are in the game.

## Development

Plain ES modules: no build step and no dependencies.

```bash
npm run dev    # serve the folder at http://localhost:9000
npm test       # the rules and the computer players, about 10 seconds (Node 20 or later)
```

```
index.html, style.css
images/cards/    one WebP picture per card, loaded as needed
images/ui/       symbols, card backs and backgrounds
src/engine/      cards, rules and scoring; no page code
src/bots/        the five computer players
src/ui/          the start page, Field Notes page, table and end screen
tests/           rules and computer player tests
```

Add `?seed=123` to the address to make a game repeatable while testing.

`index.html` loads the Wombat Game Factory Google Analytics property behind the CookieYes consent banner. The game sends `game_start` and `game_complete`; it never sends anything typed by a player, nor the birds they have ticked.

## Copyright

© 2026 Dean Morris. All rights reserved. See [LICENSE](LICENSE).
