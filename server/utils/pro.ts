/**
 * Pro entitlement: Gumroad license-key verification + signed session cookie.
 *
 * Flow:
 *  - POST /api/pro/activate verifies a license key against Gumroad
 *  - a valid key is stored in an httpOnly HMAC-signed cookie (30 days)
 *  - the validity is cached in Redis (pro:lic:<hash>, 24h) so each user
 *    costs at most one Gumroad API call per day
 *  - isPro(event) checks cookie → cache → re-verifies on cache miss
 */
import { createHash } from 'node:crypto'
import { signValue, unsignValue } from './session'
import {
  audit,
  resolveMemberAccess,
  updateWorkspace,
  workspaceForLicense,
  type Workspace,
  type WorkspaceStatus,
} from './team'


const COOKIE = 'tsn_pro'
const CACHE_TTL = 86400 // 24 h — one Gumroad verification per day per user
const SESSION_TTL = 60 * 60 * 24 * 30 // 30 days

type Upstash = { UPSTASH_REDIS_REST_URL: string; UPSTASH_REDIS_REST_TOKEN: string }

function sha256(str: string): string {
  return createHash('sha256').update(str).digest('hex')
}

async function upstash<T = any>(config: Upstash, command: unknown[]): Promise<T> {
  const res = await fetch(config.UPSTASH_REDIS_REST_URL, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${config.UPSTASH_REDIS_REST_TOKEN}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(command),
  })
  if (!res.ok) throw new Error(`Upstash error: ${res.status}`)
  return res.json()
}

export type ProPlan = 'monthly' | 'annual' | 'lifetime' | 'business'

/** Send S1 read/download notifications to the owner's Gumroad purchase mail. */
const NOTIFY_PREFIX = 'pro:notify:'
const NOTIFY_TTL = 60 * 60 * 24 * 30 // 30 days, refreshed on every verify

/**
 * Short negative cache for definitively invalid keys. A suspended Business
 * owner keeps their cookie so the UI can explain the lapse, but we must not
 * call Gumroad on every page load while it stays invalid.
 */
const BLOCKED_PREFIX = 'pro:blocked:'
const BLOCKED_TTL = 60 * 15

/** Everything we know about a verified purchase, cached alongside the key. */
export type ProEntitlement = {
  email?: string
  plan?: ProPlan | null
  /** Next expected charge, when we can derive it from the purchase. */
  renewsAt?: string | null
  /** Access end date for a cancelled/ended subscription. */
  endsAt?: string | null
  subscriptionId?: string | null
}

export type LicenseCheck =
  | ({ valid: true } & ProEntitlement)
  | { valid: false; networkError: false; message: string }
  | { valid: false; networkError: true; message: string }

/** ISO string from a Gumroad timestamp, or null when missing/invalid. */
function isoDate(value: unknown): string | null {
  if (!value) return null
  const date = new Date(String(value))
  return Number.isNaN(date.getTime()) ? null : date.toISOString()
}

/** True when an ISO timestamp exists and is at or before now. */
function isPastIso(value?: string | null): boolean {
  if (!value) return false
  const at = Date.parse(value)
  return Number.isFinite(at) && at <= Date.now()
}

export function detectPlan(purchase: any): ProPlan | null {
  const raw = [
    purchase.recurrence,
    purchase.subscription_recurrence,
    purchase.variants,
    purchase.product_name,
    purchase.price,
  ]
    .filter(Boolean)
    .join(' ')
    .toLowerCase()

  if (/year|annual|yearly/.test(raw)) return 'annual'
  if (/month|monthly/.test(raw)) return 'monthly'

  // Gumroad reports prices in cents. $50/year vs $5/month boundary.
  const price = Number(purchase.price)
  if (Number.isFinite(price) && price > 0) return price >= 2000 ? 'annual' : 'monthly'
  return null
}

/**
 * Estimate the next charge date for an active subscription. Gumroad does not
 * send a "period end" for active memberships, so derive it from the purchase
 * date and recurrence. One-time purchases and cancelled memberships get null.
 */
