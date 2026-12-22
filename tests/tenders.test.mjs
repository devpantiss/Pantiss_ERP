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

test('passwordless refresh checks shared history, joins active jobs and limits dispatches', async t => {
  const { default: refresh } = await import('../api/refresh-tenders.ts')
  const oldEnv = process.env
  process.env = { ...oldEnv, TENDER_ACTIONS_TOKEN: 'test-only' }
  t.after(() => { process.env = oldEnv })
  const headers = { origin: 'https://example.org', host: 'example.org', 'x-tender-refresh': '1' }
  async function request(changes = {}) {
    const res = { setHeader(key, value) { this[key] = value }, writeHead(code) { this.status = code; return this }, end() {} }
    await refresh({ method: 'POST', headers, ...changes }, res)
    return res
  }
  let history
  const calls = t.mock.method(globalThis, 'fetch', async (url, options) => {
    assert.equal(options.headers.Authorization, 'Bearer test-only')
    if (options.method === 'POST') {
      assert.ok(url.endsWith('/actions/workflows/odisha-tenders.yml/dispatches'))
      assert.deepEqual(JSON.parse(options.body), { ref: 'main' })
      return new Response(null, { status: 204 })
    }
    assert.ok(url.includes('/runs?branch=main'))
    return history ? Response.json({ workflow_runs: history }) : new Response(null, { status: 403 })
  })
  assert.equal((await request({ method: 'GET' })).status, 403)
  assert.equal((await request({ headers: { ...headers, origin: 'https://another.org' } })).status, 403)
  assert.equal(calls.mock.calls.length, 0)
  assert.equal((await request()).status, 502)
  history = [{ status: 'queued' }]
  assert.equal((await request()).status, 202)
  history = [{ status: 'completed', event: 'workflow_dispatch', created_at: new Date().toISOString() }]
  const limited = await request()
  assert.equal(limited.status, 429)
  assert.ok(Number(limited['Retry-After']) > 0 && Number(limited['Retry-After']) <= 600)
  history[0].created_at = new Date(Date.now() - 601000).toISOString()
  const joined = await Promise.all([request(), request()])
  assert.deepEqual(joined.map(r => r.status), [202, 202])
  assert.equal((await request()).status, 429)
  assert.equal(calls.mock.calls.filter(c => c.arguments[1].method === 'POST').length, 1)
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
