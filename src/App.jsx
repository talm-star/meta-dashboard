import { useState, useEffect, useCallback, useRef } from 'react'
import LoginScreen from './components/LoginScreen'
import FilterBar from './components/FilterBar'
import ComboChart from './components/ComboChart'
import BreakdownChart from './components/BreakdownChart'
import CampaignsTable from './components/CampaignsTable'
import AdsGrid from './components/AdsGrid'
import CreativeTypeBreakdown from './components/CreativeTypeBreakdown'
import UrlBreakdown from './components/UrlBreakdown'
import ChatPanel from './components/ChatPanel'
import AdNamingAudit from './components/AdNamingAudit'
import { testSalesforceConnection } from './services/salesforceApi'
import CreativeInsights from './components/CreativeInsights'
import { testTableauConnection } from './services/tableauApi'
import {
  fetchAccountInsights,
  fetchDailyRichInsights,
  fetchGeoBreakdown,
  fetchPlacementBreakdown,
  fetchAdSetBreakdown,
  fetchAdBreakdown,
  fetchAgeBreakdown,
  fetchGenderBreakdown,
  fetchCampaigns,
  fetchAdsPerformance,
  fetchPreviousPeriodInsights,
  fetchFilterOptions,
  buildDateParam,
  ACCOUNTS,
} from './services/metaApi'
import './App.css'

const fmt = {
  dollar: v => `$${v >= 1000 ? (v / 1000).toFixed(1) + 'k' : v.toFixed(0)}`,
  number: v => v >= 1000 ? `${(v / 1000).toFixed(0)}k` : String(v),
  percent: v => `${v.toFixed(1)}%`,
  cpl: v => `$${v.toFixed(0)}`,
  cpm: v => `$${v.toFixed(1)}`,
}

