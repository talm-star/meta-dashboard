import { useState } from 'react'
import { fetchAdsInAdSet, fetchAdsInCampaign, fetchCampaignsForAudit, renameAd } from '../services/metaApi'

const TOKEN = import.meta.env.VITE_META_TOKEN
const BASE = 'https://graph.facebook.com/v19.0'

const SEGMENTS = [
  'Ad Type', 'Theme', 'Hook', 'CTA', 'Creative Type',
  'Character', 'Visual Elements', 'Creative Source', 'Version', 'Date',
]

const ALLOWED = {
  0: ['video', 'image', 'gif'],
  1: ['divorce', 'k-1 visa', 'immigration', 'aos', 'family'],
  4: ['ugc', 'static', 'motion', 'image', 'ma'],
  7: ['gum&gum', 'internal', 'ma', 'billo', 'blog'],
}

function parseToSegs(name) {
  const segs = name.split('|').map(s => s.trim())
  while (segs.length < 10) segs.push('')
  return segs
}

function buildName(segs) {
  return segs.map(s => s.trim()).join(' | ')
}

// All known valid values per position (for case-normalization)
const ALL_ALLOWED_FLAT = {
  0: ['video', 'image', 'gif', 'motion'],
  4: ['ugc', 'static', 'motion', 'image', 'ma'],
  7: ['gum&gum', 'internal', 'ma', 'billo', 'blog'],
}

function autoFix(segs) {
  let s = segs.map(x => x.trim())

  // If this is an old 11-segment name (with Ad Tone at pos 7), drop it
  if (s.length >= 11) s.splice(7, 1)

  while (s.length < 10) s.push('')

  // Positions 0-7 = "body" (everything before version + date)
  // Strategy: find misplaced version/date anywhere in the body,
  // extract them, compact the body, then append at correct positions.
  const body = s.slice(0, 8)

  // Start with whatever is already at positions 8 and 9
  let versionVal = s[8]
  let dateVal    = s[9]

  // If the date slot (pos 9) actually holds a version, move it over
  if (/^v(?:ersion)?\s*\d+$/i.test(dateVal || '')) {
    const m = dateVal.match(/(\d+)/)
    versionVal = `v${m[1]}`
    dateVal = ''
  }

  // Find version-like value (v1, V2, version1…) in body
  const vBodyIdx = body.findIndex(v => /^v(?:ersion)?\s*\d+$/i.test(v))
  if (vBodyIdx !== -1) {
    const m = body[vBodyIdx].match(/(\d+)/)
    versionVal = `v${m[1]}`
    body[vBodyIdx] = '__REMOVE__'
  } else if (versionVal) {
    // Normalize existing version at pos 8
    const m = versionVal.match(/^v(?:ersion)?\s*(\d+)$/i)
    if (m) versionVal = `v${m[1]}`
  }

  // Find date-like value (6 digits) in body
  const dBodyIdx = body.findIndex(v => /^\d{6}$/.test(v))
  if (dBodyIdx !== -1) {
    dateVal = body[dBodyIdx]
    body[dBodyIdx] = '__REMOVE__'
  }

  // Compact body (remove extracted slots) and pad back to 8
  const cleaned = body.filter(v => v !== '__REMOVE__')
  while (cleaned.length < 8) cleaned.push('')

  // Rebuild full 10-segment array
  const result = [...cleaned.slice(0, 8), versionVal || '', dateVal || '']

  // Normalize case for known-value positions
  Object.entries(ALL_ALLOWED_FLAT).forEach(([i, allowed]) => {
    const idx = parseInt(i)
    const lower = (result[idx] || '').toLowerCase()
    const match = allowed.find(a => a === lower)
    if (match) result[idx] = match
  })

  // Theme normalization
  const themeAllowed = ['divorce', 'k-1 visa', 'immigration', 'aos', 'family']
  const tl = (result[1] || '').toLowerCase()
  const tm = themeAllowed.find(a => a === tl)
  if (tm) result[1] = tm

  // "fiance visa" / "fiancevisa" are aliases for "k-1 visa"
  if (/^fianc[eé]e?\s*visa$/i.test(result[1] || '')) result[1] = 'k-1 visa'

  // "ep" is an alias for "divorce"
  if ((result[1] || '').toLowerCase() === 'ep') result[1] = 'divorce'

  // "pricing" in Theme → move to Hook, set Theme to "divorce"
  if ((result[1] || '').toLowerCase() === 'pricing') {
    if (!result[2]) result[2] = 'pricing'
    result[1] = 'divorce'
  }

  // "motion" in Ad Type → "gif"
  if ((result[0] || '').toLowerCase() === 'motion') result[0] = 'gif'

  // Image ads: creative type = "image", creative source = "internal"
  // Gif ads: creative source = "internal"
  if ((result[0] || '').toLowerCase() === 'image') {
    result[4] = 'image'
    result[7] = 'internal'
  }
  if ((result[0] || '').toLowerCase() === 'gif') {
    result[7] = 'internal'
  }

  // Strip "- copy" / "- Copy" suffix from date (Facebook duplicate artifact)
  if (/[-–]\s*copy\s*$/i.test(result[9] || '')) {
    result[9] = result[9].replace(/\s*[-–]\s*copy\s*$/i, '').trim()
  }

  // Known characters — if character is set but NOT in this list → creative source = "billo"
  const knownCharacters = ['jeff', 'gabby', 'kellyn', 'venessa', 'lowen', 'jennifer', 'ross', 'rumi', 'david', 'ma', 'lowen ma']
  const charLower = (result[5] || '').toLowerCase()
  if (charLower && !knownCharacters.includes(charLower)) result[7] = 'billo'

  // Specific characters → Creative Source = "gum&gum"
  const gumCharacters = ['gabby', 'ross', 'lowen', 'lowen ma', 'venessa', 'david', 'rumi']
  if (gumCharacters.includes(charLower)) result[7] = 'gum&gum'

  // Visual Elements containing "home" or "office" → creative source = "internal", otherwise "gum&gum"
  const visualLower = (result[6] || '').toLowerCase()
  if (visualLower) {
    if (/home|office/.test(visualLower)) result[7] = 'internal'
    else result[7] = 'gum&gum'
  }

  // Specific characters → Creative Type = "ma"
  const maCharacters = ['jeff', 'kellyn', 'lowen', 'venessa', 'jeniffer']
  if (maCharacters.includes((result[5] || '').toLowerCase())) result[4] = 'ma'

  // If Character (pos 5) says "ugc", it belongs in Creative Type (pos 4)
  if ((result[5] || '').toLowerCase() === 'ugc') {
    if (!result[4]) result[4] = 'ugc'
    result[5] = ''
  }

  // If Character (pos 5) is not a person name (single alphabetic word),
  // move it to Visual Elements (pos 6)
  const charVal = (result[5] || '').trim()
  const isPersonName = charVal === '' || /^[a-zA-Z]+$/.test(charVal)
  if (!isPersonName && !result[6]) {
    result[6] = charVal
    result[5] = ''
  }

  return result
}

