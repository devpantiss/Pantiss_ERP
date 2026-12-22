import { timingSafeEqual } from 'node:crypto'
import type { IncomingMessage, ServerResponse } from 'node:http'

// The ERP's demo login is browser-only. Protect the hosted dispatch separately.
export default async function refresh(req: IncomingMessage, res: ServerResponse) {
  res.setHeader('Cache-Control', 'no-store')
  if (req.method !== 'POST' || req.headers['x-tender-refresh'] !== '1' ||
      req.headers.origin !== 'https://' + req.headers.host) {
    res.writeHead(403).end()
    return
  }
  const { TENDER_ACTIONS_TOKEN: token, TENDER_REFRESH_PASSWORD: password } = process.env
  if (!token || !password) {
    res.writeHead(503).end()
    return
  }
  const expected = Buffer.from('Basic ' + Buffer.from('refresh:' + password).toString('base64'))
  const supplied = Buffer.from(req.headers.authorization ?? '')
  if (supplied.length !== expected.length || !timingSafeEqual(expected, supplied)) {
    res.writeHead(401, { 'WWW-Authenticate': 'Basic realm="Tender refresh"' }).end()
    return
  }
  const response = await fetch('https://api.github.com/repos/devpantiss/Pantiss_ERP/actions/workflows/odisha-tenders.yml/dispatches', {
    method: 'POST',
    headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
    body: JSON.stringify({ ref: 'main' }),
    signal: AbortSignal.timeout(10000),
  })
  res.writeHead(response.ok ? 202 : 502).end()
}
