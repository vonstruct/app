import { createElement } from 'react'
import type { AppModule } from '../../core/module'
import { lazyPage } from '../../core/lazy'

const Beheer = lazyPage(() => import('./Beheer'), 'Beheer')

/** Beheer (29/12/2026): alles wat je niet elke dag nodig hebt, op één pagina met een zoekveld. */
const beheer: AppModule = { id: 'beheer', label: 'Beheer', path: '/beheer', inMenu: false, routes: [{ path: '/beheer', element: createElement(Beheer) }] }
export default beheer
