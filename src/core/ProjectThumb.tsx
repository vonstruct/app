import { useEffect, useState } from 'react'
import { supabase } from './supabase'

/**
 * Klein beeld bij een project (29/12/2026): de laatste render of foto uit de documenten; is er nog geen, dan een tekening volgens de titel.
 */
export const drawingOf = (title: string | null) => (/bad|wastafel|sanitair/i.test(title ?? '') ? 'bad' : /keuken/i.test(title ?? '') ? 'keuken' : /dressing|kast|bureau|berging|bibliotheek|meubel/i.test(title ?? '') ? 'kast' : 'keuken')
const DRAW: Record<string, React.ReactNode> = {
  keuken: <><rect x="0" y="0" width="400" height="190" fill="#E3E8EC"  /><rect x="0" y="160" width="400" height="30" fill="#BFAF9B"  /><rect x="24" y="18" width="66" height="142" fill="#C79A63"  /><rect x="90" y="18" width="66" height="142" fill="#C79A63"  /><path d="M90 18v142M24 96h132" stroke="#A97C48" strokeWidth="2" /><rect x="98" y="58" width="50" height="34" fill="#23262B" rx="2" /><rect x="98" y="102" width="50" height="26" fill="#23262B" rx="2" /><rect x="106" y="66" width="34" height="16" fill="#4A5058"  /><rect x="156" y="30" width="220" height="42" fill="#F7F5F0"  /><path d="M211 30v42M266 30v42M321 30v42" stroke="#DEDAD0" strokeWidth="2" /><rect x="156" y="72" width="220" height="3" fill="#F4D58A"  /><rect x="156" y="75" width="220" height="27" fill="#CFD6DA"  /><rect x="156" y="102" width="220" height="7" fill="#5B5F63"  /><rect x="156" y="109" width="220" height="46" fill="#C79A63"  /><path d="M229 109v46M302 109v46M156 131h73M302 131h74" stroke="#A97C48" strokeWidth="2" /><path d="M262 102V88q0-7 8-7t8 7" stroke="#23262B" strokeWidth="3" fill="none" /><rect x="76" y="122" width="190" height="7" fill="#F2F0EA"  /><rect x="84" y="129" width="174" height="38" fill="#F7F5F0"  /><path d="M142 129v38M200 129v38" stroke="#DEDAD0" strokeWidth="2" /><path d="M130 0v44M210 0v44" stroke="#23262B" strokeWidth="1.5" /><path d="M118 54q12-20 24 0zM198 54q12-20 24 0z" fill="#C9A24A" /></>,
  bad: <><rect x="0" y="0" width="400" height="190" fill="#E3E8EC"  /><rect x="0" y="160" width="400" height="30" fill="#BFAF9B"  /><rect x="0" y="0" width="400" height="120" fill="#D5DEDB"  /><path d="M0 40h400M0 80h400M0 120h400M80 0v120M160 0v120M240 0v120M320 0v120" stroke="#E9EFED" strokeWidth="2" /><circle cx="150" cy="54" r="36" fill="#F3F7F8" stroke="#C9A24A" strokeWidth="4" /><rect x="70" y="104" width="160" height="8" fill="#F7F5F0"  /><rect x="74" y="112" width="152" height="34" fill="#C79A63"  /><path d="M150 112v34" stroke="#A97C48" strokeWidth="2" /><path d="M150 104V92h14" stroke="#23262B" strokeWidth="4" fill="none" /><rect x="290" y="30" width="66" height="130" fill="#F7F5F0"  /><path d="M290 95h66" stroke="#DEDAD0" strokeWidth="2" /><rect x="296" y="36" width="54" height="22" fill="#C79A63"  /></>,
  kast: <><rect x="0" y="0" width="400" height="190" fill="#E3E8EC"  /><rect x="0" y="160" width="400" height="30" fill="#BFAF9B"  /><rect x="40" y="14" width="320" height="146" fill="#F7F5F0"  /><rect x="48" y="22" width="96" height="130" fill="#C79A63"  /><rect x="152" y="22" width="96" height="130" fill="#C79A63"  /><rect x="256" y="22" width="96" height="130" fill="#C79A63"  /><rect x="48" y="72" width="96" height="4" fill="#F7F5F0"  /><rect x="152" y="104" width="96" height="4" fill="#F7F5F0"  /><rect x="152" y="126" width="96" height="4" fill="#F7F5F0"  /><path d="M56 34h80M264 34h80" stroke="#23262B" strokeWidth="3" /><rect x="62" y="36" width="11" height="32" fill="#1F3A66"  /><rect x="76" y="36" width="11" height="32" fill="#8C95A5"  /><rect x="90" y="36" width="11" height="32" fill="#F7F5F0"  /><rect x="104" y="36" width="11" height="32" fill="#7C8A6A"  /><rect x="118" y="36" width="11" height="32" fill="#23262B"  /><rect x="270" y="36" width="13" height="84" fill="#F7F5F0"  /><rect x="286" y="36" width="13" height="84" fill="#1F3A66"  /><rect x="302" y="36" width="13" height="84" fill="#A5533F"  /><rect x="318" y="36" width="13" height="84" fill="#8C95A5"  /><rect x="162" y="84" width="34" height="20" fill="#7C8A6A"  /><rect x="204" y="88" width="34" height="16" fill="#F7F5F0"  /><rect x="162" y="40" width="76" height="24" fill="#DCC39D"  /></>,
}
export function ProjectThumb({ url, title }: { url?: string | null; title: string | null }) {
  return url ? <img className="oz-thumb" src={url} alt="" loading="lazy" /> : <svg className="oz-thumb" viewBox="0 0 400 190" preserveAspectRatio="xMidYMid slice" aria-hidden="true">{DRAW[drawingOf(title)]}</svg>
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

