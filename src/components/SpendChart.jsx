import {
  AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer,
} from 'recharts'

export default function SpendChart({ familyDaily, immigrationDaily }) {
  const merged = familyDaily.map((d, i) => ({
    date: d.date.slice(5),
    Family: d.spend,
    Immigration: immigrationDaily[i]?.spend || 0,
  }))

  return (
    <div className="chart-card">
      <h3 className="chart-title">Daily Spend — Last 30 Days</h3>
      <ResponsiveContainer width="100%" height={220}>
        <AreaChart data={merged}>
          <defs>
            <linearGradient id="familyGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="5%" stopColor="#E1306C" stopOpacity={0.3} />
              <stop offset="95%" stopColor="#E1306C" stopOpacity={0} />
            </linearGradient>
            <linearGradient id="immigrationGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="5%" stopColor="#405DE6" stopOpacity={0.3} />
              <stop offset="95%" stopColor="#405DE6" stopOpacity={0} />
            </linearGradient>
          </defs>
          <CartesianGrid strokeDasharray="3 3" stroke="#f0f0f0" />
          <XAxis dataKey="date" tick={{ fontSize: 11 }} interval={4} />
          <YAxis tick={{ fontSize: 11 }} tickFormatter={v => `$${(v/1000).toFixed(0)}k`} />
          <Tooltip formatter={v => [`$${v.toLocaleString()}`, '']} />
          <Legend />
          <Area type="monotone" dataKey="Family" stroke="#E1306C" fill="url(#familyGrad)" strokeWidth={2} />
          <Area type="monotone" dataKey="Immigration" stroke="#405DE6" fill="url(#immigrationGrad)" strokeWidth={2} />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  )
}
