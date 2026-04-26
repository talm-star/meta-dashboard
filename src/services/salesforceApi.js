const SF_USERNAME = import.meta.env.VITE_SF_USERNAME
const SF_PASSWORD = import.meta.env.VITE_SF_PASSWORD
const SF_TOKEN    = import.meta.env.VITE_SF_TOKEN
const SF_INSTANCE = 'https://marble.my.salesforce.com'

let accessToken = null

// ─── Authenticate via SOAP login (no Connected App needed) ───────────────────
export async function sfLogin() {
  const body = `<?xml version="1.0" encoding="utf-8"?>
<env:Envelope xmlns:xsd="http://www.w3.org/2001/XMLSchema"
              xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"
              xmlns:env="http://schemas.xmlsoap.org/soap/envelope/">
  <env:Body>
    <n1:login xmlns:n1="urn:partner.soap.sforce.com">
      <n1:username>${SF_USERNAME}</n1:username>
      <n1:password>${SF_PASSWORD}${SF_TOKEN}</n1:password>
    </n1:login>
  </env:Body>
</env:Envelope>`

  const res = await fetch('/sf-login/services/Soap/u/59.0', {
    method: 'POST',
    headers: { 'Content-Type': 'text/xml', SOAPAction: 'login' },
    body,
  })
  const text = await res.text()
  const match = text.match(/<sessionId>(.+?)<\/sessionId>/)
  if (!match) {
    const errMatch = text.match(/<faultstring>(.+?)<\/faultstring>/)
    throw new Error(errMatch ? errMatch[1] : 'Salesforce login failed')
  }
  accessToken = match[1]
  return accessToken
}

// ─── Run a SOQL query ─────────────────────────────────────────────────────────
async function sfQuery(soql) {
  if (!accessToken) await sfLogin()
  const res = await fetch(
    `/sf-api/services/data/v59.0/query?q=${encodeURIComponent(soql)}`,
    { headers: { Authorization: `Bearer ${accessToken}` } }
  )
  const json = await res.json()
  if (json.errorCode) throw new Error(`Salesforce query error: ${json.message}`)
  return json
}

// ─── Test connection — returns total lead count ───────────────────────────────
export async function testSalesforceConnection() {
  const result = await sfQuery('SELECT COUNT() FROM Lead')
  return result.totalSize
}

// ─── Fetch leads created this month ──────────────────────────────────────────
export async function fetchLeads() {
  const result = await sfQuery(`
    SELECT Id, FirstName, LastName, Status, CreatedDate, LeadSource
    FROM Lead
    WHERE CreatedDate = THIS_MONTH
    ORDER BY CreatedDate DESC
    LIMIT 200
  `)
  return result.records
}

// ─── Fetch open opportunities ─────────────────────────────────────────────────
export async function fetchOpportunities() {
  const result = await sfQuery(`
    SELECT Id, Name, StageName, Amount, CloseDate, CreatedDate
    FROM Opportunity
    WHERE IsClosed = false
    ORDER BY Amount DESC NULLS LAST
    LIMIT 200
  `)
  return result.records
}
