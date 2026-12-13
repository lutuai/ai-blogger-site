import { createPrivateKey, sign } from 'node:crypto'

const hosts = new Map([
  ['everest', 'everest.lu8ai.com'],
  ['frostline', 'fps.lu8ai.com'],
  ['sunbell', 'sunbell.lu8ai.com'],
  ['sunbreak', 'sunbreak.lu8ai.com']
])
export const sites = ['main', ...hosts.keys()]

// Never forward a browser's cookies, credentials, headers, URL or query string.
export async function readGame(site, days, time, key = process.env.HUB_SIGNING_KEY, request = fetch) {
  if (!hosts.has(site) || ![1, 7, 30].includes(days) || !key) throw Error('Invalid report configuration')
  const path = '/api/stats?days=' + days
  const message = ['lu8ai-report-v1', site, 'GET', path, time].join('\n')
  const privateKey = createPrivateKey({key: Buffer.from(key, 'base64'), format: 'der', type: 'pkcs8'})
  const signature = sign(null, Buffer.from(message), privateKey).toString('base64url')
  const response = await request('https://' + hosts.get(site) + path, {
    headers: {'x-lu8ai-report': time + '.' + signature},
    signal: AbortSignal.timeout(10000), redirect: 'error', cache: 'no-store'
  })
  if (!response.ok) throw Error('Game report returned ' + response.status)
  const report = await response.json()
  if (!report?.period || !report.totals || !report.today || report.trend?.length !== days ||
      !Array.isArray(report.regions) || !Array.isArray(report.sources) ||
      ![report.period.visitors, report.period.runs, report.period.players, report.online,
        report.updatedAt].every(Number.isFinite)) throw Error('Invalid game report')
  return report
}

// Only authenticated dashboard requests reach this function. A failed site
// remains explicitly unavailable, including when all sites are down.
export async function reportsFor(site, days, time, readMain, game) {
  const targets = site === 'all' ? sites : [site]
  const results = await Promise.all(targets.map(async id => {
    try {
      return [id, await (id === 'main' ? readMain() : game(id, days, time))]
    } catch (error) {
      console.warn('Report unavailable', id, error?.name)
      return [id, null]
    }
  }))
  return { updatedAt: time, reports: Object.fromEntries(results) }
}
