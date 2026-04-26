import { useState } from 'react'
import { downloadCSV } from '../utils/csv'

const METRICS = [
  { key: 'clicks',      label: 'Clicks',  fmt: v => v.toLocaleString() },
  { key: 'spend',       label: 'Spend',   fmt: v => `$${v.toLocaleString('en-US', { maximumFractionDigits: 0 })}` },
  { key: 'impressions', label: 'Impressions', fmt: v => v.toLocaleString() },
  { key: 'ctr',         label: 'CTR',     fmt: v => `${v}%` },
  { key: 'cpc',         label: 'CPC',     fmt: v => `$${v}` },
]

// Shorten a URL to just the path (strip protocol + domain)
function shortUrl(url) {
  if (!url || url === '(no url)') return '(no URL set)'
  try {
    const u = new URL(url)
    const path = u.pathname + u.search
    return path.length > 1 ? path : u.hostname
  } catch {
    return url.length > 50 ? url.slice(0, 48) + '…' : url
  }
}

function urlDomain(url) {
  try { return new URL(url).hostname } catch { return url }
}

export default function UrlBreakdown({ data, color }) {
  const [metric, setMetric] = useState('clicks')

  if (!data || data.length === 0) return null

  const m = METRICS.find(x => x.key === metric)
  const max = Math.max(...data.map(d => d[metric] || 0)) || 1
  const totalClicks = data.reduce((s, d) => s + d.clicks, 0)

  return (
    <div className="chart-card chart-card-wide">
      <div className="breakdown-header">
        <div>
          <h3 className="chart-title" style={{ margin: 0 }}>Landing Page Breakdown</h3>
          <p style={{ margin: '2px 0 0', fontSize: 12, color: '#888' }}>
            Detect clicks going to unexpected URLs
          </p>
        </div>
        <div className="breakdown-metric-tabs">
          {METRICS.map(x => (
            <button
              key={x.key}
              className={`breakdown-metric-btn ${metric === x.key ? 'active' : ''}`}
              style={metric === x.key ? { borderColor: color, color } : {}}
              onClick={() => setMetric(x.key)}
            >{x.label}</button>
          ))}
        </div>
        <button className="chart-download-btn" title="Download as CSV"
          onClick={() => downloadCSV('Landing Page Breakdown', data.map(d => ({
            url: d.url, ads: d.count, clicks: d.clicks, spend: d.spend,
            impressions: d.impressions, ctr: d.ctr, cpc: d.cpc,
            purchases: d.purchases, leads: d.leads,
          })))}>⬇ CSV</button>
      </div>

      <div className="url-breakdown-rows">
        {data.map((d, i) => {
          const val = d[metric] || 0
          const barPct = (val / max) * 100
          const clickShare = totalClicks > 0 ? Math.round(d.clicks / totalClicks * 100) : 0
          const isUnexpected = i > 0  // flag non-primary URLs as worth investigating
          return (
            <div key={d.url} className={`url-breakdown-row ${isUnexpected && clickShare > 5 ? 'url-breakdown-row-warn' : ''}`}>
              <div className="url-breakdown-header-row">
                <span className="url-breakdown-label" title={d.url}>
                  <span className="url-breakdown-domain">{urlDomain(d.url)}</span>
                  <span className="url-breakdown-path">{shortUrl(d.url)}</span>
                  <span className="url-breakdown-count">{d.count} ad{d.count !== 1 ? 's' : ''}</span>
                  {isUnexpected && clickShare > 5 && (
                    <span className="url-breakdown-warn-badge" title="Unexpected URL receiving significant traffic">⚠ Check</span>
                  )}
                </span>
                <span className="url-breakdown-value">{m.fmt(val)}</span>
              </div>
              <div className="url-breakdown-track">
                <div
                  className="url-breakdown-fill"
                  style={{ width: `${barPct}%`, background: isUnexpected && clickShare > 5 ? '#e65100' : color }}
                />
              </div>
              <div className="url-breakdown-sub">
                <span>Clicks: <strong>{d.clicks.toLocaleString()}</strong> ({clickShare}%)</span>
                <span>Spend: <strong>${d.spend.toLocaleString('en-US', { maximumFractionDigits: 0 })}</strong></span>
                <span>CTR: <strong>{d.ctr}%</strong></span>
                <span>CPC: <strong>${d.cpc}</strong></span>
                {d.purchases > 0 && <span>Purchases: <strong>{d.purchases}</strong></span>}
                {d.leads > 0     && <span>Leads: <strong>{d.leads}</strong></span>}
                <a href={d.url} target="_blank" rel="noreferrer" className="url-breakdown-link" onClick={e => e.stopPropagation()}>Open ↗</a>
              </div>
            </div>
          )
        })}
      </div>
    </div>
  )
}
