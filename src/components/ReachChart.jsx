import {
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  ResponsiveContainer,
} from 'recharts'
import { reachData } from '../data/sampleData'

export default function ReachChart() {
  return (
    <div className="chart-card">
      <h3 className="chart-title">Reach & Impressions</h3>
      <ResponsiveContainer width="100%" height={220}>
        <AreaChart data={reachData}>
          <defs>
            <linearGradient id="reachGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="5%" stopColor="#405DE6" stopOpacity={0.3} />
              <stop offset="95%" stopColor="#405DE6" stopOpacity={0} />
            </linearGradient>
            <linearGradient id="impressionsGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="5%" stopColor="#E1306C" stopOpacity={0.3} />
              <stop offset="95%" stopColor="#E1306C" stopOpacity={0} />
            </linearGradient>
          </defs>
          <CartesianGrid strokeDasharray="3 3" stroke="#f0f0f0" />
          <XAxis dataKey="month" tick={{ fontSize: 12 }} />
          <YAxis tick={{ fontSize: 12 }} tickFormatter={v => `${(v / 1000).toFixed(0)}k`} />
          <Tooltip formatter={v => v.toLocaleString()} />
          <Legend />
          <Area type="monotone" dataKey="reach" stroke="#405DE6" fill="url(#reachGrad)" strokeWidth={2} />
          <Area type="monotone" dataKey="impressions" stroke="#E1306C" fill="url(#impressionsGrad)" strokeWidth={2} />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  )
}
