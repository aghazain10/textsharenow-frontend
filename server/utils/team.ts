/**
 * Workspaces (Business tier).
 *
 * A workspace is the company: it owns the Business license key, the custom
 * domains, the branding and the member list. Employees never see the license
 * key — they get a signed `tsn_member` cookie (wsId.memberId) and every request
 * resolves to the workspace's license hash. That is the whole trick: all the
 * existing licence-scoped state (shares, receipts, domains, storage ledger,
 * custom codes) becomes workspace-scoped with no rewrites.
 *
 * Redis layout (all under the existing Upstash instance):
 *   ws:<wsId>                        workspace JSON
 *   ws:lic:<wsId>                    AES-GCM encrypted { licenseKey, ... }
 *   ws:by-lic:<licHash>              wsId  (unique — one licence, one workspace)
 *   ws:members:<wsId>                SET memberId
 *   ws:member:<wsId>:<memberId>      member JSON
 *   ws:invites:<wsId>                ZSET token (score = expiresAt)
 *   ws:invite:<token>                invite JSON (7-day TTL)
 *   ws:audit:<wsId>                  LIST of metadata events (capped at 200)
 *
 * This module deliberately does not import pro.ts: pro.ts imports it for the
 * member-session branch, and a cycle would make both fragile.
 */
import { randomBytes } from 'node:crypto'
import { decryptAtRest, encryptAtRest } from './cipher'
import { licenseHash, redisCommand } from './proStorage'
import { getActiveDomainForOwner, getDomainRecord, type UpstashConfig } from './domains'
import { signValue, unsignValue } from './session'

export const MEMBER_COOKIE = 'tsn_member'
export const MEMBER_CAP = 100
export const DOMAIN_LIMIT = 5
export const MEMBER_SESSION_TTL = 60 * 60 * 24 * 60 // 60 days
export const INVITE_TTL = 60 * 60 * 24 * 7 // 7 days
const AUDIT_TTL = 60 * 60 * 24 * 365
const AUDIT_MAX = 200
const LAST_SEEN_REFRESH = 60 * 60 // write at most hourly

export type Role = 'owner' | 'admin' | 'member'

export type WorkspacePolicy = {
  /** Maximum link lifetime in seconds. 0 = no cap. */
  maxExpiry: number
  /** Require a password on new text shares. */
  requirePassword: boolean
  /** Allow links that never expire. */
  allowNeverExpire: boolean
  /** Allow members to pick a custom code. */
  allowCustomCodes: boolean
}

export const DEFAULT_POLICY: WorkspacePolicy = {
  maxExpiry: 0,
  requirePassword: false,
  allowNeverExpire: true,
  allowCustomCodes: true,
}

export function workspacePolicy(workspace: Workspace): WorkspacePolicy {
  return { ...DEFAULT_POLICY, ...(workspace.settings?.policy || {}) }
}
export type WorkspaceStatus = 'active' | 'grace' | 'suspended'

export type Workspace = {
  id: string
  name: string
  plan: 'business'
  status: WorkspaceStatus
  createdAt: number
  graceUntil?: number | null
  renewsAt?: string | null
  endsAt?: string | null
  /** Unix seconds of the last Gumroad billing check (throttles re-checks). */
  licCheckedAt?: number | null
  settings: { whiteLabel: boolean; logo?: string | null; policy?: Partial<WorkspacePolicy> }
}

export type Member = {
  id: string
  email: string | null
  name: string
  role: Role
  status: 'active'
  createdAt: number
  lastSeenAt: number
  createdBy: string | null
  /**
   * Active workspace domains this member may use. Absent = every active
   * domain (legacy and the default for new members). Empty = no custom domain.
   * Ignored for admins and the owner, who always use every domain.
   */
  domainAccess?: string[]
}

export type Invite = {
  token: string
  wsId: string
  email: string | null
  role: Exclude<Role, 'owner'>
  createdBy: string
  createdAt: number
  expiresAt: number
}

type Config = { UPSTASH_REDIS_REST_URL: string; UPSTASH_REDIS_REST_TOKEN: string }

