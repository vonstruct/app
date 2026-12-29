import { createElement } from 'react'
import type { AppModule } from '../../core/module'
import { lazyPage } from '../../core/lazy'

const Inbox = lazyPage(() => import('./Inbox'), 'Inbox')

/** Mails (info@ en olivier@): wat een antwoord nodig heeft, per soort afzender; "Alle mails" = de volledige mailbox. */
const inbox: AppModule = {
  id: 'inbox',
  label: 'Mails',
  path: '/inbox',
  routes: [{ path: '/inbox', element: createElement(Inbox) }],
}
export default inbox
