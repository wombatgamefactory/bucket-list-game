// Inline SVG icons. They take the colour of the text around them.

const svg = (body, extra = '') =>
  `<svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" ${extra}>${body}</svg>`;

export const ICONS = {
  habitat: svg('<path d="M12 21v-8"/><path d="M12 16l3.5-3"/><path d="M7.5 14.5a4.5 4.5 0 0 1-1.2-8.6 6 6 0 0 1 11.4 0 4.5 4.5 0 0 1-1.2 8.6c-1.7.2-3 .2-4.5.2s-2.800 0-4.500-.2z"/><path d="M8 21h8"/>'),
  diet: svg('<path d="M11 8c-4.500-1-7 2-6.500 6s3.500 7 6 6.500c1-.2 1.500-.2 2.500 0 2.500.5 5.500-2.500 6-6.500S17 7 13 8c-.8.2-1.200.2-2 0z"/><path d="M12 8c0-2.500 1-4.200 3.500-5"/>'),
  location: svg('<path d="M12 21s7-6.200 7-11.500A7 7 0 0 0 5 9.500C5 14.800 12 21 12 21z"/><circle cx="12" cy="9.500" r="2.500"/>'),
  category: svg('<path d="M4 4h7.500L20 12.500 12.500 20 4 11.500z"/><circle cx="8" cy="8" r="1.200"/>'),
  notes: svg('<path d="M4.500 12.500l5 5L19.500 6.500"/>', 'style="stroke-width:3.2"'),
  tick: '<svg class="tick" viewBox="0 0 24 24" aria-hidden="true"><path d="M3.500 12.800l5.800 6L21 4.800" fill="none" stroke="#fff" stroke-width="7.500" stroke-linecap="round" stroke-linejoin="round"/><path d="M3.500 12.800l5.800 6L21 4.800" fill="none" stroke="#2f8f2f" stroke-width="4.500" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  plus: svg('<path d="M12 6v12M6 12h12"/>'),
  close: svg('<path d="M6 6l12 12M18 6L6 18"/>'),
  rules: svg('<path d="M12 6.500C10 5 7 4.500 3.500 4.800v13.500c3.500-.3 6.500.2 8.500 1.700 2-1.500 5-2 8.500-1.700V4.800C17 4.500 14 5 12 6.500z"/><path d="M12 6.500V20"/>'),
  restart: svg('<path d="M4.500 12a7.500 7.500 0 1 0 2.300-5.400L4 9.200"/><path d="M4 4.500v4.700h4.700"/>'),
  deal: svg('<path d="M20 7.500H7.500A3.500 3.500 0 0 0 4 11"/><path d="M17 4.500l3 3-3 3"/><path d="M4 16.500h12.500A3.500 3.500 0 0 0 20 13"/><path d="M7 19.500l-3-3 3-3"/>'),
  expand: svg('<path d="M14 4.500h5.500V10M10 19.500H4.500V14M19.500 4.500L13.500 10.500M4.500 19.500l6-6"/>'),
  person: svg('<circle cx="12" cy="8" r="3.500"/><path d="M5 20c.6-4 3.300-6 7-6s6.400 2 7 6"/>'),
  computer: svg('<rect x="4" y="5" width="16" height="11" rx="1.500"/><path d="M9 20h6M12 16v4"/>'),
  trophy: svg('<path d="M8 4h8v5.500a4 4 0 0 1-8 0z"/><path d="M8 5.500H4.500c0 3 1.300 4.700 3.800 5M16 5.500h3.500c0 3-1.300 4.700-3.800 5M12 13.500V17M8.500 20h7M10 17h4v3h-4z"/>'),
  cards: svg('<rect x="3.500" y="7.500" width="14" height="11" rx="1.500"/><path d="M7 4.500h12a1.500 1.500 0 0 1 1.500 1.500v9"/>'),
};

// The icon that stands for a kind of point
export function pointIcon(type, deckType) {
  if (type === 'notes') return ICONS.notes;
  if (deckType === 'london') return type === 'habitat' ? ICONS.location : ICONS.category;
  return ICONS[type];
}
