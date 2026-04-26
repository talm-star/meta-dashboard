import { useState } from 'react'
import { downloadCSV, withDay } from '../utils/csv'
import {
  BarChart, Bar, LineChart, Line,
  XAxis, YAxis, CartesianGrid, Tooltip, Legend,
  ResponsiveContainer, LabelList,
} from 'recharts'

const COLORS = [
  '#1565C0', '#388E3C', '#F57C00', '#7B1FA2', '#0097A7',
  '#C62828', '#5D4037', '#455A64', '#D81B60', '#00897B',
  '#F9A825', '#6D4C41', '#283593', '#558B2F', '#4E342E',
  '#aaaaaa',
]

// dist = stacked 100% bar (share of total)
// abs  = line chart with actual values per segment
const METRICS = [
  { key: 'impressions', label: 'Impressions', type: 'dist', fmt: v => `${v}%` },
  { key: 'spend',       label: 'Spend',       type: 'dist', fmt: v => `${v}%` },
  { key: 'clicks',      label: 'Clicks',      type: 'dist', fmt: v => `${v}%` },
  { key: 'ctr',         label: 'CTR',         type: 'abs',  fmt: v => v != null ? `${v}%`  : '—' },
  { key: 'cpm',         label: 'CPM',         type: 'abs',  fmt: v => v != null ? `$${v}`  : '—' },
  { key: 'cpl',         label: 'CPL',         type: 'abs',  fmt: v => v != null ? `$${v}`  : '—' },
  { key: 'cvr',         label: 'CVR',         type: 'abs',  fmt: v => v != null ? `${v}%`  : '—' },
]

const shortName = name => name.length > 28 ? name.slice(0, 26) + '…' : name

const MONTH_SHORT = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec']

function getWeekKey(mmdd) {
  const [mm, dd] = mmdd.split('-').map(Number)
  const year = new Date().getFullYear()
  const d = new Date(year, mm - 1, dd)
  const now = new Date()
  if (d > now && (d - now) > 45 * 86400000) d.setFullYear(year - 1)
  const day = d.getDay()
  const diff = day === 0 ? -6 : 1 - day
  const mon = new Date(d)
  mon.setDate(d.getDate() + diff)
  const key = `${String(mon.getMonth() + 1).padStart(2,'0')}-${String(mon.getDate()).padStart(2,'0')}`
  const label = `${MONTH_SHORT[mon.getMonth()]} ${mon.getDate()}`
  return { key, label }
}

function aggregateData(data, granularity, segments) {
  if (granularity === 'daily') return data
  const groups = new Map()
  data.forEach(row => {
    const { key, label } = granularity === 'weekly'
      ? getWeekKey(row.date)
      : { key: row.date.slice(0, 2), label: MONTH_SHORT[parseInt(row.date.slice(0, 2)) - 1] }
    if (!groups.has(key)) groups.set(key, { label, rows: [] })
    groups.get(key).rows.push(row)
  })
  return Array.from(groups.values()).map(({ label, rows }) => {
    const result = { date: label }
    segments.forEach(seg => {
      const valid = rows.filter(r => r[seg] != null)
      if (!valid.length) { result[seg] = null; return }
      result[seg] = parseFloat((valid.reduce((s, r) => s + (r[seg] || 0), 0) / valid.length).toFixed(2))
    })
    return result
  })
}

