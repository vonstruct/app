import { createElement } from 'react'
import type { AppModule } from '../../core/module'
import { BEHEER, Section } from '../../core/Section'
import { Overzicht } from './Overzicht'
import { lazyPage } from '../../core/lazy'

const Mails = lazyPage(() => import('./Mails'), 'Mails')

const controltower: AppModule = {
  id: 'controltower',
  label: 'Overzicht',
  path: '/overzicht',
  routes: [
    { path: '/overzicht', element: createElement(Overzicht) },
    { path: '/mails', element: createElement(Section, { title: 'Verstuurde mails', back: BEHEER, help: 'Alles wat de app verstuurt. Via Outlook staat het ook in Verzonden items van info@; komt een mail niet aan, dan krijg je een foutmelding in de inbox. Via Resend (reserve en inloglinks) zie je hier of de mail aankwam.', children: createElement(Mails) }) },
  ],
}
export default controltower
