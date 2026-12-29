import { useEffect, useState } from 'react'
import { supabase } from './supabase'

/**
 * Beeld bij een project (29/12/2026): de laatste render of foto uit het dossier. Is er nog geen, dan een strak vlak met de initialen
 * van de klant, in de huisstijl van het logo. Nooit getekende voorbeelden (Olivier: "geen zelfgemaakte pictogrammen per project").
 */
const initials = (name: string | null | undefined) => {
  const w = (name ?? '').trim().split(/\s+/).filter((x) => /^\p{L}/u.test(x))
  return ((w[0]?.[0] ?? '') + (w.length > 1 ? w[w.length - 1][0] : '')).toUpperCase() || 'V'
}
export function ProjectThumb({ url, name }: { url?: string | null; name: string | null | undefined }) {
  return url ? <img className="oz-thumb" src={url} alt="" loading="lazy" /> : <span className="oz-thumb mono" aria-hidden="true">{initials(name)}</span>
}

/** Per project de laatste render, anders de laatste foto. */
export function useProjectImages(codes: string[]) {
  const [urls, setUrls] = useState<Record<string, string>>({})
  const k = codes.join(',')
  useEffect(() => {
    if (!k) return
    let on = true
    ;(async () => {
      const { data } = await supabase.from('project_documents').select('project_code,kind,path').in('project_code', k.split(',')).in('kind', ['Render', 'Foto']).eq('archived', false).like('mime', 'image/%').order('kind', { ascending: false }).order('created_at', { ascending: false }).limit(200)
      const first = new Map<string, string>()
      for (const d of (data ?? []) as { project_code: string; path: string }[]) if (!first.has(d.project_code)) first.set(d.project_code, d.path)
      if (!first.size) return
      const { data: s } = await supabase.storage.from('project-uploads').createSignedUrls([...first.values()], 3600)
      const by = new Map((s ?? []).map((x) => [x.path, x.signedUrl]))
      if (on) setUrls(Object.fromEntries([...first].flatMap(([c, p]) => (by.get(p) ? [[c, by.get(p)!]] : []))))
    })().catch(() => undefined)
    return () => { on = false }
  }, [k])
  return urls
}

