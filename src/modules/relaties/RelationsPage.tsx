import { useState } from 'react'
import { useSearchParams } from 'react-router'
import { NewRelation, type RelTable } from './NewRelation'
import { supabase } from '../../core/supabase'
import { toast } from '../../core/toast'
import { RelationCards } from './RelationCards'
import { EditableTable, type EditCol } from '../../core/EditableTable'
import { Icon, type IconName } from '../../core/icons'
import { IconBtn, PageHead, Tiles, type Tone } from '../../core/kit'

type Section = { id: string; label: string; icon: IconName; tone: Tone; table: string; intro: string; columns: EditCol[]; orderBy: string; newRow: Record<string, unknown>; canDelete: boolean }

const SECTIONS: Section[] = [
  {
    id: 'klanten', icon: 'person', tone: 'klant', label: 'Klanten', table: 'clients', orderBy: 'client_number', newRow: { last_name: 'Nieuwe klant' }, canDelete: false,
    intro: 'Iemand met enkel een aanvraag is een aanvrager; hij wordt klant zodra je hem een offerte verstuurt (of al gefactureerd is in Yuki). Ze komen vanzelf binnen: elke nacht uit Yuki, bij een nieuwe aanvraag (Bookings) en bij de eerste upload uit PaletteCAD. Bestaande gegevens worden nooit overschreven door Yuki, enkel lege velden aangevuld.',
    columns: [
      { key: 'client_number', label: 'Nr', type: 'number', width: 60 },
      { key: 'first_name', label: 'Voornaam' },
      { key: 'last_name', label: 'Naam' },
      { key: 'company', label: 'Bedrijf' },
      { key: 'email', label: 'E-mail', placeholder: 'naam@voorbeeld.be' },
      { key: 'phone', label: 'Telefoon' },
      { key: 'street', label: 'Straat' },
      { key: 'postal_code', label: 'Postcode', width: 80 },
      { key: 'city', label: 'Gemeente' },
      { key: 'language', label: 'Taal', type: 'select', options: ['nl', 'en', 'de'], width: 70 },
    ],
  },
  {
    id: 'partners', icon: 'saw', tone: 'taken', label: 'Partners', table: 'partners', orderBy: 'name', newRow: { name: 'Nieuwe partner' }, canDelete: true,
    intro: 'Productiepartners, bijvoorbeeld voor het zagen en frezen van de platen. Met een e-mailadres krijgt de partner toegang tot het partnerportaal.',
    columns: [
      { key: 'name', label: 'Naam' },
      { key: 'services', label: 'Doet voor ons' },
      { key: 'contact_person', label: 'Contactpersoon' },
      { key: 'email', label: 'E-mail', placeholder: 'naam@bedrijf.be' },
      { key: 'phone', label: 'Telefoon' },
      { key: 'city', label: 'Gemeente' },
      { key: 'active', label: 'Actief', type: 'bool', width: 60 },
    ],
  },
  {
    id: 'onderaannemers', icon: 'hammer', tone: 'bestellen', label: 'Onderaannemers', table: 'subcontractors', orderBy: 'name', newRow: { name: 'Nieuwe onderaannemer', trade: 'contractor', active: true }, canDelete: true,
    intro: 'Plaatsers, elektricien, schilder … Met een e-mailadres krijgen ze toegang tot hun jobs in het portaal.',
    columns: [
      { key: 'name', label: 'Naam' },
      { key: 'trade', label: 'Vak' },
      { key: 'contact_person', label: 'Contactpersoon' },
      { key: 'email', label: 'E-mail', placeholder: 'naam@bedrijf.be' },
      { key: 'phone', label: 'Telefoon' },
      { key: 'city', label: 'Gemeente' },
      { key: 'active', label: 'Actief', type: 'bool', width: 60 },
    ],
  },
]

/** Klanten, partners en onderaannemers. Wijzigen = klikken en typen; wordt meteen bewaard. */
export function RelationsPage() {
  const [params, setParams] = useSearchParams()
  const sec = SECTIONS.find((s) => s.id === params.get('tab')) ?? SECTIONS[0]
  const [fid, fkey] = (params.get('focus') ?? '').split(':')
  // focus (vanuit de control tower of het zoeken) opent meteen de tabel
  const view = params.get('view') === 'tabel' || (fid && fkey) ? 'tabel' : 'kaarten'
  const [adding, setAdding] = useState(false)
  const [ver, setVer] = useState(0)
  return (
    <section>
      <PageHead title="Relaties" help={sec.intro}>
        <button className="primary" onClick={() => setAdding(true)}><Icon n="plus" w={2.2} />Nieuw</button>
        {sec.id === 'klanten' && <YukiClients onDone={() => setVer((v) => v + 1)} />}
        <IconBtn icon="pen" label={view === 'tabel' ? 'Terug naar de kaarten' : 'Bewerken in een tabel'} on={view === 'tabel'} onClick={() => setParams(view === 'tabel' ? { tab: sec.id } : { tab: sec.id, view: 'tabel' }, { replace: true })} />
      </PageHead>
      <Tiles small label="Soort" active={sec.id} items={SECTIONS.map((s) => ({ key: s.id, label: s.label, icon: s.icon, tone: s.tone }))}
        onPick={(id) => { setAdding(false); setParams(view === 'tabel' ? { tab: id, view: 'tabel' } : { tab: id }, { replace: true }) }} />
      {adding && <NewRelation key={sec.id} table={sec.table as RelTable} onCancel={() => setAdding(false)} onDone={() => { setAdding(false); setVer((v) => v + 1) }} />}
      {view === 'kaarten' ? (
        <RelationCards key={sec.table + ver} table={sec.table as 'clients' | 'subcontractors' | 'partners'} onEdit={(id) => setParams({ tab: sec.id, view: 'tabel', focus: `${id}:${sec.table === 'clients' ? 'last_name' : 'name'}` }, { replace: true })} />
      ) : (<>
      {fid && fkey && <p className="notice">Vul het gemarkeerde veld in en druk op Enter.</p>}
      <EditableTable
        key={sec.id + ver}
        table={sec.table}
        columns={sec.columns}
        orderBy={sec.orderBy}
        newRow={sec.newRow}
        canDelete={sec.canDelete}
        focus={fid && fkey ? { id: fid, key: fkey } : undefined}
      />
      </>)}
    </section>
  )
}

/** Klanten nu ophalen uit Yuki (gebeurt ook elke nacht). Enkel klanten, geen leveranciers; nooit iets overschrijven. */
function YukiClients({ onDone }: { onDone: () => void }) {
  const [busy, setBusy] = useState(false)
  return <button disabled={busy} onClick={async () => {
    setBusy(true)
    const { data, error } = await supabase.functions.invoke('yuki', { body: { action: 'sync_clients' } })
    setBusy(false)
    if (error || data?.error) { toast(error?.message ?? data.error, 'err'); return }
    toast(data.created ? `${data.created} nieuwe klant(en) uit Yuki` : 'Alles al bijgewerkt')
    onDone()
  }}><Icon n="refresh" />{busy ? 'Ophalen…' : 'Yuki'}</button>
}