function nextRenewal(purchase: any, plan: ProPlan | null): string | null {
  if (!plan || !purchase.subscription_id || purchase.subscription_cancelled_at || purchase.subscription_ended_at) {
    return null
  }
  const created = isoDate(purchase.created_at)
  if (!created) return null

  const date = new Date(created)
  // Prefer the purchase's own recurrence text: Business is a single plan that
  // can be billed monthly or annually, so the plan name alone can't decide.
  const recur = `${purchase.recurrence || ''} ${purchase.subscription_recurrence || ''} ${purchase.variants || ''}`.toLowerCase()
  const months = /year|annual|yearly/.test(recur) || plan === 'annual' ? 12 : 1
  const now = Date.now()
  let guard = 0
  while (date.getTime() <= now && guard < 1200) {
    date.setMonth(date.getMonth() + months)
    guard += 1
  }
  return date.toISOString()
}

function entitlementFrom(purchase: any, planHint?: ProPlan | null): ProEntitlement {
  const plan = planHint ?? detectPlan(purchase)
  return {
    email: typeof purchase.email === 'string' ? purchase.email : undefined,
    plan,
    renewsAt: nextRenewal(purchase, plan),
    endsAt: isoDate(purchase.subscription_ended_at) || isoDate(purchase.subscription_cancelled_at),
    subscriptionId: purchase.subscription_id ? String(purchase.subscription_id) : null,
  }
}

/**
 * Verify a key against ONE Gumroad product (membership, lifetime, or
 * Business). `planHint` wins over price heuristics: Business is one flat plan
 * billed monthly or annually, and a $30/mo key would otherwise be mistaken
 * for an annual plan by the legacy `>= $20` price rule.
 */
async function verifyAgainstProduct(
  productId: string,
  licenseKey: string,
  planHint?: ProPlan,
): Promise<LicenseCheck> {
  const config = useRuntimeConfig()

  try {
    const res = await fetch('https://api.gumroad.com/v2/licenses/verify', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        product_id: productId,
        license_key: licenseKey.trim(),
        increment_uses_count: 'false',
      }),
    })
    const data = await res.json()

    if (!data?.success) {
      return {
        valid: false,
        networkError: false,
        message: 'That license key is invalid or does not belong to this product.',
      }
    }

    const p = data.purchase || {}
    if (p.refunded || p.disputed || p.chargebacked) {
      return { valid: false, networkError: false, message: 'This purchase has been refunded or disputed.' }
    }
    if (p.subscription_cancelled_at || p.subscription_failed_at) {
      return { valid: false, networkError: false, message: 'This subscription is cancelled or past due.' }
    }
    // A subscription that has actually ended is invalid. A future
    // `subscription_ended_at` means access continues until that date.
    if (isPastIso(isoDate(p.subscription_ended_at))) {
      return { valid: false, networkError: false, message: 'This subscription has ended.' }
    }

    return { valid: true, ...entitlementFrom(p, planHint) }
  } catch {
    return { valid: false, networkError: true, message: 'Could not reach the license server. Please try again.' }
  }
}

/**
 * Ask Gumroad whether a license key is valid and currently subscribed.
 * Distinguishes a definitive "invalid" answer from a network failure so
 * callers can fail closed on the former and keep the session on the latter.
 *
 * A key may belong to any of these products, tried in order:
 *   1. TextShareNow Business — monthly  — GUMROAD_BUSINESS_MONTHLY_ID
 *   2. TextShareNow Business — annual   — GUMROAD_BUSINESS_ANNUAL_ID
 *   3. TextShareNow Pro membership      — GUMROAD_PRODUCT_ID
 *   4. TextShareNow Pro — Lifetime      — GUMROAD_LIFETIME_PRODUCT_ID (optional)
 *
 * Business is tried first so a Business key costs one Gumroad call instead of
 * three; a key only ever belongs to one product, so order is harmless for Pro.
 */
export async function verifyGumroadLicense(licenseKey: string): Promise<LicenseCheck> {
  const config = useRuntimeConfig()

  const businessMonthlyId = String(config.GUMROAD_BUSINESS_MONTHLY_ID || '')
  if (businessMonthlyId) {
    const business = await verifyAgainstProduct(businessMonthlyId, licenseKey, 'business')
    if (business.valid || business.networkError) return business
  }

  const businessAnnualId = String(config.GUMROAD_BUSINESS_ANNUAL_ID || '')
  if (businessAnnualId && businessAnnualId !== businessMonthlyId) {
    const business = await verifyAgainstProduct(businessAnnualId, licenseKey, 'business')
    if (business.valid || business.networkError) return business
  }

  const membershipId = String(config.GUMROAD_PRODUCT_ID || '')
  const membership = await verifyAgainstProduct(membershipId, licenseKey)
  if (membership.valid || membership.networkError) return membership

  const lifetimeId = String(config.GUMROAD_LIFETIME_PRODUCT_ID || '')
  if (lifetimeId && lifetimeId !== membershipId) {
    const lifetime = await verifyAgainstProduct(lifetimeId, licenseKey)
    if (lifetime.valid) {
      return {
        valid: true,
        email: lifetime.email,
        plan: 'lifetime',
        renewsAt: null, // one-time purchase — never renews
        endsAt: null,
        subscriptionId: null,
      }
    }
    if (lifetime.networkError) return lifetime
  }

  // Membership has the authoritative "this key doesn't belong" answer.
  return membership
}

