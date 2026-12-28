// Words that change from deck to deck. London has places, not birds.

export const DECK_INFO = {
  australian: {
    id: 'australian',
    title: 'Australian Birds',
    noun: 'bird',
    nouns: 'birds',
    habitat: 'Habitat',
    diet: 'Diet',
    tagline: 'Spot birds in the wild. Score points at the table.',
    alt: 'Bucket List: Australian Birds. Lorikeets, a galah, a cockatoo and a kookaburra among flowering eucalyptus',
  },
  british: {
    id: 'british',
    title: 'British Birds',
    noun: 'bird',
    nouns: 'birds',
    habitat: 'Habitat',
    diet: 'Diet',
    tagline: 'Spot birds in the wild. Score points at the table.',
    alt: 'Bucket List: British Birds. A robin, a puffin, a kingfisher and a pheasant in a bluebell wood',
  },
  london: {
    id: 'london',
    title: 'London',
    noun: 'place',
    nouns: 'places',
    habitat: 'Location',
    diet: 'Category',
    tagline: 'Visit the places. Score points at the table.',
    alt: 'Bucket List: London. Tower Bridge, Big Ben, a Beefeater and a red double-decker bus',
  },
};

export const deckInfo = deckType => DECK_INFO[deckType] || DECK_INFO.australian;

// The browser tab names the deck in play
export function titlePage(deckType) {
  document.title = `Bucket List: ${deckInfo(deckType).title} | Play Online`;
}

export const DIFFICULTIES = {
  easy: 'Easy',
  medium: 'Medium',
  hard: 'Hard',
  expert: 'Expert',
  strategic: 'Strategic',
};
