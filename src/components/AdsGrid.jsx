import { useState, useEffect, useCallback } from 'react'
import { fetchVideoSource } from '../services/metaApi'

export default function AdsGrid({ ads, color }) {
  const [selectedAd, setSelectedAd] = useState(null)
  const [videoSrc, setVideoSrc]     = useState(null)
  const [videoLoading, setVideoLoading] = useState(false)

  // Close modal on ESC
  const closeModal = useCallback(() => {
    setSelectedAd(null)
    setVideoSrc(null)
  }, [])

  useEffect(() => {
    const handler = e => { if (e.key === 'Escape') closeModal() }
    window.addEventListener('keydown', handler)
    return () => window.removeEventListener('keydown', handler)
  }, [closeModal])

  // When a video ad is opened, fetch the direct MP4 URL
  useEffect(() => {
    if (!selectedAd?.videoId) return
    setVideoLoading(true)
    setVideoSrc(null)
    fetchVideoSource(selectedAd.videoId)
      .then(src => setVideoSrc(src))
      .catch(() => setVideoSrc(null))
      .finally(() => setVideoLoading(false))
  }, [selectedAd])

  if (!ads || !ads.length) return null

  const shortName = (name, max = 42) => name.length > max ? name.slice(0, max - 2) + '…' : name

  const withLeads = ads.filter(a => a.leads > 0)
  const bestCPL   = withLeads.length ? [...withLeads].sort((a, b) => a.cpl - b.cpl)[0] : null
  const mostLeads = [...ads].sort((a, b) => b.leads - a.leads)[0]
  const bestCTR   = [...ads].sort((a, b) => b.ctr - a.ctr)[0]
  const avgCpl    = withLeads.length ? withLeads.reduce((s, a) => s + a.cpl, 0) / withLeads.length : 0

  return (
    <div>
      {/* Top performers row */}
      <div className="winners-row">
        {bestCPL && (
          <div className="winner-card">
            <span className="winner-icon">🏆</span>
            <div className="winner-body">
              <span className="winner-label">Best CPL</span>
              <span className="winner-name">{shortName(bestCPL.name, 38)}</span>
              <span className="winner-metric">${bestCPL.cpl} CPL · {bestCPL.leads} leads</span>
            </div>
          </div>
        )}
        {mostLeads?.leads > 0 && (
          <div className="winner-card">
            <span className="winner-icon">📈</span>
            <div className="winner-body">
              <span className="winner-label">Most Leads</span>
              <span className="winner-name">{shortName(mostLeads.name, 38)}</span>
              <span className="winner-metric">{mostLeads.leads} leads · ${mostLeads.spend.toLocaleString()} spend</span>
            </div>
          </div>
        )}
        {bestCTR && (
          <div className="winner-card">
            <span className="winner-icon">👁</span>
            <div className="winner-body">
              <span className="winner-label">Best CTR</span>
              <span className="winner-name">{shortName(bestCTR.name, 38)}</span>
              <span className="winner-metric">{bestCTR.ctr.toFixed(2)}% CTR · {bestCTR.impressions.toLocaleString()} impr.</span>
            </div>
          </div>
        )}
      </div>

      {/* Ad cards grid */}
      <div className="ads-grid">
        {ads.map((ad, i) => {
          const cplColor = ad.cpl === 0 ? '#999'
            : avgCpl > 0 && ad.cpl <= avgCpl * 0.8 ? '#16a34a'
            : avgCpl > 0 && ad.cpl >= avgCpl * 1.2 ? '#dc2626'
            : '#1a1a2e'

          return (
            <div
              key={ad.id}
              className="ad-card ad-card-clickable"
              onClick={() => setSelectedAd(ad)}
              title="Click to enlarge"
            >
              <div className="ad-thumb-wrap">
                {ad.thumbnail ? (
                  <img className="ad-thumb" src={ad.thumbnail} alt={ad.name} loading="lazy" />
                ) : (
                  <div className="ad-thumb-placeholder" style={{ background: `linear-gradient(135deg, ${color}18, ${color}44)` }}>
                    <span className="ad-thumb-initials" style={{ color }}>
                      {ad.name.split(/\s+/).slice(0, 2).map(w => w[0]).join('').toUpperCase()}
                    </span>
                  </div>
                )}
                {/* Play button overlay for video ads */}
                {ad.videoId && (
                  <div className="ad-play-overlay">
                    <div className="ad-play-btn">&#9654;</div>
                  </div>
                )}
                <span className="ad-rank" style={{ background: i < 3 ? color : 'rgba(0,0,0,0.5)' }}>
                  #{i + 1}
                </span>
              </div>
              <div className="ad-card-body">
                <p className="ad-name" title={ad.name}>{shortName(ad.name)}</p>
                <div className="ad-metrics">
                  <div className="ad-metric">
                    <span className="ad-metric-label">Spend</span>
                    <span className="ad-metric-value">${ad.spend.toLocaleString()}</span>
                  </div>
                  <div className="ad-metric">
                    <span className="ad-metric-label">Leads</span>
                    <span className="ad-metric-value" style={{ color: ad.leads > 0 ? '#16a34a' : '#999' }}>
                      {ad.leads.toLocaleString()}
                    </span>
                  </div>
                  <div className="ad-metric">
                    <span className="ad-metric-label">CPL</span>
                    <span className="ad-metric-value" style={{ color: cplColor }}>
                      {ad.cpl > 0 ? `$${ad.cpl}` : '—'}
                    </span>
                  </div>
                  <div className="ad-metric">
                    <span className="ad-metric-label">CTR</span>
                    <span className="ad-metric-value">{ad.ctr.toFixed(2)}%</span>
                  </div>
                </div>
                <p className="ad-impressions">{ad.impressions.toLocaleString()} impressions</p>
                <div className="ad-spend-bar-track">
                  <div className="ad-spend-bar-fill" style={{ width: `${ad.spendPct}%`, background: color }} />
                </div>
              </div>
            </div>
          )
        })}
      </div>

      {/* Lightbox modal */}
      {selectedAd && (
        <div className="ad-modal-overlay" onClick={closeModal}>
          <div className="ad-modal" onClick={e => e.stopPropagation()}>
            <button className="ad-modal-close" onClick={closeModal}>✕</button>

            <div className="ad-modal-media">
              {selectedAd.videoId ? (
                videoLoading ? (
                  <div className="ad-modal-loading">Loading video…</div>
                ) : videoSrc ? (
                  <video
                    key={videoSrc}
                    controls
                    autoPlay
                    className="ad-modal-video"
                    src={videoSrc}
                  />
                ) : (
                  /* Fallback: show thumbnail if video fetch failed */
                  selectedAd.thumbnail
                    ? <img className="ad-modal-img" src={selectedAd.thumbnail} alt={selectedAd.name} />
                    : <div className="ad-modal-no-preview">No preview available</div>
                )
              ) : (
                selectedAd.thumbnail
                  ? <img className="ad-modal-img" src={selectedAd.thumbnail} alt={selectedAd.name} />
                  : <div className="ad-modal-no-preview">No preview available</div>
              )}
            </div>

            <div className="ad-modal-info">
              <p className="ad-modal-name">{selectedAd.name}</p>
              <div className="ad-modal-metrics">
                <div className="ad-modal-metric">
                  <span className="ad-modal-metric-label">Spend</span>
                  <span className="ad-modal-metric-value">${selectedAd.spend.toLocaleString()}</span>
                </div>
                <div className="ad-modal-metric">
                  <span className="ad-modal-metric-label">Leads</span>
                  <span className="ad-modal-metric-value">{selectedAd.leads}</span>
                </div>
                <div className="ad-modal-metric">
                  <span className="ad-modal-metric-label">CPL</span>
                  <span className="ad-modal-metric-value">{selectedAd.cpl > 0 ? `$${selectedAd.cpl}` : '—'}</span>
                </div>
                <div className="ad-modal-metric">
                  <span className="ad-modal-metric-label">CTR</span>
                  <span className="ad-modal-metric-value">{selectedAd.ctr.toFixed(2)}%</span>
                </div>
                <div className="ad-modal-metric">
                  <span className="ad-modal-metric-label">Impressions</span>
                  <span className="ad-modal-metric-value">{selectedAd.impressions.toLocaleString()}</span>
                </div>
                <div className="ad-modal-metric">
                  <span className="ad-modal-metric-label">CPC</span>
                  <span className="ad-modal-metric-value">${selectedAd.cpc.toFixed(2)}</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
