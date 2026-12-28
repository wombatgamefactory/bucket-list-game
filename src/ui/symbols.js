// Web-size symbol, card and card-back pictures. Paths are relative to the site root.
// London: habitat holds its locations and diet its categories.
// Made by tools/make-web-game-images-v1.py from the card CSVs.

export const SYMBOL_ICONS = {
  australian: {
    habitat: {
      "Rainforest": 'images/ui/symbols/australian/rainforest.webp',
      "Bushland & Scrub": 'images/ui/symbols/australian/bushland-scrub.webp',
      "Wetlands & Waterways": 'images/ui/symbols/australian/wetlands-waterways.webp',
      "Coastal & Ocean": 'images/ui/symbols/australian/coastal-ocean.webp',
      "Outback & Grassland": 'images/ui/symbols/australian/outback-grassland.webp',
      "WILD": 'images/ui/symbols/australian/wild.webp',
    },
    diet: {
      "Seeds & Grain": 'images/ui/symbols/australian/seeds-grain.webp',
      "Nectar & Fruit": 'images/ui/symbols/australian/nectar-fruit.webp',
      "Insects & Invertebrates": 'images/ui/symbols/australian/insects-invertebrates.webp',
      "Fish & Aquatic Prey": 'images/ui/symbols/australian/fish-aquatic-prey.webp',
      "Meat & Carrion": 'images/ui/symbols/australian/meat-carrion.webp',
      "WILD": 'images/ui/symbols/australian/wild.webp',
    },
  },
  british: {
    habitat: {
      "Garden & Urban": 'images/ui/symbols/british/garden-urban.webp',
      "Woodland": 'images/ui/symbols/british/woodland.webp',
      "Farmland & Grassland": 'images/ui/symbols/british/farmland-grassland.webp',
      "Wetlands & Waterways": 'images/ui/symbols/british/wetlands-waterways.webp',
      "Coastal & Marine": 'images/ui/symbols/british/coastal-marine.webp',
      "WILD": 'images/ui/symbols/british/wild-habitat.webp',
    },
    diet: {
      "Seeds & Grain": 'images/ui/symbols/british/seeds-grain.webp',
      "Berries & Fruit": 'images/ui/symbols/british/berries-fruit.webp',
      "Insects & Invertebrates": 'images/ui/symbols/british/insects-invertebrates.webp',
      "Fish & Aquatic Prey": 'images/ui/symbols/british/fish-aquatic-prey.webp',
      "Meat & Carrion": 'images/ui/symbols/british/meat-carrion.webp',
      "WILD": 'images/ui/symbols/british/wild-diet.webp',
    },
  },
  london: {
    habitat: {
      "Historic Landmarks": 'images/ui/symbols/london/historic-landmarks.webp',
      "Museums & Galleries": 'images/ui/symbols/london/museums-galleries.webp',
      "Royal Palaces": 'images/ui/symbols/london/royal-palaces.webp',
      "Theatres & Entertainment": 'images/ui/symbols/london/theatres-entertainment.webp',
      "Viewpoints": 'images/ui/symbols/london/viewpoints.webp',
      "WILD": 'images/ui/symbols/london/wild-location.webp',
    },
    diet: {
      "Food & Dining": 'images/ui/symbols/london/food-dining.webp',
      "Markets": 'images/ui/symbols/london/markets.webp',
      "Neighbourhoods": 'images/ui/symbols/london/neighbourhoods.webp',
      "Parks & Gardens": 'images/ui/symbols/london/parks-gardens.webp',
      "River & Water": 'images/ui/symbols/london/river-water.webp',
      "WILD": 'images/ui/symbols/london/wild-category.webp',
    },
  },
};

export const cardImage = (deckType, id) => `images/cards/${deckType}/${id}.webp`;
export const deckBack = (deckType) => `images/ui/back-${deckType}.webp`;
