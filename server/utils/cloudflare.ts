/**
 * Minimal Cloudflare for SaaS (Custom Hostnames) client.
 *
 * Used to make customer domains (links.acme.com → our fallback origin)
 * present valid TLS certificates without touching nginx or certbot.
 *
 * Requires:
 *   CLOUDFLARE_API_TOKEN  — scoped token: Zone → Zone → Read, Zone → SSL and
 *                           Certificates → Edit, Zone → DNS → Read on the zone
 *   CLOUDFLARE_ZONE_ID    — the textsharenow.com zone id
 *   CLOUDFLARE_FALLBACK_ORIGIN — the proxied CNAME customers point at
 *                           (informational only; shown in the UI)
 *
 * The custom hostname is created with `ssl.method = "http"` so Cloudflare
 * validates domain ownership by fetching a well-known path *through* the
 * customer's CNAME → our fallback origin. server/middleware/host.ts serves
 * that file from pending domains, so the customer only ever has to add ONE
 * CNAME record — no extra TXT record for certificate issuance.
 */

const API = 'https://api.cloudflare.com/client/v4'

export function cloudflareConfigured(): boolean {
  return Boolean(process.env.CLOUDFLARE_API_TOKEN && process.env.CLOUDFLARE_ZONE_ID)
}

function zoneId(): string {
  const zone = process.env.CLOUDFLARE_ZONE_ID
  if (!zone) throw new Error('CLOUDFLARE_ZONE_ID is not set')
  return zone
}

async function cfFetch(path: string, init: RequestInit = {}): Promise<any> {
  const token = process.env.CLOUDFLARE_API_TOKEN
  if (!token) throw new Error('CLOUDFLARE_API_TOKEN is not set')
  const res = await fetch(`${API}/zones/${zoneId()}${path}`, {
    ...init,
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
      ...(init.headers || {}),
    },
  })
  const data: any = await res.json().catch(() => ({}))
  if (!res.ok || data?.success === false) {
    const msg = data?.errors?.map((e: any) => e?.message).filter(Boolean).join('; ') || `HTTP ${res.status}`
    const err: any = new Error(`Cloudflare API error: ${msg}`)
    err.status = res.status
    err.cfErrors = data?.errors
    throw err
  }
  return data?.result
}

export type CustomHostnameStatus = {
  id: string
  status: string // pending | pending_validation | active | moved | deleted
  sslStatus?: string
  sslMethod?: string
  verificationRecord?: {
    httpUrl?: string
    httpBody?: string
    path?: string
    // Every HTTP challenge Cloudflare may fetch (it can rotate paths).
    entries?: Array<{ path: string; body: string }>
    txtName?: string
    txtValue?: string
  } | null
}

/**
 * Parse the validation record out of a custom hostname response.
 *
 * HTTP validation (what we create) gives us `http_url` + `http_body`; the
 * origin answers that path so no extra DNS record is needed. Hostnames added
 * by hand in the Cloudflare dashboard often use TXT validation instead — in
 * that case we surface the TXT name/value so the UI can show it.
 */
function parseValidation(hostnameResult: any): CustomHostnameStatus['verificationRecord'] {
  const records = hostnameResult?.ssl?.validation_records
  if (!Array.isArray(records)) return null

  const entries: Array<{ path: string; body: string }> = []
  let first: { httpUrl: string; path?: string; body: string } | null = null
  for (const rec of records) {
    const httpUrl: string | undefined = rec?.http_url
    if (!httpUrl) continue
    const body = String(rec?.http_body ?? rec?.txt_body ?? '')
    let path: string | undefined
    try {
      path = new URL(httpUrl).pathname
    } catch {
      path = undefined
    }
    if (path) entries.push({ path, body })
    if (!first) first = { httpUrl, path, body }
  }
  if (first) {
    return {
      httpUrl: first.httpUrl,
      path: first.path,
      httpBody: first.body,
      entries,
    }
  }

  const txt = records.find((rec: any) => rec?.txt_name && rec?.txt_value)
  if (txt) return { txtName: String(txt.txt_name), txtValue: String(txt.txt_value) }
  return null
}

/**
 * Switch a hostname to HTTP domain-control validation. Used when adopting a
 * hostname that was created in the dashboard with TXT validation — it keeps
 * the customer down to the single CNAME the UI promises.
 */
export async function updateCustomHostnameValidation(id: string): Promise<void> {
  await cfFetch(`/custom_hostnames/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    body: JSON.stringify({
      ssl: { method: 'http', type: 'dv', settings: { min_tls_version: '1.2' } },
    }),
  })
}

/** Find an existing custom hostname (used to adopt hostnames added via the dashboard). */
export async function findCustomHostname(hostname: string): Promise<CustomHostnameStatus | null> {
  const result = await cfFetch(`/custom_hostnames?hostname=${encodeURIComponent(hostname)}`)
  const list = Array.isArray(result) ? result : result?.result
  const found = Array.isArray(list) ? list.find((h: any) => h?.hostname === hostname) : null
  if (!found) return null
  return {
    id: found.id,
    status: found.status || 'pending',
    sslStatus: found.ssl?.status,
    sslMethod: found.ssl?.method,
    verificationRecord: parseValidation(found),
  }
}

export async function createCustomHostname(hostname: string): Promise<CustomHostnameStatus> {
  const result = await cfFetch('/custom_hostnames', {
    method: 'POST',
    body: JSON.stringify({
      hostname,
      ssl: { method: 'http', type: 'dv', settings: { min_tls_version: '1.2' } },
    }),
  })
  return {
    id: result.id,
    status: result.status || 'pending',
    sslStatus: result.ssl?.status,
    sslMethod: result.ssl?.method,
    verificationRecord: parseValidation(result),
  }
}

export async function getCustomHostname(id: string): Promise<CustomHostnameStatus> {
  const result = await cfFetch(`/custom_hostnames/${encodeURIComponent(id)}`)
  return {
    id: result.id,
    status: result.status || 'pending',
    sslStatus: result.ssl?.status,
    sslMethod: result.ssl?.method,
    verificationRecord: parseValidation(result),
  }
}

export async function deleteCustomHostname(id: string): Promise<void> {
  try {
    await cfFetch(`/custom_hostnames/${encodeURIComponent(id)}`, { method: 'DELETE' })
  } catch (err: any) {
    // Already gone is fine — the domain is being removed regardless.
    if (err?.status !== 404) throw err
  }
}