// ── Redis helpers ────────────────────────────────────────────────────────────

function config(): Config {
  const runtime = useRuntimeConfig()
  return {
    UPSTASH_REDIS_REST_URL: runtime.UPSTASH_REDIS_REST_URL,
    UPSTASH_REDIS_REST_TOKEN: runtime.UPSTASH_REDIS_REST_TOKEN,
  }
}

async function cmd(command: unknown[]): Promise<any> {
  const res = await redisCommand(config(), command)
  return res?.result
}

async function getJson<T>(key: string): Promise<T | null> {
  const raw = await cmd(['GET', key])
  if (typeof raw !== 'string' || !raw) return null
  try {
    return JSON.parse(raw) as T
  } catch {
    return null
  }
}

async function setJson(key: string, value: unknown, ttl?: number): Promise<void> {
  const args: unknown[] = ['SET', key, JSON.stringify(value)]
  if (ttl) args.push('EX', String(ttl))
  await cmd(args)
}

function newId(bytes = 6): string {
  return randomBytes(bytes).toString('hex')
}

// ── Keys ─────────────────────────────────────────────────────────────────────

const wsKey = (id: string) => `ws:${id}`
const wsLicKey = (id: string) => `ws:lic:${id}`
const wsByLicKey = (hash: string) => `ws:by-lic:${hash}`
const wsMembersKey = (id: string) => `ws:members:${id}`
const wsMemberKey = (id: string, memberId: string) => `ws:member:${id}:${memberId}`
const wsInvitesKey = (id: string) => `ws:invites:${id}`
const inviteKey = (token: string) => `ws:invite:${token}`
const wsAuditKey = (id: string) => `ws:audit:${id}`

// ── Workspace ────────────────────────────────────────────────────────────────

export async function getWorkspace(wsId: string): Promise<Workspace | null> {
  return getJson<Workspace>(wsKey(wsId))
}

export async function workspaceForLicense(licenseKey: string): Promise<Workspace | null> {
  return workspaceForLicenseHash(licenseHash(licenseKey))
}

/** Workspace owning a license hash (sha256 of the key) — no key needed. */
export async function workspaceForLicenseHash(hash: string): Promise<Workspace | null> {
  if (!hash) return null
  const wsId = await cmd(['GET', wsByLicKey(hash)])
  if (typeof wsId !== 'string' || !wsId) return null
  return getWorkspace(wsId)
}

type WorkspaceLicense = {
  licenseKey: string
  renewsAt?: string | null
  endsAt?: string | null
}

export async function getWorkspaceLicense(wsId: string): Promise<WorkspaceLicense | null> {
  const raw = await cmd(['GET', wsLicKey(wsId)])
  if (typeof raw !== 'string' || !raw) return null
  try {
    const parsed = JSON.parse(decryptAtRest(raw))
    const licenseKey = typeof parsed?.licenseKey === 'string' ? parsed.licenseKey : ''
    if (!licenseKey) return null
    return {
      licenseKey,
      renewsAt: parsed.renewsAt ?? null,
      endsAt: parsed.endsAt ?? null,
    }
  } catch {
    return null
  }
}

function defaultWorkspaceName(licenseKey: string): string {
  // "Business workspace" is dull but honest; the owner renames it immediately.
  return 'Business workspace'
}

/**
 * Create the workspace for a verified Business licence. Idempotent: the
 * `ws:by-lic` mapping is written with NX, so two tab activations can never
 * create two workspaces for the same key.
 */
