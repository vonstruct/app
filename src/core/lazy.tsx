import { lazy, Suspense, type ComponentType, type ReactNode } from 'react'
import { Loading } from './ui'

/**
 * Pagina's pas downloaden als je ze opent (29/12/2026). Na een nieuwe versie bestaat het oude bestand niet meer op de server:
 * dan de app één keer herladen (hoogstens om de 30 s, anders toont de foutopvang de melding).
 */
export function lazyPage<K extends string, P extends object = Record<string, never>>(load: () => Promise<Record<K, ComponentType<P>>>, name: K) {
  const Page = lazy(async () => {
    try { return { default: (await load())[name] as ComponentType<any> } } // eslint-disable-line @typescript-eslint/no-explicit-any
    catch (e) {
      let last = 0
      try { last = Number(sessionStorage.getItem('lazyReload') ?? 0) } catch { /* geen opslag */ }
      if (Date.now() - last > 30_000) {
        let ok = false
        try { sessionStorage.setItem('lazyReload', String(Date.now())); ok = true } catch { /* geen opslag: niet herladen, anders een lus */ }
        if (ok) { window.location.reload(); return new Promise<never>(() => undefined) }
      }
      throw e
    }
  })
  return function LazyPage(props: P) { return <Suspense fallback={<Loading />}><Page {...props} /></Suspense> }
}
export const LazyBoundary = ({ children }: { children: ReactNode }) => <Suspense fallback={<Loading />}>{children}</Suspense>
