const ANTHROPIC_KEY = import.meta.env.VITE_ANTHROPIC_KEY

// Build a plain-text summary of all current dashboard data to give Claude as context
export function buildContext({ accountName, dateRange, summary, prevSummary, campaigns, ads, geo, age, gender, device }) {
  const lines = []

  lines.push(`You are a Meta Ads performance analyst assistant for Marble Law Firm.`)
  lines.push(`The user is looking at their dashboard right now. Answer questions about this specific data concisely and clearly. Use numbers from the data. If the user asks about something not in the data, say so.`)
  lines.push(``)
  lines.push(`## Current View`)
  lines.push(`Account: ${accountName}`)
  lines.push(`Date Range: ${dateRange}`)

  if (summary) {
    lines.push(``)
    lines.push(`## Summary Stats`)
    lines.push(`- Spend: $${summary.spend?.toLocaleString()}`)
    lines.push(`- Impressions: ${summary.impressions?.toLocaleString()}`)
    lines.push(`- Clicks: ${summary.clicks?.toLocaleString()}`)
    lines.push(`- Leads: ${summary.leads}`)
    lines.push(`- CPL (Cost Per Lead): $${summary.leads > 0 ? (summary.spend / summary.leads).toFixed(2) : 'N/A'}`)
    lines.push(`- CTR: ${summary.ctr?.toFixed(2)}%`)
    lines.push(`- CPM: $${summary.cpm?.toFixed(2)}`)
    lines.push(`- CPC: $${summary.cpc?.toFixed(2)}`)
    if (prevSummary) {
      const spendChg = ((summary.spend - prevSummary.spend) / prevSummary.spend * 100).toFixed(1)
      const leadsChg = prevSummary.leads > 0 ? ((summary.leads - prevSummary.leads) / prevSummary.leads * 100).toFixed(1) : 'N/A'
      lines.push(`- Spend vs prev period: ${spendChg > 0 ? '+' : ''}${spendChg}%`)
      lines.push(`- Leads vs prev period: ${leadsChg !== 'N/A' ? (leadsChg > 0 ? '+' : '') + leadsChg + '%' : 'N/A'}`)
    }
  }

  if (campaigns?.length) {
    lines.push(``)
    lines.push(`## Campaigns (top by spend)`)
    campaigns.slice(0, 8).forEach(c => {
      lines.push(`- ${c.name}: $${c.spend?.toLocaleString()} spend, ${c.leads} leads, ${c.ctr?.toFixed(2)}% CTR, $${c.cpc?.toFixed(2)} CPC, status: ${c.status}`)
    })
  }

  if (ads?.length) {
    lines.push(``)
    lines.push(`## Top Ads (by spend)`)
    ads.slice(0, 10).forEach((a, i) => {
      lines.push(`${i + 1}. ${a.name}`)
      lines.push(`   Spend: $${a.spend?.toLocaleString()} | Leads: ${a.leads} | CPL: ${a.cpl > 0 ? '$' + a.cpl : 'N/A'} | CTR: ${a.ctr?.toFixed(2)}% | Impressions: ${a.impressions?.toLocaleString()}`)
    })
  }

  if (geo?.segments?.length) {
    lines.push(``)
    lines.push(`## Top States (by impressions share)`)
    lines.push(geo.segments.slice(0, 8).join(', '))
  }

  if (age?.segments?.length) {
    lines.push(``)
    lines.push(`## Age Groups`)
    lines.push(age.segments.join(', '))
  }

  if (gender?.segments?.length) {
    lines.push(``)
    lines.push(`## Gender Breakdown`)
    lines.push(gender.segments.join(', '))
  }

  if (device?.segments?.length) {
    lines.push(``)
    lines.push(`## Device Platforms`)
    lines.push(device.segments.join(', '))
  }

  return lines.join('\n')
}

// Send a conversation to Claude and return the assistant reply text
export async function askClaude(systemPrompt, messages) {
  if (!ANTHROPIC_KEY) throw new Error('No Anthropic API key — add VITE_ANTHROPIC_KEY to your .env file')

  const res = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-api-key': ANTHROPIC_KEY,
      'anthropic-version': '2023-06-01',
      'anthropic-dangerous-direct-browser-ipc': 'true',
    },
    body: JSON.stringify({
      model: 'claude-haiku-4-5-20251001',
      max_tokens: 1024,
      system: systemPrompt,
      messages,
    }),
  })

  if (!res.ok) {
    const err = await res.json().catch(() => ({}))
    throw new Error(err.error?.message || `API error ${res.status}`)
  }

  const data = await res.json()
  return data.content[0].text
}
