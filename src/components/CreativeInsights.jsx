import { useState, useEffect } from 'react'
import { findWorkbookByContentUrl, getWorkbookViews, getViewData, tableauLogin } from '../services/tableauApi'

const SERVER   = 'https://dub01.online.tableau.com'
const WORKBOOK = 'AcquisitionPerformance-newsourceoftruth'
const API_VERSION = '3.21'

const FACEBOOK_VIEWS = ['facebookadsperformance']
const VIEW_FILTER = 'FamilyOnly-Social'

function openUrl(sheet) {
  return `${SERVER}/t/themistech/views/${WORKBOOK}/${sheet}`
}

export default function CreativeInsights() {
  const [views, setViews]     = useState([])
  const [images, setImages]   = useState({})
  const [error, setError]     = useState(null)
  const [dataDebug, setDataDebug] = useState({})

  useEffect(() => {
    findWorkbookByContentUrl(WORKBOOK)
      .then(wb => {
        if (!wb) throw new Error('Workbook not found')
        return getWorkbookViews(wb.id)
      })
      .then(vs => {
        const fb = vs.filter(v =>
          FACEBOOK_VIEWS.some(key => v.contentUrl?.toLowerCase().includes(key))
        )
        setViews(fb)
        return fb
      })
      .then(async fbViews => {
        const { authToken, siteId } = await tableauLogin()
        for (const v of fbViews) {
          try {
            const res = await fetch(
              `/tableau-api/api/${API_VERSION}/sites/${siteId}/views/${v.id}/image?resolution=high`,
              { headers: { 'X-Tableau-Auth': authToken } }
            )
            if (!res.ok) continue
            const blob = await res.blob()
            const url  = URL.createObjectURL(blob)
            setImages(prev => ({ ...prev, [v.id]: url }))
          } catch { /* skip if image fails */ }
        }
      })
      .catch(e => setError(e.message))
  }, [])

  return (
    <div style={{ padding: '32px 24px' }}>
      <h2 style={{ margin: '0 0 8px', fontSize: 22 }}>Creative Insights</h2>
      <p style={{ margin: '0 0 32px', color: '#888', fontSize: 14 }}>
        Facebook views from Tableau — click any view to open it interactively.
      </p>

      {error && (
        <p style={{ color: '#c62828', background: '#fdecea', padding: '12px 16px', borderRadius: 8 }}>{error}</p>
      )}

      <div style={{ display: 'flex', flexDirection: 'column', gap: 40 }}>
        {views.map(v => (
          <div key={v.id}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 16, marginBottom: 12 }}>
              <h3 style={{ margin: 0, fontSize: 16, fontWeight: 600 }}>{v.name}</h3>
              <a
                href={openUrl(v.contentUrl?.split('/sheets/')[1] || v.name)}
                target="_blank"
                rel="noreferrer"
                style={{
                  fontSize: 13, padding: '5px 14px', borderRadius: 8,
                  background: '#E97627', color: '#fff', textDecoration: 'none',
                }}
              >
                Open in Tableau ↗
              </a>
            </div>

            <div style={{ display: 'flex', gap: 8, marginBottom: 8 }}>
              <button
                onClick={async () => {
                  setDataDebug(d => ({ ...d, [v.id]: 'fetching...' }))
                  try {
                    const { rows, rawSample } = await getViewData(v.id)
                    setDataDebug(d => ({ ...d, [v.id]: `ROWS: ${rows.length} | ${rawSample}` }))
                  } catch (e) {
                    setDataDebug(d => ({ ...d, [v.id]: `ERROR: ${e.message}` }))
                  }
                }}
                style={{ padding: '5px 14px', borderRadius: 8, border: '1px solid #ddd', fontSize: 12, cursor: 'pointer' }}
              >
                Test data fetch
              </button>
            </div>

            {dataDebug[v.id] && (
              <div style={{ background: '#f5f5f5', padding: 12, borderRadius: 8, fontSize: 11, fontFamily: 'monospace', marginBottom: 8, wordBreak: 'break-all' }}>
                {dataDebug[v.id]}
              </div>
            )}

            <div style={{
              borderRadius: 12, overflow: 'hidden',
              border: '1px solid #e8e8e8', background: '#f9f9f9',
              minHeight: 200, display: 'flex', alignItems: 'center', justifyContent: 'center',
            }}>
              {images[v.id] ? (
                <img src={images[v.id]} alt={v.name} style={{ width: '100%', display: 'block' }} />
              ) : (
                <p style={{ color: '#aaa', fontSize: 13 }}>Loading preview…</p>
              )}
            </div>
          </div>
        ))}

        {views.length === 0 && !error && (
          <p style={{ color: '#888' }}>Loading views…</p>
        )}
      </div>
    </div>
  )
}
