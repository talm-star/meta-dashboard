const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']

// "03-17" → "03-17 (Mon)"
export function withDay(mmdd) {
  if (!mmdd || !mmdd.includes('-')) return mmdd
  const year = new Date().getFullYear()
  const [mm, dd] = mmdd.split('-')
  const d = new Date(year, parseInt(mm) - 1, parseInt(dd))
  return `${mmdd} (${DAYS[d.getDay()]})`
}

export function downloadCSV(filename, rows) {
  if (!rows || rows.length === 0) return
  const headers = Object.keys(rows[0])
  const lines = [
    headers.join(','),
    ...rows.map(row =>
      headers.map(h => {
        const val = row[h] ?? ''
        const str = String(val)
        return str.includes(',') || str.includes('"') || str.includes('\n')
          ? `"${str.replace(/"/g, '""')}"`
          : str
      }).join(',')
    ),
  ]
  const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8;' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = `${filename}.csv`
  a.click()
  URL.revokeObjectURL(url)
}
