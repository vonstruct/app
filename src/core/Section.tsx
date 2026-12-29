import type { ReactNode } from 'react'
import { useLocation } from 'react-router'
import { PageHead, Tiles, type TileItem } from './kit'

/**
 * Een pagina met kop en keuzes (tegels). Elke keuze is een eigen adres, zodat links en terugknop werken.
 * Menu: Overzicht · Projecten · Bestellen · Agenda · Relaties · VON · Beheer (Layout.tsx). Elk ding heeft één thuis.
 */
export type Tab = TileItem & { to: string }
export const AGENDA: Tab[] = [
  { key: 'agenda', to: '/agenda', label: 'Agenda', icon: 'cal', tone: 'klant' },
  { key: 'opdrachten', to: '/opdrachten', label: 'Opdrachten', icon: 'hammer', tone: 'bestellen' },
  { key: 'capaciteit', to: '/capaciteit', label: 'Capaciteit', icon: 'chart', tone: 'ophalen' },
  { key: 'taken', to: '/taken', label: 'Taken', icon: 'clip', tone: 'taken' },
]
export const PROJECTEN: Tab[] = [
  { key: 'projecten', to: '/projecten', label: 'Projecten', icon: 'kast', tone: 'klant' },
  { key: 'facturen', to: '/facturen', label: 'Facturen', icon: 'euro', tone: 'betalen' },
  { key: 'cijfers', to: '/cijfers', label: 'Cijfers', icon: 'chart', tone: 'prijs' },
]
export const BEHEER = { to: '/beheer', label: 'Beheer' }

export function SectionTabs({ tabs, label }: { tabs: Tab[]; label: string }) {
  const loc = useLocation()
  return <Tiles small items={tabs} active={tabs.find((t) => t.to === loc.pathname)?.key} label={label} />
}

export function Section({ title, help, tabs, back, actions, children }: { title: string; help?: ReactNode; tabs?: Tab[]; back?: { to: string; label: string }; actions?: ReactNode; children: ReactNode }) {
  return (
    <section className="section">
      <PageHead title={title} help={help} back={back}>{actions}</PageHead>
      {tabs && tabs.length > 1 && <SectionTabs tabs={tabs} label={title} />}
      <div className="section-body">{children}</div>
    </section>
  )
}
