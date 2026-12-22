type Notice = {
  title: string
  description: string
  reference: string
  start: string
  end: string
  time?: string
  documents: string[]
  scheme?: "PMKVY"
  office?: string
  mode?: string
  contact?: string
  fee?: string
  emd?: string
}

export type Feed = Record<string, { checked: string | null, failed: boolean, url: string, items: Notice[] }>

function official(url: string) {
  const { protocol, hostname } = new URL(url)
  return protocol === 'https:' && (hostname === 'tendersodisha.gov.in' || hostname === 'www.nsdcindia.org' || hostname === 'api1.nsdcindia.org' || /(^|\.)odisha\.gov\.in$/.test(hostname))
}

export function validateFeed(feed: Feed) {
  if (!Object.keys(feed).length || !Object.values(feed).every(source =>
    official(source.url) && typeof source.failed === 'boolean' &&
    (source.checked === null || Number.isFinite(Date.parse(source.checked))) &&
    source.items.every(item => typeof item.title === 'string' && item.documents.every(official) &&
      [item.description, item.reference, item.start, item.end].every(value => typeof value === 'string') &&
      (item.scheme === undefined || item.scheme === 'PMKVY') &&
      [item.office, item.mode, item.contact, item.fee, item.emd, item.time].every(value => value === undefined || typeof value === 'string') &&
      (!item.start || Number.isFinite(Date.parse(item.start))) && Number.isFinite(Date.parse(item.end)) &&
      (!item.time || /^([01]\d|2[0-3]):[0-5]\d$/.test(item.time)))
  )) throw new Error('Invalid tender feed')
  return feed
}

export function activeTenders(feed: Feed, now: number) {
  const unique = new Map<string, Notice & { source: string, key: string, deadline: number }>()
  for (const [source, listing] of Object.entries(feed).sort((a, b) => Number(a[1].failed) - Number(b[1].failed))) {
    for (const item of listing.items) {
      // A date-only notice remains visible throughout its closing day in India.
      const deadline = Date.parse(`${item.end}T${item.time || '24:00'}:00+05:30`)
      // A single reference can cover several separate works on the state portal.
      const key = [item.reference, item.title].join('|').toLowerCase().replace(/\s+/g, ' ')
      if (unique.has(key)) continue
      unique.set(key, { ...item, key, source, deadline })
    }
  }
  return [...unique.values()].filter(item => item.deadline > now &&
    (!item.start || Date.parse(item.start + 'T00:00:00+05:30') <= now)
  ).sort((a, b) => a.deadline - b.deadline)
}