function cacheKey(licenseKey: string): string {
  return `pro:lic:${sha256(licenseKey.trim())}`
}

function blockedKey(licenseKey: string): string {
  return BLOCKED_PREFIX + sha256(licenseKey.trim())
}

async function isBlocked(config: Upstash, licenseKey: string): Promise<boolean> {
  try {
    const res = await upstash<{ result: number }>(config, ['EXISTS', blockedKey(licenseKey)])
    return Number(res.result) === 1
  } catch {
    return false
  }
}

async function markBlocked(config: Upstash, licenseKey: string): Promise<void> {
  try {
    await upstash(config, ['SET', blockedKey(licenseKey), '1', 'EX', String(BLOCKED_TTL)])
  } catch {}
}

async function clearBlocked(config: Upstash, licenseKey: string): Promise<void> {
  try {
    await upstash(config, ['DEL', blockedKey(licenseKey)])
  } catch {}
}

type CachedEntitlement = { hit: true } & ProEntitlement

async function readCache(config: Upstash, licenseKey: string): Promise<CachedEntitlement | { hit: false }> {
  try {
    const res = await upstash<{ result: string | null }>(config, ['GET', cacheKey(licenseKey)])
    if (res.result) {
      try {
        return { hit: true, ...JSON.parse(res.result) }
      } catch {
        return { hit: true }
      }
    }
  } catch {}
  return { hit: false }
}

/**
 * Write the owner's notification email to `pro:notify:<licHash>` so receipt
 * events (read/download) can mail them without per-share address storage.
 * Best-effort and idempotent — called on every license verify, so existing
 * Pro users self-heal on their next request.
 */
async function persistNotifyEmail(config: Upstash, licenseKey: string, email?: string): Promise<void> {
  if (!email || typeof email !== 'string' || !email.includes('@')) return
  try {
    await upstash(config, ['SET', NOTIFY_PREFIX + sha256(licenseKey.trim()), email.trim(), 'EX', String(NOTIFY_TTL)])
  } catch {}
}

async function writeCache(config: Upstash, licenseKey: string, entitlement: ProEntitlement = {}): Promise<void> {
  // Business trials convert after 7 days and cancellations end on a date, so
  // re-check Business far more often than solo Pro (1 h vs 24 h).
  const ttl = entitlement.plan === 'business' ? 60 * 60 : CACHE_TTL
  try {
    await upstash(config, ['SETEX', cacheKey(licenseKey), ttl, JSON.stringify(entitlement)])
  } catch {}
  // A fresh valid answer clears any suspension short-circuit.
  await clearBlocked(config, licenseKey)
}

/** Store the verified key in an httpOnly signed cookie + prime the cache. */
export async function setProSession(event: any, licenseKey: string, entitlement: ProEntitlement = {}): Promise<void> {
  const config = useRuntimeConfig()
  const signed = signValue(licenseKey.trim())
  if (!signed) {
    throw createError({ statusCode: 503, message: 'Pro sessions are not configured on this server.' })
  }
  setCookie(event, COOKIE, signed, {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    maxAge: SESSION_TTL,
    path: '/',
  })
  await writeCache(config, licenseKey, entitlement)
  await persistNotifyEmail(config, licenseKey, entitlement.email)
}

export function clearProSession(event: any): void {
  deleteCookie(event, COOKIE, { path: '/' })
}

function readSessionLicense(event: any): string | null {
  const cookie = getCookie(event, COOKIE)
  if (!cookie) return null
  return unsignValue(cookie)
}

/** The Pro license key bound to this session, if any (no verification). */
export function getProLicenseKey(event: any): string | null {
  return readSessionLicense(event)
}

