# TextShareNow — Business / Team Access (workspaces)

*Plan for the team tier. Shipped: merged to `main` and deployed to production on 2026-12-09. Supersedes the "Business ~$15/mo" line in `docs/custom-domains-plan.md` §2.*

> **Implementation status: shipped.** Business team workspaces are live: workspace + member sessions + invites + Team UI + 100-member cap, attribution/scoping, shared custom domains, white-label receive pages, plan-aware storage caps, trial/lapse suspension with reactivation, and the Business card on `/pricing`. Tested locally and on staging (`textsharenow-staging`, port 3101) with a real Gumroad Business trial key. Support: info@textsharenow.com (1–2 business days). Checklist in §16 shows exactly what is done.

Context: custom domains already ship as the B2B wedge (`docs/custom-domains-plan.md`). A company that adopts `links.acme.com` needs the tool for all of its employees, not one license key passed around. That is this document.

Stack assumptions unchanged: Nuxt 4 / Nitro on Contabo (nginx → `127.0.0.1:3100`), Cloudflare in front, Upstash Redis for state, Gumroad for billing (no Stripe — not available in Pakistan), files at `files.textsharenow.com`.

---

## 1. The decision: one flat Business tier

No seat bands, no per-seat math, no upgrade ladder.

| | Free | Pro | Business |
|---|---|---|---|
| Price | $0 | $5/mo · $50/yr · $29 lifetime | **$30/mo · $300/yr** |
| Identity | none | one license key = one person | one license key = one **workspace** |
| Members | 1 | 1 | **up to 100** (custom contact above) |
| Custom domains | 0 | 1 | **5** |
| White-label receive page | no | no | **yes** |
| Audit / activity log | no | own receipts | **workspace-wide, metadata only** |
| Roles | — | — | Owner / Admin / Member |
| Pooled storage | — | 2 GB | **10 GB** (shared VPS disk) |
| Live file transfers | — | 50 | **500** |
| Support | docs | docs | docs + email |

Why flat works here:

- **Gumroad cannot do seats.** Per-seat quantity, proration and seat upgrades are not reliable on Gumroad. Flat removes the whole problem.
- **No upgrade ladder to build.** One product, one activation path, one cancellation path.
- **The buyer's mental model is "the company buys it".** A 40-person company does not want to reconcile seat counts against a card charge every month.
- **It is a wedge, not a profit centre.** OneTimeSecret charges €125/mo for comparable governance. $30 against €125 is a story, not a spreadsheet.

The cap is deliberate: 100 members is enough for the entire SMB segment we can support, and above it we want a conversation (SSO, DPA, invoicing, custom retention) rather than a self-serve checkout.

---

## 2. What the customer actually gets

The feature is a **workspace**, not a shared license key.

1. **One workspace per company.** One billing relationship, one brand, one set of domains.
2. **Employees join as members.** Each person gets their own session — never the license key.
3. **Admin control.** Add/remove people, roles, domains, branding, audit.
4. **Shared custom domains.** Every member's links are served from `links.acme.com`.
5. **White-label.** No "Powered by TextShareNow" on customer domains.
6. **Audit without content.** Admins see who created what and what happened to it — never the plaintext.

Explicitly **not** in v1: SSO/SAML/SCIM, multiple workspaces per person, per-folder permissions, member API tokens, real-time dashboards, admin access to content.

---

## 3. Competitor benchmark (as of Dec 2026)

| | OneTimeSecret |
|---|---|
| Workspace | "Organization" — owns domains, members, roles, audit |
| Roles | Owner / Admin / Member |
| Member visibility | Members see their own secrets. Admins get **no plaintext access** |
| Admin view | "Secret Activity" (Team Plus): created / opened / revealed / burned / expired + actor + timestamps |
| Invites | Email invite bound to the exact address, 7-day expiry |
| Removal | Owner removes admins/members; admin removes members only |
| Members | "Unlimited" on paid plans |
| Price | Identity Plus €35/mo · **Team Plus €125/mo** (RBAC, SSO, audit) |

We match the governance model and undercut the price by ~4×. The differentiator we keep: **audit is metadata-only, and encryption stays end-to-end.** Members' text and files are never readable by us or by their admin.

---

## 4. Architecture: one workspace identity, many member sessions

The trick that keeps this change small:

