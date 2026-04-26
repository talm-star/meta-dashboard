export default function CampaignsTable({ campaigns, accountName, color }) {
  if (!campaigns.length) return null

  return (
    <div className="chart-card">
      <h3 className="chart-title">
        <span className="account-dot" style={{ background: color }} />
        Top Campaigns — {accountName}
      </h3>
      <div className="posts-table-wrapper">
        <table className="posts-table">
          <thead>
            <tr>
              <th>Campaign</th>
              <th>Spend</th>
              <th>Impressions</th>
              <th>Clicks</th>
              <th>CTR</th>
              <th>CPC</th>
              <th>Purchases</th>
              <th>Leads</th>
            </tr>
          </thead>
          <tbody>
            {campaigns.map((c, i) => (
              <tr key={i}>
                <td className="campaign-name">
                  <span className={`status-pill ${c.status === 'ACTIVE' ? 'active' : 'paused'}`}>
                    {c.status === 'ACTIVE' ? '▶' : '⏸'}
                  </span>
                  {c.name}
                </td>
                <td><strong>${c.spend.toLocaleString()}</strong></td>
                <td>{c.impressions.toLocaleString()}</td>
                <td>{c.clicks.toLocaleString()}</td>
                <td>{c.ctr.toFixed(2)}%</td>
                <td>${c.cpc.toFixed(2)}</td>
                <td>{c.purchases.toLocaleString()}</td>
                <td>{c.leads.toLocaleString()}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}
