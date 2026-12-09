/**
 * Custom domains for share links (Pro feature).
 *
 * A customer points links.acme.com (CNAME) at our fallback origin; Cloudflare
 * for SaaS then serves that hostname with a valid certificate and proxies to
 * us. This module is the source of truth for "is this hostname one of ours":
 *
 *   domain:<host>            JSON record (no TTL) — see DomainRecord
 *   domain:by-owner:<licHash>  set of hostnames owned by a license
 *   domain:all               set of every hostname (for the janitor tick)
 *   domain:active:<licHash>  hostname whose links new shares should use
 *   domain:shares:<host>     set of share codes that may be opened on <host>
 *
 * The share *payload* always carries the share's own expiry/password etc.;
 * the domain tag is kept as a set so shares on any payload shape work
 * uniformly (plain-text payloads have no JSON envelope to extend).
 */
import { randomBytes } from 'node:crypto'
import { upstash, upstashPipeline, type UpstashConfig } from './shareCode'
import { encryptAtRest } from './cipher'
import {
  cloudflareConfigured,
  createCustomHostname,
  findCustomHostname,
  getCustomHostname,
  updateCustomHostnameValidation,
  deleteCustomHostname,
} from './cloudflare'

export type DomainStatus = 'pending_txt' | 'pending_cert' | 'active' | 'suspended'

export type DomainRecord = {
  v: 1
  owner: string          // sha256(licenseKey)
  lic: string            // license key encrypted at rest (for re-entitlement checks)
  host: string
  status: DomainStatus
  token: string          // TXT ownership token (verification happens before any TLS work)
  createdAt: number
  verifiedAt?: number
  activatedAt?: number
  suspendedAt?: number
  cfId?: string          // Cloudflare custom-hostname id
  cfValidation?: {
    httpUrl?: string
    path?: string
    httpBody?: string
    entries?: Array<{ path: string; body: string }>
    txtName?: string
    txtValue?: string
  } | null
  lastError?: string
  plan?: string | null
}

// Domains on these suffixes can never be claimed (our own infrastructure).
const BLOCKED_SUFFIXES = ['textsharenow.com', 'vercel.app', 'netlify.app', 'pages.dev']
const LABEL_RE = /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/