export async function createWorkspace(
  licenseKey: string,
  options: { name?: string; email?: string | null; renewsAt?: string | null; endsAt?: string | null } = {},
): Promise<Workspace> {
  const hash = licenseHash(licenseKey)
  const existingId = await cmd(['GET', wsByLicKey(hash)])
  if (typeof existingId === 'string' && existingId) {
    const existing = await getWorkspace(existingId)
    if (existing) return existing
  }

  const wsId = newId(8)
  const claimed = await cmd(['SET', wsByLicKey(hash), wsId, 'NX'])
  if (claimed !== 'OK') {
    const winner = await cmd(['GET', wsByLicKey(hash)])
    const existing = typeof winner === 'string' ? await getWorkspace(winner) : null
    if (existing) return existing
    throw createError({ statusCode: 500, message: 'Could not create the workspace. Please try again.' })
  }

  const createdAt = Math.floor(Date.now() / 1000)
  const workspace: Workspace = {
    id: wsId,
    name: (options.name || '').trim() || defaultWorkspaceName(licenseKey),
    plan: 'business',
    status: 'active',
    createdAt,
    renewsAt: options.renewsAt ?? null,
    endsAt: options.endsAt ?? null,
    licCheckedAt: createdAt,
    settings: { whiteLabel: false },
  }

  await setJson(wsKey(wsId), workspace)
  await cmd([
    'SET',
    wsLicKey(wsId),
    encryptAtRest(JSON.stringify({
      licenseKey,
      renewsAt: options.renewsAt ?? null,
      endsAt: options.endsAt ?? null,
    })),
  ])

  // The owner is a member record too, so the member list is complete and the
  // audit feed always has an actor. Owner auth still comes from tsn_pro.
  const ownerId = newId()
  const owner: Member = {
    id: ownerId,
    email: options.email ?? null,
    name: 'Owner',
    role: 'owner',
    status: 'active',
    createdAt: workspace.createdAt,
    lastSeenAt: workspace.createdAt,
    createdBy: null,
  }
  await setJson(wsMemberKey(wsId, ownerId), owner)
  await cmd(['SADD', wsMembersKey(wsId), ownerId])
  await audit(wsId, { e: 'workspace.created', actor: { id: ownerId, name: 'Owner', role: 'owner' }, meta: { name: workspace.name } })
  return workspace
}

export async function updateWorkspace(wsId: string, patch: Partial<Pick<Workspace, 'name' | 'status' | 'graceUntil' | 'renewsAt' | 'endsAt' | 'licCheckedAt'>> & { whiteLabel?: boolean; logo?: string | null; policy?: WorkspacePolicy }): Promise<Workspace | null> {
  const workspace = await getWorkspace(wsId)
  if (!workspace) return null
  const next: Workspace = {
    ...workspace,
    ...(patch.name !== undefined ? { name: patch.name } : {}),
    ...(patch.status !== undefined ? { status: patch.status } : {}),
    ...(patch.graceUntil !== undefined ? { graceUntil: patch.graceUntil } : {}),
    ...(patch.renewsAt !== undefined ? { renewsAt: patch.renewsAt } : {}),
    ...(patch.endsAt !== undefined ? { endsAt: patch.endsAt } : {}),
    ...(patch.licCheckedAt !== undefined ? { licCheckedAt: patch.licCheckedAt } : {}),
    settings: {
      ...workspace.settings,
      ...(patch.whiteLabel !== undefined ? { whiteLabel: !!patch.whiteLabel } : {}),
      ...(patch.logo !== undefined ? { logo: patch.logo } : {}),
      ...(patch.policy !== undefined ? { policy: patch.policy } : {}),
    },
  }
  await setJson(wsKey(wsId), next)
  return next
}

/** Owner session for a Business key — returns the workspace it belongs to. */
export async function ownerWorkspace(licenseKey: string): Promise<{ workspace: Workspace; member: Member | null } | null> {
  const workspace = await workspaceForLicense(licenseKey)
  if (!workspace) return null
  const members = await listMembers(workspace.id)
  return { workspace, member: members.find((m) => m.role === 'owner') || null }
}

// ── Members ──────────────────────────────────────────────────────────────────

export async function listMembers(wsId: string): Promise<Member[]> {
  const ids = await cmd(['SMEMBERS', wsMembersKey(wsId)])
  const list: string[] = Array.isArray(ids) ? ids : []
  if (!list.length) return []
  const keys = list.map((id) => wsMemberKey(wsId, id))
  const raw = await cmd(['MGET', ...keys])
  const out: Member[] = []
  for (const entry of Array.isArray(raw) ? raw : []) {
    if (typeof entry !== 'string' || !entry) continue
    try {
      const member = JSON.parse(entry) as Member
      if (member && member.status === 'active') out.push(member)
    } catch {}
  }
  return out.sort((a, b) => a.createdAt - b.createdAt)
}

