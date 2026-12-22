import { execFile } from 'node:child_process'
import { existsSync } from 'node:fs'
import { resolve } from 'node:path'
import { promisify } from 'node:util'
import type { Plugin, ViteDevServer } from 'vite'

const run = promisify(execFile)

export function nextScrape(now: Date) {
  // India is UTC+05:30 year-round.
  const next = new Date(now)
  next.setUTCHours(4, 30, 0, 0)
  if (next <= now) next.setUTCDate(next.getUTCDate() + 1)
  return next.getTime() - now.getTime()
}

function configure(server: ViteDevServer) {
  const root = server.config.root
  const python = resolve(root, '.venv/bin/python')
  let retryAt = 0
  let running: Promise<void> | undefined

  function scrape() {
    running ??= run(existsSync(python) ? python : 'python3', ['scripts/tenders.py'], {
      cwd: root, timeout: 20 * 60_000,
    }).then(({ stdout }) => {
      if (stdout) console.log(stdout)
    }).finally(() => { running = undefined })
    return running
  }

  function schedule() {
    const scheduled = setTimeout(() => {
      timer = schedule()
      scrape().catch(error => console.error('Scheduled tender refresh failed', error))
    }, nextScrape(new Date()))
    scheduled.unref()
    return scheduled
  }
  let timer = schedule()
  server.httpServer?.once('close', () => clearTimeout(timer))

  server.middlewares.use('/api/refresh-tenders', async (req, res) => {
    const local = ['127.0.0.1', '::1', '::ffff:127.0.0.1'].includes(req.socket.remoteAddress ?? '')
    if (req.method !== 'POST' || !local || req.headers.origin !== 'http://' + req.headers.host ||
        req.headers['x-tender-refresh'] !== '1') {
      res.writeHead(403).end()
      return
    }
    if (!running && retryAt > Date.now()) {
      res.setHeader('Retry-After', String(Math.ceil((retryAt - Date.now()) / 1000)))
      res.writeHead(429).end()
      return
    }
    if (!running) retryAt = Date.now() + 10 * 60_000
    try {
      await scrape()
      res.writeHead(204).end()
    } catch (error) {
      console.error('Tender refresh failed', error)
      res.writeHead(502).end()
    }
  })
}

export function tenderServer(): Plugin {
  return {
    name: 'local-tender-refresh',
    configureServer: configure,
  }
}
