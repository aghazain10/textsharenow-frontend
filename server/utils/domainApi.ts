/**
 * Shared helpers for the /api/pro/domain endpoints: pro-check + ownership.
 */
import { createHash } from 'node:crypto'
import { resolvePro } from './pro'

export function licHash(key: string): string {
  return createHash('sha256').update(key.trim()).digest('hex')
}

export async function requireDomainPro(event: any) {
  const resolved = await resolvePro(event)
  if (!resolved.pro || !resolved.licenseKey) {
    throw createError({ statusCode: 403, message: 'Custom domains are a Pro feature.' })
  }
  // Workspace employees: members may see the domain list, but only owners and
  // admins may mutate it. Solo Pro (no workspace) is unaffected.
  if (resolved.plan === 'business' && resolved.role === 'member') {
    throw createError({ statusCode: 403, message: 'Only workspace owners and admins can manage domains.' })
  }
  return resolved
}

/** Read-only variant for endpoints a plain member may call (domain list). */
export async function requireDomainProRead(event: any) {
  const resolved = await resolvePro(event)
  if (!resolved.pro || !resolved.licenseKey) {
    throw createError({ statusCode: 403, message: 'Custom domains are a Pro feature.' })
  }
  return resolved
}

export function publicDomain(d: {
  host: string
  status: string
  token: string
  createdAt: number
  verifiedAt?: number
  activatedAt?: number
  suspendedAt?: number
  cfValidation?: { txtName?: string; txtValue?: string } | null
  lastError?: string
}, activeHost: string | null) {
  return {
    host: d.host,
    status: d.status,
    txtName: `_tsn-verify.${d.host}`,
    txtValue: `textsharenow-verify=${d.token}`,
    // Only present when Cloudflare falls back to TXT domain control
    // validation (e.g. a hostname added by hand in its dashboard). Our own
    // hostnames use HTTP validation, so the customer adds just the CNAME.
    certTxtName: d.cfValidation?.txtName ?? null,
    certTxtValue: d.cfValidation?.txtValue ?? null,
    createdAt: d.createdAt,
    verifiedAt: d.verifiedAt ?? null,
    activatedAt: d.activatedAt ?? null,
    lastError: d.lastError ?? null,
    isDefault: activeHost === d.host,
  }
}
