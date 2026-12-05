# TextShareNow — Custom Domains ("branded links")

*Plan for the custom-domain feature: customers bring `links.acme.com`, and links they create are served from it. Status of this doc: proposal for review — nothing here is built yet.*

Context: replaces the "Vercel setup" assumption in `docs/new-paid-features-plan.md` (§2, item 6). The stack is now Nuxt 4 / Nitro on the Contabo VPS (nginx → `127.0.0.1:3100`), Cloudflare in front (Full strict, Origin CA cert for `textsharenow.com` + `*.textsharenow.com`), Upstash Redis for state, Gumroad for Pro, files at `files.textsharenow.com` (DNS-only, unchanged).

---

## 1. What "custom domain" means here (v1 scope)

- A Pro user adds **one** domain (e.g. `links.acme.com`) in My Shares.
- After verification + TLS issuance, links they create in the tool use that host: `https://links.acme.com/r?code=Q7K2M` (and `/r?fcode=…`, `/r?tcode=…` for files/transfers).
- The custom host serves **only** the retrieval experience (`/r` + the minimal JSON APIs the receive flow calls). Share *creation* only ever happens on textsharenow.com — the custom host is read-only, so we never need auth cookies, sessions, or Pro checks on customer infrastructure we don't control.
- "Powered by TextShareNow" stays in the footer on Pro/Lifetime. Removing it (+ logo/accent color) is the Business tier (§4).
- QR codes and "send by email" automatically use the custom link, since both already render from the URL string the app builds.

### Non-goals for v1

- Apex domains are **not** supported unless the customer's DNS supports CNAME flattening / ALIAS / ANAME (CNAME is a hard requirement; apex caveats are documented in the UI).
- No email sending from the customer domain (SPF/DKIM alignment is a separate project).
- No full custom-code *per domain* namespacing — codes stay globally unique, domain only controls where the link lives.
- No wildcard `*.customer.com` — one hostname per domain slot.
- No file bytes proxied through our app (keep the files service on its own host, see §7).

---

## 2. Gating decision: paid (Pro), not freemium

**Recommendation: custom domains are a paid Pro feature. Never free. Free users get nothing new.**

Specific structure:

| Plan | Price | Domains | Branding |
|---|---|---|---|
| Free | $0 | 0 | — |
| **Pro** ($5/mo, $50/yr) | subscription | **1 custom domain**, share links served from it, "Powered by TextShareNow" footer kept | subtle |
| **Lifetime** ($29 one-time) | one-time | **1 custom domain** (same as Pro) | same |
| **Business** (new, ~$15/mo or $150/yr) *(launch with v1 or immediately after)* | subscription | **5 domains**, white-label (no TSN footer, custom accent color, custom logo, custom "Powered by" slot), priority support | full |

Why this and not freemium:

1. **Competitor gap without giving it away.** OneTimeSecret gives 1 custom domain away free and charges €35/mo for multiples + branding. Our differentiation is files + receipts + MCP; we don't need to buy adoption of this feature with free hosting — we need it to *close* Pro sales. A free domain is a permanent a-la-carte subsidy (support cost, abuse surface, ~$0.10/mo CF fee per host after the first 100) with no upgrade lever attached to it.
2. **The audience is price-sensitive but Pro is already $5.** "Your own `links.acme.com`" is exactly the kind of thing that makes a $5 decision feel cheap — it's the single strongest B2B-ish value signal we can add for a feature users can't get free elsewhere. Free devalues it.
3. **B2B willingness to pay is real; free trains "expected."** We want the upgrade path to be Pro → Business (more domains + white-label), not Free → Pro. One free domain undercuts both.
4. **Abuse economics.** Custom domains materially raise phishing/impersonation risk surface (a verified-domain link looks trustworthy). A payment step (even $5) is a lightweight but real filter; free makes us a target for scaled abuse with zero friction.

The freemium-ish compromises that *are* worth it:

- The existing **7-day trial** covers domain setup (trial ⇒ domain active, then suspends if not converted — see §6). That is the "try before you buy" without a free tier.
- A **"1 domain included"** framing inside Pro (vs. "sold separately") preserves the generous feeling that drives conversion.
- Consider a **launch promo**: first 100 Pro subscriptions keep 2 domains forever ("Founding" badge). Cheap goodwill, measurable conversion lift.
- Optional later, if conversion stalls: offer a **14-day per-domain trial** from the pricing page, or a **$2/mo domain add-on** for non-Pro users — but do not ship this by default.

