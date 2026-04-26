import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
} from 'recharts'
import { followersData } from '../data/sampleData'

export default function FollowersChart() {
  return (
    <div className="chart-card">
      <h3 className="chart-title">Followers Growth</h3>
      <ResponsiveContainer width="100%" height={220}>
        <BarChart data={followersData}>
          <CartesianGrid strokeDasharray="3 3" stroke="#f0f0f0" />
          <XAxis dataKey="month" tick={{ fontSize: 12 }} />
          <YAxis tick={{ fontSize: 12 }} tickFormatter={v => `${(v / 1000).toFixed(0)}k`} />
          <Tooltip formatter={v => [v.toLocaleString(), 'Followers']} />
          <Bar
            dataKey="followers"
            fill="#E1306C"
            radius={[6, 6, 0, 0]}
          />
        </BarChart>
      </ResponsiveContainer>
    </div>
  )
}
