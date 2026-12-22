import { useEffect, useState } from 'react'
import { ArrowUpRight, CalendarDays, RefreshCw, Search } from 'lucide-react'
import { Overlay } from '../../components/ui/Overlay'
import { activeTenders, validateFeed, type Feed } from './tenders'
import './tenders.css'

const day = new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Asia/Kolkata' })
const stamp = new Intl.DateTimeFormat('en-IN', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Kolkata' })
const displayTitle = (title: string) => title === title.toUpperCase()
  ? title.toLowerCase().replace(/^request for proposal \(rfp\) for selection of agency for imparting /, '')
    .replace(/\b(berhampur|sambalpur|odisha)\b|^\w/g, word => word.replace(/\b\w/g, letter => letter.toUpperCase()))
  : title

async function readFeed(signal?: AbortSignal) {
  const response = await fetch('/odisha-tenders.json', { cache: 'no-store', signal })
  if (!response.ok) throw new Error()
  return validateFeed(await response.json())
}

function lastCheck(feed: Feed) {
  return Math.max(0, ...Object.values(feed).map(source => Date.parse(source.checked || '') || 0))
}

function ApplicationSwitch({ tenderKey, title }: { tenderKey: string, title: string }) {
  const storageKey = 'pantiss:bd:applied:v1:' + tenderKey
  const [applied, setApplied] = useState(() => {
    try {
      return localStorage.getItem(storageKey) === '1'
    } catch {
      return null
    }
  })
  const [saveFailed, setSaveFailed] = useState(false)

  function toggle() {
    try {
      if (applied) localStorage.removeItem(storageKey)
      else localStorage.setItem(storageKey, '1')
      setApplied(!applied)
      setSaveFailed(false)
    } catch {
      setSaveFailed(true)
    }
  }

  if (applied === null) return <span role="alert">Storage unavailable</span>
  return <>
    <button type="button" role="switch" className="bd-application" aria-checked={applied}
      aria-label={`Applied for ${title}`} onClick={toggle}>
      <span aria-hidden="true" />{applied ? 'Applied' : 'Not applied'}
    </button>
    {saveFailed && <small role="alert">Couldn’t save status. Try again.</small>}
  </>
}

export function ActiveTenders() {
  const [feed, setFeed] = useState<Feed>()
  const [failed, setFailed] = useState(false)
  const [refreshing, setRefreshing] = useState(false)
  const [retryAt, setRetryAt] = useState(0)
  const [message, setMessage] = useState('')
  const [refreshError, setRefreshError] = useState('')
  const [now, setNow] = useState(Date.now)
  const [scope, setScope] = useState('all')
  const [query, setQuery] = useState('')
  const [selected, setSelected] = useState('')
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 30_000)
    return () => clearInterval(timer)
  }, [])
  useEffect(() => {
    if (refreshing) return
    const controller = new AbortController()
    const load = () => readFeed(controller.signal)
      .then(data => { setFeed(data); setFailed(false); setNow(Date.now()) })
      .catch(() => { if (!controller.signal.aborted) setFailed(true) })
    void load()
    const timer = setInterval(load, 60_000)
    return () => { controller.abort(); clearInterval(timer) }
  }, [refreshing])

  useEffect(() => {
    if (!retryAt) return
    const timer = setTimeout(() => setRetryAt(0), Math.max(0, retryAt - Date.now()))
    return () => clearTimeout(timer)
  }, [retryAt])

  async function refresh() {
    setRefreshing(true)
    setRefreshError('')
    setMessage('Checking tender portals…')
    try {
      const response = await fetch('/api/refresh-tenders', {
        method: 'POST', credentials: 'omit', headers: { 'X-Tender-Refresh': '1' },
      })
      if (response.status === 429) {
        const seconds = Number(response.headers.get('Retry-After')) || 600
        setRetryAt(Date.now() + seconds * 1000)
        setMessage('')
        return
      }
      if (response.status === 503) {
        setRefreshError('Manual refresh is not configured on this server.')
        return
      }
      if (response.status !== 204 && response.status !== 202) throw new Error()
      const previous = lastCheck(feed ?? {})
      if (response.status === 202) setMessage('Refresh in progress. Waiting for the updated feed…')
      const deadline = Date.now() + 25 * 60_000
      do {
        if (response.status === 202) await new Promise(resolve => setTimeout(resolve, 15000))
        const updated = await readFeed()
        if (lastCheck(updated) > previous) {
          setFeed(updated)
          setFailed(false)
          setNow(Date.now())
          setMessage('Tender list updated.')
          return
        }
      } while (response.status === 202 && Date.now() < deadline)
      throw new Error()
    } catch {
      setRefreshError('Couldn’t confirm a fresh scrape. Please try again.')
    } finally {
      setRefreshing(false)
    }
  }

  const sources = Object.entries(feed ?? {})
  const stale = sources.filter(([, source]) => source.failed || !source.checked || now - Date.parse(source.checked) > 36 * 3600_000)
  const checked = lastCheck(feed ?? {})
  const active = activeTenders(feed ?? {}, now)
  const districts = sources.filter(([, source]) => source.url.endsWith('/tenders-advertisements'))
  const rows = active.filter(item => {
    const matches = scope === 'all' || scope === item.source || scope === item.scheme ||
      (scope === 'districts' && districts.some(([name]) => item.source === name))
    return matches && [item.title, item.reference, item.source, item.office, item.description, item.scheme]
      .join(' ').toLowerCase().includes(query.trim().toLowerCase())
  })
  const detail = active.find(item => item.key === selected)

  return <div className="bd-tenders">
    <div className="bd-page-heading">
      <div><div className="bd-eyebrow">ODISHA · SKILL DEVELOPMENT</div>
        <h2>Active tenders</h2>
        <p>Daily refresh at 10:00 AM IST · Earliest deadlines first</p>
      </div>
      <div className="bd-refresh">
        {checked > 0 && <span className="bd-muted">Last checked {stamp.format(checked)} IST</span>}
        <button className="bd-button" disabled={refreshing || !!retryAt} aria-busy={refreshing} onClick={refresh}>
          <RefreshCw size={15} aria-hidden="true"/>{refreshing ? 'Refreshing…' : 'Refresh'}
        </button>
      </div>
    </div>
    {retryAt > 0 && <p className="bd-notice" role="status">A refresh was requested recently. You can refresh again at {new Date(retryAt).toLocaleTimeString('en-IN', { timeZone: 'Asia/Kolkata' })} IST.</p>}
    {refreshError || failed ? <p role="alert">{refreshError || 'Couldn’t load the latest feed.'}</p>
      : message && <p className="bd-notice" role="status">{message}</p>}
    {!feed && !failed && <p role="status">Loading tender notices…</p>}
    {feed && <>
      {stale.length > 0 && <p role="alert">Updates unavailable or overdue for {stale.map(([name]) => name).join(', ')}. Check these portals directly before bidding.</p>}
      <section className="bd-panel">
        <div className="bd-panel-heading">
          <h3 aria-live="polite">{rows.length} {rows.length === 1 ? 'tender' : 'tenders'}</h3>
          <select aria-label="Tender source or scheme" value={scope} onChange={e => setScope(e.target.value)}>
            <option value="all">All sources</option>
            <option value="PMKVY">PMKVY · All sources</option>
            <option value="districts">District administrations</option>
            {sources.map(([name]) => <option key={name} value={name}>{name}</option>)}
          </select>
          <label className="bd-search"><Search size={16}/><input type="search" aria-label="Search tenders" placeholder="Search title, reference or source" value={query} onChange={e => setQuery(e.target.value)}/></label>
        </div>
        {rows.length ? <div className="bd-table-scroll"><table aria-label="Active Odisha skill development tenders">
          <thead><tr><th>Tender / reference</th><th>Source</th><th>Published</th><th>Deadline (IST)</th><th>Application</th><th>Notice</th></tr></thead>
          <tbody>{rows.map(item => <tr key={item.key}>
            <td><button className="bd-record" onClick={() => setSelected(item.key)}>{displayTitle(item.title)}</button><small>{item.scheme && 'PMKVY · '}{item.reference || 'View details'}</small></td>
            <td>{item.source}</td><td>{item.start ? day.format(Date.parse(item.start)) : '—'}</td>
            <td><strong className={item.deadline - now <= 72 * 3600_000 ? 'bd-overdue' : ''}>{day.format(Date.parse(item.end))}</strong><small>{item.time || 'Verify time in notice'}</small></td>
            <td><ApplicationSwitch tenderKey={item.key} title={item.title} /></td>
            <td><a href={item.documents[0] || feed[item.source].url} target="_blank" rel="noreferrer" aria-label={`Open notice for ${item.title}`}>{item.documents.length ? 'Open' : 'Portal'} <ArrowUpRight size={14}/></a></td>
          </tr>)}</tbody>
        </table></div> : <div className="bd-empty"><CalendarDays/><h3>{scope === 'PMKVY' && !query.trim() ? 'No active PMKVY tenders in this feed' : active.length ? 'No matching tenders' : 'No open tenders in this feed'}</h3>
          {(scope !== 'all' || query) && <button className="bd-button" onClick={() => { setQuery(''); setScope('all') }}>Clear filters</button>}</div>}
      </section>
      <p className="bd-muted">Application status is saved in this browser. Marking a tender as applied does not submit a bid.</p>
      <p className="bd-muted">Odisha eProcurement shows its latest public notices here. <a href="https://tendersodisha.gov.in/#/ActiveTenders" target="_blank" rel="noreferrer">Search all active bids <ArrowUpRight size={13}/></a> with the portal’s CAPTCHA.</p>
      <details><summary>Sources and daily updates · {districts.length} district administrations</summary>
        <p>PMKVY includes matching Odisha notices and NSDC listings that name Odisha or specify nationwide coverage. Other portals and notices without matching terms may be missing. Confirm eligibility, fees, closing times and amendments in the official documents.</p>
        <div className="bd-source-list">{sources.map(([name, source]) => <p key={name}><a href={source.url} target="_blank" rel="noreferrer">{name} <ArrowUpRight size={13}/></a> · {source.checked ? stamp.format(Date.parse(source.checked)) + ' IST' : 'No successful check'}</p>)}</div>
      </details>
      <Overlay open={!!detail} onClose={() => setSelected('')} label={detail?.source} title="Tender details" size="lg">
        {detail && <div className="bd bd-tender-detail">
          <h3>{detail.title}</h3><p>{detail.description}</p>
          <dl>{Object.entries({
            Scheme: detail.scheme, Reference: detail.reference, Office: detail.office, Published: detail.start && day.format(Date.parse(detail.start)),
            Deadline: day.format(Date.parse(detail.end)) + (detail.time ? ' · ' + detail.time + ' IST' : ' · Verify time in notice'),
            Submission: detail.mode, 'Processing fee': detail.fee && '₹' + detail.fee,
            'Earnest money deposit': detail.emd && '₹' + detail.emd, Contact: detail.contact
          }).map(([name, value]) => value && <div key={name}><dt>{name}</dt><dd>{value}</dd></div>)}</dl>
          <p>Check the official notice for eligibility, required documents, fees and any changes before submitting.</p>
          {[...detail.documents, feed[detail.source].url].map((link, i) => <a className="bd-button" key={link} href={link} target="_blank" rel="noreferrer">
            {i === detail.documents.length ? 'Source portal' : i ? 'Attachment ' + i : 'Official notice'} <ArrowUpRight size={15}/></a>)}
        </div>}
      </Overlay>
    </>}
  </div>
}