export default function App() {
  const [authed, setAuthed] = useState(() => sessionStorage.getItem('dashboard_auth') === '1')

  if (!authed) return <LoginScreen onLogin={() => setAuthed(true)} />

  const loadIdRef = useRef(0)
  const [filters, setFilters] = useState({
    account: 'family', datePreset: 'last_30d',
    dateFrom: '', dateTo: '',
    campaignId: '', adSetId: '', adId: '',
    campaignStatus: '', adSetStatus: '', adStatus: '',
    platform: '', device: '', daysOfWeek: [],
  })
  const [mainTab, setMainTab] = useState('analytics')
  const [filterOptions, setFilterOptions] = useState({ campaigns: [], adSets: [], ads: [] })
  const [summary, setSummary] = useState(null)
  const [daily, setDaily] = useState([])
  const emptyBreakdown = { dataByMetric: { impressions: [], spend: [], clicks: [], ctr: [], cpm: [], cpl: [], cvr: [] }, segments: [], otherSegments: [] }
  const [geo, setGeo] = useState(emptyBreakdown)
  const [placement, setPlacement] = useState(emptyBreakdown)
  const [creative, setCreative] = useState(emptyBreakdown)
  const [adSet, setAdSet] = useState(emptyBreakdown)
  const [age, setAge] = useState(emptyBreakdown)
  const [gender, setGender] = useState(emptyBreakdown)
  const [adFilter, setAdFilter] = useState({ type: '', theme: '', hook: '', cta: '', creativeType: '', character: '', visual: '', tone: '' })
  const [adNameSearch, setAdNameSearch] = useState('')
  const [creativeCampaignId, setCreativeCampaignId] = useState('')
  const [creativeAdSetId, setCreativeAdSetId] = useState('')
  const [filteredCreative, setFilteredCreative] = useState(null)
  const [creativeLoading, setCreativeLoading] = useState(false)
  const [campaigns, setCampaigns] = useState([])
  const [adsPerformance, setAdsPerformance] = useState([])
  const [prevSummary, setPrevSummary] = useState(null)
  const [granularity, setGranularity] = useState('1')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  const [sfStatus, setSfStatus] = useState(null)
  const [sfMessage, setSfMessage] = useState('')
  const [tbStatus, setTbStatus] = useState(null)
  const [tbMessage, setTbMessage] = useState('')

  // Reload filter options (campaigns/adsets/ads) when account changes
  useEffect(() => {
    const accountId = ACCOUNTS[filters.account].id
    fetchFilterOptions(accountId).then(setFilterOptions).catch(() => {})
  }, [filters.account])

  // Re-fetch ad breakdown filtered by selected ad set (for fatigue analysis)
  useEffect(() => {
    if (!creativeAdSetId) { setFilteredCreative(null); return }
    const accountId = ACCOUNTS[filters.account].id
    const dateParam = buildDateParam(filters.datePreset, filters.dateFrom, filters.dateTo)
    setCreativeLoading(true)
    fetchAdBreakdown(accountId, dateParam, { adSetId: creativeAdSetId })
      .then(data => { setFilteredCreative(data); setCreativeLoading(false) })
      .catch(() => { setFilteredCreative(null); setCreativeLoading(false) })
  }, [creativeAdSetId, filters.account, filters.datePreset, filters.dateFrom, filters.dateTo])

  const loadData = useCallback(async () => {
    // Don't fetch until both custom dates are filled
    if (filters.datePreset === 'custom' && (!filters.dateFrom || !filters.dateTo)) {
      setLoading(false)
      return
    }
    // Stamp this request — any older in-flight request will be discarded when it resolves
    const thisId = ++loadIdRef.current
    setLoading(true)
    setError(null)
    const accountId = ACCOUNTS[filters.account].id
    const dateParam = buildDateParam(filters.datePreset, filters.dateFrom, filters.dateTo)
    const apiFilters = {
      campaignId: filters.campaignId,
      adSetId: filters.adSetId,
      adId: filters.adId,
      campaignStatus: filters.campaignStatus,
      adSetStatus: filters.adSetStatus,
      adStatus: filters.adStatus,
    }
    try {
      // ── Stage 1: fast data — renders the dashboard immediately ──────────────
      const [sum, prev, d, camp, adsp] = await Promise.all([
        fetchAccountInsights(accountId, dateParam, apiFilters),
        fetchPreviousPeriodInsights(accountId, filters.datePreset, filters.dateFrom, filters.dateTo, apiFilters).catch(() => null),
        fetchDailyRichInsights(accountId, dateParam, apiFilters, granularity),
        fetchCampaigns(accountId, dateParam).catch(() => []),
        fetchAdsPerformance(accountId, dateParam, apiFilters).catch(() => []),
      ])
      if (thisId !== loadIdRef.current) return
      setSummary(sum)
      setPrevSummary(prev)
      setDaily(d)
      setCampaigns(camp)
      setAdsPerformance(adsp)
      setLoading(false)   // show the page now

      // ── Stage 2: heavy breakdowns — load in background ───────────────────────
      const [g, p, cr, adSetData, ageData, genderData] = await Promise.all([
        fetchGeoBreakdown(accountId, dateParam, apiFilters).catch(() => emptyBreakdown),
        fetchPlacementBreakdown(accountId, dateParam, apiFilters).catch(() => emptyBreakdown),
        fetchAdBreakdown(accountId, dateParam, apiFilters).catch(() => emptyBreakdown),
        fetchAdSetBreakdown(accountId, dateParam, apiFilters).catch(() => emptyBreakdown),
        fetchAgeBreakdown(accountId, dateParam, apiFilters).catch(() => emptyBreakdown),
        fetchGenderBreakdown(accountId, dateParam, apiFilters).catch(() => emptyBreakdown),
      ])
      if (thisId !== loadIdRef.current) return
      setGeo(g)
      setPlacement(p)
      setCreative(cr)
      setAdSet(adSetData)
      setAge(ageData)
      setGender(genderData)
    } catch (err) {
      if (thisId !== loadIdRef.current) return
      setError(err.message)
      setLoading(false)
    }
  }, [filters, granularity])

  useEffect(() => { loadData() }, [loadData])

  const acct = ACCOUNTS[filters.account]

  // Ad naming convention filter — 8-part pipe-separated names
  const parseAdName = n => n.split('|').map(p => p.trim().toLowerCase())
  const uniq = arr => [...new Set(arr.filter(Boolean))]
  const adOpts = {
    type:         uniq(adsPerformance.map(a => parseAdName(a.name)[0])),
    theme:        uniq(adsPerformance.map(a => parseAdName(a.name)[1])),
    hook:         uniq(adsPerformance.map(a => parseAdName(a.name)[2])),
    cta:          uniq(adsPerformance.map(a => parseAdName(a.name)[3])),
    creativeType: uniq(adsPerformance.map(a => parseAdName(a.name)[4])),
    character:    uniq(adsPerformance.map(a => parseAdName(a.name)[5])),
    visual:       uniq(adsPerformance.map(a => parseAdName(a.name)[6])),
    tone:         uniq(adsPerformance.map(a => parseAdName(a.name)[7])),
  }
  const filteredAds = adsPerformance.filter(a => {
    const p = parseAdName(a.name)
    if (adFilter.type         && p[0] !== adFilter.type)         return false
    if (adFilter.theme        && p[1] !== adFilter.theme)        return false
    if (adFilter.hook         && p[2] !== adFilter.hook)         return false
    if (adFilter.cta          && p[3] !== adFilter.cta)          return false
    if (adFilter.creativeType && p[4] !== adFilter.creativeType) return false
    if (adFilter.character    && p[5] !== adFilter.character)    return false
    if (adFilter.visual       && p[6] !== adFilter.visual)       return false
    if (adFilter.tone         && p[7] !== adFilter.tone)         return false
    if (adNameSearch && !a.name.toLowerCase().includes(adNameSearch.toLowerCase())) return false
    return true
  })
  const hasAdFilter = Object.values(adFilter).some(Boolean) || adNameSearch !== ''
  const clearAdFilter = () => { setAdFilter({ type: '', theme: '', hook: '', cta: '', creativeType: '', character: '', visual: '', tone: '' }); setAdNameSearch('') }

  // Creative type breakdown (video / image / gif) from naming convention [4]
  const creativeTypeData = (() => {
    const groups = {}
    adsPerformance.forEach(a => {
      const ct = parseAdName(a.name)[0] || 'unknown'
      if (!groups[ct]) groups[ct] = { spend: 0, impressions: 0, clicks: 0, purchases: 0, leads: 0, count: 0 }
      groups[ct].spend       += parseFloat(a.spend)       || 0
      groups[ct].impressions += parseInt(a.impressions)   || 0
      groups[ct].clicks      += parseInt(a.clicks)        || 0
      groups[ct].purchases   += parseInt(a.purchases)     || 0
      groups[ct].leads       += parseInt(a.leads)         || 0
      groups[ct].count       += 1
    })
    return Object.entries(groups)
      .filter(([, v]) => v.spend > 0)
      .sort((a, b) => b[1].spend - a[1].spend)
      .map(([name, v]) => ({
        name: name.charAt(0).toUpperCase() + name.slice(1),
        spend:       parseFloat(v.spend.toFixed(2)),
        impressions: v.impressions,
        clicks:      v.clicks,
        ctr:         v.impressions > 0 ? parseFloat((v.clicks / v.impressions * 100).toFixed(2)) : 0,
        cpm:         v.impressions > 0 ? parseFloat((v.spend / v.impressions * 1000).toFixed(2)) : 0,
        cpc:         v.clicks > 0      ? parseFloat((v.spend / v.clicks).toFixed(2)) : 0,
        purchases:   v.purchases,
        leads:       v.leads,
        count:       v.count,
      }))
  })()

  // Landing page URL breakdown
  const urlBreakdownData = (() => {
    const groups = {}
    adsPerformance.forEach(a => {
      const key = a.url || '(no url)'
      if (!groups[key]) groups[key] = { spend: 0, impressions: 0, clicks: 0, purchases: 0, leads: 0, count: 0 }
      groups[key].spend       += parseFloat(a.spend)     || 0
      groups[key].impressions += parseInt(a.impressions) || 0
      groups[key].clicks      += parseInt(a.clicks)      || 0
      groups[key].purchases   += parseInt(a.purchases)   || 0
      groups[key].leads       += parseInt(a.leads)       || 0
      groups[key].count       += 1
    })
    return Object.entries(groups)
      .filter(([, v]) => v.clicks > 0)
      .sort((a, b) => b[1].clicks - a[1].clicks)
      .map(([url, v]) => ({
        url,
        spend:       parseFloat(v.spend.toFixed(2)),
        impressions: v.impressions,
        clicks:      v.clicks,
        ctr:         v.impressions > 0 ? parseFloat((v.clicks / v.impressions * 100).toFixed(2)) : 0,
        cpc:         v.clicks > 0      ? parseFloat((v.spend / v.clicks).toFixed(2)) : 0,
        purchases:   v.purchases,
        leads:       v.leads,
        count:       v.count,
      }))
  })()

  // Period-over-period comparison badge
  const StatChange = ({ curr, prev, lowerIsBetter = false }) => {
    if (!prev || prev === 0 || !curr) return null
    const pct = (curr - prev) / Math.abs(prev) * 100
    const isUp = pct > 0
    const isGood = lowerIsBetter ? !isUp : isUp
    return (
      <p className={`stat-change ${isGood ? 'stat-change-good' : 'stat-change-bad'}`}>
        {isUp ? '↑' : '↓'} {Math.abs(pct).toFixed(1)}% vs prev period
      </p>
    )
  }

  if (error) return (
    <div className="error-screen">
      <h2>⚠️ Could not load data</h2>
      <p>{error}</p>
      <p className="error-hint">Your token may have expired. Generate a new one at developers.facebook.com/tools/explorer and update the .env file.</p>
    </div>
  )

  return (
    <div className="dashboard">
      {/* Sidebar */}
      <aside className="sidebar">
        <div className="sidebar-logo">
          <div className="logo-icon">M</div>
          <span>Meta Dashboard</span>
        </div>
        <nav className="sidebar-nav">
          <a href="#overview" className="nav-item active">Overview</a>
          <a href="#performance" className="nav-item">Performance</a>
          <a href="#breakdown" className="nav-item">Breakdowns</a>
          <a href="#campaigns" className="nav-item">Campaigns</a>
          <a href="#ads" className="nav-item">Ads</a>

        </nav>
        <div className="sidebar-footer">
          <div className="api-status">
            <span className={`status-dot ${loading ? 'loading' : 'live'}`} />
            {loading ? 'Loading…' : 'Live Data'}
          </div>
          {summary && (
            <p className="sidebar-note">{summary.dateStart} → {summary.dateStop}</p>
          )}
        </div>
      </aside>

      {/* Main */}
      <main className="main">

        {/* Account Tabs */}
        <div className="account-tabs">
          {Object.entries(ACCOUNTS).map(([key, acctOption]) => (
            <button
              key={key}
              className={`account-tab ${mainTab === 'analytics' && filters.account === key ? 'active' : ''}`}
              style={mainTab === 'analytics' && filters.account === key ? { borderBottomColor: acctOption.color, color: acctOption.color } : {}}
              onClick={() => { setMainTab('analytics'); setFilters(f => ({ ...f, account: key })) }}
            >
              <span className="tab-dot" style={{ background: acctOption.color }} />
              {acctOption.name}
            </button>
          ))}
          <button
            className={`account-tab ${mainTab === 'naming-audit' ? 'active' : ''}`}
            style={mainTab === 'naming-audit' ? { borderBottomColor: '#7B1FA2', color: '#7B1FA2' } : {}}
            onClick={() => setMainTab('naming-audit')}
          >
            <span className="tab-dot" style={{ background: '#7B1FA2' }} />
            Naming Audit
          </button>
          <button
            className={`account-tab ${mainTab === 'creative-insights' ? 'active' : ''}`}
            style={mainTab === 'creative-insights' ? { borderBottomColor: '#7B1FA2', color: '#7B1FA2' } : {}}
            onClick={() => setMainTab('creative-insights')}
          >
            <span className="tab-dot" style={{ background: '#7B1FA2' }} />
            Creative Insights
          </button>
          <div className="tab-live-badge">
            <span className={`status-dot ${loading ? 'loading' : 'live'}`} />
            {loading ? 'Loading…' : 'Live'}
          </div>
        </div>

        {mainTab === 'analytics' && <>

        {/* Filter bar — only show options that have spend in the current period */}
        {(() => {
          const activeAdSetNames = new Set(adSet.segments)
          const activeAdNames = new Set(creative.segments)
          const activeAdSets = (filterOptions.adSets || []).filter(a => activeAdSetNames.has(a.name))
          const activeAdSetIds = new Set(activeAdSets.map(a => a.campaign_id))
          const activeCampaigns = (filterOptions.campaigns || []).filter(c => activeAdSetIds.has(c.id))
          const activeAds = (filterOptions.ads || []).filter(a => activeAdNames.has(a.name))
          return (
            <FilterBar
              filters={filters}
              onChange={setFilters}
              campaigns={activeCampaigns.length ? activeCampaigns : filterOptions.campaigns}
              adSets={activeAdSets.length ? activeAdSets : filterOptions.adSets}
              ads={activeAds.length ? activeAds : filterOptions.ads}
              adNameSearch={adNameSearch}
              onAdNameSearch={setAdNameSearch}
            />
          )
        })()}

        {/* Header */}
        <header className="page-header" id="overview">
          <div>
            <h1>{acct.name}</h1>
            <p className="header-sub">Paid Ads Performance · {
              filters.datePreset === 'custom' && filters.dateFrom && filters.dateTo
                ? `${filters.dateFrom} → ${filters.dateTo}`
                : filters.datePreset.replace('last_', 'Last ').replace('d', ' days')
            }</p>
          </div>
          <div className="header-badge live-badge">● Live</div>
        </header>

        {/* Summary stat cards */}
        {loading ? (
          <div className="loading-cards">
            {[1,2,3,4,5,6].map(i => <div key={i} className="stat-card skeleton" />)}
          </div>
        ) : summary && (() => {
          const currCpl = summary.leads > 0 ? summary.spend / summary.leads : 0
          const prevCpl = prevSummary?.leads > 0 ? prevSummary.spend / prevSummary.leads : 0
          return (
            <div className="stats-grid-6">
              <div className="stat-card">
                <p className="stat-title">Spend</p>
                <p className="stat-value">${summary.spend.toLocaleString()}</p>
                <StatChange curr={summary.spend} prev={prevSummary?.spend} lowerIsBetter />
              </div>
              <div className="stat-card">
                <p className="stat-title">Leads</p>
                <p className="stat-value">{summary.leads.toLocaleString()}</p>
                <StatChange curr={summary.leads} prev={prevSummary?.leads} />
              </div>
              <div className="stat-card">
                <p className="stat-title">CPL</p>
                <p className="stat-value">${currCpl > 0 ? currCpl.toFixed(2) : '—'}</p>
                <StatChange curr={currCpl} prev={prevCpl} lowerIsBetter />
              </div>
              <div className="stat-card">
                <p className="stat-title">Impressions</p>
                <p className="stat-value">{(summary.impressions / 1000000).toFixed(1)}M</p>
                <StatChange curr={summary.impressions} prev={prevSummary?.impressions} />
              </div>
              <div className="stat-card">
                <p className="stat-title">CPM</p>
                <p className="stat-value">${summary.cpm.toFixed(2)}</p>
                <StatChange curr={summary.cpm} prev={prevSummary?.cpm} lowerIsBetter />
              </div>
              <div className="stat-card">
                <p className="stat-title">CTR</p>
                <p className="stat-value">{summary.ctr.toFixed(2)}%</p>
                <StatChange curr={summary.ctr} prev={prevSummary?.ctr} />
              </div>
            </div>
          )
        })()}

        {/* 6 Combo charts */}
        <div className="section-title section-title-flex" id="performance">
          <span>Performance Over Time</span>
          <div className="granularity-toggle">
            {[['1','Day'],['7','Week'],['monthly','Month']].map(([val, label]) => (
              <button
                key={val}
                className={`gran-btn ${granularity === val ? 'active' : ''}`}
                onClick={() => setGranularity(val)}
              >{label}</button>
            ))}
          </div>
        </div>
        {loading ? (
          <div className="loading-charts">
            {[1,2,3,4,5,6].map(i => <div key={i} className="chart-card skeleton-chart" />)}
          </div>
        ) : (
          <div className="charts-grid-2">
            <ComboChart
              title="Spend + CPL"
              data={daily} granularity={granularity}
              barKey="spend" barLabel="Amount Spend" barColor="#E07B39" barFormat={fmt.dollar}
              lineKey="cpl" lineLabel="CPL" lineFormat={fmt.cpl}
            />
            <ComboChart
              title="Leads + CPL"
              data={daily} granularity={granularity}
              barKey="leads" barLabel="Website Leads" barColor="#388E3C" barFormat={fmt.number}
              lineKey="cpl" lineLabel="CPL" lineFormat={fmt.cpl}
            />
            <ComboChart
              title="Impressions + CPM"
              data={daily} granularity={granularity}
              barKey="impressions" barLabel="Impressions" barColor="#1A237E" barFormat={fmt.number}
              lineKey="cpm" lineLabel="CPM" lineFormat={fmt.cpm}
            />
            <ComboChart
              title="Reach + Frequency"
              data={daily} granularity={granularity}
              barKey="reach" barLabel="Reach" barColor="#F9A825" barFormat={fmt.number}
              lineKey="frequency" lineLabel="Frequency" lineFormat={v => v.toFixed(2)}
            />
            <ComboChart
              title="Leads + CVR (Click-to-Lead)"
              data={daily} granularity={granularity}
              barKey="leads" barLabel="Website Leads" barColor="#5C6BC0" barFormat={fmt.number}
              lineKey="cvr" lineLabel="CVR" lineFormat={fmt.percent}
            />
            <ComboChart
              title="Link Clicks + CTR"
              data={daily} granularity={granularity}
              barKey="linkClicks" barLabel="Link Clicks" barColor="#A1887F" barFormat={fmt.number}
              lineKey="ctr" lineLabel="CTR" lineFormat={fmt.percent}
            />
          </div>
        )}

        {/* Breakdown stacked charts */}
        <div className="section-title" id="breakdown">Breakdowns</div>
        {loading ? (
          <div className="charts-grid-1">
            {[1,2,3,4,5,6].map(i => <div key={i} className="chart-card skeleton-chart-wide" />)}
          </div>
        ) : (
          <div className="charts-grid-1">
            <BreakdownChart title="By Geography (State)" dataByMetric={geo.dataByMetric} segments={geo.segments} otherSegments={geo.otherSegments} />
            <BreakdownChart title="By Placement" dataByMetric={placement.dataByMetric} segments={placement.segments} otherSegments={placement.otherSegments} />
            <BreakdownChart title="By Creative / Ad" dataByMetric={creative.dataByMetric} segments={creative.segments} otherSegments={creative.otherSegments} />
            <BreakdownChart title="By Age Group" dataByMetric={age.dataByMetric} segments={age.segments} otherSegments={age.otherSegments} />
            <BreakdownChart title="By Gender" dataByMetric={gender.dataByMetric} segments={gender.segments} otherSegments={gender.otherSegments} />
            <div className="drilldown-divider">
              <span>KPIs Breakdown</span>
            </div>
            <BreakdownChart title="KPIs by Ad Set" dataByMetric={adSet.dataByMetric} segments={adSet.segments} otherSegments={adSet.otherSegments} defaultMetric="ctr" />
            {/* Ad set filter for per-ad drilldown */}
            <div className="creative-adset-filter">
              <span className="creative-adset-label">Campaign</span>
              <select
                className={`ad-filter-select ${creativeCampaignId ? 'ad-filter-select-active' : ''}`}
                value={creativeCampaignId}
                onChange={e => { setCreativeCampaignId(e.target.value); setCreativeAdSetId('') }}
              >
                <option value="">All Campaigns</option>
                {(filterOptions.campaigns || [])
                  .filter(c => {
                    // only campaigns that have at least one ad set with spend in this period
                    return (filterOptions.adSets || []).some(a => a.campaign_id === c.id && adSet.segments.includes(a.name))
                  })
                  .map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
              <span className="creative-adset-label">Ad Set</span>
              <select
                className={`ad-filter-select ${creativeAdSetId ? 'ad-filter-select-active' : ''}`}
                value={creativeAdSetId}
                onChange={e => setCreativeAdSetId(e.target.value)}
              >
                <option value="">All Ad Sets</option>
                {(filterOptions.adSets || [])
                  .filter(a => (!creativeCampaignId || a.campaign_id === creativeCampaignId) && adSet.segments.includes(a.name))
                  .map(a => <option key={a.id} value={a.id}>{a.name}</option>)}
              </select>
              {creativeLoading && <span className="creative-adset-loading">Loading…</span>}
            </div>
            {(() => {
              const cr = filteredCreative || creative
              const thumbnailMap = Object.fromEntries(adsPerformance.map(a => [a.name, a.thumbnail]).filter(([, t]) => t))
              return (
                <BreakdownChart title="KPIs by Ad" dataByMetric={cr.dataByMetric} segments={cr.segments} otherSegments={cr.otherSegments} defaultMetric="ctr" thumbnails={thumbnailMap} />
              )
            })()}
          </div>
        )}

        {/* Campaigns */}
        <div className="section-title" id="campaigns">Campaigns</div>
        {!loading && (
          <CampaignsTable campaigns={campaigns} accountName={acct.name} color={acct.color} />
        )}

        {/* Creative Type Breakdown */}
        {creativeTypeData.length > 0 && (
          <CreativeTypeBreakdown data={creativeTypeData} color={acct.color} />
        )}

        {/* Landing Page URL Breakdown */}
        {urlBreakdownData.length > 0 && (
          <UrlBreakdown data={urlBreakdownData} color={acct.color} />
        )}

        {/* Ads Performance */}
        <div className="section-title" id="ads">Ad Performance</div>
        {adsPerformance.length > 0 && (
          <div className="ad-name-filters">
            <span className="ad-filter-label">Ad Filters</span>
            {[
              ['Ad Type',      'type',         adOpts.type],
              ['Theme',        'theme',        adOpts.theme],
              ['Hook',         'hook',         adOpts.hook],
              ['CTA',          'cta',          adOpts.cta],
              ['Creative',     'creativeType', adOpts.creativeType],
              ['Character',    'character',    adOpts.character],
              ['Visual',       'visual',       adOpts.visual],
              ['Tone',         'tone',         adOpts.tone],
            ].map(([label, key, opts]) => (
              <select
                key={key}
                className={`ad-filter-select ${adFilter[key] ? 'ad-filter-select-active' : ''}`}
                value={adFilter[key]}
                onChange={e => setAdFilter(f => ({ ...f, [key]: e.target.value }))}
              >
                <option value="">{label}</option>
                {opts.map(o => <option key={o} value={o}>{o}</option>)}
              </select>
            ))}
            {hasAdFilter && (
              <button className="ad-filter-clear" onClick={clearAdFilter}>✕ Clear</button>
            )}
            <span className="ad-filter-count">{filteredAds.length} / {adsPerformance.length} ads</span>
          </div>
        )}
        {!loading && <AdsGrid ads={filteredAds} color={acct.color} />}

        </>}

        {mainTab === 'tableau' && (
          <div style={{ padding: '40px', maxWidth: 500 }}>
            <h2 style={{ marginBottom: 8 }}>Tableau Connection</h2>
            <p style={{ color: '#888', marginBottom: 24 }}>Test that your dashboard can talk to Tableau Cloud.</p>
            <button
              style={{
                background: '#E97627', color: '#fff', border: 'none',
                padding: '10px 24px', borderRadius: 8, fontSize: 15, cursor: 'pointer'
              }}
              disabled={tbStatus === 'testing'}
              onClick={async () => {
                setTbStatus('testing')
                setTbMessage('')
                try {
                  const total = await testTableauConnection()
                  setTbStatus('ok')
                  setTbMessage(`Connected! Found ${total} project(s) on your Tableau site.`)
                } catch (e) {
                  setTbStatus('error')
                  setTbMessage(`Connection failed: ${e.message}`)
                }
              }}
            >
              {tbStatus === 'testing' ? 'Testing…' : 'Test Connection'}
            </button>
            {tbMessage && (
              <p style={{
                marginTop: 20, padding: '12px 16px', borderRadius: 8,
                background: tbStatus === 'ok' ? '#e6f4ea' : '#fdecea',
                color: tbStatus === 'ok' ? '#2e7d32' : '#c62828',
              }}>
                {tbMessage}
              </p>
            )}
          </div>
        )}

        {mainTab === 'creative-insights' && (
          <CreativeInsights
            account={filters.account}
            datePreset={filters.datePreset}
            dateFrom={filters.dateFrom}
            dateTo={filters.dateTo}
            adsPerformance={adsPerformance}
          />
        )}

        {mainTab === 'naming-audit' && (
          <AdNamingAudit accounts={ACCOUNTS} />
        )}

        {mainTab === 'salesforce' && (
          <div style={{ padding: '40px', maxWidth: 500 }}>
            <h2 style={{ marginBottom: 8 }}>Salesforce Connection</h2>
            <p style={{ color: '#888', marginBottom: 24 }}>Test that your dashboard can talk to Salesforce.</p>
            <button
              style={{
                background: '#00A1E0', color: '#fff', border: 'none',
                padding: '10px 24px', borderRadius: 8, fontSize: 15, cursor: 'pointer'
              }}
              disabled={sfStatus === 'testing'}
              onClick={async () => {
                setSfStatus('testing')
                setSfMessage('')
                try {
                  const count = await testSalesforceConnection()
                  setSfStatus('ok')
                  setSfMessage(`Connected! Your Salesforce has ${count.toLocaleString()} leads.`)
                } catch (e) {
                  setSfStatus('error')
                  setSfMessage(`Connection failed: ${e.message}`)
                }
              }}
            >
              {sfStatus === 'testing' ? 'Testing…' : 'Test Connection'}
            </button>
            {sfMessage && (
              <p style={{
                marginTop: 20, padding: '12px 16px', borderRadius: 8,
                background: sfStatus === 'ok' ? '#e6f4ea' : '#fdecea',
                color: sfStatus === 'ok' ? '#2e7d32' : '#c62828',
              }}>
                {sfMessage}
              </p>
            )}
          </div>
        )}
      </main>

      {/* Floating AI chat */}
      <ChatPanel
        accountName={acct.name}
        dateRange={summary ? `${summary.dateStart} → ${summary.dateStop}` : filters.datePreset}
        summary={summary}
        prevSummary={prevSummary}
        campaigns={campaigns}
        ads={adsPerformance}
        geo={geo}
        age={age}
        gender={gender}
      />
    </div>
  )
}
