import { createElement } from 'react'
import type { AppModule } from '../../core/module'
import { AGENDA, Section } from '../../core/Section'
import { Tasks } from '../../core/Tasks'
import { lazyPage } from '../../core/lazy'

const Agenda = lazyPage(() => import('../agenda/Agenda'), 'Agenda')
const JobsOverview = lazyPage(() => import('../opdrachten/JobsOverview'), 'JobsOverview')
const Capacity = lazyPage(() => import('../capaciteit/Capacity'), 'Capacity')

/**
 * Agenda = afspraken, opdrachten en capaciteit (7 nov 2026; vroeger "Planning", met ook bestellingen, facturen en taken).
 * Bestellingen en aankoopfacturen staan onder Inkoop, verkoopfacturen onder Projecten, taken op Vandaag (/taken blijft bereikbaar).
 */
const help = 'Afspraak = moment met mensen · Opdracht = werk dat iemand uitvoert en bevestigt · Capaciteit = hoeveel werk er per week ingepland is. De agenda toont Outlook van info@, Bookings en de planning uit je projecten; de kleur volgt de soort afspraak.'
const wrap = (el: ReturnType<typeof createElement>, title = 'Agenda') => createElement(Section, { title, help, tabs: AGENDA, children: el })

const planning: AppModule = {
  id: 'planning',
  label: 'Agenda',
  path: '/agenda',
  also: ['/opdrachten', '/capaciteit', '/taken'],
  routes: [
    { path: '/agenda', element: wrap(createElement(Agenda)) },
    { path: '/opdrachten', element: wrap(createElement(JobsOverview), 'Opdrachten') },
    { path: '/capaciteit', element: wrap(createElement(Capacity), 'Capaciteit') },
    { path: '/taken', element: wrap(createElement(Tasks, {}), 'Taken') },
  ],
}
export default planning
