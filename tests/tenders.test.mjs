import test from 'node:test'
import assert from 'node:assert/strict'
import { activeTenders, validateFeed } from '../src/features/business-development/tenders.ts'

const notice = { title: 'Training', description: '', reference: 'A', start: '2026-12-01', end: '2026-12-31', time: '14:00', documents: [] }
const source = { items: [notice], url: 'https://odisha.gov.in', failed: false, checked: null }

test('mirrors merge, future notices wait and IST cutoffs expire in order', () => {
  const feed = validateFeed({ DTET: source, DSDE: { ...source, items: [
    notice, { ...notice, reference: 'B', time: '' }, { ...notice, reference: 'C', start: '2027-01-01', end: '2027-01-02' }
  ] } })
  const open = time => activeTenders(feed, Date.parse('2026-12-31T' + time + 'Z')).map(row => row.reference)
  assert.deepEqual(open('08:29'), ['A', 'B'])
  assert.deepEqual(open('08:30'), ['B'])
  assert.deepEqual(open('18:30'), ['C'])
})

test('rejects unsafe document URLs', () => {
  assert.throws(() => validateFeed({ DTET: { ...source, items: [{ ...notice, documents: ['javascript:alert(1)'] }] } }))
})

test('local and hosted daily schedules agree on 10 AM IST', async () => {
  const { nextScrape } = await import('../scripts/tenderServer.ts')
  const { readFileSync } = await import('node:fs')
  assert.equal(nextScrape(new Date('2026-12-31T09:59:59+05:30')), 1000)
  assert.equal(nextScrape(new Date('2026-12-31T10:00:00+05:30')), 86_400_000)
  assert.equal(nextScrape(new Date('2026-12-31T23:00:00+05:30')), 11 * 3600_000)
  const workflow = readFileSync(new URL('../.github/workflows/odisha-tenders.yml', import.meta.url), 'utf8')
  assert.ok(workflow.includes("cron: '30 4 * * *'"))
})

test('hosted refresh requires operator credentials and dispatches only the tender job', async t => {
  const { default: refresh } = await import('../api/refresh-tenders.ts')
  const oldEnv = process.env
  process.env = { ...oldEnv, TENDER_ACTIONS_TOKEN: 'test-only', TENDER_REFRESH_PASSWORD: 'example' }
  t.after(() => { process.env = oldEnv })
  const dispatch = t.mock.method(globalThis, 'fetch', async () => new Response(null, { status: 204 }))
  const headers = { origin: 'https://example.org', host: 'example.org', 'x-tender-refresh': '1' }
  const res = { setHeader() {}, writeHead(code) { this.status = code; return this }, end() {} }
  await refresh({ method: 'POST', headers }, res)
  assert.equal(res.status, 401)
  assert.equal(dispatch.mock.calls.length, 0)
  headers.authorization = 'Basic ' + Buffer.from('refresh:example').toString('base64')
  await refresh({ method: 'POST', headers }, res)
  assert.equal(res.status, 202)
  const [url, options] = dispatch.mock.calls[0].arguments
  assert.ok(url.endsWith('/actions/workflows/odisha-tenders.yml/dispatches'))
  assert.deepEqual(JSON.parse(options.body), { ref: 'main' })
})

test('application keys survive a refreshed deadline and distinguish works sharing a reference', () => {
  const now = Date.parse('2026-12-15')
  const [original] = activeTenders({ DSDE: source }, now)
  const refreshed = activeTenders({ DSDE: { ...source, items: [
    { ...notice, title: 'Another work' },
    { ...notice, end: '2027-01-02', time: '17:00' }
  ] } }, now)
  assert.notEqual(refreshed[0].key, original.key)
  assert.equal(refreshed[1].key, original.key)
})
