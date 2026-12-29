/** Pictogrammen van het Overzicht en het menu (29/12/2026): één lijnstijl, 24 x 24. Nieuw pictogram = één regel. */
export const ICONS = {
  home: 'M4 11l8-7 8 7M6 9.5V20h12V9.5M10 20v-5h4v5',
  kast: 'M4 3h16v18H4zM12 3v18M9.5 11v2.5M14.5 11v2.5M4 17h16',
  cart: 'M3 4h2.4l2.2 10.5h10.2L20.5 7H6.2M9.5 20a1 1 0 1 0 0-2 1 1 0 0 0 0 2zM16.5 20a1 1 0 1 0 0-2 1 1 0 0 0 0 2z',
  cal: 'M4 6h16v14H4zM4 10.5h16M8.5 3.5V8M15.5 3.5V8',
  people: 'M9 11a3.4 3.4 0 1 0 0-6.8A3.4 3.4 0 0 0 9 11zM2.8 20c.8-3.6 3.2-5.4 6.2-5.4s5.4 1.8 6.2 5.4M16.2 4.6a3.4 3.4 0 0 1 0 6M18 15c1.8.8 2.8 2.5 3.2 5',
  gear: 'M12 15.2a3.2 3.2 0 1 0 0-6.4 3.2 3.2 0 0 0 0 6.4zM12 2.8v3M12 18.2v3M2.8 12h3M18.2 12h3M5.5 5.5l2.1 2.1M16.4 16.4l2.1 2.1M5.5 18.5l2.1-2.1M16.4 7.6l2.1-2.1',
  mail: 'M3.5 5.5h17v13h-17zM4 6l8 7 8-7',
  tag: 'M3.5 12.2V4h8.2l8.8 8.8-8.2 8.2zM8 8.2h.01',
  box: 'M12 3l8.5 4.3v9.4L12 21l-8.5-4.3V7.3zM3.5 7.3L12 11.7l8.5-4.4M12 11.7V21M7.7 5.2l8.5 4.4',
  euro: 'M17.5 7A6.3 6.3 0 1 0 17.5 17M4 10.4h9M4 13.6h8',
  person: 'M12 11.5a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4.5 20.5c1-4 4-6 7.5-6s6.5 2 7.5 6',
  doc: 'M6 3h8.5L19 7.5V21H6zM14 3v5h5M9 12.5h7M9 16h5',
  clip: 'M6 4.5h12V21H6zM9 3h6v3H9zM9 11.5l1.5 1.5 3-3M9 17h6',
  check: 'M4.5 12.5l5 5L19.5 7',
  plus: 'M12 5v14M5 12h14',
  search: 'M11 17.5a6.5 6.5 0 1 0 0-13 6.5 6.5 0 0 0 0 13zM16 16l4.5 4.5',
  von: 'M12 3v4M12 17v4M3 12h4M17 12h4M6 6l2.5 2.5M15.5 15.5L18 18M18 6l-2.5 2.5M8.5 15.5L6 18',
  go: 'M9 5l7 7-7 7',
  close: 'M6 6l12 12M18 6L6 18',
  clock: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 7.5V12l3 2',
} as const
export type IconName = keyof typeof ICONS
export const Icon = ({ n, w = 1.8 }: { n: IconName; w?: number }) => <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={w} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={ICONS[n]} /></svg>
