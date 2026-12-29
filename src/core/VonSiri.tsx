import { Help } from './kit'
import { useEffect, useState } from 'react'
import { supabase } from './supabase'

/** Siri-koppeling voor VON: sleutel aanmaken/intrekken en stappenplan voor de Opdrachten-app op de iPhone. */
type Key = { id: string; name: string; created_at: string; last_used: string | null; uses: number; revoked_at: string | null }

const Steps = ({ endpoint, token }: { endpoint: string; token: string }) => (
  <div className="siri-steps">
    <h4>1. "Vraag VON" (vraag stellen)</h4>
    <ol>
      <li>Open de app <b>Opdrachten</b> op je iPhone → <b>+</b> (rechtsboven).</li>
      <li>Tik op de naam bovenaan en noem de opdracht <b>Vraag VON</b>.</li>
      <li>Voeg de actie <b>Dicteer tekst</b> toe (taal: Nederlands (België), stop met luisteren: na pauze).</li>
      <li>Voeg de actie <b>Haal inhoud op van URL</b> toe. URL: <Copy text={endpoint} />. Tik op de pijl ›:
        <ul>
          <li>Methode: <b>POST</b></li>
          <li>Headers → Nieuwe header: sleutel <code>x-von-key</code>, waarde: <Copy text={token} label="de sleutel" /></li>
          <li>Hoofdtekst verzoek: <b>JSON</b> → Nieuw veld (tekst) <code>mode</code> = <code>vraag</code>, Nieuw veld (tekst) <code>question</code> = <b>Gedicteerde tekst</b></li>
        </ul>
      </li>
      <li>Voeg de actie <b>Spreek tekst</b> toe met <b>Inhoud van URL</b>.</li>
      <li>Klaar: zeg <b>"Hey Siri, vraag VON"</b>.</li>
    </ol>
    <h4>2. Snelkoppelingen (zonder vraag)</h4>
    <p className="small">Zelfde als hierboven, maar <b>zonder</b> "Dicteer tekst" en met enkel het veld <code>mode</code>:</p>
    <ul className="small">
      <li>Naam <b>Mijn briefing</b> → <code>mode</code> = <code>briefing</code> ("Hey Siri, mijn briefing")</li>
      <li>Naam <b>Wat moet ik doen</b> → <code>mode</code> = <code>todo</code></li>
      <li>Naam <b>Mijn dag</b> → <code>mode</code> = <code>dag</code></li>
      <li>Naam <b>Mijn taken</b> → <code>mode</code> = <code>taken</code></li>
    </ul>
    <h4>3. "Noteer taak" (taak inspreken)</h4>
    <p className="small">Dupliceer <b>Vraag VON</b>, noem ze <b>Noteer taak</b> en zet <code>mode</code> = <code>taak</code> (het veld <code>question</code> met Gedicteerde tekst blijft). Zeg "Hey Siri, noteer taak" → "Jan bellen over het werkblad, tegen vrijdag".</p>
    <p className="small muted">Tip: maak eerst "Vraag VON", houd ze ingedrukt → <b>Dupliceer</b> en pas naam en velden aan.</p>
    <h4>4. "Praat met VON" (blijft luisteren; stopt bij "stop" of ± 20 seconden stilte)</h4>
    <ol>
      <li>Dupliceer <b>Vraag VON</b> en noem ze <b>Praat met VON</b>.</li>
      <li>Bovenaan: actie <b>Getal</b> = <code>0</code>, daarna <b>Stel variabele in</b> → naam <code>Stilte</code>.</li>
      <li>Daarna <b>Herhaal</b> (<b>50</b> keer). Binnen Herhaal komt alles hieronder.</li>
      <li><b>Dicteer tekst</b> (Nederlands (België), stop met luisteren: <b>na pauze</b>).</li>
      <li><b>Als</b> Gedicteerde tekst <b>bevat</b> <code>stop</code> → <b>Stop deze opdracht</b>. Einde Als.</li>
      <li><b>Als</b> Gedicteerde tekst <b>heeft een waarde</b>:
        <ul>
          <li><b>Getal</b> <code>0</code> → <b>Stel variabele in</b> <code>Stilte</code> (teller terug op nul)</li>
          <li><b>Haal inhoud op van URL</b> (zoals bij Vraag VON) en <b>Spreek tekst</b> met Inhoud van URL (<b>Wacht tot klaar</b> aan)</li>
        </ul>
      </li>
      <li><b>Anders</b> (niets gezegd):
        <ul>
          <li><b>Bereken</b> <code>Stilte</code> <b>+</b> <code>1</code> → <b>Stel variabele in</b> <code>Stilte</code></li>
          <li><b>Als</b> <code>Stilte</code> <b>is groter dan</b> <code>2</code> → <b>Spreek tekst</b> "Tot straks" en <b>Stop deze opdracht</b></li>
        </ul>
        Einde Als.</li>
      <li>Zeg <b>"Hey Siri, praat met VON"</b>. VON luistert na elk antwoord opnieuw. Zeg je ± 20 seconden niets (3 keer na elkaar stilte), dan stopt het vanzelf; of zeg <b>"stop"</b>.</li>
    </ol>
    <p className="small muted">Een exacte wachttijd instellen laat Apple niet toe: elke luisterbeurt wacht enkele seconden op stilte. Wil je langer wachten, zet het getal bij "groter dan" hoger (bv. 3 of 4).</p>
  </div>
)