/** Normalize + validate a hostname the customer wants to claim. */
export function normalizeHost(input: unknown): string | null {
  let host = String(input || '').trim().toLowerCase()
  if (!host) return null
  host = host.replace(/^https?:\/\//, '').replace(/[/?#].*$/, '').replace(/\.$/, '')
  host = host.replace(/:\d+$/, '')
  if (!host || host.length > 253 || !host.includes('.')) return null
  if (/^[\d.]+$/.test(host)) return null // no bare IPs
  const labels = host.split('.')
  if (labels.length < 2) return null
  for (const label of labels) {
    if (!LABEL_RE.test(label)) return null
  }
  const tld = labels[labels.length - 1]
  if (!/^[a-z]{2,}$/.test(tld)) return null
  for (const suffix of BLOCKED_SUFFIXES) {
    if (host === suffix || host.endsWith('.' + suffix)) return null
  }
  return host
}

const DOMAIN_PREFIX = 'domain:'
const BY_OWNER = (lic: string) => `domain:by-owner:${lic}`
const ACTIVE = (lic: string) => `domain:active:${lic}`
const ALL = 'domain:all'
/** Master switch: custom domains are only served/managed when explicitly enabled. */
export function domainsEnabled(): boolean {
  return process.env.CUSTOM_DOMAINS_ENABLED === '1'
}

export const DOMAIN_SHARES = (host: string) => `domain:shares:${host}`

export const MAIN_HOSTS = new Set([
  'textsharenow.com',
  'www.textsharenow.com',
  'next.textsharenow.com',
  'localhost',
  '127.0.0.1',
  '::1',
])

export function hostFromEvent(event: any): string {
  const raw = getRequestHost(event as any) || ''
  return String(raw).toLowerCase().replace(/:\d+$/, '')
}

export function isCustomHost(host: string): boolean {
  return !!host && !MAIN_HOSTS.has(host)
}

/** Nitro runtime config, shaped for the upstash helpers used here. */
export function getRequestConfig() {
  const c = useRuntimeConfig()
  return {
    UPSTASH_REDIS_REST_URL: c.UPSTASH_REDIS_REST_URL as string,
    UPSTASH_REDIS_REST_TOKEN: c.UPSTASH_REDIS_REST_TOKEN as string,
    public: c.public,
  }
}

// ── tiny read cache (single-process PM2 fork) ──────────────────────────────
const hostCache = new Map<string, { record: DomainRecord | null; exp: number }>()
const HOST_CACHE_TTL = 30_000

export function bustDomainCache(host?: string) {
  if (host) hostCache.delete(host)
  else hostCache.clear()
}

export async function getDomainRecord(config: UpstashConfig, host: string): Promise<DomainRecord | null> {
  const cached = hostCache.get(host)
  if (cached && cached.exp > Date.now()) return cached.record
  let record: DomainRecord | null = null
  try {
    const res = await upstash(config, ['GET', DOMAIN_PREFIX + host])
    if (res.result) record = JSON.parse(res.result) as DomainRecord
  } catch {
    record = null
  }
  if (hostCache.size > 1000) hostCache.clear()
  hostCache.set(host, { record, exp: Date.now() + HOST_CACHE_TTL })
  return record
}

async function putRecord(config: UpstashConfig, record: DomainRecord): Promise<void> {
  await upstash(config, ['SET', DOMAIN_PREFIX + record.host, JSON.stringify(record)])
  bustDomainCache(record.host)
}

export async function listOwnerDomains(config: UpstashConfig, licHash: string): Promise<DomainRecord[]> {
  const res = await upstash(config, ['SMEMBERS', BY_OWNER(licHash)])
  const hosts: string[] = Array.isArray(res.result) ? res.result : []
  const out: DomainRecord[] = []
  for (const host of hosts.slice(0, 20)) {
    const rec = await getDomainRecord(config, host)
    if (rec) out.push(rec)
  }
  return out.sort((a, b) => b.createdAt - a.createdAt)
}

export async function getActiveDomainForOwner(config: UpstashConfig, licHash: string): Promise<DomainRecord | null> {
  try {
    const res = await upstash(config, ['GET', ACTIVE(licHash)])
    const host = res.result ? String(res.result) : null
    if (!host) return null
    const rec = await getDomainRecord(config, host)
    return rec && rec.status === 'active' ? rec : null
  } catch {
    return null
  }
}

export async function setDefaultDomain(config: UpstashConfig, licHash: string, host: string | null): Promise<void> {
  if (host) await upstash(config, ['SET', ACTIVE(licHash), host])
  else await upstash(config, ['DEL', ACTIVE(licHash)])
}

export function planDomainLimit(plan: string | null | undefined): number {
  switch (plan) {
    case 'business':
      return 5
    case 'monthly':
    case 'annual':
    case 'lifetime':
      return 1
    default:
      return 0
  }
}

// ── creation ─────────────────────────────────────────────────────────────────

export type CreateResult =
  | { ok: true; record: DomainRecord }
  | { ok: false; error: string }

export async function createDomain(
  config: UpstashConfig,
  licHash: string,
  licenseKey: string,
  plan: string | null | undefined,
  rawHost: unknown,
): Promise<CreateResult> {
  const host = normalizeHost(rawHost)
  if (!host) return { ok: false, error: 'Enter a valid domain like links.example.com (no path, no protocol).' }

  const existing = await getDomainRecord(config, host)
  if (existing) return { ok: false, error: 'That domain is already registered.' }

  const owned = await listOwnerDomains(config, licHash)
  const activeCount = owned.filter((d) => d.status !== 'suspended').length
  const limit = planDomainLimit(plan)
  if (limit === 0) {
    return { ok: false, error: 'Custom domains are a Pro feature. Upgrade to add one.' }
  }
  if (activeCount >= limit) {
    const noun = limit === 1 ? '1 custom domain' : `${limit} custom domains`
    return { ok: false, error: `Your plan includes ${noun}. Remove one before adding another.` }
  }

  const record: DomainRecord = {
    v: 1,
    owner: licHash,
    lic: encryptAtRest(licenseKey),
    host,
    status: 'pending_txt',
    token: randomBytes(16).toString('hex'),
    createdAt: Date.now(),
    plan: plan || null,
  }
  const set = await upstash(config, ['SET', DOMAIN_PREFIX + host, JSON.stringify(record), 'NX'])
  if (set.result !== 'OK') return { ok: false, error: 'That domain is already registered.' }
  await upstash(config, ['SADD', BY_OWNER(licHash), host])
  await upstash(config, ['SADD', ALL, host])
  bustDomainCache(host)
  return { ok: true, record }
}

// ── verification ─────────────────────────────────────────────────────────────

type DnsJsonAnswer = { type: number; data?: string }

async function txtRecords(name: string): Promise<string[]> {
  try {
    const res = await fetch(
      `https://cloudflare-dns.com/dns-query?name=${encodeURIComponent(name)}&type=TXT`,
      { headers: { accept: 'application/dns-json' } },
    )
    if (!res.ok) return []
    const data: any = await res.json()
    const answers: DnsJsonAnswer[] = Array.isArray(data?.Answer) ? data.Answer : []
    return answers
      .filter((a) => a.type === 16 && typeof a.data === 'string')
      .map((a) => String(a.data).replace(/^"|"$/g, '').replace(/"\s+"/g, ''))
  } catch {
    return []
  }
}

export const TXT_PREFIX = 'textsharenow-verify='

/** True when the domain's TXT verification record is present and matches. */
export async function txtVerified(record: DomainRecord): Promise<boolean> {
  const records = await txtRecords(`_tsn-verify.${record.host}`)
  return records.includes(TXT_PREFIX + record.token)
}

export type VerifyOutcome =
  | { ok: true; status: DomainStatus; record: DomainRecord }
  | { ok: false; error: string; record?: DomainRecord }

/**
 * Advance a domain from pending_txt → (verified) → pending_cert/active.
 * Called by the "Verify" button (and the janitor tick). Safe to call repeatedly.
 */
export async function verifyAndProvision(config: UpstashConfig, host: string): Promise<VerifyOutcome> {
  const record = await getDomainRecord(config, host)
  if (!record) return { ok: false, error: 'Unknown domain.' }

  // STAGING ONLY: skip the TXT + TLS round-trips so the full flow can be
  // exercised on next.textsharenow.com without real DNS. Never set in prod.
  if (process.env.CUSTOM_DOMAINS_INSECURE_SKIP_VERIFICATION === '1') {
    record.status = 'active'
    record.verifiedAt = Date.now()
    record.activatedAt = Date.now()
    record.lastError = undefined
    await putRecord(config, record)
    return { ok: true, status: 'active', record }
  }

  if (record.status === 'active') return { ok: true, status: 'active', record }
  if (record.status === 'suspended') return { ok: false, error: 'This domain is suspended. Contact support@textsharenow.com.', record }

  // Step 1: TXT ownership proof (once).
  if (record.status === 'pending_txt') {
    const ok = await txtVerified(record)
    if (!ok) {
      return { ok: false, error: 'TXT record not found yet. DNS can take a few minutes to propagate — check the name and value below, then verify again.', record }
    }
    record.verifiedAt = Date.now()
  }

  // Step 2: certificate. Without Cloudflare credentials the domain can verify
  // but cannot go live — surface that clearly instead of serving broken TLS.
  if (!cloudflareConfigured()) {
    record.status = 'pending_cert'
    record.lastError = 'TLS automation is not configured on this server yet. The domain is verified; certificates will be issued shortly.'
    await putRecord(config, record)
    return { ok: true, status: 'pending_cert', record }
  }

  // Step 3: create (or poll) the Cloudflare custom hostname.
  try {
    if (!record.cfId) {
      let created: Awaited<ReturnType<typeof createCustomHostname>> | null = null
      try {
        created = await createCustomHostname(record.host)
      } catch (err) {
        // Already added via the dashboard earlier? Adopt it instead of failing.
        const existing = await findCustomHostname(record.host).catch(() => null)
        if (!existing) throw err
        created = existing
        // Dashboard-created hostnames default to TXT validation. Switch to
        // HTTP validation so the customer only needs the CNAME (no third
        // DNS record), then re-read the fresh challenge details.
        if (existing.sslMethod && existing.sslMethod !== 'http') {
          await updateCustomHostnameValidation(existing.id).catch(() => {})
          created = await getCustomHostname(existing.id).catch(() => created)
        }
      }
      record.cfId = created.id
      record.cfValidation = created.verificationRecord || null
      record.status = 'pending_cert'
      record.lastError = undefined
      await putRecord(config, record)
    }
    const current = await getCustomHostname(record.cfId)
    record.cfValidation = current.verificationRecord ?? record.cfValidation
    // The domain only serves HTTPS once BOTH the hostname is routed AND the
    // edge certificate has been issued — "hostname active + cert pending"
    // would leave visitors with TLS errors.
    if (current.status === 'active' && current.sslStatus === 'active') {
      record.status = 'active'
      record.activatedAt = Date.now()
      record.lastError = undefined
      await putRecord(config, record)
      // First activated domain becomes the default for new links automatically.
      const existingDefault = await getActiveDomainForOwner(config, record.owner)
      if (!existingDefault) await setDefaultDomain(config, record.owner, record.host)
      return { ok: true, status: 'active', record }
    }
    // pending / pending_validation: the HTTP challenge is served by our
    // middleware from `record.cfValidation.path` — just keep polling.
    record.status = 'pending_cert'
    record.lastError = undefined
    await putRecord(config, record)
    return { ok: true, status: 'pending_cert', record }
  } catch (err: any) {
    record.lastError = String(err?.message || 'Cloudflare error').slice(0, 300)
    await putRecord(config, record)
    return { ok: false, error: record.lastError, record }
  }
}

// ── share ↔ domain binding ────────────────────────────────────────────────────

/** Remember that `code` was created for `host` so it can be opened there. */
export async function bindShareToDomain(config: UpstashConfig, host: string, code: string): Promise<void> {
  try {
    await upstash(config, ['SADD', DOMAIN_SHARES(host), code])
  } catch {
    // Non-fatal: the share exists on the canonical domain regardless.
  }
}

/** May `code` be opened on custom-domain `host`? */
export async function shareAllowedOnDomain(config: UpstashConfig, host: string, code: string): Promise<boolean> {
  try {
    const res = await upstash(config, ['SISMEMBER', DOMAIN_SHARES(host), code])
    return res.result === 1 || res.result === '1'
  } catch {
    return false
  }
}

/**
 * May `code` be served on custom `host`?
 * Allowed when the code was bound to the host at creation time, or when the
 * share's owner (via its Pro receipt) currently has this host as their
 * active domain — the fallback keeps pre-feature shares working.
 */
export async function shareAllowedOnCustomHost(
  config: UpstashConfig,
  host: string,
  code: string,
): Promise<boolean> {
  try {
    const res = await upstash(config, ['SISMEMBER', DOMAIN_SHARES(host), code])
    if (res.result === 1 || res.result === '1') return true
  } catch {
    return false
  }
  try {
    const { RECEIPT_PREFIX } = await import('./receipts')
    const res = await upstash(config, ['GET', RECEIPT_PREFIX + code])
    if (!res.result) return false
    const receipt = JSON.parse(res.result)
    if (!receipt?.owner) return false
    const active = await getActiveDomainForOwner(config, receipt.owner)
    return active?.host === host
  } catch {
    return false
  }
}

/** 404 unless this request is on a host allowed to see `code`. */
export async function assertShareAllowedOnHost(event: any, code: string): Promise<void> {
  const host = hostFromEvent(event)
  if (!host || !isCustomHost(host)) return
  const allowed = await shareAllowedOnCustomHost(getRequestConfig(), host, code)
  if (!allowed) {
    throw createError({ statusCode: 404, message: 'Code not found or has expired.' })
  }
}

export async function unbindDomain(config: UpstashConfig, host: string): Promise<void> {
  try {
    await upstashPipeline(config, [
      ['DEL', DOMAIN_SHARES(host)],
      ['SET', `domain:shares:purged:${host}`, String(Date.now()), 'EX', String(30 * 86400)],
    ])
  } catch {}
}

// ── deletion ─────────────────────────────────────────────────────────────────

export async function deleteDomain(config: UpstashConfig, licHash: string, host: string): Promise<{ ok: true } | { ok: false; error: string }> {
  const record = await getDomainRecord(config, host)
  if (!record || record.owner !== licHash) return { ok: false, error: 'Domain not found.' }

  if (record.cfId && cloudflareConfigured()) {
    try { await deleteCustomHostname(record.cfId) } catch {}
  }
  await upstash(config, ['DEL', DOMAIN_PREFIX + host])
  await upstash(config, ['SREM', BY_OWNER(licHash), host])
  await upstash(config, ['SREM', ALL, host])
  const active = await upstash(config, ['GET', ACTIVE(licHash)])
  if (active.result === host) await upstash(config, ['DEL', ACTIVE(licHash)])
  await unbindDomain(config, host)
  bustDomainCache(host)
  return { ok: true }
}