> A member session resolves to the **workspace's license key**. Everything downstream — shares, receipts, domains, storage ledger, custom codes — is already keyed by `sha256(licenseKey)`, so it becomes workspace-scoped with almost no endpoint rewrites.

```
request
  ├─ tsn_member cookie ──► wsId + memberId ──► ws record ──► workspace licenseKey ──► licHash
  ├─ tsn_pro cookie ─────► owner licenseKey ────────────────────────────────────────► licHash
  └─ Bearer <license-key> ► that key ──────────────────────────────────────────────► licHash
                                                                                       │
                                                              resolvePro / isPro ──────┘
```

- The workspace license key is stored **encrypted at rest** (`server/utils/cipher.ts`, same pattern already used for domain records). Members never see it.
- Owner keeps using the existing `tsn_pro` cookie with the **Business** license key. No new signup system, no passwords, no accounts table in the classic sense.
- `isPro()` / `resolvePro()` gain one input: "which license key does this request act as?" They stay the single source of truth for entitlements.

### Why not just share the license key?

Because then: no individual offboarding, no attribution, no seat/member counting, anyone with the key can edit domains and billing, and a leaked key is unrotatable without locking out the whole company.

---

## 5. Data model (Upstash Redis)

```text
# Workspace
ws:<wsId>                     { name, plan:'business', status, createdAt, settings{} }
ws:lic:<wsId>                 AES-GCM encrypted { licenseKey, plan, renewsAt }
ws:by-lic:<licHash>           wsId                     # owner bootstrap + lookup
ws:members:<wsId>             SET memberId
ws:member:<wsId>:<memberId>   { email, name, role, status, createdAt, lastSeenAt, createdBy }
ws:invite:<token>             { wsId, email?, role, createdBy, expiresAt, usedAt }
ws:domains:<wsId>             SET host                  # mirror of domain registry
ws:audit:<wsId>               LIST of metadata events (capped, newest first)

# Attribution on existing objects (additive fields)
share:<code>                  + creator:{ memberId, label }     # label = email or name
receipt:<code>                + memberId
receipt:member:<licHash>:<memberId>   ZSET of codes            # member's "Mine" view
receipt:owner:<licHash>               ZSET of codes            # admin "All" view (exists)
domain:<host>                 + wsId (null for personal Pro domains)
custom:member:<licHash>:<memberId>    SET of custom codes      # 20 per member
```

`wsId` is a random 12-char base32 id. `memberId` is a random 10-char id.

Existing personal Pro data is untouched: personal domains keep `owner:<licHash>`, personal receipts keep working, and a Pro user never sees the Team UI.

---

## 6. Sessions and auth

| Cookie | Contents | Lifetime | Used by |
|---|---|---|---|
| `tsn_pro` (exists) | signed license key | 30 days | solo Pro, workspace owner |
| `tsn_member` (new) | signed `wsId.memberId.issuedAt` | 60 days, sliding | employees |

Validation on every request:

1. Unsign cookie → `wsId`, `memberId`.
2. `GET ws:member:<wsId>:<memberId>` — must exist and `status === 'active'`.
3. Resolve `ws:<wsId>` → license key → `licHash`.

Removal is therefore instant: delete the member record, and the next request 401s. No session store to purge.

**Invites**