export async function getMember(wsId: string, memberId: string): Promise<Member | null> {
  return getJson<Member>(wsMemberKey(wsId, memberId))
}

export async function memberCount(wsId: string): Promise<number> {
  const count = await cmd(['SCARD', wsMembersKey(wsId)])
  return Number(count) || 0
}

export async function addMember(
  wsId: string,
  input: { name: string; email?: string | null; role?: Exclude<Role, 'owner'>; createdBy?: string | null },
): Promise<Member> {
  const now = Math.floor(Date.now() / 1000)
  const member: Member = {
    id: newId(),
    email: input.email ? input.email.trim().toLowerCase() : null,
    name: (input.name || '').trim().slice(0, 80) || 'Member',
    role: input.role === 'admin' ? 'admin' : 'member',
    status: 'active',
    createdAt: now,
    lastSeenAt: now,
    createdBy: input.createdBy ?? null,
  }
  await setJson(wsMemberKey(wsId, member.id), member)
  await cmd(['SADD', wsMembersKey(wsId), member.id])
  return member
}

export async function setMemberDomains(
  wsId: string,
  memberId: string,
  domains: string[] | null,
): Promise<Member | null> {
  const member = await getMember(wsId, memberId)
  if (!member) return null
  const next: Member = { ...member }
  if (domains === null) delete next.domainAccess
  else next.domainAccess = [...new Set(domains)].slice(0, DOMAIN_LIMIT)
  await setJson(wsMemberKey(wsId, memberId), next)
  return next
}

export async function setMemberRole(wsId: string, memberId: string, role: Exclude<Role, 'owner'>): Promise<Member | null> {
  const member = await getMember(wsId, memberId)
  if (!member || member.role === 'owner') return null
  const next: Member = { ...member, role: role === 'admin' ? 'admin' : 'member' }
  await setJson(wsMemberKey(wsId, memberId), next)
  return next
}

export async function removeMember(wsId: string, memberId: string): Promise<Member | null> {
  const member = await getMember(wsId, memberId)
  if (!member || member.role === 'owner') return null
  await cmd(['DEL', wsMemberKey(wsId, memberId)])
  await cmd(['SREM', wsMembersKey(wsId), memberId])
  return member
}

/** Member record whose email matches (case-insensitive), if any. */
export async function findMemberByEmail(wsId: string, email: string): Promise<Member | null> {
  const target = email.trim().toLowerCase()
  if (!target) return null
  const members = await listMembers(wsId)
  return members.find((m) => (m.email || '').toLowerCase() === target) || null
}

// ── Invites ──────────────────────────────────────────────────────────────────

export async function pendingInvites(wsId: string): Promise<Invite[]> {
  const now = Math.floor(Date.now() / 1000)
  const tokens = await cmd(['ZRANGEBYSCORE', wsInvitesKey(wsId), String(now), '+inf'])
  const list: string[] = Array.isArray(tokens) ? tokens : []
  if (!list.length) return []
  const raw = await cmd(['MGET', ...list.map((t) => inviteKey(t))])
  const out: Invite[] = []
  for (const entry of Array.isArray(raw) ? raw : []) {
    if (typeof entry !== 'string' || !entry) continue
    try {
      const invite = JSON.parse(entry) as Invite
      if (invite && invite.expiresAt > now) out.push(invite)
    } catch {}
  }
  return out.sort((a, b) => a.createdAt - b.createdAt)
}

export async function pendingInviteCount(wsId: string): Promise<number> {
  const now = Math.floor(Date.now() / 1000)
  const count = await cmd(['ZCOUNT', wsInvitesKey(wsId), String(now), '+inf'])
  return Number(count) || 0
}

