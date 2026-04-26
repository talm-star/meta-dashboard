import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  ResponsiveContainer,
} from 'recharts'
import { engagementData } from '../data/sampleData'

export default function EngagementChart() {
  return (
    <div className="chart-card">
      <h3 className="chart-title">Engagement (Likes / Comments / Shares)</h3>
      <ResponsiveContainer width="100%" height={220}>
        <BarChart data={engagementData}>
          <CartesianGrid strokeDasharray="3 3" stroke="#f0f0f0" />
          <XAxis dataKey="week" tick={{ fontSize: 12 }} />
          <YAxis tick={{ fontSize: 12 }} />
          <Tooltip />
          <Legend />
          <Bar dataKey="likes" fill="#E1306C" radius={[4, 4, 0, 0]} />
          <Bar dataKey="comments" fill="#833AB4" radius={[4, 4, 0, 0]} />
          <Bar dataKey="shares" fill="#F77737" radius={[4, 4, 0, 0]} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  )
}
