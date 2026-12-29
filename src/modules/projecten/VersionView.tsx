import { Navigate, useParams, useSearchParams } from 'react-router'

/** Oude adressen van een ontwerpversie (/projecten/<code>/v/<versie>?tab=platen): nu één kostenblad op de projectpagina, stap Kosten. */
export function VersionView() {
  const { code = '', version = '' } = useParams()
  const [params] = useSearchParams()
  const tab = params.get('tab') ?? '', to = `/projecten/${encodeURIComponent(code)}`
  if (tab === 'controle') return <Navigate replace to={`${to}?tab=tekening`} />
  const whole = !tab || ['projectkosten', 'kosten', 'overzicht'].includes(tab)
  return <Navigate replace to={`${to}?tab=kosten&v=${encodeURIComponent(version)}${whole ? '' : `&rubriek=${encodeURIComponent(tab)}`}`} />
}