export async function createInvite(
  wsId: string,
  input: { email?: string | null; role?: Exclude<Role, 'owner'>; createdBy: string },
): Promise<Invite> {
  const now = Math.floor(Date.now() / 1000)
  const token = randomBytes(24).toString('base64url')
  const invite: Invite = {
    token,
    wsId,
    email: input.email ? input.email.trim().toLowerCase() : null,
    role: input.role === 'admin' ? 'admin' : 'member',
    createdBy: input.createdBy,
    createdAt: now,
    expiresAt: now + INVITE_TTL,
  }
  await setJson(inviteKey(token), invite, INVITE_TTL)
  await cmd(['ZADD', wsInvitesKey(wsId), String(invite.expiresAt), token])
  await cmd(['EXPIRE', wsInvitesKey(wsId), String(INVITE_TTL)])
  return invite
}

export async function getInvite(token: string): Promise<Invite | null> {
  if (!token) return null
  const invite = await getJson<Invite>(inviteKey(token))
  if (!invite || invite.expiresAt <= Math.floor(Date.now() / 1000)) return null
  return invite
}

export async function revokeInvite(wsId: string, token: string): Promise<void> {
  await cmd(['DEL', inviteKey(token)])
  await cmd(['ZREM', wsInvitesKey(wsId), token])
}

export async function consumeInvite(wsId: string, token: string): Promise<void> {
  await revokeInvite(wsId, token)
}

export function inviteUrl(event: any, token: string): string {
  const proto = getRequestHeader(event, 'x-forwarded-proto') || 'https'
  const host = getRequestHeader(event, 'host') || 'www.textsharenow.com'
  return `${proto}://${host}/join?token=${encodeURIComponent(token)}`
}

// ── Audit (metadata only, never content) ─────────────────────────────────────

/**
 * Resolve which custom domain a new share/transfer should use.
 *
 * - A requested host is validated (active + owned by this licence).
 * - Plain members are limited to their allocated hosts; admins/owner are not.
 * - With no request, use the workspace default when allowed, else the first
 *   active allocated host. Returns null for "no custom domain".
 */
export async function resolveShareDomain(options: {
  config: UpstashConfig
  licenseKey: string
  memberId?: string | null
  role?: Role | null
  wsId?: string | null
  requested?: unknown
}): Promise<string | null> {
  const config = options.config
  const ownerHash = licenseHash(options.licenseKey)
  const requested = typeof options.requested === 'string' ? options.requested.trim().toLowerCase() : ''

  let access: string[] | undefined
  if (options.memberId && options.role === 'member' && options.wsId) {
    const member = await getMember(options.wsId, options.memberId)
    access = member?.domainAccess
  }

  if (requested) {
    const record = await getDomainRecord(config, requested)
    if (!record || record.owner !== ownerHash || record.status !== 'active') {
      throw createError({ statusCode: 422, message: 'That custom domain is not active in this workspace.' })
    }
    if (access !== undefined && !access.includes(requested)) {
      throw createError({ statusCode: 403, message: 'Your workspace has not given you that domain.' })
    }
    return requested
  }

  if (access !== undefined) {
    if (!access.length) return null
    const active = await getActiveDomainForOwner(config, ownerHash)
    if (active && access.includes(active.host)) return active.host
    for (const host of access) {
      const record = await getDomainRecord(config, host)
      if (record?.owner === ownerHash && record.status === 'active') return host
    }
    return null
  }

  const active = await getActiveDomainForOwner(config, ownerHash)
  return active?.host || null
}

export type AuditActor = { id: string; name: string; role: Role }

/** Resolve the audit actor for a share action (owner or workspace member). */
export async function auditActor(
  wsId: string,
  memberId: string | null | undefined,
  role: Role | null | undefined,
): Promise<AuditActor> {
  if (memberId) {
    const member = await getMember(wsId, memberId).catch(() => null)
    const name = member?.name && member.name !== 'Owner' ? member.name : member?.email || 'Member'
    return { id: memberId, name, role: role === 'admin' ? 'admin' : 'member' }
  }
  return { id: 'owner', name: 'Owner', role: 'owner' }
}

export type AuditEvent = {
  t: number
  e: string
  actor: AuditActor | null
  meta?: Record<string, string | number | boolean | null>
}

/**
 * Record a share event for the licence's workspace. Owner cookie sessions do
 * not carry wsId, so resolve it from the key when needed. Best-effort.
 */