Anti-goal to state explicitly in copy: **no free custom domains, ever.** The free tier already sells the product via word of mouth; this feature must monetize the segments that actually have a brand.

Pricing-page / plan copy impact: Pro feature list gains "Use your own domain for share links (1 included)", compare table row, and a Business tier mention. Lifetime FAQ updated.

---

## 3. Customer flow (v1)

All inside **My Shares → "Custom domain"** panel (Pro/Lifetime gated; non-Pro sees the upsell state):

1. **Add domain.** Enter `links.acme.com`. Client-side validation; server checks: valid hostname, not on our denylist (`textsharenow.com`, IP literals, `localhost`, public-suffix list apex like `co.uk` without a label? — allow them, they're valid hosts), not already registered to another license, per-license count < limit for their plan.
2. **Verify ownership.** Server generates `tsn-verify=<32-hex>` TXT record. We check via DNS-over-HTTPS (e.g. `https://cloudflare-dns.com/dns-query?name=...`) on demand ("Check now") and via a cron re-check every 15 min while pending. Show exact record name/value + copy buttons. (Requiring the TXT proves control *before* we ever issue a cert or proxy anything for them.)
3. **Issue TLS + activate.** On TXT match, server calls Cloudflare for SaaS API to create the custom hostname (or, fallback mode, triggers certbot — §5). Poll status until `active`. Typical: <1 min after DNS is correct; propagate as "Waiting for certificate…" with no user action.
4. **Activate for links.** Toggle "Use this domain for new links" (default on after activation). All subsequently created shares (and API/MCP-created shares — §8) embed the domain.
5. **Manage.** Status page (pending / verifying / active / cert pending / suspended / error with reason), "open link tester", replace (delete + re-add), remove domain. Email on the three transitions that matter: activated, suspended (abuse/non-renewal), failed for >24h.

Link lifetime behavior if Pro lapses / domain removed / suspended:

- **Grace (30 days):** host stays configured but serves a minimal branded interstitial: "This link belongs to a TextShareNow Pro customer whose plan lapsed — the file/text may still exist. Upgrade to restore: <button>." This is a re-engagement screen, not a data leak: it does **not** serve the secret.
- After 30 days (or immediately on "delete"): custom hostname removed from Cloudflare, DNS instructions shown as stale, domain record `deleted`. Existing shares remain readable on the canonical `www.textsharenow.com` link (nothing is deleted from Redis).
- Re-subscribing restores the domain instantly (record kept with status `suspended`, cert re-used or re-issued automatically).

---

## 4. Architecture

### 4.1 TLS + DNS: Cloudflare for SaaS (recommended)

We cannot issue per-customer certs reliably on the VPS without root-from-the-app (certbot + nginx reload per domain = fragile, and a bad regex breaks *every* site on the box). Cloudflare for SaaS does this natively and we already terminate TLS at Cloudflare:

- Create one **fallback origin** hostname in our zone, e.g. `custom.textsharenow.com` → A 207.180.206.89, **proxied** (orange cloud). This is the CNAME target customers point at.
- Route 53-style setup inside our CF zone: enable **Custom Hostnames** (Free plan includes 100 custom hostnames; then $0.10/hostname/mo — a 1,000-domain install costs us $90/mo, easily covered by Pro revenue; verify current pricing before launch).
- Set the SaaS **Custom Origin** to `207.180.206.89` with **SNI `textsharenow.com`** (available on the free tier per the published plans table). This makes CF→origin TLS validate against our existing Origin CA cert without adding per-customer certs to the VPS.
- Customer CNAMs `links.acme.com` → `custom.textsharenow.com`. Customer traffic: browser → CF edge (CF terminates TLS for `links.acme.com` using an auto-issued LE cert) → CF → our nginx/Nitro with `Host: links.acme.com`, SNI `textsharenow.com`. Full-strict end to end. Zero per-domain work on the VPS.
- Cert renewal, issuance retries, CAA handling, and DDoS/WAF on the customer hostname: all Cloudflare. This is the part that makes "easy now" true.

**Account requirements to confirm up front:** API token with Zone → Custom Hostnames:Edit + DNS:Read on the zone; store as `CLOUDFLARE_API_TOKEN` (env, like the others). Also confirm the plan includes Custom Hostnames (Free plans currently do, 100 hostnames included).

**Fallback (only if SaaS is unavailable to us):** on-host issuance — `certbot certonly --webroot -w /var/www/certbot -d <host> --deploy-hook "nginx -s reload"` executed by a root-owned systemd path-unit or a tiny privileged helper watching a Redis queue; app never gets root. More moving parts, certbot rate limits (50 certs/week/registered domain is fine since customer domains vary, but renewals of 100+ certs/year each get messy), and our nginx gains a per-customer conf include dir. Do not choose this unless SaaS falls through.

Apex domains: not supported in v1 (CNAME-only); if customer insists and their DNS supports it (CF CNAME flattening, Route53 ANAME, etc.), it works unchanged — we just don't promise it.

### 4.2 nginx

One new catch-all vhost (added *after* the existing ones, nothing else touched):

```nginx
# Catch-all for customer custom domains (anything not matched above).
server {
    listen 443 ssl default_server;
    listen [::]:443 ssl default_server;
    server_name _;
    ssl_certificate     /etc/ssl/textsharenow/origin.pem;   # covers SNI textsharenow.com
    ssl_certificate_key /etc/ssl/textsharenow/origin.key;
    ssl_protocols TLSv1.2 TLSv1.3;

    location / {
        proxy_pass http://127.0.0.1:3100;
        proxy_set_header Host $host;          # critical: Nitro needs the customer host
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $remote_addr;
        proxy_set_header X-Forwarded-Proto https;
        proxy_set_header X-Forwarded-Host $host;
        include /etc/nginx/snippets/cloudflare-realip.conf;
    }
}
```

- Remove/adjust the existing `default_server` semantics carefully — currently no default_server is declared, so nginx defaults to the first server block (`textsharenow.com` 308 redirect). The new catch-all must take precedence only for unknown Hosts; known names keep matching their explicit blocks. Set `default_server` on this new block only and leave the rest untouched, then `nginx -t && systemctl reload nginx`.
- HTTP→HTTPS redirect for unknown hosts: add a matching `listen 80 default_server` block → 308 to `https://$host$request_uri` (mirrors existing style).
- Proxy `/.well-known/` to the app: Cloudflare validates each custom hostname over HTTP at `/.well-known/acme-challenge/<token>`, and our middleware serves that token from the domain record. Without this location, validation loops (the catch-all's `location /` would 302 it).

### 4.3 Nitro host awareness

New `server/middleware/host.ts` (runs in the Nitro node-server for every request):

1. Read `Host` header, lowercase, strip port. If it's a main host (`textsharenow.com`, `www.textsharenow.com`, `next.textsharenow.com`, localhost) → set `event.context.site = 'main'`, next().
2. Else look up `domain:<host>` in Upstash (cached in-process 60 s, max ~500 entries).
   - Found and `status === 'active'` → `event.context.customDomain = { host, owner: licHash, branding }`.
   - Found and suspended/grace → serve the interstitial (see §3, for allowed paths only).
   - Not found → `421 Misdirected Request` with a short branded error page. **Never** fall through to the marketing site (prevents customer domains being used as a phishing skin for *us* and avoids duplicate content).
3. **Route jail** for custom hosts — allow only:
   - `GET /r`, `/r` (prerendered receive page; it reads query params client-side — no server data needed),
   - static assets `/_nuxt/*`, `/favicon*`, `/logo*.svg` etc. (Nitro serves them fine),
   - `GET /api/share/:code`, `GET /api/share/:code/meta`, `POST /api/share/:code/open`, `GET/POST .../open` style read-only verbs,
   - If files stay on the files host (see §7): nothing else needed — `fetch()` goes cross-origin to `files.textsharenow.com` and `/api/files/...` not required.
   - **Everything else → 302 to `https://www.textsharenow.com`** (or 404). No `/api/share` (creation), no `/api/pro/*`, no `/my-shares`, no admin/SEO pages.
4. Add headers: `X-Robots-Tag: noindex, nofollow` (never index customer mirrors), no GA/Mediavine injection (Nitro only includes those from nuxt.config head — must strip for custom hosts via a head transform or by making GA conditional on `useRequestEvent().node.req.headers.host`. Simplest: a Nitro plugin/`app.head` computed that drops scripts when host is custom — verify GA isn't firing from the prerendered `/r` HTML on custom hosts. The prerendered HTML is static, so it WILL contain the GA script tag — accept it but neutralize via CSP? Simpler: accept GA loading, or add a tiny inline script on custom hosts that no-ops `gtag`? Decision: **v1 keeps the tags but strips them by CSP-blocking on custom hosts**: `Content-Security-Policy: script-src 'self' 'unsafe-inline'` without the GA origins → GA never loads, no cookie concerns. Clean.)
5. CSP on custom hosts should otherwise be as tight or tighter than main site; keep default deny where feasible. Verify E2E `#k=` fragment flows still work (fragment never hits server — unaffected).

Share payload changes (`server/api/share.post.ts`):

- After Pro resolution, look up the owner's default active domain (`domain:active:<licHash>` → hostname, 60 s cache). If set (and not suspended), tag the stored payload with `d: "<host>"` and return `url` in the JSON response: `{ code, ttl, url }`. Non-tag columns stay backward compatible (old payloads have no `d`).
- **Read path** (`server/api/share/[code].get.ts` + `[code]/open.post.ts` + `meta.get.ts`): when request host is a custom domain, require `payload.d === host`; otherwise 404 (same error shape as "not found" — no oracle). On main hosts, no change (main domain resolves everything, including tagged shares — this is what lets the *sender* test their own link and is needed for support).
- Transfer/transfer-file reads live on the files service — see §7.
- The client link builder: replace `${window.location.origin}/r?...` in `SendText.vue`, `SendFile.vue` (and the QR generators use the same string) with the server-returned `url` when present, falling back to current behavior. `SendText.vue` already reads `res.code`; add `res.url`.
- API/MCP (`developers.vue` flows): the API already returns `{ code, ttl }`; add `url` for Pro owners with an active domain. MCP/agents get branded links for free.

### 4.4 Redis data model (all keys under existing Upstash)

```
domain:{host}             STRING  JSON {
                              v:1, owner: <licHash>, status: "pending_txt"
                                            | "pending_cert" | "active"
                                            | "suspended" | "deleted",
                              txtToken: "tsn-verify=…", createdAt, verifiedAt?,
                              activatedAt?, plan: "pro"|"lifetime"|"business",
                              branding: { name?, logoUrl?, accent?, poweredBy: true },
                              failCount, lastError?, suspendedReason? }
                          (no TTL — lifetime of domain; rely on explicit delete)
domain:by-owner:{licHash} SET     {host…}        (cap 5; v1 UI enforces 1)
domain:active:{licHash}   STRING  host           (which domain new links use; absent = none)
domain:lock:{host}        STRING  NX 30s         (serialize verify/activate races)
domain:pend:{host}        (implicit via status + createdAt; janitor expires stale pendings >7d)
share payload             JSON gains optional d: "links.acme.com"
```

No changes to existing keys; everything is additive. `pro:fu:*`, receipts, owners — untouched. Receipt/dashboard needs **no schema change**; "custom domain" can be shown as a tag derived from the owner's domain list at render time.

### 4.5 Branded serving on the custom host

Minimal is the safe choice. `/r` on the custom host:

- Same receive UI, but the header/footer marks are replaced: no TSN logo; footer reads "Securely sent via TextShareNow" + link (Pro/Lifetime), or nothing + custom logo (Business, via `branding.logoUrl` — must be https, we proxy-render in an `<img>` with `onerror` fallback, no server-side fetch of the logo to avoid SSRF — just an `<img>` tag rendered client-side).
- `branding.accent` (hex, validated) applied as CSS var on that host only.
- `<title>` = "You've received a secure message" (never TSN SEO text) + `noindex`.
- OG tags: generic/neutral; never the secret content.
- 404s and expired links keep the same look (no "This domain is misconfigured!" leaking stack info).

### 4.6 Admin/ops

- Health: extend `/healthz` with `customDomains: { active, pending, suspended }` counts (cheap — `SCAN` is not OK; instead keep a `domain:stats` hash updated on transitions).
- A cron (systemd timer on the VPS, every 15 min, hitting a `POST /api/internal/domains/tick` protected by a shared secret header): re-checks pending verifications, polls CF cert status, suspends lapsed-Pro domains (check entitlement via the same `resolvePro` logic — needs the license key, which we only have as hash… so store `licenseKeyEncrypted`? No: store `encryptedKey` using the same at-rest cipher, or simpler: re-verify on a schedule using the notify email? We can't call Gumroad without the key. **Decision:** store the license key **encrypted at rest** (AES-256-GCM via `CONTENT_ENCRYPTION_KEY`, like share payloads) in the domain record — it is the only way to re-check entitlement server-side later, and it's the same trust level as the share data we encrypt. Alternative: flip the domain reactively when `/api/pro/status` or any Pro endpoint notices the license is dead (lazy suspension on next API call) + nightly tick that needs the key → go with encrypted key; document it; on account deletion, purge.
- Abuse: report link → `report.textsharenow.com` page + email; on confirmed abuse, set `status: suspended` (kills serving, keeps record), notify owner, log for legal. Terms update covers this.

---

## 5. Entitlement & limits (how the gate is enforced)

- Single choke point: `resolvePro()` already exists; add `getDomainEntitlement(licHash)` = derived from `plan` on the domain rows + count. Enforced in: domain create (count check), share creation (pick active domain), and the files-service CORS path (§7).
- Pro or Lifetime ⇒ 1 domain. Business ⇒ 5 + white-label. Free ⇒ 0. (Trial = Pro.)
- Lapse: domain → `suspended` (30-day grace → delete). No silent data deletion; share payloads stay readable on www host forever.
- Downgrade (Business → Pro): extra domains beyond 1 → oldest-activated hosts suspended with email.

## 6. Phases

| Phase | Deliverable | Est. |
|---|---|---|
| 0 | Decision + pricing/copy changes on pricing page; CF for SaaS enabled in zone; `custom.textsharenow.com` fallback origin; API token in vault; staging proof on `next.textsharenow.com` (add `next2.textsharenow.com` as a test customer domain) | 0.5–1 day |
| 1 | `server/middleware/host.ts` + 421/interstitial + route jail + CSP override; nginx catch-all; deployed to staging, curl matrix of hosts | 1 day |
| 2 | Redis model + `server/utils/domains.ts` + `/api/pro/domain` (add/verify/list/delete/default) with txt verification via DoH + CF custom-hostname create/poll; encrypted key storage | 2 days |
| 3 | Share tagging (`d`), server-built `url`, client link swap in `SendText/SendFile` + QR/email/API/MCP, read-path host check, receive flow E2E tests | 1–1.5 days |
| 4 | My Shares "Custom domain" panel: states, DNS instructions (with copy buttons), activate/toggle/delete, suspended banner; pricing page + ProModal/modal copy; FAQ; interstitial page component | 1.5–2 days |
| 5 | `/api/internal/domains/tick` cron (systemd timer + `tick` shared secret): re-verify pendings, suspend lapsed, delete after 30 d; abuse report flow + terms/pricing copy; GA4 events (`domain_*`) | 1 day |
| 6 | White-label (Business): branding fields, logo upload (customer-hosted URL), accent color, hide TSN, no-GA confirmation; tier plumbing; $15/mo Gumroad product | 1–2 days |
| 7 | Files-service CORS allowlist (or `/api/files-proxy`) — see open questions; transfer support on custom host; QA matrix; staged rollout to 5 beta customers | 1 day |

Total ≈ **8–10 working days** solo including QA. Phases 0–4 are the minimum lovable feature; 5 is required before GA (abuse + lapse); 6–7 can trail by a release.

Rollout: staging-only → internal dogfood (your own domain) → 5–10 friendly Pro users → GA. Each stage gated on: cert issuance < 5 min, share round-trip on custom host, receive on mobile, lapse→suspend→restore drill.

## 7. Files & CORS — decision needed

Retrieval from a custom host calls `https://files.textsharenow.com` cross-origin (HEAD/GET/XHR). If the files service currently sends `Access-Control-Allow-Origin: *` (likely, since www already differs), ship as-is. If it echoes an allowlist, do one of:

- **(preferred)** Files service reads the same `domain:*` set from Upstash (it can use a read-only token or a tiny `allowed-origins` endpoint on the Nitro side with a shared secret, cached 60 s).
- or proxy file reads through the custom host (`/f/<token>` → Nitro → files service). Streams fine but doubles bandwidth through nginx/Nitro and complicates ranges/zips; only if (1) is impossible.

`HEAD /download/:code` and `fetch()` both need the header; simple GETs via `<a>`/`window.location` do not. Verify with a HAR from staging.

## 8. Security & abuse checklist

- Verify TXT **before** CNAME ever resolves to us; refuse activation otherwise → blocks hijacking random third-party domains.
- No cookies/session on custom hosts; `tsn_*` cookies are `SameSite=Lax` + we never read them there.
- `X-Robots-Tag: noindex` everywhere on custom hosts; `robots.txt` disallow on the host (serve per-host, since prerendered `/robots.txt` is static — handle in middleware).
- Referrer-Policy `no-referrer` on custom hosts (don't leak the customer's secret URL to TSN analytics; we have none there anyway).
- Rate limits on verification endpoint (5/h per license) and on domain add (3 attempts/day) to stop TXT brute-force/oracle games.
- No user HTML on custom host; logo is a bare `<img src>`; accent is regex-validated `#rrggbb`.
- CSP: `default-src 'self'; img-src 'self' https: data:; connect-src 'self'` (+ wasm-unsafe-eval only if the file crypto needs it — it runs client-side on `/r`, keep `'wasm-unsafe-eval'` if required, verify).
- Terms/ToS: customer domain must not be a registered brand they don't own, single-tenant use, right to suspend for abuse; abuse@ mailbox + ticket flow.
- Notify: customer-domain owners can't see each other; `domain:` keys are not exposed via any API listing (only owner sees own).

## 9. Cost model

- Cloudflare custom hostnames: 100 included free, then $0.10/host/mo. 100 active domains ≈ **$0** incremental; 500 domains ≈ $40/mo vs. $2,500 MRR on Pro — noise.
- Cert issuance/renewal: free (LE via CF).
- VPS: unchanged (a few extra requests; no stored bytes — file bytes stay on files host).
- Support: the real cost — mitigate with (a) clear DNS docs, (b) 1-domain Living FAQ, (c) suspend-don't-delete, (d) "Check now" button so customers self-serve the 95% case.
- Gumroad: no change.

## 10. Open questions for you

1. **Business tier now or later?** Recommend launching Pro (1 domain) first, Business 2–4 weeks later once demand signals exist.
2. **Should the free plan get `you.textsharenow.com` subdomain branding?** Adds squatting/moderation burden; recommend **no** for v1, revisit with data.
3. **Lifetime gets 1 domain forever?** Recommended yes (goodwill, near-zero marginal cost) — or cap lifetime domains to preserve future LTV, your call.
4. **Files CORS**: confirm how the files service sets `Access-Control-Allow-Origin` today; that decides §7 scope.
5. **DNS-provider UX**: include copy-paste records for Cloudflare/Namecheap/GoDaddy/Route53, or keep generic "add a CNAME" + checker? Recommend the former — support tickets will demand it.
6. **Should custom-domain links show "Powered by TextShareNow" on Pro?** Recommend yes (it's the viral hook); removable only on Business.
7. **Encrypted license key at rest** for re-entitlement checks (§4.6) — accept, or instead suspend domains only when the owner next hits any Pro endpoint? (Lazy suspension = simpler, but a lapsed customer's links keep working indefinitely.)

## 11. Marketing angle (when it ships)

- Pricing page: new row + Pro bullet "Use your own domain for share links — `links.you.com`".
- Comparison vs OneTimeSecret gets a new column edge: files + receipts on your domain.
- Launch post: "Why we don't give the domain away free (support honesty + why $5 is still cheaper than your logo on a flyer)". B2B audiences respond to that transparency.
- Demo asset: 30s screen recording — add domain → 4 minutes → link on customer domain → colleague opens branded link.
- Track: `domain_setup_started → verified → activated → first_share_created`. Gate any free-plan temptation on these numbers being healthy within 60 days of GA.

---

## 12. Implementation status & ops runbook (Dec 2026)

Built and tested on **staging** (`textsharenow-staging`, `next.textsharenow.com`, port 3101) from branch `feat/custom-domains`. **Production unchanged.**

### What was built

- `server/middleware/host.ts` — host jail: unknown → 421 (dynamic routes), pending → 503 interstitial, suspended → 503 interstitial, active → only `/r`, hashed assets, and read-only share/transfer APIs (everything else 404/302→www). Security headers on custom hosts (noindex, Referrer-Policy, CSP without GA).
- `server/utils/domains.ts` + `server/utils/cloudflare.ts` — domain registry in Redis (`domain:*`), TXT ownership check via DoH, optional Cloudflare-for-SaaS automation (HTTP validation served by our own middleware at `/.well-known/acme-challenge/*` so customers only add one TXT + one CNAME; a third TXT is surfaced automatically only if Cloudflare falls back to TXT validation).
- API (all Pro-gated): `GET/POST /api/pro/domain`, `POST /api/pro/domain/verify`, `POST /api/pro/domain/default`, `DELETE /api/pro/domain/[host]`, internal janitor `POST /api/internal/domains/tick` (license re-check; suspends lapsed domains; 30-day purge).
- Shares created while a domain is the default get tagged (`domain:shares:<host>`); read endpoints refuse codes not bound to the requesting host; owners with an active domain as default get `url` in the create response (QR/email/copy all use it).
- Client guard in `nuxt.config.ts` head script: on any non-main host, non-`/r` paths bounce to www before the app renders, and GA is disabled via `ga-disable-G-PXW7CX14YN`.
- UI: `DomainPanel` in My Shares (add → TXT + CNAME instructions → verify → set default/remove), pricing/ProModal copy (1 domain included in Pro + Lifetime).

### Environment flags

| Var | Where | Purpose |
|---|---|---|
| `CUSTOM_DOMAINS_ENABLED` | prod `.env` when going live | master kill-switch; when unset everything above returns 404/421 |
| `CLOUDFLARE_API_TOKEN` | prod `.env` | Custom Hostnames scope (SSL/Certificates:Edit) |
| `CLOUDFLARE_ZONE_ID` | prod `.env` | zone id for textsharenow.com |
| `INTERNAL_TICK_SECRET` | prod `.env` | guards `/api/internal/domains/tick`; call via cron every 15–60 min |
| `CUSTOM_DOMAINS_INSECURE_SKIP_VERIFICATION` | **staging only** | bypasses TXT/TLS checks for E2E tests; never set in prod |

### Still required before launch (in order)

1. ~~nginx catch-all~~ **done (prod).** `/etc/nginx/sites-available/textsharenow-custom.conf` is the 443 catch-all (`server_name _ sni.textsharenow.com`); it proxies only `/.well-known/`, `/r`, `/_nuxt/`, the read-only share/transfer APIs and icons, and 302s everything else to www. Other vhosts untouched.
2. ~~Cloudflare for SaaS~~ **done (prod).** Fallback origin `custom.textsharenow.com` (A → 207.180.206.89, proxied, Active); `sni.textsharenow.com` (DNS-only) is the per-hostname custom origin; `CLOUDFLARE_API_TOKEN`/`CLOUDFLARE_ZONE_ID` in prod `.env`.
3. ~~Enable + cron~~ **done (prod).** `CUSTOM_DOMAINS_ENABLED=1`, real `INTERNAL_TICK_SECRET`, cron every 30 min; the tick auto-advances pending domains and auto-activates once the edge certificate is live.
4. ~~Merge + deploy~~ **done.** Feature lives on `main`; `deploy.sh` release pipeline.
5. **Customer steps are now two DNS records only:** TXT `_tsn-verify.<host>` + CNAME `<host>` → `custom.textsharenow.com` (DNS-only). Cloudflare issues TLS over HTTP validation, so no `_acme-challenge` record is needed. The panel shows a third TXT row automatically only if a hostname was created with TXT validation.
6. Rollback: remove `CUSTOM_DOMAINS_ENABLED` (everything 421/404s) or redeploy previous release.

### Known limits / accepted trade-offs
- File bytes flow from `files.textsharenow.com`; if it enforces a CORS allowlist, custom hosts must be added there (or traffic proxied). Verify with a HAR once a real customer domain exists.
- Transfer receipts (`/api/transfers/:code/open`) are open on custom hosts by design.
- Static pages on custom hosts are blocked at the nginx catch-all (302→www) before they reach Nitro; the client guard is a second layer.
- Suspended domains rely on the janitor (cron) to take effect within its interval.
- `.env.staging` mirrors prod secrets; staging writes hit the same Upstash instance — test data must use `*.example.*` hosts and be purged after testing.
