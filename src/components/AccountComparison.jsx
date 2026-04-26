import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer,
} from 'recharts'

export default function AccountComparison({ family, immigration }) {
  const data = [
    { metric: 'Spend ($)', Family: family.spend, Immigration: immigration.spend },
    { metric: 'Purchases', Family: family.purchases, Immigration: immigration.purchases },
    { metric: 'Leads', Family: family.leads, Immigration: immigration.leads },
  ]

  return (
    <div className="chart-card">
      <h3 className="chart-title">Account Comparison</h3>
      <ResponsiveContainer width="100%" height={220}>
        <BarChart data={data} layout="vertical">
          <CartesianGrid strokeDasharray="3 3" stroke="#f0f0f0" />
          <XAxis type="number" tick={{ fontSize: 11 }} tickFormatter={v => v >= 1000 ? `${(v/1000).toFixed(0)}k` : v} />
          <YAxis type="category" dataKey="metric" tick={{ fontSize: 12 }} width={80} />
          <Tooltip formatter={v => v.toLocaleString()} />
          <Legend />
          <Bar dataKey="Family" fill="#E1306C" radius={[0, 4, 4, 0]} />
          <Bar dataKey="Immigration" fill="#405DE6" radius={[0, 4, 4, 0]} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  )
}