export async function auditShare(
  licenseKey: string,
  wsId: string | null | undefined,
  memberId: string | null | undefined,
  role: Role | null | undefined,
  event: Pick<AuditEvent, 'e' | 'meta'>,
): Promise<void> {
  try {
    const id = wsId || (await workspaceForLicense(licenseKey))?.id
    if (!id) return
    await audit(id, { ...event, actor: await auditActor(id, memberId, role) })
  } catch {
    // Audit is a courtesy, never a blocker.
  }
}

export async function audit(wsId: string, event: Omit<AuditEvent, 't'>): Promise<void> {
  try {
    const entry: AuditEvent = { t: Math.floor(Date.now() / 1000), ...event }
    await cmd(['LPUSH', wsAuditKey(wsId), JSON.stringify(entry)])
    await cmd(['LTRIM', wsAuditKey(wsId), '0', String(AUDIT_MAX - 1)])
    await cmd(['EXPIRE', wsAuditKey(wsId), String(AUDIT_TTL)])
  } catch {
    // Audit is a courtesy, never a blocker.
  }
}

export async function listAudit(wsId: string, limit = 50): Promise<AuditEvent[]> {
  const raw = await cmd(['LRANGE', wsAuditKey(wsId), '0', String(Math.max(0, limit - 1))])
  const out: AuditEvent[] = []
  for (const entry of Array.isArray(raw) ? raw : []) {
    if (typeof entry !== 'string' || !entry) continue
    try {
      const parsed = JSON.parse(entry) as AuditEvent
      if (parsed && typeof parsed.t === 'number') out.push(parsed)
    } catch {}
  }
  return out
}

// ── Member session ───────────────────────────────────────────────────────────

export function setMemberSession(event: any, wsId: string, memberId: string): void {
  const signed = signValue(`${wsId}.${memberId}`)
  if (!signed) {
    throw createError({ statusCode: 503, message: 'Team sessions are not configured on this server.' })
  }
  setCookie(event, MEMBER_COOKIE, signed, {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    maxAge: MEMBER_SESSION_TTL,
    path: '/',
  })
}

export function clearMemberSession(event: any): void {
  deleteCookie(event, MEMBER_COOKIE, { path: '/' })
}

export function readMemberSession(event: any): { wsId: string; memberId: string } | null {
  const cookie = getCookie(event, MEMBER_COOKIE)
  if (!cookie) return null
  const value = unsignValue(cookie)
  if (!value) return null
  const parts = value.split('.')
  if (parts.length !== 2 || !parts[0] || !parts[1]) return null
  return { wsId: parts[0], memberId: parts[1] }
}

export type MemberAccess = {
  wsId: string
  memberId: string
  member: Member
  workspace: Workspace
  licenseKey: string
}

/**
 * Resolve the `tsn_member` cookie to a live member + workspace + licence key.
 * Removal is instant because the member record is re-read on every request.
 */
export async function resolveMemberAccess(event: any): Promise<MemberAccess | null> {
  const session = readMemberSession(event)
  if (!session) return null

  const member = await getMember(session.wsId, session.memberId)
  if (!member || member.status !== 'active') {
    clearMemberSession(event)
    return null
  }

  const workspace = await getWorkspace(session.wsId)
  if (!workspace) {
    clearMemberSession(event)
    return null
  }

  const licence = await getWorkspaceLicense(session.wsId)
  if (!licence) return null

  const now = Math.floor(Date.now() / 1000)
  if (now - member.lastSeenAt > LAST_SEEN_REFRESH) {
    try {
      await setJson(wsMemberKey(session.wsId, session.memberId), { ...member, lastSeenAt: now })
    } catch {}
  }

  return {
    wsId: session.wsId,
    memberId: session.memberId,
    member,
    workspace,
    licenseKey: licence.licenseKey,
  }
}

// ── Limits shown in the UI ───────────────────────────────────────────────────

export function workspaceLimits() {
  return {
    members: MEMBER_CAP,
    domains: DOMAIN_LIMIT,
  }
}
