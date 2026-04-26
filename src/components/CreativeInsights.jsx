import { useState, useEffect } from 'react'
import { LineChart, Line, XAxis, YAxis, Tooltip, ResponsiveContainer } from 'recharts'
import { findWorkbookByContentUrl, getWorkbookViews, getViewData } from '../services/tableauApi'
import { fetchAdBreakdown, buildDateParam, ACCOUNTS } from '../services/metaApi'

// Fuzzy column finder — matches partial column name (case-insensitive)
function col(row, ...candidates) {
  const keys = Object.keys(row)
  for (const c of candidates) {
    const found = keys.find(k => k.toLowerCase().includes(c.toLowerCase()))
    if (found) return found
  }
  return null
}

function parseNum(v) {
  if (!v) return 0
  return parseFloat(String(v).replace(/[$,%]/g, '')) || 0
}

const SORT_OPTIONS = [
  { key: 'leads',     label: 'Leads' },
  { key: 'roas',      label: 'ROAS 1D' },
  { key: 'lss',       label: 'LSS/EP' },
  { key: 'lssRate',   label: 'LSS/EP Rate' },
  { key: 'spent',     label: 'Amount Spent' },
  { key: 'cvr',       label: 'CVR' },
]

export default function CreativeInsights({ account, datePreset, dateFrom, dateTo, adsPerformance }) {
  const [viewId, setViewId]           = useState(null)
  const [tableauRows, setTableauRows] = useState([])
  const [dailyByAd, setDailyByAd]     = useState({})
  const [loading, setLoading]         = useState(false)
  const [error, setError]             = useState(null)
  const [sortBy, setSortBy]           = useState('leads')
  const [expandedAd, setExpandedAd]   = useState(null)
  const [rawHeaders, setRawHeaders]   = useState([])
  const [debugInfo, setDebugInfo]     = useState(null)

  const thumbnailMap = Object.fromEntries(
    (adsPerformance || []).map(a => [a.name, a.thumbnail]).filter(([, t]) => t)
  )

  // Find the exact view ID once on mount
  useEffect(() => {
    findWorkbookByContentUrl('AcquisitionPerformance-newsourceoftruth')
      .then(wb => {
        setDebugInfo(d => ({ ...d, foundWorkbook: wb?.name }))
        if (!wb) throw new Error('Workbook AcquisitionPerformance-newsourceoftruth not found')
        return getWorkbookViews(wb.id)
      })
      .then(vs => {
        setDebugInfo(d => ({ ...d, views: vs.map(v => `${v.name} [${v.contentUrl}]`) }))
        const v = vs.find(v => v.contentUrl?.toLowerCase().includes('facebookadsetsperformance'))
          || vs.find(v => v.contentUrl?.toLowerCase().includes('facebookads'))
          || vs.find(v => v.name.toLowerCase().includes('facebook'))
          || vs[0]
        if (!v) throw new Error(`View not found. Available: ${vs.map(v => v.name).join(', ')}`)
        setDebugInfo(d => ({ ...d, usingView: v.name }))
        setViewId(v.id)
      })
      .catch(e => setError(e.message))
  }, [])

  // Fetch data when view is ready or date/account changes
  useEffect(() => {
    if (!viewId) return
    setLoading(true)
    setError(null)

    const dateParam = buildDateParam(datePreset, dateFrom, dateTo)
    const accountId = ACCOUNTS[account].id

    Promise.all([
      getViewData(viewId),
      fetchAdBreakdown(accountId, dateParam, {}).catch(() => ({ dataByMetric: {}, segments: [] })),
    ])
      .then(([{ rows, rawSample }, adBreakdown]) => {
        setTableauRows(rows)
        setDebugInfo(d => ({ ...d, rawSample, rowCount: rows.length }))
        if (rows.length) setRawHeaders(Object.keys(rows[0]))

        const daily = {}
        const leadsRows = adBreakdown.dataByMetric?.leads || [];
        (adBreakdown.segments || []).forEach(seg => { daily[seg] = [] })
        leadsRows.forEach(dayRow => {
          (adBreakdown.segments || []).forEach(seg => {
            if (!daily[seg]) daily[seg] = []
            daily[seg].push({ date: dayRow.date?.slice(5), leads: dayRow[seg] || 0 })
          })
        })
        setDailyByAd(daily)
      })
      .catch(e => setError(e.message))
      .finally(() => setLoading(false))
  }, [viewId, account, datePreset, dateFrom, dateTo])

  // Map each Tableau row to normalised metrics
  const mapped = tableauRows.map(row => {
    const adNameKey = col(row, 'Ad Name', 'ad name', 'name')
    const name      = adNameKey ? row[adNameKey] : '(unknown)'

    const leadsKey   = col(row, 'Leads')
    const cplKey     = col(row, 'CPL', 'cost per lead')
    const spentKey   = col(row, 'Amount Spent', 'Spend', 'amount spend')
    const cvrKey     = col(row, 'CVR', 'conversion rate')
    const lssKey     = col(row, 'LSS booked or EP', 'LSS booked')
    const lssRateKey = col(row, 'LSS booked or EP/le', 'LSS booked or EP/leads', 'EP/le')
    const costLssKey = col(row, 'cost per LSS', 'cost per lss')
    const roasKey    = col(row, 'ROAS 1D', 'ROAS')

    return {
      name,
      leads:   parseNum(leadsKey   ? row[leadsKey]   : 0),
      cpl:     parseNum(cplKey     ? row[cplKey]     : 0),
      spent:   parseNum(spentKey   ? row[spentKey]   : 0),
      cvr:     parseNum(cvrKey     ? row[cvrKey]     : 0),
      lss:     parseNum(lssKey     ? row[lssKey]     : 0),
      lssRate: parseNum(lssRateKey ? row[lssRateKey] : 0),
      costLss: parseNum(costLssKey ? row[costLssKey] : 0),
      roas:    parseNum(roasKey    ? row[roasKey]    : 0),
      thumbnail: thumbnailMap[name] || null,
      daily: dailyByAd[name] || [],
    }
  }).filter(r => r.name && r.name !== '(unknown)')

  const sorted = [...mapped].sort((a, b) => b[sortBy] - a[sortBy])

  // Fatigue: last 7 days avg vs prev 7 days avg
  function fatigueLabel(daily) {
    if (daily.length < 8) return null
    const recent = daily.slice(-7).reduce((s, d) => s + d.leads, 0) / 7
    const prev   = daily.slice(-14, -7).reduce((s, d) => s + d.leads, 0) / 7
    if (prev === 0) return null
    const drop = (prev - recent) / prev
    if (drop > 0.3) return 'fatigued'
    if (drop > 0.15) return 'declining'
    return 'healthy'
  }

  const fmt = {
    dollar: v => v ? `$${v.toLocaleString('en', { maximumFractionDigits: 0 })}` : '—',
    pct:    v => v ? `${v.toFixed(1)}%` : '—',
    num:    v => v ? v.toLocaleString() : '—',
    roas:   v => v ? v.toFixed(2) : '—',
  }

  return (
    <div style={{ padding: '32px 24px' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 16, marginBottom: 24, flexWrap: 'wrap' }}>
        <h2 style={{ margin: 0, fontSize: 22 }}>Creative Insights</h2>

      </div>

      {error && <p style={{ color: '#c62828', background: '#fdecea', padding: '12px 16px', borderRadius: 8 }}>{error}</p>}

      {debugInfo && (
        <div style={{ background: '#f5f5f5', padding: '12px 16px', borderRadius: 8, marginBottom: 16, fontSize: 12, fontFamily: 'monospace' }}>
          <strong>Workbooks found:</strong> {debugInfo.workbooks?.join(' | ')}<br/>
          <strong>Using workbook:</strong> {debugInfo.foundWorkbook}<br/>
          <strong>Views found:</strong> {debugInfo.views?.join(' | ')}<br/>
          <strong>Using view:</strong> {debugInfo?.usingView}<br/>
          <strong>Tableau rows returned:</strong> {debugInfo?.rowCount ?? tableauRows.length}<br/>
          {rawHeaders.length > 0 && <><strong>Columns:</strong> {rawHeaders.join(' | ')}<br/></>}
          {debugInfo?.rawSample && <><strong>Raw response:</strong> {debugInfo.rawSample}</>}
        </div>
      )}

      {(loading || !viewId) && !error && (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(340px, 1fr))', gap: 16 }}>
          {[1,2,3,4,5,6].map(i => <div key={i} style={{ height: 260, borderRadius: 12, background: '#f0f0f0' }} />)}
        </div>
      )}

      {!loading && viewId && sorted.length === 0 && !error && (
        <p style={{ color: '#888' }}>No data found. Try selecting a different view.</p>
      )}

      {/* Debug: show raw column names if no data maps correctly */}
      {!loading && tableauRows.length > 0 && mapped.length === 0 && (
        <div style={{ background: '#fff3cd', padding: 16, borderRadius: 8, marginBottom: 16 }}>
          <strong>Column names from Tableau:</strong>
          <p style={{ fontFamily: 'monospace', fontSize: 12 }}>{rawHeaders.join(' | ')}</p>
        </div>
      )}

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(340px, 1fr))', gap: 16 }}>
        {sorted.map(ad => {
          const fatigue = fatigueLabel(ad.daily)
          const isExpanded = expandedAd === ad.name
          return (
            <div
              key={ad.name}
              style={{
                background: '#fff', borderRadius: 12, border: '1px solid #e8e8e8',
                overflow: 'hidden', boxShadow: '0 1px 4px rgba(0,0,0,0.06)',
              }}
            >
              {/* Top: thumbnail + name + fatigue badge */}
              <div style={{ display: 'flex', gap: 12, padding: '14px 14px 0' }}>
                {ad.thumbnail ? (
                  <img src={ad.thumbnail} alt="" style={{ width: 64, height: 64, borderRadius: 8, objectFit: 'cover', flexShrink: 0 }} />
                ) : (
                  <div style={{ width: 64, height: 64, borderRadius: 8, background: '#f0f0f0', flexShrink: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#bbb', fontSize: 11 }}>No img</div>
                )}
                <div style={{ flex: 1, minWidth: 0 }}>
                  <p style={{ margin: 0, fontSize: 12, fontWeight: 600, color: '#1a1a2e', lineHeight: 1.3,
                    overflow: 'hidden', textOverflow: 'ellipsis', display: '-webkit-box',
                    WebkitLineClamp: 2, WebkitBoxOrient: 'vertical' }}>{ad.name}</p>
                  {fatigue && (
                    <span style={{
                      display: 'inline-block', marginTop: 6, fontSize: 11, fontWeight: 600,
                      padding: '2px 8px', borderRadius: 10,
                      background: fatigue === 'fatigued' ? '#fdecea' : fatigue === 'declining' ? '#fff3e0' : '#e6f4ea',
                      color: fatigue === 'fatigued' ? '#c62828' : fatigue === 'declining' ? '#e65100' : '#2e7d32',
                    }}>
                      {fatigue === 'fatigued' ? '⚠ Fatigued' : fatigue === 'declining' ? '↘ Declining' : '✓ Healthy'}
                    </span>
                  )}
                </div>
              </div>

              {/* Metrics grid */}
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 1, padding: '12px 14px', borderBottom: '1px solid #f0f0f0' }}>
                <Metric label="Leads"       value={fmt.num(ad.leads)} />
                <Metric label="CPL"         value={fmt.dollar(ad.cpl)} />
                <Metric label="Spent"       value={fmt.dollar(ad.spent)} />
                <Metric label="CVR"         value={fmt.pct(ad.cvr)} />
                <Metric label="LSS/EP"      value={fmt.num(ad.lss)} />
                <Metric label="LSS/EP Rate" value={fmt.pct(ad.lssRate)} />
                <Metric label="Cost/LSS"    value={fmt.dollar(ad.costLss)} />
                <Metric label="ROAS 1D"     value={fmt.roas(ad.roas)} highlight={ad.roas > 1} />
              </div>

              {/* Sparkline toggle */}
              {ad.daily.length > 1 && (
                <>
                  <button
                    onClick={() => setExpandedAd(isExpanded ? null : ad.name)}
                    style={{ width: '100%', padding: '8px', border: 'none', background: 'none',
                      color: '#888', fontSize: 12, cursor: 'pointer' }}
                  >
                    {isExpanded ? '▲ Hide chart' : '▼ Leads over time'}
                  </button>
                  {isExpanded && (
                    <div style={{ padding: '0 14px 14px' }}>
                      <ResponsiveContainer width="100%" height={100}>
                        <LineChart data={ad.daily}>
                          <XAxis dataKey="date" tick={{ fontSize: 10 }} />
                          <YAxis hide />
                          <Tooltip contentStyle={{ fontSize: 11 }} />
                          <Line type="monotone" dataKey="leads" stroke="#E07B39" dot={false} strokeWidth={2} />
                        </LineChart>
                      </ResponsiveContainer>
                    </div>
                  )}
                </>
              )}
            </div>
          )
        })}
      </div>
    </div>
  )
}

function Metric({ label, value, highlight }) {
  return (
    <div style={{ textAlign: 'center' }}>
      <p style={{ margin: 0, fontSize: 10, color: '#999', textTransform: 'uppercase', letterSpacing: '0.5px' }}>{label}</p>
      <p style={{ margin: '2px 0 0', fontSize: 13, fontWeight: 600, color: highlight ? '#2e7d32' : '#1a1a2e' }}>{value}</p>
    </div>
  )
}

const selStyle = {
  padding: '6px 10px', borderRadius: 8, border: '1px solid #ddd',
  fontSize: 13, background: '#fff', cursor: 'pointer', maxWidth: 220,
}