function cachedEntitlement(cached: CachedEntitlement): ProEntitlement {
  return {
    email: cached.email,
    plan: cached.plan,
    renewsAt: cached.renewsAt,
    endsAt: cached.endsAt,
    subscriptionId: cached.subscriptionId,
  }
}

function checkEntitlement(check: Extract<LicenseCheck, { valid: true }>): ProEntitlement {
  return {
    email: check.email,
    plan: check.plan,
    renewsAt: check.renewsAt,
    endsAt: check.endsAt,
    subscriptionId: check.subscriptionId,
  }
}

/** A cached entitlement whose access end date has passed is no longer valid. */
function expiredEntitlement(ent: ProEntitlement): boolean {
  return isPastIso(ent.endsAt)
}

// ── Workspace billing state (Business only) ─────────────────────────────────

const WORKSPACE_RECHECK = 60 * 15 // one Gumroad check per workspace per 15 min

/** Apply a valid Business check to its workspace: active, renewal, end date. */
async function applyBusinessCheck(
  workspace: Workspace,
  check: Extract<LicenseCheck, { valid: true }>,
): Promise<Workspace> {
  const now = Math.floor(Date.now() / 1000)
  const endsAt = check.endsAt ?? null
  const renewsAt = check.renewsAt ?? null
  const status: WorkspaceStatus = isPastIso(endsAt) ? 'suspended' : 'active'
  const changed = workspace.status !== status
  try {
    const updated = await updateWorkspace(workspace.id, {
      status,
      renewsAt,
      endsAt,
      licCheckedAt: now,
    })
    if (changed) {
      await audit(workspace.id, {
        e: status === 'active' ? 'workspace.reactivated' : 'workspace.suspended',
        actor: null,
        meta: { reason: status === 'active' ? 'billing_active' : 'subscription_ended' },
      })
    }
    return updated || workspace
  } catch {
    return workspace
  }
}

/** Definitive invalid answer: suspend the workspace and drop the stale cache. */
async function suspendForLicense(licenseKey: string): Promise<void> {
  try {
    const workspace = await workspaceForLicense(licenseKey)
    if (!workspace) return
    if (workspace.status !== 'suspended') {
      await updateWorkspace(workspace.id, {
        status: 'suspended',
        licCheckedAt: Math.floor(Date.now() / 1000),
      })
      await audit(workspace.id, {
        e: 'workspace.suspended',
        actor: null,
        meta: { reason: 'billing_lapsed' },
      })
    }
    const config = useRuntimeConfig()
    try {
      await upstash(config, ['DEL', cacheKey(licenseKey)])
    } catch {}
    await markBlocked(config, licenseKey)
  } catch {
    // Suspension is best-effort; the verifier still returns pro:false.
  }
}

/**
 * Called from activation: a re-subscribed owner must bring the workspace back
 * online immediately instead of waiting for the next cache miss.
 */
export async function activateWorkspaceForLicense(
  licenseKey: string,
  check: Extract<LicenseCheck, { valid: true }>,
): Promise<void> {
  if (check.plan !== 'business') return
  try {
    const workspace = await workspaceForLicense(licenseKey)
    if (workspace) await applyBusinessCheck(workspace, check)
  } catch {}
}

async function touchWorkspaceCheck(workspace: Workspace): Promise<void> {
  try {
    await updateWorkspace(workspace.id, { licCheckedAt: Math.floor(Date.now() / 1000) })
  } catch {}
}

/**
 * Throttled billing check for employee requests. Members never talk to
 * Gumroad themselves, so without this a lapsed workspace would keep working
 * until the owner happened to visit. At most one check per 15 minutes.
 */
async function recheckWorkspace(
  workspace: Workspace,
  licenseKey: string,
  event: any,
): Promise<Workspace> {
  if (workspace.status === 'suspended') return workspace
  const now = Math.floor(Date.now() / 1000)
  if (now - Number(workspace.licCheckedAt || 0) < WORKSPACE_RECHECK) return workspace

  const config = useRuntimeConfig()
  if (!(await allowGumroadVerify(config, event))) {
    await touchWorkspaceCheck(workspace)
    return workspace
  }

  const check = await verifyGumroadLicense(licenseKey)
  if (check.valid) {
    return check.plan === 'business' ? applyBusinessCheck(workspace, check) : workspace
  }
  if (check.networkError) {
    // Fail open: an outage must never lock a paying team out.
    await touchWorkspaceCheck(workspace)
    return workspace
  }
  await suspendForLicense(licenseKey)
  return (await workspaceForLicense(licenseKey)) || workspace
}

