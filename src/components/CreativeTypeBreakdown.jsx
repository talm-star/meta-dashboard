import { useState } from 'react'
import { downloadCSV } from '../utils/csv'

const METRICS = [
  { key: 'spend',       label: 'Spend',       fmt: v => `$${v.toLocaleString('en-US', { minimumFractionDigits: 0, maximumFractionDigits: 0 })}` },
  { key: 'impressions', label: 'Impressions',  fmt: v => v.toLocaleString() },
  { key: 'clicks',      label: 'Clicks',       fmt: v => v.toLocaleString() },
  { key: 'ctr',         label: 'CTR',          fmt: v => `${v}%` },
  { key: 'cpm',         label: 'CPM',          fmt: v => `$${v}` },
  { key: 'cpc',         label: 'CPC',          fmt: v => `$${v}` },
]

const TYPE_COLORS = {
  video:   '#1877f2',
  image:   '#388E3C',
  gif:     '#F57C00',
  motion:  '#D81B60',
  unknown: '#aaa',
}

function typeColor(name) {
  return TYPE_COLORS[name.toLowerCase()] || '#7B1FA2'
}

export default function CreativeTypeBreakdown({ data, color }) {
  const [metric, setMetric] = useState('spend')

  if (!data || data.length === 0) return null

  const m = METRICS.find(x => x.key === metric)
  const max = Math.max(...data.map(d => d[metric] || 0)) || 1
  const totalSpend = data.reduce((s, d) => s + d.spend, 0)

  return (
    <div className="chart-card chart-card-wide">
      <div className="breakdown-header">
        <h3 className="chart-title" style={{ margin: 0 }}>Creative Type Breakdown</h3>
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
          onClick={() => downloadCSV('Creative Type Breakdown', data.map(d => ({
            type: d.name, ads: d.count, spend: d.spend, impressions: d.impressions,
            clicks: d.clicks, ctr: d.ctr, cpm: d.cpm, cpc: d.cpc,
            purchases: d.purchases, leads: d.leads,
          })))}>⬇ CSV</button>
      </div>

      <div className="creative-type-rows">
        {data.map(d => {
          const val = d[metric] || 0
          const barPct = (val / max) * 100
          const spendShare = totalSpend > 0 ? Math.round(d.spend / totalSpend * 100) : 0
          const c = typeColor(d.name)
          return (
            <div key={d.name} className="creative-type-row">
              <div className="creative-type-header-row">
                <span className="creative-type-label">
                  <span className="creative-type-dot" style={{ background: c }} />
                  {d.name}
                  <span className="creative-type-count">{d.count} ad{d.count !== 1 ? 's' : ''}</span>
                  <span className="creative-type-spend-share" style={{ background: c }}>{spendShare}% of spend</span>
                </span>
                <span className="creative-type-value">{m.fmt(val)}</span>
              </div>
              <div className="creative-type-track">
                <div className="creative-type-fill" style={{ width: `${barPct}%`, background: c }} />
              </div>
              <div className="creative-type-sub-metrics">
                <span>Spend: <strong>${d.spend.toLocaleString('en-US', { maximumFractionDigits: 0 })}</strong></span>
                <span>CTR: <strong>{d.ctr}%</strong></span>
                <span>CPM: <strong>${d.cpm}</strong></span>
                <span>CPC: <strong>${d.cpc}</strong></span>
                {d.purchases > 0 && <span>Purchases: <strong>{d.purchases}</strong></span>}
                {d.leads > 0     && <span>Leads: <strong>{d.leads}</strong></span>}
              </div>
            </div>
          )
        })}
      </div>
    </div>
  )
}
