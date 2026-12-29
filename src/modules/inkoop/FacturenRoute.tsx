import { useSearchParams } from 'react-router'
import { PROJECTEN, Section } from '../../core/Section'
import { Invoices } from '../facturen/Invoices'
import { InkoopPage } from './InkoopPage'

/** /facturen?tab=aankoop = aankoopfacturen (Bestellen); /facturen = verkoopfacturen van alle projecten (Projecten). */
export function FacturenRoute() {
  const [params] = useSearchParams()
  return params.get('tab') === 'aankoop' ? <InkoopPage view="facturen" /> : <Section title="Facturen" tabs={PROJECTEN}><Invoices /></Section>
}
