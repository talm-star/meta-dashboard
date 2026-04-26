import {
  ComposedChart, Bar, Line, XAxis, YAxis, CartesianGrid,
  Tooltip, Legend, ResponsiveContainer, ReferenceLine,
} from 'recharts'
import { downloadCSV, withDay } from '../utils/csv'

function avg(data, key) {
  const vals = data.filter(d => d[key] > 0)
  if (!vals.length) return 0
  return vals.reduce((s, d) => s + d[key], 0) / vals.length
}

const MONTHS = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec']

export default function ComboChart({
  title, data,
  barKey, barLabel, barColor, barFormat,
  lineKey, lineLabel, lineFormat,
  granularity = '1',
}) {
  const avgLine = avg(data, lineKey)

  const isDaily   = granularity === '1'
  const isWeekly  = granularity === '7'

  const formatTick = date => {
    const [mm, dd] = date.split('-')
    const m = parseInt(mm) - 1
    if (granularity === 'monthly') return MONTHS[m] ?? date
    if (isWeekly) return `${MONTHS[m]} ${parseInt(dd)}`   // "Dec 1", "Jan 5"
    return date
  }

  const tickInterval = (() => {
    if (!isDaily) return 0
    return data.length <= 14 ? 0 : 3
  })()

  // Adapt layout to granularity
  const manyWeeklyPoints = isWeekly && data.length > 10
  const maxBarSize  = isDaily ? 20 : isWeekly ? 50 : 90
  const xAngle      = isDaily ? -40 : manyWeeklyPoints ? -30 : 0
  const xAnchor     = (isDaily || manyWeeklyPoints) ? 'end' : 'middle'
  const xHeight     = isDaily ? 50 : manyWeeklyPoints ? 44 : 30
  const chartBottom = (isDaily || manyWeeklyPoints) ? 28 : 4
  const dotRadius   = isDaily ? 2 : 4

  return (
    <div className="chart-card">
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 4 }}>
        <h3 className="chart-title" style={{ margin: 0 }}>{title}</h3>
        <button className="chart-download-btn" title="Download as CSV" onClick={() => downloadCSV(title, data)}>⬇ CSV</button>
      </div>
      <ResponsiveContainer width="100%" height={260}>
        <ComposedChart data={data} margin={{ top: 4, right: 24, left: 0, bottom: chartBottom }} barCategoryGap={isDaily ? '30%' : '40%'}>
          <CartesianGrid strokeDasharray="3 3" stroke="#f0f0f0" />
          <XAxis
            dataKey="date"
            tick={{ fontSize: isDaily ? 9 : 11 }}
            tickFormatter={formatTick}
            interval={tickInterval}
            angle={xAngle}
            textAnchor={xAnchor}
            height={xHeight}
          />
          <YAxis
            yAxisId="left"
            tick={{ fontSize: 10 }}
            tickFormatter={barFormat}
            width={52}
          />
          <YAxis
            yAxisId="right"
            orientation="right"
            tick={{ fontSize: 10 }}
            tickFormatter={lineFormat}
            width={44}
          />
          <Tooltip
            labelFormatter={withDay}
            formatter={(value, name) => {
              if (name === barLabel) return [barFormat(value), name]
              if (name === lineLabel) return [lineFormat(value), name]
              return [value, name]
            }}
          />
          <Legend />
          <Bar yAxisId="left" dataKey={barKey} name={barLabel} fill={barColor} radius={[3, 3, 0, 0]} maxBarSize={maxBarSize} />
          <Line
            yAxisId="right"
            type="monotone"
            dataKey={lineKey}
            name={lineLabel}
            stroke="#111"
            strokeWidth={1.5}
            dot={{ r: dotRadius, fill: '#111' }}
            activeDot={{ r: dotRadius + 2 }}
          />
          <ReferenceLine
            yAxisId="right"
            y={avgLine}
            stroke="#999"
            strokeDasharray="4 4"
            label={{ value: `Avg ${lineFormat(avgLine)}`, position: 'insideTopRight', fontSize: 10, fill: '#999' }}
          />
        </ComposedChart>
      </ResponsiveContainer>
    </div>
  )
}
