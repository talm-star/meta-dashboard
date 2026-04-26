export default function StatCard({ title, value, change, positive }) {
  const isPositive = positive !== false && !change?.startsWith('-')

  return (
    <div className="stat-card">
      <p className="stat-title">{title}</p>
      <p className="stat-value">{value}</p>
      <span className={`stat-change ${isPositive ? 'positive' : 'negative'}`}>
        {change} vs last period
      </span>
    </div>
  )
}
