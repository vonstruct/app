import { createElement } from 'react'
import { Navigate, useLocation } from 'react-router'
import type { AppModule } from '../../core/module'
import { lazyPage } from '../../core/lazy'

const GeldPage = lazyPage(() => import('./GeldPage'), 'GeldPage')
/** Oude adressen (mails, meldingen, bladwijzers) blijven werken. */
function Oud() {
  const { pathname, search } = useLocation()
  return createElement(Navigate, { replace: true, to: '/geld?v=' + (pathname === '/cijfers' ? 'cijfers' : search.includes('tab=aankoop') ? 'betalen' : 'ontvangen') })
}

const geld: AppModule = {
  id: 'geld',
  label: 'Geld',
  path: '/geld',
  routes: [
    { path: '/geld', element: createElement(GeldPage) },
    { path: '/facturen', element: createElement(Oud) },
    { path: '/cijfers', element: createElement(Oud) },
  ],
}
export default geld
