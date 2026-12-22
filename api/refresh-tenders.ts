import type { IncomingMessage, ServerResponse } from 'node:http'

const workflow = 'https://api.github.com/repos/devpantiss/Pantiss_ERP/actions/workflows/odisha-tenders.yml'
const cooldown = 10 * 60_000

type Run = { status: string, created_at: string, event: string }
type Result = { status: number, retryAfter?: number }

// Share the preflight and dispatch across concurrent requests on this instance.
let pending: Promise<Result> | undefined
let dispatchedAt = 0

async function dispatch(token: string): Promise<Result> {
  const headers = { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' }
  // GitHub is the shared record across cold starts and separate Vercel instances.
  const history = await fetch(workflow + '/runs?branch=main&per_page=20', {
    headers, cache: 'no-store', signal: AbortSignal.timeout(8000),
  })
  if (!history.ok) return { status: 502 }
  const { workflow_runs: runs }: { workflow_runs: Run[] } = await history.json()
  if (runs.some(run => run.status !== 'completed')) return { status: 202 }

  const manual = runs.find(run => run.event === 'workflow_dispatch')
  const last = Math.max(dispatchedAt, manual ? Date.parse(manual.created_at) : 0)
  if (!Number.isFinite(last)) return { status: 502 }
  const remaining = last + cooldown - Date.now()
  if (remaining > 0) return { status: 429, retryAfter: Math.ceil(remaining / 1000) }

  const response = await fetch(workflow + '/dispatches', {
    method: 'POST', headers, body: JSON.stringify({ ref: 'main' }),
    signal: AbortSignal.timeout(8000),
  })
  if (!response.ok) return { status: 502 }
  dispatchedAt = Date.now()
  return { status: 202 }
}

export default async function refresh(req: IncomingMessage, res: ServerResponse) {
  res.setHeader('Cache-Control', 'no-store')
  if (req.method !== 'POST' || req.headers['x-tender-refresh'] !== '1' ||
      req.headers.origin !== 'https://' + req.headers.host) {
    res.writeHead(403).end()
    return
  }
  const token = process.env.TENDER_ACTIONS_TOKEN
  if (!token) {
    res.writeHead(503).end()
    return
  }
  try {
    pending ??= dispatch(token).finally(() => { pending = undefined })
    const result = await pending
    if (result.retryAfter) res.setHeader('Retry-After', String(result.retryAfter))
    res.writeHead(result.status).end()
  } catch {
    res.writeHead(502).end()
  }
}