- Owner/admin creates an invite → token (32 bytes), 7-day expiry, optional email binding.
- Email goes out via `server/utils/mail.ts` (Resend). The link is also copyable from the UI.
- `GET /join?token=…` → page asks for name (and email if the invite isn't bound) → creates member record → sets `tsn_member` → redirects to `/my-shares`.
- If the invite has an email, joining requires that address (prevents forwarded-link hijacks).
- Member cookie loss = ask an admin for a new join link. No password reset machinery.

**No password, no account, no email verification loop.** This is the lightest possible auth that still supports offboarding, and it keeps the "we don't want your data" posture.

---

## 7. Entitlement resolution

Add a thin layer in `server/utils/team.ts`, used by `resolvePro`:

```ts
type Access = {
  pro: boolean
  licenseKey: string | null
  licHash: string | null
  via: 'bearer' | 'cookie' | 'member' | null
  wsId?: string
  memberId?: string
  role?: 'owner' | 'admin' | 'member'
  plan?: 'monthly' | 'annual' | 'lifetime' | 'business'
}
```

Order: Bearer → member cookie → pro cookie.

- **Member:** load member + workspace, return the workspace license key as `licenseKey`, with `plan: 'business'`, `wsId`, `memberId`, `role`. Never re-verify with Gumroad per member — the workspace's `ws:by-lic` record and the existing 24h `pro:lic:<hash>` cache cover it. A member request costs 2 Redis GETs (member + workspace), both cacheable in-process per request.
- **Owner:** unchanged path, then look up `ws:by-lic:<licHash>` to attach `wsId` + `role: 'owner'`.
- **Solo Pro:** unchanged, `wsId` undefined, no Team UI.

`isPro(event)` keeps its signature and delegates to the same resolver, so the ~30 endpoints that already call `resolvePro` need **no changes at all** — they just start seeing the workspace hash.

Money-related: a lapsed wallet = `ws.status = 'suspended'` → members get 402/403 with "workspace billing needs attention", owner gets the upgrade prompt. Never silently delete data.

---

## 8. Endpoint surface

### New

| Endpoint | Who | Purpose |
|---|---|---|
| `POST /api/team/create` | Business license (owner) | Bootstrap workspace from license key |
| `GET /api/team` | owner/admin | Workspace, plan, member counts, limits |
| `PATCH /api/team` | owner | Rename workspace, default domain, white-label toggle |
| `GET /api/team/members` | owner/admin | Member list + roles + last seen |
| `PATCH /api/team/members/[id]` | owner/admin | Change role (admin ↔ member) |
| `DELETE /api/team/members/[id]` | owner/admin | Remove (revokes instantly) |
| `POST /api/team/invites` | owner/admin | Create invite (+ email) |
| `GET /api/team/invites` | owner/admin | Pending invites |
| `DELETE /api/team/invites/[token]` | owner/admin | Revoke invite |
| `POST /api/team/join` | public + token | Accept invite, set `tsn_member` |
| `POST /api/team/leave` | member | Remove self |
| `GET /api/team/audit` | owner/admin | Metadata event feed |
| `GET /api/domain/brand` | public, custom hosts | `{ whiteLabel, name, logo? }` for `/r` |

### Changed

| File | Change |
|---|---|
| `server/utils/pro.ts` | `verifyGumroadLicense` also tries `GUMROAD_BUSINESS_PRODUCT_ID` (one product, monthly + yearly); product-aware `planHint` (see §10); `resolvePro` delegates to team resolver |
| `server/utils/proStorage.ts` | `STORAGE_CAP` / `LIVE_FILE_LIMIT` become plan-aware (export `planStorageCap(plan)`, `planLiveFiles(plan)`) |
| `server/utils/domains.ts` | `planDomainLimit('business') = 5`; domain error copy no longer says "1 domain"; record gains `wsId` |
| `server/api/share.post.ts` | stamp `creator` from access; custom-code cap per member; use workspace default domain |
| `server/api/file-share.post.ts`, `pro/upload-ticket`, `pro/transfer-ticket` | plan-aware caps |
| `server/api/pro/shares.get.ts`, `receipts.get.ts` | `?scope=mine\|all`; members forced to `mine` by creator filter |
| `server/utils/receipts.ts` | write `receipt:member:…` index + `memberId` on meta; notify the creator, not the workspace owner |
| `server/api/pro/domain/*` | owner/admin only; list scoped to workspace hash (already is, via licHash) |
| `server/api/pro/gumroad-ping.post.ts` | handle Business cancellations → schedule workspace suspension after grace |
| `server/api/pro/status.get.ts` | return `workspace: { name, role, memberCount, limits }` so the UI can render the Team tab |
| `pages/r.vue` + `components/ReceiveCode.vue` | fetch `/api/domain/brand`, hide "Powered by" when `whiteLabel` |

---

## 9. Roles and permissions

| Action | Owner | Admin | Member |
|---|---|---|---|
| Create/receive shares | ✅ | ✅ | ✅ |
| Own shares (view/edit/delete own) | ✅ | ✅ | ✅ |
| See workspace-wide shares + receipts (metadata) | ✅ | ✅ | ❌ |
| Audit feed | ✅ | ✅ | ❌ |
| Invite / remove members | ✅ | ✅ members only | ❌ |
| Promote to admin | ✅ | ❌ | ❌ |
| Domains (add/verify/remove/default) | ✅ | ✅ | ❌ |
| White-label + branding | ✅ | ❌ | ❌ |
| Billing / change license / delete workspace | ✅ | ❌ | ❌ |
| Transfer ownership | ✅ | ❌ | ❌ |

Guard helper: `requireRole(event, ['owner','admin'])` in `server/utils/team.ts`, called at the top of every Team/domain/billing handler.

Rules mirrored from OneTimeSecret: nobody can be invited as owner; nobody can remove the owner; admins cannot remove other admins; members can remove themselves.

---

## 10. Billing — Gumroad only

### Products to create (you, in Gumroad)

| Product | Type | Price | License keys |
|---|---|---|---|
| TextShareNow Business | recurring membership (monthly **and** yearly enabled) | $30/mo · $300/yr | ✅ on |

One product, like Pro: the buyer picks monthly or yearly on the same
Gumroad product, and the purchase's recurrence says which they bought.

Env:

```dotenv
GUMROAD_BUSINESS_PRODUCT_ID=...
BUSINESS_MEMBER_CAP=100
BUSINESS_DOMAIN_LIMIT=5
BUSINESS_STORAGE_CAP=10737418240    # 10 GB
BUSINESS_LIVE_FILES=500
```

### ⚠️ Plan detection must stay product-aware

`detectPlan()` in `server/utils/pro.ts` infers annual vs monthly from **price** (`>= 2000` cents ⇒ annual). A $30/mo Business key (3000 cents) would be misread as annual.

Fix: `verifyAgainstProduct(..., 'business')` passes a `planHint`, so every Business key resolves to the `business` plan regardless of price. Monthly-vs-yearly for the renewal date comes from the purchase's own `recurrence` field. Price heuristics stay only as a fallback for the two legacy Pro products.

### Lifecycle

- **Activate:** owner pastes the Business key on `/pricing` → same `POST /api/pro/activate` → detects Business → creates workspace → `/team` unlocked.
- **Renew:** Gumroad renews the same license key. Existing 24h cache + janitor tick already handle this; nothing to build.
- **Cancel:** `subscription_cancelled_at` → access ends at the next verification (no grace yet). A future `subscription_ended_at` is honoured until that date, then `ws.status = 'suspended'`. Members are never deleted; domains are never removed; data stays.
- **Refund:** Gumroad refund → key invalid → workspace suspended at next verification (≤24h). `gumroad-ping` can make it instant.
- **Monthly → annual:** buy annual, then in-app "attach new license key" (owner only). Same workspace, same members, same domains. Old key's renewal is the customer's to cancel in Gumroad. (Cheap version: support does it. Ship the in-app path only if it's trivial.)

### Trial / refund policy (decided)

- **7-day free trial on the Business product** (Gumroad-native trial, card collected at checkout, same as Pro). The license key is issued at trial start, so a company can evaluate members, custom domains and white-label immediately. Apply the trial to the product so it covers both monthly and yearly.
- **No refunds.** All sales are final once the trial converts. Say so on `/pricing` and on each Gumroad product page; the trial is the evaluation window.
- **Lapse handling is built:** Gumroad marks a trial that never converts as failed/ended/cancelled → the verifier rejects the key, the workspace flips to `suspended`, and the owner/member UIs explain the billing lapse instead of showing a generic upgrade card. Data is never deleted.
- Cancelling a paid plan ends access immediately (`subscription_cancelled_at` is treated as invalid). A future `subscription_ended_at` is honoured until that date.

---

## 11. Limits and enforcement

| Limit | Value | Enforced where |
|---|---|---|
| Members (active + pending invites) | 100 | invite create + join |
| Custom domains | 5 | `planDomainLimit` |
| Storage (pooled) | 10 GB | upload/transfer tickets |
| Live file transfers | 500 | upload/transfer tickets |
| Custom codes | 20 **per member** | `share.post` |
| Text size | existing Pro cap | unchanged |
| >100 members | contact form / `support@` | UI shows "Talk to us" |

**Downgrade/lapse never deletes.** Over-limit workspaces go read-only for *new* members/domains; existing ones keep working through grace. Deletions are only ever owner-initiated.

**Fair use.** $30 for 100 members is $0.30/person, so the guard rails are the caps above plus ToS wording against resale. Rate limits should key off the **member workspace** (not client IP) so a 40-person office behind one NAT doesn't trip the existing per-IP limits.

### About the storage cap: it is not a purchase

Files already live on the Contabo disk (the VPS has 72 GB total, ~61 GB free today, and hosts eight other projects). Business storage therefore costs **$0 marginal** — no R2, no S3, no new service.

The cap exists for two reasons that have nothing to do with money:

1. **Abuse isolation.** Without a cap, a single $30 workspace could upload until the disk fills and take down every site on that VPS, including ours and your clients'. 10 GB × 100 members is still ~100 MB per person, which is plenty for text and normal file transfers.
2. **Predictability.** It tells us when it's time to either raise the price or move bytes to object storage — a decision we make *after* the disk is actually filling, not before the first customer.

Add a disk-usage alert (warn at 60%, page at 80%). If we ever pass that, options in order of cost: attach a block volume to the Contabo box, then move the files service to R2/B2. Neither is a v1 task.

---

## 12. UI

### `/team` (new page, or a tab in `/my-shares`)

Visible only when `status.workspace` exists.

- Header: workspace name, plan badge, **"37 of 100 members"**, renews date.
- Members table: name, email, role, last active, remove. Invite button.
- Pending invites: email/link, expiry, revoke, copy link.
- Domains: link to the existing `DomainPanel`, now showing 5 slots and `x of 5 used`.
- Branding: white-label toggle (owner), workspace display name.
- Audit: recent events, filter by member, "Mine / All" toggle.
- Billing: plan, renewal, "Manage on Gumroad", "Attach new license key".

### Member experience

`/my-shares` unchanged except: the dashboard is scoped to their own shares, and the header shows the workspace name instead of "Pro". No Team tab.

### `/join?token=…`

Centered card, no site nav: workspace name + logo-less, name field, "Join workspace". Error states: expired, already used, wrong email.

### Receive page on customer domains

`pages/r.vue` fetches `GET /api/domain/brand` (cached 5 min, allowed by the host jail) and hides "Powered by TextShareNow" when `whiteLabel` is true. Falls back to showing it on any error — fail branded, not broken.

---

## 13. Emails (Resend, `server/utils/mail.ts`)

| Trigger | To | Content |
|---|---|---|
| Invite created | invitee (if email bound) | Join link, workspace name, inviter, 7-day expiry |
| Invite accepted | owner + admins | "X joined Y" |
| Member removed | removed member | "You no longer have access to Y" |
| Share read (existing) | **creator**, not workspace owner | unchanged content, corrected recipient |
| Billing lapse | owner | Grace period notice + link |

All fail-quiet, as today. `EMAIL_SENDING=disabled` mutes everything.

---

## 14. Security & abuse checklist

- [ ] Member cookie is HMAC-signed (`PRO_SECRET`-derived), httpOnly, Secure, SameSite=Lax.
- [ ] Member session re-checked against the member record on **every** request (instant revocation).
- [ ] Workspace license key never leaves the server; never in a member response, log, or email.
- [ ] Role check on every mutating Team/domain/billing route (not just in the UI).
- [ ] Invite tokens: 32 bytes, single use, 7-day expiry, email-bound when provided.
- [ ] Join + invite endpoints rate-limited per IP and per workspace.
- [ ] `ws:by-lic` uniqueness enforced (`SET NX`) so one license can't bootstrap two workspaces.
- [ ] Audit is append-only and metadata-only: creator, timestamps, opens/reads/downloads, status. No IPs, no user agents, no content, no codes? (codes are fine — they're not secrets by themselves; decide: include code, exclude content).
- [ ] Admin cannot read member content — no endpoint returns plaintext without the receive secret, by construction.
- [ ] Removing the last admin is blocked (workspace can't become orphaned).
- [ ] Owner transfer requires the owner's explicit action.
- [ ] Domain records gain `wsId`; personal domains keep `wsId: null` (no migration).

---

## 15. Cost model

| Item | Cost |
|---|---|
| Redis (Upstash) | existing plan; team adds a few keys per workspace |
| Storage | **$0** — files stay on the existing Contabo disk |
| Cloudflare for SaaS | **$0 for now** — first 100 hostnames free; the cap only starts to bind at ~20 workspaces |
| Resend | negligible (invite/removal mail) |

**Net new infrastructure spend for v1: $0.** The only real resource is VPS disk, which we monitor. Cloudflare's $0.10/host/mo and any object storage are decisions for when the customer count makes them worth paying for — not now, and not before the first Business sale.

At $30/mo, one workspace covers a year of hosting costs for this feature many times over.

---

## 16. Phases and checklist

### Phase 0 — Decisions (this doc)
- [x] One flat tier, $30/mo · $300/yr, 100 members
- [x] Gumroad only
- [x] One workspace per company
- [ ] Storage/live-file caps, refund policy, support address signed off

### Phase 1 — Workspace core (~5–7 days)
- [x] `server/utils/team.ts`: workspace CRUD, member records, invite tokens, `requireRole`
- [x] `server/utils/session.ts` + `team.ts`: sign/verify `tsn_member`, resolve member → workspace key
- [x] `resolvePro` delegates to the resolver; `pro:lic` cache reused; no per-member Gumroad calls
- [x] `POST /api/team/create` on Business activation; `ws:by-lic` NX
- [x] Invite + join + member list/remove/role endpoints
- [x] `/team` page: members, invites, counters
- [x] 100-member cap (active + pending)
- [x] `status.get` returns workspace block; header shows workspace name

### Phase 2 — Roles + attribution (~3–4 days)
- [x] `creator` stamped on shares, receipts, requests, transfers
- [x] `receipt:member:<licHash>:<memberId>` index; `?scope=mine|all`
- [x] Members forced to `mine`; admins get `all`
- [x] Domain/billing endpoints owner/admin gated
- [ ] Notification emails route to the creator

### Phase 3 — Domains + white-label (~3–4 days)
- [x] `planDomainLimit('business') = 5`; UI shows slots and usage
- [x] Workspace default domain (members inherit the workspace's active domain via the shared license hash)
- [x] `GET /api/domain/brand` + `/r` white-label toggle (host-jailed, 5-min cache)
- [x] Domain panel role-gated, workspace-scoped
- [x] Verify the host jail still allows only `/r` + brand + receive APIs

### Phase 4 — Billing (~3–4 days)
- [x] Business product ID in env; product-aware `detectPlan`
- [x] Workspace bootstrap on activation; re-activation reactivates a suspended workspace
- [x] Suspension + reactivation on lapse (`subscription_ended_at` enforced, negative cache, throttled 15-min member recheck)
- [x] `gumroad-ping` instant suspension on refund/dispute/ended (14-day grace still optional/open)
- [x] Plan-aware storage/file caps (10 GB / 500 for Business)
- [x] `/pricing` Business card + monthly/annual checkout links

### Phase 5 — Hardening + launch (~2–3 days)
- [x] Rate limits keyed by member/license for authenticated traffic, not IP
- [x] Tests: revocation, expired invite, wrong-email join, seat cap, role escalation attempts (manual, local against real Redis)
- [x] Docs: team setup, invites, roles, domains, white-label, audit, offboarding, DPA blurb (`docs/team-access-guide.md`)
- [x] `/terms` + `/privacy` updates for member emails/roles/audit
- [ ] Staging end-to-end with a real Gumroad key
- [ ] Prod deploy + verify with a real domain

Rough total: **3–4 weeks** of focused work. Phases 1–2 alone are sellable manually to a design partner.

---

## 17. Open items (what I need from you)

1. **Gumroad product** — create one Business membership, enable both monthly and yearly, license keys on, send the product ID + one 100%-off test license key.
2. **Caps signed off** — 100 members · 5 domains · 10 GB (VPS disk) · 500 live files · 20 custom codes/member.
3. **Refund policy** — 7-day money-back (recommended) vs none.
4. **Support address** — `support@textsharenow.com`? Response-time promise?
5. **White-label v1** — hide "Powered by" + workspace name only (recommended), logo upload in v1.1.
6. **Cloudflare overage** — no action needed now (free to 100 hostnames ≈ 20 workspaces). Revisit only when we get there.
7. **Test resources** — one subdomain you control (e.g. `team.organicaprico.com`) and 2–3 test mailboxes.
8. **Launch shape** — self-serve, with 2–3 friendly companies onboarded first to catch gaps. Confirm.
