/**
 * POST /api/pro/activate
 * Body: { licenseKey: string }
 * Response: { ok: true }
 *
 * Verifies a Gumroad license key and stores the signed pro session cookie.
 * 422 — key invalid / refunded / subscription inactive (definitive answer)
 * 502 — Gumroad unreachable (retryable)
 * 429 — more than 5 attempts per minute per IP
 */
import { verifyGumroadLicense, setProSession, maskEmail, activateWorkspaceForLicense } from '../../utils/pro'
import { createWorkspace } from '../../utils/team'

export default defineEventHandler(async (event) => {
  const config = useRuntimeConfig()
  const body = await readBody(event)
  const licenseKey = typeof body?.licenseKey === 'string' ? body.licenseKey.trim() : ''

  if (!licenseKey) {
    throw createError({ statusCode: 422, message: 'Enter your license key to activate Pro.' })
  }

  // Rate limit — 5 activation attempts per minute per IP
  const ip = getRequestHeader(event, 'x-forwarded-for') || 'unknown'
  const rateKey = `rate:pro-activate:${ip}`
  const rateRes = await fetch(config.UPSTASH_REDIS_REST_URL, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${config.UPSTASH_REDIS_REST_TOKEN}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(['INCR', rateKey]),
  })
  const rate = await rateRes.json()
  await fetch(config.UPSTASH_REDIS_REST_URL, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${config.UPSTASH_REDIS_REST_TOKEN}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(['EXPIRE', rateKey, 60]),
  })
  if (rate.result > 5) {
    throw createError({ statusCode: 429, message: 'Too many attempts. Please wait a minute and try again.' })
  }

  const check = await verifyGumroadLicense(licenseKey)
  if (!check.valid) {
    throw createError({
      statusCode: check.networkError ? 502 : 422,
      message: check.message,
    })
  }

  await setProSession(event, licenseKey, {
    email: check.email,
    plan: check.plan,
    renewsAt: check.renewsAt,
    endsAt: check.endsAt,
    subscriptionId: check.subscriptionId,
  })

  // A Business key is a workspace: create it on first activation so the Team
  // tab is live immediately. Idempotent, and never blocks the activation.
  let workspace: { id: string; name: string } | null = null
  if (check.plan === 'business') {
    try {
      const ws = await createWorkspace(licenseKey, {
        email: check.email ?? null,
        renewsAt: check.renewsAt ?? null,
        endsAt: check.endsAt ?? null,
      })
      // Reactivate a suspended workspace on re-subscription.
      await activateWorkspaceForLicense(licenseKey, check)
      workspace = { id: ws.id, name: ws.name }
    } catch {
      // The Team page offers "Set up workspace" as a fallback.
    }
  }

  return {
    ok: true,
    plan: check.plan ?? null,
    email: maskEmail(check.email),
    renewsAt: check.renewsAt ?? null,
    endsAt: check.endsAt ?? null,
    workspace,
  }
})
