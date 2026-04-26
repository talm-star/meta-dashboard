const TOKEN = import.meta.env.VITE_META_TOKEN
const BASE = 'https://graph.facebook.com/v19.0'

export const ACCOUNTS = {
  family: {
    id: import.meta.env.VITE_FAMILY_ACCOUNT_ID,
    name: 'Marble - Family',
    color: '#E1306C',
  },
  immigration: {
    id: import.meta.env.VITE_IMMIGRATION_ACCOUNT_ID,
    name: 'Marble - Immigration',
    color: '#405DE6',
  },
}

// Use weekly intervals for breakdown queries on 14+ day ranges to avoid Meta data-size limits
function timeIncrement(dateParam) {
  if (dateParam.includes('last_14d') || dateParam.includes('last_30d') ||
      dateParam.includes('last_60d') || dateParam.includes('last_90d')) return 7
  if (dateParam.includes('since=') || dateParam.includes('until=')) {
    const since = dateParam.match(/since=(\d{4}-\d{2}-\d{2})/)
    const until = dateParam.match(/until=(\d{4}-\d{2}-\d{2})/)
    if (since && until) {
      const days = (new Date(until[1]) - new Date(since[1])) / 86400000
      if (days >= 14) return 7
    }
  }
  return 1
}

function getAction(actions, type) {
  const found = actions?.find(a => a.action_type === type)
  return found ? parseInt(found.value) : 0
}

async function apiFetch(url) {
  const res = await fetch(url)
  const json = await res.json()
  if (json.error) throw new Error(json.error.message)
  return json
}

// For breakdown queries that can return many rows (regions × days), fetch all pages
async function apiFetchAllPages(url) {
  const allData = []
  let next = url
  let pages = 0
  while (next && pages < 8) {          // cap at 8 pages to avoid runaway requests
    const json = await apiFetch(next)
    allData.push(...(json.data || []))
    next = json.paging?.next || null   // Meta returns a full next-page URL
    pages++
  }
  return allData
}

// Build the date portion of the query string.
// Always uses explicit since/until so today's data is included.
const PRESET_DAYS = { last_7d: 7, last_14d: 14, last_30d: 30, last_60d: 60, last_90d: 90 }

export function buildDateParam(datePreset, dateFrom, dateTo) {
  if (dateFrom && dateTo) {
    return `time_range=${encodeURIComponent(JSON.stringify({ since: dateFrom, until: dateTo }))}`
  }
  const days = PRESET_DAYS[datePreset] || 30
  const today = new Date()
  const since = new Date(today)
  since.setDate(today.getDate() - (days - 1))
  const fmt = d => d.toISOString().slice(0, 10)
  return `time_range=${encodeURIComponent(JSON.stringify({ since: fmt(since), until: fmt(today) }))}`
}

// Build the previous-period time_range param (equal-length window just before current)
export function buildPrevDateParam(datePreset, dateFrom, dateTo) {
  let days, untilDate
  if (datePreset === 'custom' && dateFrom && dateTo) {
    const from = new Date(dateFrom)
    const to = new Date(dateTo)
    days = Math.round((to - from) / (1000 * 60 * 60 * 24)) + 1
    untilDate = new Date(from)
    untilDate.setDate(untilDate.getDate() - 1)
  } else {
    const match = (datePreset || 'last_30d').match(/last_(\d+)d/)
    days = match ? parseInt(match[1]) : 30
    untilDate = new Date()
    untilDate.setDate(untilDate.getDate() - days - 1)
  }
  const sinceDate = new Date(untilDate)
  sinceDate.setDate(sinceDate.getDate() - days + 1)
  const fmt = d => d.toISOString().slice(0, 10)
  return `time_range=${encodeURIComponent(JSON.stringify({ since: fmt(sinceDate), until: fmt(untilDate) }))}`
}

// Build filtering param string from active filters
function buildFiltering(filters = {}) {
  const rules = []
  if (filters.campaignId) rules.push({ field: 'campaign.id', operator: 'IN', value: [filters.campaignId] })
  if (filters.adSetId) rules.push({ field: 'adset.id', operator: 'IN', value: [filters.adSetId] })
  if (filters.adId) rules.push({ field: 'ad.id', operator: 'IN', value: [filters.adId] })
  if (filters.campaignStatus) rules.push({ field: 'campaign.effective_status', operator: 'IN', value: [filters.campaignStatus] })
  if (filters.adSetStatus) rules.push({ field: 'adset.effective_status', operator: 'IN', value: [filters.adSetStatus] })
  if (filters.adStatus) rules.push({ field: 'ad.effective_status', operator: 'IN', value: [filters.adStatus] })
  if (!rules.length) return ''
  return `&filtering=${encodeURIComponent(JSON.stringify(rules))}`
}