function Copy({ text, label }: { text: string; label?: string }) {
  const [ok, setOk] = useState(false)
  return (
    <span className="copy">
      <code>{label ? '•••• ' + text.slice(-4) : text}</code>
      <button className="link small" onClick={async () => { try { await navigator.clipboard.writeText(text); setOk(true); setTimeout(() => setOk(false), 1500) } catch { /* geen klembord */ } }}>{ok ? '✓ gekopieerd' : 'kopieer'}</button>
    </span>
  )
}

export function VonSiri() {
  const [keys, setKeys] = useState<Key[] | null>(null)
  const [fresh, setFresh] = useState<{ token: string; endpoint: string } | null>(null)
  const [msg, setMsg] = useState<string | null>(null)
  const load = async () => {
    const { data } = await supabase.functions.invoke('von-keys', { body: { action: 'list' } })
    setKeys(((data as { keys?: Key[] } | null)?.keys ?? []).filter((k) => !k.name.startsWith('test')))
  }
  useEffect(() => { load() }, [])
  const create = async () => {
    setMsg(null)
    const { data, error } = await supabase.functions.invoke('von-keys', { body: { action: 'create', name: 'iPhone' } })
    const d = data as { token?: string; endpoint?: string; error?: string } | null
    if (error || !d?.token) { setMsg(d?.error ?? 'Aanmaken mislukt.'); return }
    setFresh({ token: d.token, endpoint: d.endpoint! })
    load()
  }
  const revoke = async (id: string) => {
    if (!confirm('Deze sleutel intrekken? Siri-opdrachten met deze sleutel werken dan niet meer.')) return
    await supabase.functions.invoke('von-keys', { body: { action: 'revoke', id } })
    load()
  }
  const active = (keys ?? []).filter((k) => !k.revoked_at)
  return (
    <div className="von-siri">
      <p><b>VON via Siri</b> <Help>Zeg "Hey Siri, vraag VON", stel je vraag, Siri leest het antwoord voor. Ook met vergrendeld scherm, AirPods en in de auto. Via Siri kan VON enkel lezen en antwoorden.</Help></p>
      {fresh ? (
        <>
          <p className="notice small">Je sleutel is aangemaakt. Kopieer hem nu in de Opdrachten-app: hij wordt <b>maar één keer</b> getoond. Deel hem met niemand.</p>
          <Steps endpoint={fresh.endpoint} token={fresh.token} />
          <button onClick={() => setFresh(null)}>Klaar</button>
        </>
      ) : (
        <>
          {keys === null ? <p className="muted small">Laden…</p> : active.length > 0 ? (
            <ul className="mini">
              {active.map((k) => (
                <li key={k.id}>
                  <span>{k.name}</span>
                  <span className="muted small"> sinds {new Date(k.created_at).toLocaleDateString('nl-BE')} · {k.uses}× gebruikt{k.last_used ? `, laatst ${new Date(k.last_used).toLocaleString('nl-BE', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}` : ''}</span>
                  <button className="link small" onClick={() => revoke(k.id)}>intrekken</button>
                </li>
              ))}
            </ul>
          ) : <p className="muted small">Nog geen Siri-sleutel.</p>}
          <button className="primary" onClick={create}>{active.length ? 'Nieuwe sleutel maken' : 'Sleutel maken en stappen tonen'}</button>
          {msg && <p className="bad-text small">{msg}</p>}
        </>
      )}
    </div>
  )
}
