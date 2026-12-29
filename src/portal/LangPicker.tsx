import { LANGS, type Lang } from './i18n'

export function LangPicker({ lang, onPick, label }: { lang: Lang; onPick: (l: Lang) => void; label: string }) {
  return (
    <div className="lang-pick" role="group" aria-label={label}>
      {LANGS.map((l) => (
        <button key={l.id} type="button" className={l.id === lang ? 'on' : ''} aria-pressed={l.id === lang} onClick={() => onPick(l.id)}>{l.label}</button>
      ))}
    </div>
  )
}