export default function BreakdownChart({ title, dataByMetric, segments, otherSegments = [], defaultMetric = 'impressions', thumbnails = {} }) {
  const [view,         setView]         = useState('time')
  const [metricKey,    setMetricKey]    = useState(defaultMetric)
  const [granularity,  setGranularity]  = useState('daily')
  const [showOther,    setShowOther]    = useState(false)
  const [pinnedOther,  setPinnedOther]  = useState(null)   // { name, pct }
  const [hoveredSeg,   setHoveredSeg]  = useState(null)

  const currentMetric = METRICS.find(m => m.key === metricKey)
  const rawData = (dataByMetric && dataByMetric[metricKey]) || []
  const data = aggregateData(rawData, granularity, segments)

  if (!data.length) return null

  const isAbs = currentMetric.type === 'abs'

  // For distribution metrics, exclude segments with zero share
  // For absolute metrics, exclude segments that are null everywhere
  const activeSegments = segments.filter(seg =>
    isAbs
      ? data.some(row => row[seg] != null)
      : data.some(row => (row[seg] || 0) > 0)
  )

  const segColor = seg => COLORS[segments.indexOf(seg) % COLORS.length]

  // Totals view — average value per segment (always from raw daily data)
  const totalsData = activeSegments
    .map(seg => {
      const validRows = rawData.filter(d => d[seg] != null)
      const avg = validRows.length
        ? validRows.reduce((s, d) => s + (d[seg] || 0), 0) / validRows.length
        : 0
      return {
        name: shortName(seg),
        fullName: seg,
        value: isAbs ? parseFloat(avg.toFixed(2)) : Math.round(avg),
        color: segColor(seg),
      }
    })
    .sort((a, b) => b.value - a.value)

  const totalMax = totalsData[0]?.value || 1

  return (
    <div className="chart-card chart-card-wide">
      <div className="breakdown-header">
        <h3 className="chart-title" style={{ margin: 0 }}>{title}</h3>

        {/* Metric tabs */}
        <div className="breakdown-metric-tabs">
          {METRICS.map(m => (
            <button
              key={m.key}
              className={`breakdown-metric-btn ${metricKey === m.key ? 'active' : ''}`}
              onClick={() => setMetricKey(m.key)}
            >{m.label}</button>
          ))}
        </div>

        {/* Granularity toggle — only for Over Time view */}
        {view === 'time' && (
          <div className="breakdown-toggle">
            {['daily','weekly','monthly'].map(g => (
              <button key={g} className={`breakdown-btn ${granularity === g ? 'active' : ''}`} onClick={() => setGranularity(g)}>
                {g.charAt(0).toUpperCase() + g.slice(1)}
              </button>
            ))}
          </div>
        )}

        {/* Over Time / Totals toggle */}
        <div className="breakdown-toggle">
          <button className={`breakdown-btn ${view === 'time'   ? 'active' : ''}`} onClick={() => setView('time')}>Over Time</button>
          <button className={`breakdown-btn ${view === 'totals' ? 'active' : ''}`} onClick={() => setView('totals')}>Totals</button>
        </div>

        <button
          className="chart-download-btn"
          title="Download as CSV"
          onClick={() => {
            const rows = view === 'totals'
              ? totalsData.map(({ fullName, value }) => ({ segment: fullName, [metricKey]: value }))
              : data.map(row => ({ date: row.date, ...activeSegments.reduce((acc, seg) => ({ ...acc, [seg]: row[seg] ?? '' }), {}) }))
            downloadCSV(`${title} - ${metricKey}`, rows)
          }}
        >⬇ CSV</button>
      </div>

      {view === 'time' ? (
        isAbs ? (
          // Line chart for CTR / CPM
          <ResponsiveContainer width="100%" height={280}>
            <LineChart data={data} margin={{ top: 4, right: 16, left: 0, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#f0f0f0" vertical={false} />
              <XAxis dataKey="date" tick={{ fontSize: 10 }} interval={granularity === 'daily' ? 4 : 0} />
              <YAxis tickFormatter={currentMetric.fmt} tick={{ fontSize: 10 }} width={46} />
              <Tooltip content={<CreativeThumbnailTooltip fmt={currentMetric.fmt} thumbnails={thumbnails} />} />
              <Legend content={<CustomLegend segments={activeSegments} segColor={segColor} totalsData={totalsData} hoveredSeg={hoveredSeg} setHoveredSeg={setHoveredSeg} fmt={currentMetric.fmt} />} />
              {activeSegments.map(seg => (
                <Line
                  key={seg}
                  type="monotone"
                  dataKey={seg}
                  name={seg}
                  stroke={segColor(seg)}
                  strokeWidth={hoveredSeg === seg ? 3 : 2}
                  strokeOpacity={hoveredSeg && hoveredSeg !== seg ? 0.15 : 1}
                  dot={false}
                  connectNulls
                />
              ))}
            </LineChart>
          </ResponsiveContainer>
        ) : (
          // Stacked 100% bar chart for distribution metrics
          <ResponsiveContainer width="100%" height={280}>
            <BarChart data={data} margin={{ top: 4, right: 16, left: 0, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#f0f0f0" vertical={false} />
              <XAxis dataKey="date" tick={{ fontSize: 10 }} interval={granularity === 'daily' ? 4 : 0} />
              <YAxis tickFormatter={v => `${v}%`} domain={[0, 100]} tick={{ fontSize: 10 }} width={36} />
              <Tooltip labelFormatter={withDay} formatter={(v, name) => [`${v}%`, shortName(name)]} />
              <Legend content={<CustomLegend segments={activeSegments} segColor={segColor} totalsData={totalsData} hoveredSeg={hoveredSeg} setHoveredSeg={setHoveredSeg} fmt={v => `${v}%`} />} />
              {activeSegments.map(seg => (
                <Bar key={seg} dataKey={seg} name={seg} stackId="stack" fill={segColor(seg)} fillOpacity={hoveredSeg && hoveredSeg !== seg ? 0.15 : 1}>
                  <LabelList
                    dataKey={seg}
                    position="center"
                    formatter={v => v >= 8 ? `${v}%` : ''}
                    style={{ fontSize: 8, fill: '#fff', fontWeight: 700, opacity: hoveredSeg && hoveredSeg !== seg ? 0 : 1 }}
                  />
                </Bar>
              ))}
            </BarChart>
          </ResponsiveContainer>
        )
      ) : (
        // Totals: horizontal bar rows
        <div className="breakdown-totals">
          {totalsData.map(({ name, fullName, value, color }) => (
            <div key={fullName} className="breakdown-total-row">
              <span className="breakdown-total-label">{name}</span>
              <div className="breakdown-total-track">
                <div
                  className="breakdown-total-fill"
                  style={{ width: `${isAbs ? (value / totalMax * 100) : value}%`, background: color }}
                />
              </div>
              <span className="breakdown-total-pct">{currentMetric.fmt(value)}</span>
            </div>
          ))}
        </div>
      )}

      {/* "Other" expand */}
      {otherSegments.length > 0 && (
        <div className="breakdown-other">
          <button className="breakdown-other-btn" onClick={() => setShowOther(s => !s)}>
            {showOther ? '▲' : '▼'} What's in "Other"? ({otherSegments.length} segments)
          </button>
          {showOther && (
            <div className="breakdown-other-tags">
              {otherSegments.map(seg => (
                <span
                  key={seg.name}
                  className={`breakdown-other-tag ${pinnedOther?.name === seg.name ? 'breakdown-other-tag-active' : ''}`}
                  onClick={() => setPinnedOther(p => p?.name === seg.name ? null : seg)}
                  title="Click to see details"
                >
                  {seg.name}
                  {seg.pct > 0 && <span className="breakdown-other-pct">{seg.pct}%</span>}
                </span>
              ))}
            </div>
          )}
          {pinnedOther && (
            <div className="breakdown-pinned-callout">
              <strong>{pinnedOther.name}</strong>
              <span className="breakdown-pinned-pct">{pinnedOther.pct}% of total</span>
              <button className="breakdown-pinned-close" onClick={() => setPinnedOther(null)}>✕</button>
            </div>
          )}
        </div>
      )}
    </div>
  )
}

function CreativeThumbnailTooltip({ active, payload, label, fmt, thumbnails }) {
  if (!active || !payload || !payload.length) return null
  // Show only the top entry (the one closest to cursor) with its thumbnail
  const top = payload[0]
  const name = top?.name
  const thumb = thumbnails?.[name]
  return (
    <div className="creative-tooltip">
      {thumb && <img src={thumb} alt="" className="creative-tooltip-thumb" />}
      <div className="creative-tooltip-body">
        <div className="creative-tooltip-date">{withDay(label)}</div>
        {payload.map(p => (
          <div key={p.name} className="creative-tooltip-row" style={{ color: p.color }}>
            <span className="creative-tooltip-name">{shortName(p.name)}</span>
            <span className="creative-tooltip-val">{fmt(p.value)}</span>
          </div>
        ))}
      </div>
    </div>
  )
}

function CustomLegend({ segments, segColor, totalsData, hoveredSeg, setHoveredSeg, fmt }) {
  return (
    <div className="custom-legend">
      {segments.map(seg => {
        const total = totalsData.find(t => t.fullName === seg)
        const val = total ? fmt(total.value) : null
        const isHovered = hoveredSeg === seg
        const isDimmed = hoveredSeg && !isHovered
        return (
          <span
            key={seg}
            className="custom-legend-item"
            style={{ opacity: isDimmed ? 0.35 : 1 }}
            title={seg}
            onMouseEnter={() => setHoveredSeg(seg)}
            onMouseLeave={() => setHoveredSeg(null)}
          >
            <span className="custom-legend-dot" style={{ background: segColor(seg) }} />
            <span className="custom-legend-name" style={{ fontWeight: isHovered ? 700 : 400 }}>{shortName(seg)}</span>
            {isHovered && val && <span className="custom-legend-val">{val}</span>}
          </span>
        )
      })}
    </div>
  )
}
