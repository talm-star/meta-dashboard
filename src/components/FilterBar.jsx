import React from 'react'

export default function FilterBar({ filters, onChange, campaigns, adSets, ads, adNameSearch, onAdNameSearch }) {
  const dateOptions = [
    { value: 'last_7d', label: 'Last 7 days' },
    { value: 'last_14d', label: 'Last 14 days' },
    { value: 'last_30d', label: 'Last 30 days' },
    { value: 'last_60d', label: 'Last 60 days' },
    { value: 'last_90d', label: 'Last 90 days' },
    { value: 'custom', label: 'Custom range…' },
  ]

  const statusOptions = [
    { value: '', label: 'All Statuses' },
    { value: 'ACTIVE', label: 'Active' },
    { value: 'PAUSED', label: 'Paused' },
  ]

  const platformOptions = [
    { value: '', label: 'All Platforms' },
    { value: 'facebook', label: 'Facebook' },
    { value: 'instagram', label: 'Instagram' },
    { value: 'audience_network', label: 'Audience Network' },
  ]

  const deviceOptions = [
    { value: '', label: 'All Devices' },
    { value: 'mobile', label: 'Mobile' },
    { value: 'desktop', label: 'Desktop' },
  ]

  const dayOptions = [
    { value: '', label: 'All Days' },
    { value: '1', label: 'Monday' },
    { value: '2', label: 'Tuesday' },
    { value: '3', label: 'Wednesday' },
    { value: '4', label: 'Thursday' },
    { value: '5', label: 'Friday' },
    { value: '6', label: 'Saturday' },
    { value: '0', label: 'Sunday' },
  ]

  const set = (key, value) => {
    const next = { ...filters, [key]: value }
    // Cascade: changing campaign clears ad set + ad; changing ad set clears ad
    if (key === 'campaignId') { next.adSetId = ''; next.adId = '' }
    if (key === 'adSetId')    { next.adId = '' }
    onChange(next)
  }

  const isCustomDate = filters.datePreset === 'custom'

  const hasActiveFilters = [
    filters.campaignId, filters.adSetId, filters.adId,
    filters.campaignStatus, filters.adSetStatus, filters.adStatus,
    filters.platform, filters.device,
  ].some(v => v !== '') || (filters.daysOfWeek || []).length > 0

  const clearAll = () => onChange({
    ...filters,
    datePreset: 'last_30d', dateFrom: '', dateTo: '',
    campaignId: '', adSetId: '', adId: '',
    campaignStatus: '', adSetStatus: '', adStatus: '',
    platform: '', device: '', daysOfWeek: [],
  })

  // Date chip label
  const dateLabelText = isCustomDate && filters.dateFrom && filters.dateTo
    ? `${filters.dateFrom} → ${filters.dateTo}`
    : dateOptions.find(o => o.value === filters.datePreset)?.label

  return (
    <div className="filter-bar">
      <div className="filter-chips">
        <Chip
          label="Date"
          value={dateLabelText}
          active={true}
          icon="📅"
        >
          <select
            value={filters.datePreset}
            onChange={e => set('datePreset', e.target.value)}
          >
            {dateOptions.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
          </select>
        </Chip>

        {/* Custom date range inputs — shown only when "Custom range…" is selected */}
        {isCustomDate && (
          <div className="date-range-inputs">
            <span className="date-range-label">From</span>
            <input
              type="date"
              className="date-input"
              value={filters.dateFrom}
              onChange={e => set('dateFrom', e.target.value)}
            />
            <span className="date-range-label">To</span>
            <input
              type="date"
              className="date-input"
              value={filters.dateTo}
              onChange={e => set('dateTo', e.target.value)}
            />
          </div>
        )}

        <Chip label="Campaign" value={campaigns?.find(c => c.id === filters.campaignId)?.name} icon="📢">
          <select value={filters.campaignId} onChange={e => set('campaignId', e.target.value)}>
            <option value="">All Campaigns</option>
            {(campaigns || []).map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
        </Chip>

        <Chip label="Campaign Status" value={filters.campaignStatus || null} icon="🔘">
          <select value={filters.campaignStatus} onChange={e => set('campaignStatus', e.target.value)}>
            {statusOptions.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
          </select>
        </Chip>

        <Chip label="Ad Set" value={adSets?.find(a => a.id === filters.adSetId)?.name} icon="🗂">
          <select value={filters.adSetId} onChange={e => set('adSetId', e.target.value)}>
            <option value="">All Ad Sets</option>
            {(adSets || [])
              .filter(a => !filters.campaignId || a.campaign_id === filters.campaignId)
              .map(a => <option key={a.id} value={a.id}>{a.name}</option>)}
          </select>
        </Chip>

        <Chip label="Ad" value={ads?.find(a => a.id === filters.adId)?.name} icon="🖼">
          <select value={filters.adId} onChange={e => set('adId', e.target.value)}>
            <option value="">All Ads</option>
            {(ads || [])
              .filter(a => !filters.adSetId || a.adset_id === filters.adSetId)
              .map(a => <option key={a.id} value={a.id}>{a.name}</option>)}
          </select>
        </Chip>

        <Chip label="Platform" value={filters.platform || null} icon="📱">
          <select value={filters.platform} onChange={e => set('platform', e.target.value)}>
            {platformOptions.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
          </select>
        </Chip>

        <Chip label="Device" value={filters.device || null} icon="💻">
          <select value={filters.device} onChange={e => set('device', e.target.value)}>
            {deviceOptions.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
          </select>
        </Chip>

        <DayOfWeekChip
          days={dayOptions.filter(o => o.value !== '')}
          selected={filters.daysOfWeek || []}
          onChange={next => set('daysOfWeek', next)}
        />

        <div className="ad-name-search-wrap">
          <span className="chip-icon">🔍</span>
          <input
            className="ad-name-search"
            type="text"
            placeholder="Search ad name…"
            value={adNameSearch}
            onChange={e => onAdNameSearch(e.target.value)}
          />
          {adNameSearch && (
            <button className="ad-name-search-clear" onClick={() => onAdNameSearch('')}>✕</button>
          )}
        </div>

        {(hasActiveFilters || isCustomDate) && (
          <button className="clear-filters-btn" onClick={clearAll}>
            ✕ Clear filters
          </button>
        )}
      </div>
    </div>
  )
}

function Chip({ label, value, icon, children }) {
  const isActive = value && value !== ''
  return (
    <div className={`filter-chip ${isActive ? 'filter-chip-active' : ''}`}>
      <span className="chip-icon">{icon}</span>
      <span className="chip-label">{isActive ? value : label}</span>
      <span className="chip-arrow">▾</span>
      <div className="chip-dropdown">{children}</div>
    </div>
  )
}

function DayOfWeekChip({ days, selected, onChange }) {
  const [open, setOpen] = React.useState(false)
  const ref = React.useRef(null)

  React.useEffect(() => {
    const handler = e => { if (ref.current && !ref.current.contains(e.target)) setOpen(false) }
    document.addEventListener('mousedown', handler)
    return () => document.removeEventListener('mousedown', handler)
  }, [])

  const isActive = selected.length > 0
  const label = isActive ? selected.map(v => days.find(d => d.value === v)?.label).join(', ') : 'Day of Week'

  const toggle = (value) => {
    const next = selected.includes(value)
      ? selected.filter(v => v !== value)
      : [...selected, value]
    onChange(next)
  }

  return (
    <div className={`filter-chip ${isActive ? 'filter-chip-active' : ''}`} ref={ref} onClick={() => setOpen(o => !o)} style={{ position: 'relative' }}>
      <span className="chip-icon">📆</span>
      <span className="chip-label">{label}</span>
      <span className="chip-arrow">▾</span>
      {open && (
        <div className="day-checkbox-list" onClick={e => e.stopPropagation()}>
          {days.map(d => (
            <label key={d.value} className="day-checkbox-item">
              <input type="checkbox" checked={selected.includes(d.value)} onChange={() => toggle(d.value)} />
              {d.label}
            </label>
          ))}
        </div>
      )}
    </div>
  )
}