/** a***@example.com — enough for a receipt confirmation, not a PII dump. */
export function maskEmail(email?: string | null): string | null {
  if (!email || typeof email !== 'string') return null
  const at = email.lastIndexOf('@')
  if (at <= 0) return null
  const local = email.slice(0, at)
  const domain = email.slice(at + 1)
  return `${local.slice(0, 1)}${local.length > 1 ? '***' : ''}@${domain}`
}

/** Server-side entitlement check — the only source of truth for `pro`. */
export async function isPro(event: any): Promise<boolean> {
  const config = useRuntimeConfig()
  const licenseKey = readSessionLicense(event)
  if (!licenseKey) return false

  const cached = await readCache(config, licenseKey)
  if (cached.hit && !expiredEntitlement(cachedEntitlement(cached))) return true

  // Cache miss (or >24h since last check) — re-verify with Gumroad.
  const check = await verifyGumroadLicense(licenseKey)
  if (check.valid) {
    await writeCache(config, licenseKey, checkEntitlement(check))
    return true
  }
  if (check.networkError) {
    // Gumroad unreachable: the signed cookie still proves a past successful
    // verification, so keep the session instead of punishing the user.
    return true
  }
  // Definitively invalid (refunded / cancelled / revoked) — drop the session.
  clearProSession(event)
  return false
}

// ── Unified API auth (Bearer license key or browser cookie) ─────────────────

const BEARER_RE = /^Bearer\s+(.+)$/i

/** Raw `Authorization: Bearer <license-key>` value, if present. */
export function getBearerLicenseKey(event: any): string | null {
  const header = getRequestHeader(event, 'authorization') || ''
  const match = BEARER_RE.exec(header)
  const key = match?.[1]?.trim()
  return key || null
}

// Caps Gumroad verifications per IP so random Bearer keys can't be used as a
// verification oracle. Best-effort: Redis trouble never blocks a real user.
async function allowGumroadVerify(config: any, event: any): Promise<boolean> {
  try {
    const ip = getRequestHeader(event, 'x-forwarded-for') || 'unknown'
    const key = `rate:gumroad:${ip}`
    const res = await upstash<{ result: number }>(config, ['INCR', key])
    await upstash(config, ['EXPIRE', key, 60])
    return res.result <= 30
  } catch {
    return true
  }
}

/**
 * Entitlement for every endpoint, accepting either credential:
 *   1. `Authorization: Bearer <license-key>`  (API + MCP clients)
 *   2. the signed tsn_pro cookie              (browser)
 * Both resolve through the same Gumroad cache, so limits and features are
 * identical. Bearer keys fail closed on network errors; the cookie keeps its
 * fail-open behavior because it proves a past successful verification.
 */
export type ProResolution = {
  pro: boolean
  licenseKey: string | null
  via: 'bearer' | 'cookie' | 'member' | null
  /** Workspace the request belongs to, when the caller is an owner/member. */
  wsId?: string
  wsName?: string
  wsStatus?: WorkspaceStatus
  memberId?: string
  role?: 'owner' | 'admin' | 'member'
} & ProEntitlement