function validate(segs) {
  const errors = []
  Object.entries(ALLOWED).forEach(([i, allowed]) => {
    const idx = parseInt(i)
    const val = (segs[idx] || '').toLowerCase().trim()
    if (!val) {
      errors.push({ idx, msg: `${SEGMENTS[idx]} is empty` })
    } else if (!allowed.includes(val)) {
      errors.push({ idx, msg: `"${segs[idx]}" not valid for ${SEGMENTS[idx]}. Expected: ${allowed.join(', ')}` })
    }
  })
  if (segs[8] && !/^v\d+$/i.test(segs[8].trim())) {
    errors.push({ idx: 8, msg: `Version "${segs[8]}" should be like v1, v2` })
  }
  if (segs[9] && !/^\d{6}$/.test(segs[9].trim())) {
    errors.push({ idx: 9, msg: `Date "${segs[9]}" should be 6 digits like 211224` })
  }

  return errors
}

export default function AdNamingAudit({ accounts }) {
  const accountKeys = Object.keys(accounts)
  const [accountKey, setAccountKey]   = useState(accountKeys[0])
  const [level, setLevel]             = useState('adset') // 'adset' | 'campaign'

  const [adSets, setAdSets]           = useState([])
  const [campaigns, setCampaigns]     = useState([])
  const [listLoading, setListLoading] = useState(false)
  const [listError, setListError]     = useState(null)

  const [adSetId, setAdSetId]         = useState('')
  const [campaignId, setCampaignId]   = useState('')
  const [ads, setAds]                 = useState([])
  const [loading, setLoading]         = useState(false)
  const [loadError, setLoadError]     = useState(null)
  const [edits, setEdits]             = useState({})
  const [selected, setSelected]       = useState(new Set())
  const [applyStatus, setApplyStatus] = useState({})
  const [applying, setApplying]       = useState(false)
  const [showAll, setShowAll]         = useState(false)

  const resetList = () => {
    setAdSets([]); setCampaigns([]); setAdSetId(''); setCampaignId(''); setAds([])
  }

  const loadList = async () => {
    const accountId = accounts[accountKey].id
    setListLoading(true)
    setListError(null)
    resetList()
    try {
      if (level === 'adset') {
        const res = await fetch(`${BASE}/${accountId}/adsets?fields=id,name,status&limit=500&access_token=${TOKEN}`)
        const json = await res.json()
        if (json.error) throw new Error(json.error.message)
        setAdSets(json.data || [])
      } else {
        const data = await fetchCampaignsForAudit(accountId)
        setCampaigns(data)
      }
    } catch (e) {
      setListError(e.message)
    } finally {
      setListLoading(false)
    }
  }

  const loadAds = async () => {
    if (level === 'adset' && !adSetId) return
    if (level === 'campaign' && !campaignId) return
    setLoading(true)
    setLoadError(null)
    setEdits({})
    setSelected(new Set())
    setApplyStatus({})
    try {
      const data = level === 'campaign'
        ? await fetchAdsInCampaign(campaignId)
        : await fetchAdsInAdSet(adSetId)
      setAds(data)
    } catch (e) {
      setLoadError(e.message)
    } finally {
      setLoading(false)
    }
  }

  const getSegs = (ad) => edits[ad.id] || parseToSegs(ad.name)

  const updateSeg = (ad, idx, val) => {
    const segs = [...getSegs(ad)]
    segs[idx] = val
    setEdits(e => ({ ...e, [ad.id]: segs }))
  }

  const autoFixAll = () => {
    const newEdits = {}
    ads.forEach(ad => {
      const fixed = autoFix(getSegs(ad))
      if (buildName(fixed) !== ad.name) newEdits[ad.id] = fixed
    })
    setEdits(e => ({ ...e, ...newEdits }))
    const fixedIds = new Set(Object.keys(newEdits))
    setSelected(fixedIds)
  }

  const adsWithErrors = ads.filter(ad => validate(getSegs(ad)).length > 0)
  const adsChanged    = ads.filter(ad => edits[ad.id] && buildName(edits[ad.id]) !== ad.name)
  const displayedAds  = showAll ? ads : adsWithErrors

  const toggleSelect = (id, checked) => {
    setSelected(sel => {
      const next = new Set(sel)
      checked ? next.add(id) : next.delete(id)
      return next
    })
  }

  const applyRenames = async () => {
    const toRename = [...selected].filter(id => edits[id])
    if (!toRename.length) return
    setApplying(true)
    for (const adId of toRename) {
      setApplyStatus(s => ({ ...s, [adId]: 'applying' }))
      try {
        await renameAd(adId, buildName(edits[adId]))
        setApplyStatus(s => ({ ...s, [adId]: 'done' }))
        setAds(prev => prev.map(a => a.id === adId ? { ...a, name: buildName(edits[adId]) } : a))
        setEdits(e => { const n = { ...e }; delete n[adId]; return n })
        setSelected(sel => { const n = new Set(sel); n.delete(adId); return n })
      } catch (err) {
        setApplyStatus(s => ({ ...s, [adId]: { error: err.message } }))
      }
    }
    setApplying(false)
  }

  const listItems = level === 'adset' ? adSets : campaigns
  const selectedId = level === 'adset' ? adSetId : campaignId
  const setSelectedId = level === 'adset' ? setAdSetId : setCampaignId
  const listLabel = level === 'adset' ? 'Ad Set' : 'Campaign'
  const reloadLabel = level === 'adset' ? '↺ Reload Ad Sets' : '↺ Reload Campaigns'
  const loadLabel = level === 'adset' ? 'Load Ad Sets' : 'Load Campaigns'

  return (
    <div className="naming-audit">
      {/* Step 1: pick account + level + load list */}
      <div className="naming-audit-toolbar">
        <select
          value={accountKey}
          onChange={e => { setAccountKey(e.target.value); resetList() }}
          className="ad-filter-select"
        >
          {accountKeys.map(k => (
            <option key={k} value={k}>{accounts[k].name}</option>
          ))}
        </select>
        <select
          value={level}
          onChange={e => { setLevel(e.target.value); resetList() }}
          className="ad-filter-select"
        >
          <option value="adset">By Ad Set</option>
          <option value="campaign">By Campaign</option>
        </select>
        <button onClick={loadList} disabled={listLoading} className="naming-audit-load-btn">
          {listLoading ? 'Loading…' : listItems.length ? reloadLabel : loadLabel}
        </button>
        {listError && <span className="naming-audit-error-msg">⚠ {listError}</span>}
      </div>

      {/* Step 2: pick item + load ads */}
      {listItems.length > 0 && (
        <div className="naming-audit-toolbar" style={{ marginTop: 10 }}>
          <select
            value={selectedId}
            onChange={e => { setSelectedId(e.target.value); setAds([]); setLoadError(null) }}
            className="ad-filter-select"
            style={{ minWidth: 360 }}
          >
            <option value="">Select {listLabel} ({listItems.length} found)…</option>
            {listItems.map(a => (
              <option key={a.id} value={a.id}>{a.name}</option>
            ))}
          </select>
          <button onClick={loadAds} disabled={!selectedId || loading} className="naming-audit-load-btn">
            {loading ? 'Loading…' : 'Load Ads'}
          </button>
          {ads.length > 0 && (
            <>
              <span className="naming-audit-summary">
                {ads.length} ads ·{' '}
                <span className="naming-audit-err-count">{adsWithErrors.length} with errors</span>
                {adsChanged.length > 0 && <span className="naming-audit-changed"> · {adsChanged.length} edited</span>}
              </span>
              <button className="naming-toggle-btn" onClick={autoFixAll}>
                ✨ Auto-Fix All
              </button>
              <button
                className={`naming-toggle-btn ${showAll ? 'active' : ''}`}
                onClick={() => setShowAll(s => !s)}
              >
                {showAll ? 'Show errors only' : 'Show all ads'}
              </button>
              {adsChanged.length > 0 && (
                <button
                  className="naming-audit-apply-btn"
                  onClick={applyRenames}
                  disabled={applying || selected.size === 0}
                >
                  {applying ? 'Applying…' : `Apply ${selected.size} rename${selected.size !== 1 ? 's' : ''}`}
                </button>
              )}
            </>
          )}
        </div>
      )}

      {loadError && (
        <div className="naming-audit-error-msg" style={{ margin: '8px 0' }}>
          ⚠ Error loading ads: {loadError}
        </div>
      )}

      {ads.length > 0 && (
        <div className="naming-audit-table-wrap">
          <table className="naming-audit-table">
            <thead>
              <tr>
                <th style={{ width: 28 }} />
                <th style={{ width: 60 }}>Status</th>
                {SEGMENTS.map(s => <th key={s}>{s}</th>)}
                <th>Issues</th>
              </tr>
            </thead>
            <tbody>
              {displayedAds.length === 0 && (
                <tr><td colSpan={13} className="naming-audit-all-ok">All ads look good!</td></tr>
              )}
              {displayedAds.map(ad => {
                const segs   = getSegs(ad)
                const errors = validate(segs)
                const errIdx = new Set(errors.filter(e => e.idx != null).map(e => e.idx))
                const changed = edits[ad.id] && buildName(edits[ad.id]) !== ad.name
                const st = applyStatus[ad.id]

                return (
                  <tr key={ad.id} className={errors.length > 0 ? 'naming-row-err' : 'naming-row-ok'}>
                    <td>
                      {changed && (
                        <input
                          type="checkbox"
                          checked={selected.has(ad.id)}
                          onChange={e => toggleSelect(ad.id, e.target.checked)}
                        />
                      )}
                    </td>
                    <td className="naming-status-cell">
                      {st === 'done'     && <span className="naming-status-done">✓ Done</span>}
                      {st === 'applying' && <span className="naming-status-applying">…</span>}
                      {st?.error         && <span className="naming-status-error" title={st.error}>✕ Error</span>}
                      {!st && ad.status === 'ACTIVE'  && <span className="naming-badge-active">Active</span>}
                      {!st && ad.status !== 'ACTIVE'  && <span className="naming-badge-paused">Paused</span>}
                    </td>
                    {SEGMENTS.map((_, idx) => (
                      <td key={idx} className={errIdx.has(idx) ? 'naming-cell-err' : 'naming-cell'}>
                        <input
                          className="naming-cell-input"
                          value={segs[idx] ?? ''}
                          onChange={e => updateSeg(ad, idx, e.target.value)}
                          title={errIdx.has(idx) ? errors.filter(e => e.idx === idx).map(e => e.msg).join('\n') : ''}
                        />
                      </td>
                    ))}
                    <td className="naming-issues-cell">
                      {errors.length === 0
                        ? <span className="naming-ok-badge">✓</span>
                        : <span className="naming-err-badge" title={errors.map(e => e.msg).join('\n')}>⚠ {errors.length}</span>
                      }
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}