// ─── Fetch campaigns with spend in the past 90 days (for naming audit) ───────
export async function fetchCampaignsForAudit(accountId) {
  const [insightsRes, campaignsRes] = await Promise.all([
    apiFetch(`${BASE}/${accountId}/insights?level=campaign&fields=campaign_id,spend&date_preset=last_90d&limit=500&access_token=${TOKEN}`),
    apiFetch(`${BASE}/${accountId}/campaigns?fields=id,name,status&limit=500&access_token=${TOKEN}`),
  ])
  const spentIds = new Set(
    (insightsRes.data || []).filter(d => parseFloat(d.spend) > 0).map(d => d.campaign_id)
  )
  return (campaignsRes.data || []).filter(c => spentIds.has(c.id))
}

// ─── Fetch all ads in a campaign (for naming audit) ──────────────────────────
export async function fetchAdsInCampaign(campaignId) {
  const res = await apiFetch(
    `${BASE}/${campaignId}/ads?fields=id,name,status&limit=500&access_token=${TOKEN}`
  )
  return res.data || []
}

// ─── Fetch all ads in an ad set (for naming audit) ───────────────────────────
export async function fetchAdsInAdSet(adSetId) {
  const res = await apiFetch(
    `${BASE}/${adSetId}/ads?fields=id,name,status&limit=500&access_token=${TOKEN}`
  )
  return res.data || []
}

