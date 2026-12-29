// Snelheidstest (29/12/2026): draait vóór het publiceren, met verzonnen gegevens. Faalt als
// 1) de app te groot wordt om vlot te openen, 2) Vandaag te traag toont of 3) een trage/mislukte database de pagina weer blokkeert of leeg toont.
import { createRequire } from 'node:module'
import { gzipSync } from 'node:zlib'
import { readFileSync } from 'node:fs'
import { tables, rpc, events } from './fixtures.mjs'
const { chromium } = createRequire(import.meta.url)('playwright')
const BASE = process.env.BASE ?? 'http://localhost:4173/'
const MAX_KB = 230 // eerste download (JavaScript, gecomprimeerd)
const MAX_MS = 3000 // Vandaag zichtbaar, met 150 ms vertraging per verzoek
const fails = []
const check = (ok, text) => { console.log((ok ? 'OK   ' : 'FOUT ') + text); if (!ok) fails.push(text) }

const html = readFileSync('dist/index.html', 'utf8')
const files = [...new Set([...html.matchAll(/assets\/[^"']+\.js/g)].map((m) => m[0]))]
const kb = Math.round(files.reduce((s, f) => s + gzipSync(readFileSync('dist/' + f)).length, 0) / 1024)
check(files.length > 0 && kb <= MAX_KB, `eerste download ${kb} kB (grens ${MAX_KB} kB)`)

const exp = Math.floor(Date.now() / 1000) + 3600
const token = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.' + Buffer.from(JSON.stringify({ sub: 'u1', email: 'beheer@voorbeeld.be', role: 'authenticated', aud: 'authenticated', exp, aal: 'aal2', amr: [{ method: 'password', timestamp: exp - 100 }] })).toString('base64url') + '.c2ln'
const user = { id: 'u1', email: 'beheer@voorbeeld.be', aud: 'authenticated', role: 'authenticated', factors: [{ id: 'f1', factor_type: 'totp', status: 'verified' }] }
const b = await chromium.launch(process.env.PW_CHROMIUM ? { executablePath: process.env.PW_CHROMIUM } : {})

/** today(n) bepaalt het antwoord op het n-de verzoek om de lijst: { ms, status } */
async function open(today) {
  const ctx = await b.newContext({ viewport: { width: 1280, height: 800 }, locale: 'nl-BE' })
  const calls = []
  await ctx.route(/^https?:\/\/(?!localhost|127\.0\.0\.1|ovogwibcneioclpzhyqf\.supabase\.co)/, (r) => r.abort())
  await ctx.addInitScript((s) => { localStorage.setItem('sb-ovogwibcneioclpzhyqf-auth-token', JSON.stringify(s)); localStorage.setItem('vonstruct.installLater', String(Date.now())) }, { access_token: token, token_type: 'bearer', expires_in: 3600, expires_at: exp, refresh_token: 'demo', user })
  await ctx.route('https://ovogwibcneioclpzhyqf.supabase.co/**', async (route) => {
    const req = route.request(), p = new URL(req.url()).pathname, name = p.split('/').pop()
    const h = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' }
    if (req.method() === 'OPTIONS') return route.fulfill({ status: 200, headers: h })
    calls.push(req.method() + ' ' + name)
    let ms = 150, status = 200, body = {}
    if (p.startsWith('/auth/v1/user')) body = user
    else if (name === 'agenda') body = { events, warnings: [] }
    else if (name === 'today_page') { const a = today(calls.filter((c) => c.endsWith(' today_page')).length); ms = a.ms; status = a.status; body = status === 200 ? rpc.today_page : { code: '57014', message: 'canceling statement due to statement timeout' } }
    else if (p.startsWith('/rest/v1/rpc/')) body = name === 'my_role' ? 'beheerder' : rpc[name] ?? []
    else if (p.startsWith('/rest/v1/')) body = req.method() === 'GET' ? tables[name] ?? [] : []
    await new Promise((r) => setTimeout(r, ms))
    await route.fulfill({ status, contentType: 'application/json', headers: h, body: JSON.stringify(body) }).catch(() => undefined)
  })
  const page = await ctx.newPage()
  const t0 = Date.now()
  await page.goto(BASE + '#/overzicht')
  const seen = async (sel, timeout = 8000) => page.waitForSelector(sel, { timeout }).then(() => Date.now() - t0, () => null)
  return { page, seen, calls, close: () => ctx.close() }
}
const TILES = '.k-tile .k-n', CLIENTS = '.oc', FAIL = 'text=Niet alles kon laden'

let s = await open(() => ({ ms: 150, status: 200 }))
let ms = await s.seen(TILES)
check(ms !== null && ms < MAX_MS, `Overzicht zichtbaar na ${ms} ms (grens ${MAX_MS} ms)`)
// iets afvinken: de tegel Ophalen, eerste kaart
await s.page.locator('.k-tile', { hasText: 'Ophalen' }).click()
const doneBtn = s.page.locator('.ozv-list .ozv-btn', { hasText: /^Opgehaald$/ }).first()
if (await doneBtn.waitFor({ timeout: 4000 }).then(() => true, () => false)) {
  const before = await s.page.locator('.ozv-item').count()
  await doneBtn.click()
  await s.page.waitForTimeout(2500)
  check(s.calls.includes('POST today_refresh'), 'na een wijziging wordt de lijst vernieuwd')
  check(await s.page.locator('.ozv-item').count() === before - 1 && await s.page.locator('.vd-toast', { hasText: 'Ongedaan maken' }).count() === 1, 'afgevinkte kaart verdwijnt, met Ongedaan maken')
} else check(false, 'geen kaart gevonden om af te vinken')
await s.close()

s = await open(() => ({ ms: 5000, status: 200 }))
ms = await s.seen(CLIENTS, 4500)
check(ms !== null, `klanten wachten niet op een trage lijst (${ms} ms)`)
await s.close()

s = await open((n) => (n === 1 ? { ms: 100, status: 500 } : { ms: 100, status: 200 }))
check((await s.seen(TILES)) !== null, 'na één time-out lukt het vanzelf bij de tweede poging')
await s.close()

s = await open(() => ({ ms: 100, status: 500 }))
check((await s.seen(FAIL)) !== null && (await s.page.locator('.k-tile.none:not(.c-klant)').count()) === 0, 'blijft het mislukken: een melding, geen lege tegels')
await s.close()
await b.close()
console.log(fails.length ? `\n${fails.length} fout(en)` : '\nSnelheid in orde')
process.exit(fails.length ? 1 : 0)
