import type { IconName } from '../../core/icons'

/** De secties van de Rekenregels, ook te vinden via Beheer. */
export const SECTIONS = ['Bestellen', 'Platen', 'Plaatoptimalisatie', 'Kanten', 'Lades', 'Productiekosten', 'Prijzen', 'Kasten', 'Offerte', 'Facturen', 'Oplevering', 'Nacalculatie', 'Brochure', 'Capaciteit', 'Productie', 'Meldingen', 'Berichten', 'Checklist']
export const SECTION_ICON: Record<string, IconName> = {
  Bestellen: 'cart', Platen: 'layers', Plaatoptimalisatie: 'saw', Kanten: 'edge', Lades: 'drawer', Productiekosten: 'hammer', Prijzen: 'tag', Kasten: 'kast', Offerte: 'doc', Facturen: 'euro',
  Oplevering: 'check', Nacalculatie: 'chart', Brochure: 'image', Capaciteit: 'cal', Productie: 'truck', Meldingen: 'bell', Berichten: 'chat', Checklist: 'clip',
}