// ─── Rename an ad via the API ─────────────────────────────────────────────────
export async function renameAd(adId, newName) {
  const res = await fetch(`${BASE}/${adId}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ name: newName, access_token: TOKEN }),
  })
  const json = await res.json()
  if (json.error) throw new Error(json.error.message)
  return json
}

// ─── Ad sets that had any spend in the last 90 days ─────────────────────────
export async function fetchAdSetsWithSpend(accountId) {
  const json = await apiFetch(
    `${BASE}/${accountId}/insights?level=adset&fields=adset_id,adset_name,spend&date_preset=last_90d&limit=500&access_token=${TOKEN}`
  )
  const withSpend = new Set(
    (json.data || []).filter(d => parseFloat(d.spend) > 0).map(d => d.adset_id)
  )
  // Also fetch full adset list to get names + campaign_id
  const setsRes = await apiFetch(
    `${BASE}/${accountId}/adsets?fields=id,name,campaign_id&limit=500&access_token=${TOKEN}`
  )
  return (setsRes.data || []).filter(a => withSpend.has(a.id))
}

// ─── Fetch lists (for filter dropdowns) ────────────────────────────────────
export async function fetchFilterOptions(accountId) {
  const [campaignsRes, adSetsRes, adsRes] = await Promise.all([
    apiFetch(`${BASE}/${accountId}/campaigns?fields=id,name,status&limit=100&access_token=${TOKEN}`),
    apiFetch(`${BASE}/${accountId}/adsets?fields=id,name,status,campaign_id&limit=200&access_token=${TOKEN}`),
    apiFetch(`${BASE}/${accountId}/ads?fields=id,name,status,adset_id&limit=200&access_token=${TOKEN}`),
  ])
  return {
    campaigns: campaignsRes.data,
    adSets: adSetsRes.data,
    ads: adsRes.data,
  }
}

// ─── Daily rich insights (all metrics for combo charts) ─────────────────────
export async function fetchDailyRichInsights(accountId, dateParam = 'date_preset=last_30d', filters = {}, granularity = '1') {
  const fields = 'spend,impressions,clicks,reach,frequency,cpm,cpc,ctr,actions'
  const json = await apiFetch(
    `${BASE}/${accountId}/insights?fields=${fields}&${dateParam}&time_increment=${granularity}&limit=90${buildFiltering(filters)}&access_token=${TOKEN}`
  )
  return json.data.map(d => {
    const leads = getAction(d.actions, 'lead')
    const linkClicks = getAction(d.actions, 'link_click')
    const spend = parseFloat(d.spend)
    return {
      date: d.date_start.slice(5),
      spend,
      impressions: parseInt(d.impressions),
      clicks: parseInt(d.clicks),
      reach: parseInt(d.reach),
      frequency: parseFloat(d.frequency),
      cpm: parseFloat(d.cpm),
      ctr: parseFloat(d.ctr),
      leads,
      linkClicks,
      cpl: leads > 0 ? parseFloat((spend / leads).toFixed(2)) : 0,
      cvr: linkClicks > 0 ? parseFloat((leads / linkClicks * 100).toFixed(2)) : 0,
    }
  })
}

// ─── Geo breakdown ────────────────────────────────────────────────────────────
export async function fetchGeoBreakdown(accountId, dateParam = 'date_preset=last_30d', filters = {}) {
  const ti = timeIncrement(dateParam)
  const data = await apiFetchAllPages(
    `${BASE}/${accountId}/insights?fields=spend,impressions,clicks,actions&breakdowns=region&${dateParam}&time_increment=${ti}&limit=500${buildFiltering(filters)}&access_token=${TOKEN}`
  )
  return pivotBreakdown(data, 'region', 15)
}

// ─── Placement breakdown ──────────────────────────────────────────────────────
export async function fetchPlacementBreakdown(accountId, dateParam = 'date_preset=last_30d', filters = {}) {
  const ti = timeIncrement(dateParam)
  const data = await apiFetchAllPages(
    `${BASE}/${accountId}/insights?fields=spend,impressions,clicks,actions&breakdowns=publisher_platform,platform_position&${dateParam}&time_increment=${ti}&limit=500${buildFiltering(filters)}&access_token=${TOKEN}`
  )
  const raw = data.map(d => ({
    ...d,
    placement: `${d.publisher_platform}/${d.platform_position}`,
  }))
  return pivotBreakdown(raw, 'placement', 8)
}

// ─── Ad Set breakdown (for KPIs drilldown) ────────────────────────────────────
export async function fetchAdSetBreakdown(accountId, dateParam = 'date_preset=last_30d', filters = {}) {
  const ti = timeIncrement(dateParam)
  const data = await apiFetchAllPages(
    `${BASE}/${accountId}/insights?level=adset&fields=adset_name,spend,impressions,clicks,actions&${dateParam}&time_increment=${ti}&limit=500${buildFiltering(filters)}&access_token=${TOKEN}`
  )
  return pivotBreakdown(data, 'adset_name', 8)
}

// ─── Ad (creative) breakdown ──────────────────────────────────────────────────
export async function fetchAdBreakdown(accountId, dateParam = 'date_preset=last_30d', filters = {}) {
  const ti = timeIncrement(dateParam)
  const data = await apiFetchAllPages(
    `${BASE}/${accountId}/insights?level=ad&fields=ad_name,spend,impressions,clicks,actions&${dateParam}&time_increment=${ti}&limit=500${buildFiltering(filters)}&access_token=${TOKEN}`
  )
  return pivotBreakdown(data, 'ad_name', 100)
}

// ─── Age breakdown ────────────────────────────────────────────────────────────
export async function fetchAgeBreakdown(accountId, dateParam = 'date_preset=last_30d', filters = {}) {
  const ti = timeIncrement(dateParam)
  const data = await apiFetchAllPages(
    `${BASE}/${accountId}/insights?fields=spend,impressions,clicks,actions&breakdowns=age&${dateParam}&time_increment=${ti}&limit=500${buildFiltering(filters)}&access_token=${TOKEN}`
  )
  return pivotBreakdown(data, 'age', 8)
}

// ─── Gender breakdown ──────────────────────────────────────────────────────────
export async function fetchGenderBreakdown(accountId, dateParam = 'date_preset=last_30d', filters = {}) {
  const ti = timeIncrement(dateParam)
  const data = await apiFetchAllPages(
    `${BASE}/${accountId}/insights?fields=spend,impressions,clicks,actions&breakdowns=gender&${dateParam}&time_increment=${ti}&limit=500${buildFiltering(filters)}&access_token=${TOKEN}`
  )
  return pivotBreakdown(data, 'gender', 4)
}

// ─── Device platform breakdown ─────────────────────────────────────────────────
export async function fetchDeviceBreakdown(accountId, dateParam = 'date_preset=last_30d', filters = {}) {
  const json = await apiFetch(
    `${BASE}/${accountId}/insights?fields=spend,impressions,clicks&breakdowns=device_platform&${dateParam}&time_increment=1&limit=2000${buildFiltering(filters)}&access_token=${TOKEN}`
  )
  return pivotBreakdown(json.data, 'device_platform', 6)
}

// ─── Pivot helper — normalizes to 100% for each of: impressions, spend, clicks
function pivotBreakdown(rawData, segmentKey, topN) {
  // Rank segments by total impressions to find top N
  const imprTotals = {}
  rawData.forEach(d => {
    const seg = d[segmentKey] || 'Unknown'
    imprTotals[seg] = (imprTotals[seg] || 0) + parseFloat(d.impressions || 0)
  })
  const sorted = Object.entries(imprTotals).sort((a, b) => b[1] - a[1])
  const topSegments = sorted.slice(0, topN).map(([k]) => k)
  const grandTotal = sorted.reduce((s, [, v]) => s + v, 0)
  const otherSegments = sorted.slice(topN).map(([k, v]) => ({
    name: k,
    pct: grandTotal > 0 ? Math.round(v / grandTotal * 100 * 10) / 10 : 0,
  }))

  // Pivot by date — accumulate raw values per metric
  const byDate = {}
  rawData.forEach(d => {
    const date = d.date_start.slice(5)
    const seg = topSegments.includes(d[segmentKey]) ? d[segmentKey] : 'Other'
    if (!byDate[date]) byDate[date] = { date }
    byDate[date][`_i_${seg}`]  = (byDate[date][`_i_${seg}`]  || 0) + parseFloat(d.impressions || 0)
    byDate[date][`_s_${seg}`]  = (byDate[date][`_s_${seg}`]  || 0) + parseFloat(d.spend || 0)
    byDate[date][`_c_${seg}`]  = (byDate[date][`_c_${seg}`]  || 0) + parseFloat(d.clicks || 0)
    byDate[date][`_l_${seg}`]  = (byDate[date][`_l_${seg}`]  || 0) + getAction(d.actions, 'lead')
    byDate[date][`_lc_${seg}`] = (byDate[date][`_lc_${seg}`] || 0) + getAction(d.actions, 'link_click')
  })

  const allSegments = [...topSegments, 'Other']
  const hasOther = Object.values(byDate).some(r => (r[`_i_Other`] || 0) > 0)
  const segments = hasOther ? allSegments : topSegments
  const rows = Object.values(byDate).sort((a, b) => a.date.localeCompare(b.date))

  // Normalize a raw prefix to 100% per row (for distribution metrics)
  function normalize(prefix) {
    return rows.map(row => {
      const result = { date: row.date }
      const total = segments.reduce((s, seg) => s + (row[`${prefix}${seg}`] || 0), 0)
      segments.forEach(seg => {
        result[seg] = total > 0 ? Math.round((row[`${prefix}${seg}`] || 0) / total * 100) : 0
      })
      return result
    })
  }

  // Compute absolute value per segment per row (for CTR, CPM, CPL, CVR)
  function computeAbsolute(fn) {
    return rows.map(row => {
      const result = { date: row.date }
      segments.forEach(seg => {
        const i  = row[`_i_${seg}`]  || 0
        const s  = row[`_s_${seg}`]  || 0
        const c  = row[`_c_${seg}`]  || 0
        const l  = row[`_l_${seg}`]  || 0
        const lc = row[`_lc_${seg}`] || 0
        result[seg] = fn(i, s, c, l, lc)
      })
      return result
    })
  }

  return {
    dataByMetric: {
      impressions: normalize('_i_'),
      spend:       normalize('_s_'),
      clicks:      normalize('_c_'),
      ctr: computeAbsolute((i, _s, c)         => i  > 0 ? parseFloat((c / i * 100).toFixed(2))    : null),
      cpm: computeAbsolute((i, s, _c)         => i  > 0 ? parseFloat((s / i * 1000).toFixed(2))   : null),
      cpl: computeAbsolute((_i, s, _c, l)    => l  > 0 ? parseFloat((s / l).toFixed(2))          : null),
      cvr: computeAbsolute((_i, _s, _c, l, lc) => lc > 0 ? parseFloat((l / lc * 100).toFixed(2)) : null),
    },
    segments,
    otherSegments,
  }
}

// ─── Daily breakdown per ad (for fatigue analysis) ────────────────────────────
export async function fetchAdsDaily(accountId, dateParam, filters = {}) {
  const json = await apiFetch(
    `${BASE}/${accountId}/insights?level=ad&time_increment=1&fields=ad_id,ad_name,spend,impressions,clicks,ctr,cpm,actions&${dateParam}&sort=spend_descending&limit=500${buildFiltering(filters)}&access_token=${TOKEN}`
  )
  const byAd = {}
  ;(json.data || []).forEach(d => {
    if (!byAd[d.ad_id]) byAd[d.ad_id] = { adId: d.ad_id, adName: d.ad_name, daily: [] }
    byAd[d.ad_id].daily.push({
      date:        d.date_start.slice(5),
      spend:       parseFloat(d.spend || 0),
      impressions: parseInt(d.impressions || 0),
      clicks:      parseInt(d.clicks || 0),
      ctr:         parseFloat(d.ctr || 0),
      cpm:         parseFloat(d.cpm || 0),
      leads:       getAction(d.actions, 'lead'),
    })
  })
  Object.values(byAd).forEach(ad => ad.daily.sort((a, b) => a.date.localeCompare(b.date)))
  return byAd
}

// ─── Placement breakdown per ad (to flag Audience Network spend) ──────────────
export async function fetchAdsPlacements(accountId, dateParam, filters = {}) {
  const json = await apiFetch(
    `${BASE}/${accountId}/insights?level=ad&breakdowns=publisher_platform&fields=ad_id,spend,impressions&${dateParam}&limit=500${buildFiltering(filters)}&access_token=${TOKEN}`
  )
  const byAd = {}
  ;(json.data || []).forEach(d => {
    if (!byAd[d.ad_id]) byAd[d.ad_id] = {}
    const p = d.publisher_platform || 'unknown'
    byAd[d.ad_id][p] = (byAd[d.ad_id][p] || 0) + parseFloat(d.spend || 0)
  })
  return byAd
}

// ─── Previous period summary (for stat card comparisons) ─────────────────────
export async function fetchPreviousPeriodInsights(accountId, datePreset, dateFrom, dateTo, filters = {}) {
  const prevParam = buildPrevDateParam(datePreset, dateFrom, dateTo)
  const fields = 'spend,impressions,clicks,reach,cpm,cpc,ctr,actions'
  const json = await apiFetch(
    `${BASE}/${accountId}/insights?fields=${fields}&${prevParam}${buildFiltering(filters)}&access_token=${TOKEN}`
  )
  if (!json.data || !json.data[0]) return null
  const d = json.data[0]
  return {
    spend: parseFloat(d.spend),
    impressions: parseInt(d.impressions),
    clicks: parseInt(d.clicks),
    cpm: parseFloat(d.cpm),
    ctr: parseFloat(d.ctr),
    leads: getAction(d.actions, 'lead'),
  }
}

// ─── Summary stats (for stat cards) ──────────────────────────────────────────
export async function fetchAccountInsights(accountId, dateParam = 'date_preset=last_30d', filters = {}) {
  const fields = 'spend,impressions,clicks,reach,cpm,cpc,ctr,actions'
  const json = await apiFetch(
    `${BASE}/${accountId}/insights?fields=${fields}&${dateParam}${buildFiltering(filters)}&access_token=${TOKEN}`
  )
  const d = json.data[0]
  return {
    spend: parseFloat(d.spend),
    impressions: parseInt(d.impressions),
    clicks: parseInt(d.clicks),
    reach: parseInt(d.reach),
    cpm: parseFloat(d.cpm),
    cpc: parseFloat(d.cpc),
    ctr: parseFloat(d.ctr),
    purchases: getAction(d.actions, 'purchase'),
    leads: getAction(d.actions, 'lead'),
    dateStart: d.date_start,
    dateStop: d.date_stop,
  }
}

// ─── Per-ad performance with thumbnails ───────────────────────────────────────
export async function fetchAdsPerformance(accountId, dateParam = 'date_preset=last_30d', filters = {}) {
  const [insightsRes, adsRes] = await Promise.all([
    apiFetch(
      `${BASE}/${accountId}/insights?level=ad&fields=ad_id,ad_name,spend,impressions,clicks,ctr,cpc,actions&${dateParam}&sort=spend_descending&limit=25${buildFiltering(filters)}&access_token=${TOKEN}`
    ),
    apiFetch(
      `${BASE}/${accountId}/ads?fields=id,name,creative{image_url,image_hash,thumbnail_url,link_url,object_story_spec{link_data{picture,image_hash,link},video_data{image_url,video_id,call_to_action{value{link}}}}}&limit=50&access_token=${TOKEN}`
    ),
  ])

  // Collect unique image hashes — used to fetch full-resolution originals
  const hashToAdId = {}
  ;(adsRes.data || []).forEach(ad => {
    const c = ad.creative
    const hash = c?.image_hash || c?.object_story_spec?.link_data?.image_hash
    if (hash) hashToAdId[hash] = ad.id
  })

  // Batch-fetch full-size image URLs from the Ad Images API
  const highResMap = {} // adId -> full-res URL
  const hashes = Object.keys(hashToAdId)
  if (hashes.length > 0) {
    const q = hashes.map(h => `hashes[]=${encodeURIComponent(h)}`).join('&')
    const imgJson = await apiFetch(
      `${BASE}/${accountId}/adimages?${q}&fields=hash,url&access_token=${TOKEN}`
    ).catch(() => ({ data: [] }))
    ;(imgJson.data || []).forEach(img => {
      const adId = hashToAdId[img.hash]
      if (adId && img.url) highResMap[adId] = img.url
    })
  }

  // Build image + video + url lookup maps
  const thumbMap = {}
  const videoMap = {}
  const urlMap   = {}
  ;(adsRes.data || []).forEach(ad => {
    const c = ad.creative
    const img = highResMap[ad.id]
      || c?.image_url
      || c?.object_story_spec?.link_data?.picture
      || c?.object_story_spec?.video_data?.image_url
      || c?.thumbnail_url
      || null
    if (img) thumbMap[ad.id] = img
    const vid = c?.object_story_spec?.video_data?.video_id || null
    if (vid) videoMap[ad.id] = vid
    const url = c?.link_url
      || c?.object_story_spec?.link_data?.link
      || c?.object_story_spec?.video_data?.call_to_action?.value?.link
      || null
    if (url) urlMap[ad.id] = url
  })

  const topSpend = insightsRes.data.length > 0 ? parseFloat(insightsRes.data[0].spend) : 1

  return insightsRes.data.slice(0, 15).map(d => {
    const leads = getAction(d.actions, 'lead')
    const spend = parseFloat(d.spend)
    return {
      id: d.ad_id,
      name: d.ad_name,
      thumbnail: thumbMap[d.ad_id] || null,
      videoId: videoMap[d.ad_id] || null,
      url: urlMap[d.ad_id] || null,
      spend,
      impressions: parseInt(d.impressions),
      clicks: parseInt(d.clicks),
      ctr: parseFloat(d.ctr),
      cpc: parseFloat(d.cpc),
      leads,
      cpl: leads > 0 ? parseFloat((spend / leads).toFixed(2)) : 0,
      spendPct: Math.round(spend / topSpend * 100),
    }
  })
}

// ─── Campaigns ────────────────────────────────────────────────────────────────
export async function fetchCampaigns(accountId, dateParam = 'date_preset=last_30d') {
  const fields = 'name,status,insights{spend,impressions,clicks,ctr,cpc,actions}'
  const json = await apiFetch(
    `${BASE}/${accountId}/campaigns?fields=${fields}&${dateParam}&limit=10&access_token=${TOKEN}`
  )
  return json.data
    .filter(c => c.insights)
    .map(c => {
      const ins = c.insights.data[0]
      return {
        name: c.name,
        status: c.status,
        spend: parseFloat(ins.spend),
        impressions: parseInt(ins.impressions),
        clicks: parseInt(ins.clicks),
        ctr: parseFloat(ins.ctr),
        cpc: parseFloat(ins.cpc),
        purchases: getAction(ins.actions, 'purchase'),
        leads: getAction(ins.actions, 'lead'),
      }
    })
    .sort((a, b) => b.spend - a.spend)
}

// ─── Fetch direct video MP4 source URL ────────────────────────────────────────
export async function fetchVideoSource(videoId) {
  const json = await apiFetch(`${BASE}/${videoId}?fields=source&access_token=${TOKEN}`)
  return json.source || null
}
