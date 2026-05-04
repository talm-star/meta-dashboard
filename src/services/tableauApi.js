const SERVER   = '/tableau-api'
const SITE     = import.meta.env.VITE_TABLEAU_SITE
const PAT_NAME = import.meta.env.VITE_TABLEAU_TOKEN_NAME
const PAT_SECRET = import.meta.env.VITE_TABLEAU_TOKEN_SECRET
const API_VERSION = '3.21'

let authToken = null
let siteId    = null

export async function tableauLogin() {
  const res = await fetch(`${SERVER}/api/${API_VERSION}/auth/signin`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify({
      credentials: {
        personalAccessTokenName: PAT_NAME,
        personalAccessTokenSecret: PAT_SECRET,
        site: { contentUrl: SITE },
      },
    }),
  })
  const json = await res.json()
  if (!json.credentials?.token) {
    const msg = json.error?.detail || json.error?.summary || 'Tableau login failed'
    throw new Error(msg)
  }
  authToken = json.credentials.token
  siteId    = json.credentials.site.id
  return { authToken, siteId }
}

async function authedFetch(path, opts = {}) {
  if (!authToken) await tableauLogin()
  const res = await fetch(`${SERVER}/api/${API_VERSION}/sites/${siteId}${path}`, {
    ...opts,
    headers: { 'X-Tableau-Auth': authToken, Accept: 'application/json', ...opts.headers },
  })
  return res
}

export async function listWorkbooks() {
  const res = await authedFetch('/workbooks?pageSize=100')
  const json = await res.json()
  if (json.error) throw new Error(json.error.detail || json.error.summary)
  return json.workbooks?.workbook || []
}

export async function findWorkbookByContentUrl(contentUrl) {
  const res = await authedFetch(`/workbooks?filter=contentUrl:eq:${contentUrl}`)
  const json = await res.json()
  if (json.error) throw new Error(json.error.detail || json.error.summary)
  return (json.workbooks?.workbook || [])[0] || null
}

export async function getWorkbookViews(workbookId) {
  const res = await authedFetch(`/workbooks/${workbookId}/views`)
  const json = await res.json()
  if (json.error) throw new Error(json.error.detail || json.error.summary)
  return json.views?.view || []
}

export async function getViewData(viewId) {
  const res = await authedFetch(`/views/${viewId}/data?maxAge=0`, {
    headers: { Accept: 'application/octet-stream' },
  })
  const body = await res.text()
  if (!res.ok) throw new Error(`View data fetch failed: ${res.status} — ${body.slice(0, 200)}`)

  const rawSample = `STATUS ${res.status} | length=${body.length} | first 400 chars: ${body.slice(0, 400)}`

  // If empty or no newlines, return debug info
  if (!body.trim() || !body.includes('\n')) {
    return { rows: [], rawSample }
  }

  // Parse as CSV
  const rows = parseCSV(body)
  return { rows, rawSample }
}

function parseCSV(text) {
  const lines = text.trim().split('\n')
  if (lines.length < 2) return []
  const headers = splitCSVLine(lines[0])
  return lines.slice(1).map(line => {
    const vals = splitCSVLine(line)
    return Object.fromEntries(headers.map((h, i) => [h, vals[i] ?? '']))
  })
}

function splitCSVLine(line) {
  const result = []
  let cur = '', inQ = false
  for (const ch of line) {
    if (ch === '"') inQ = !inQ
    else if (ch === ',' && !inQ) { result.push(cur.trim()); cur = '' }
    else cur += ch
  }
  result.push(cur.trim())
  return result
}

export async function testTableauConnection() {
  const { siteId: sid, authToken: token } = await tableauLogin()
  const res = await fetch(
    `${SERVER}/api/${API_VERSION}/sites/${sid}/projects?pageSize=1`,
    { headers: { 'X-Tableau-Auth': token, Accept: 'application/json' } }
  )
  const json = await res.json()
  if (json.error) throw new Error(json.error.detail || json.error.summary)
  const total = json.pagination?.totalAvailable ?? '?'
  return total
}