export async function resolvePro(event: any): Promise<ProResolution> {
  const config = useRuntimeConfig()
  const bearerKey = getBearerLicenseKey(event)

  if (bearerKey) {
    const cached = await readCache(config, bearerKey)
    if (cached.hit && !expiredEntitlement(cachedEntitlement(cached))) {
      // A member-triggered check may have suspended the workspace since this
      // cache entry was written; don't let the owner stay "active" in the UI.
      if (cached.plan === 'business') {
        const workspace = await workspaceForLicense(bearerKey).catch(() => null)
        if (workspace?.status === 'suspended') {
          return { pro: false, licenseKey: null, via: 'bearer' }
        }
      }
      await persistNotifyEmail(config, bearerKey, cached.email)
      return { pro: true, licenseKey: bearerKey, via: 'bearer', ...cachedEntitlement(cached) }
    }

    if (!(await allowGumroadVerify(config, event))) {
      return { pro: false, licenseKey: null, via: 'bearer' }
    }

    const check = await verifyGumroadLicense(bearerKey)
    if (check.valid) {
      const entitlement = checkEntitlement(check)
      await writeCache(config, bearerKey, entitlement)
      await persistNotifyEmail(config, bearerKey, entitlement.email)
      if (check.plan === 'business') {
        const workspace = await workspaceForLicense(bearerKey)
        if (workspace) await applyBusinessCheck(workspace, check)
      }
      return { pro: true, licenseKey: bearerKey, via: 'bearer', ...entitlement }
    }
    // Definitive invalid answer (not a Gumroad outage): if this key owns a
    // workspace, suspend it so employees lose access too.
    if (!check.networkError) await suspendForLicense(bearerKey)
    return { pro: false, licenseKey: null, via: 'bearer' }
  }

  // Workspace employee session — resolves to the workspace's license key so
  // every existing licence-scoped store (shares, receipts, domains, storage)
  // becomes workspace-scoped without touching those endpoints.
  const member = await resolveMemberAccess(event)
  if (member) {
    const workspace = await recheckWorkspace(member.workspace, member.licenseKey, event)
    const graceActive = workspace.status === 'grace' && (workspace.graceUntil || 0) > Date.now()
    const expired = isPastIso(workspace.endsAt)
    const allowed = !expired && (workspace.status === 'active' || graceActive)
    const base: ProResolution = {
      pro: allowed,
      licenseKey: allowed ? member.licenseKey : null,
      via: 'member',
      plan: 'business',
      renewsAt: workspace.renewsAt ?? null,
      endsAt: workspace.endsAt ?? null,
      wsId: workspace.id,
      wsName: workspace.name,
      wsStatus: workspace.status,
      memberId: member.member.id,
      role: member.member.role,
    }
    return base
  }

  const cookieKey = readSessionLicense(event)
  if (!cookieKey) return { pro: false, licenseKey: null, via: null }

  const cached = await readCache(config, cookieKey)
  if (cached.hit && !expiredEntitlement(cachedEntitlement(cached))) {
    if (cached.plan === 'business') {
      const workspace = await workspaceForLicense(cookieKey).catch(() => null)
      if (workspace?.status === 'suspended') {
        return {
          pro: false,
          licenseKey: null,
          via: 'cookie',
          plan: 'business',
          wsId: workspace.id,
          wsName: workspace.name,
          wsStatus: workspace.status,
          role: 'owner',
        }
      }
    }
    await persistNotifyEmail(config, cookieKey, cached.email)
    return { pro: true, licenseKey: cookieKey, via: 'cookie', ...cachedEntitlement(cached) }
  }

  // Recently confirmed invalid: don't ask Gumroad again until the short block
  // expires. Business owners keep the cookie so the UI can explain the lapse.
  if (await isBlocked(config, cookieKey)) {
    const workspace = await workspaceForLicense(cookieKey).catch(() => null)
    if (!workspace) {
      clearProSession(event)
      return { pro: false, licenseKey: null, via: 'cookie' }
    }
    return {
      pro: false,
      licenseKey: null,
      via: 'cookie',
      plan: 'business',
      wsId: workspace.id,
      wsName: workspace.name,
      wsStatus: workspace.status,
      role: 'owner',
    }
  }

  const check = await verifyGumroadLicense(cookieKey)
  if (check.valid) {
    const entitlement = checkEntitlement(check)
    await writeCache(config, cookieKey, entitlement)
    await persistNotifyEmail(config, cookieKey, entitlement.email)
    if (check.plan === 'business') {
      const workspace = await workspaceForLicense(cookieKey)
      if (workspace) await applyBusinessCheck(workspace, check)
    }
    return { pro: true, licenseKey: cookieKey, via: 'cookie', ...entitlement }
  }
  if (check.networkError) {
    // Fail open: the signed cookie proves a past successful verification, we
    // just can't refresh the plan details right now.
    return { pro: true, licenseKey: cookieKey, via: 'cookie' }
  }

  // Definitively invalid (refunded / cancelled / ended) — suspend any
  // workspace this key owns. Business owners keep the cookie so the UI can
  // explain the lapse; solo Pro sessions are dropped as before.
  await suspendForLicense(cookieKey)
  const workspace = await workspaceForLicense(cookieKey).catch(() => null)
  if (workspace) {
    return {
      pro: false,
      licenseKey: null,
      via: 'cookie',
      plan: 'business',
      wsId: workspace.id,
      wsName: workspace.name,
      wsStatus: workspace.status,
      role: 'owner',
    }
  }
  clearProSession(event)
  return { pro: false, licenseKey: null, via: 'cookie' }
}
