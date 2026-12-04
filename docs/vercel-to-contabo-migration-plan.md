# TextShareNow — Vercel → Contabo VPS migration plan

> Status: **completed 2026-12-04** — see “Implementation status” below for what actually shipped.  
> Scope: move the Nuxt frontend + server API from Vercel to the existing Contabo VPS, keep Cloudflare in front, and leave the files service and every other website on the VPS untouched.

---

## 0. One-page summary

**Recommended architecture**

```
Browser
  │  HTTPS / HTTP3
  ▼
Cloudflare  (DNS, TLS, WAF, CDN — stays exactly where it is)
  │  HTTPS (Full strict)
  ▼
nginx on Contabo  (new vhost: www.textsharenow.com + apex → www redirect)
  │  http://127.0.0.1:3100
  ▼
Nitro node-server  (Nuxt 4 app, PM2 process `textsharenow`)
  ├── Upstash Redis        (external — unchanged)
  ├── Gumroad / Resend / GA4 (external — unchanged)
  └── https://files.textsharenow.com (existing files service — unchanged)
```

**Why this is low-risk**

- The app is **stateless**. All persistent state is in Upstash Redis (and the files service). There is no database or file storage on Vercel to migrate.
- The domain and Cloudflare account stay the same. Cutover is just changing the **origin IP** behind Cloudflare, so it is near-instant and equally fast to roll back.
- `.output/nitro.json` already says `preset: "node-server"`. The repo is already built for a plain Node server; Vercel just happens to run it.
- The files subdomain (`files.textsharenow.com`) is **DNS-only** and already served by nginx on the VPS. It does not move and does not need to change.

**Estimated effort:** ~1–2 working days, spread over a week:

| Phase | Time |
|---|---|
| Preflight + decisions | 1–2 h |
| Small code cleanup (remove Vercel Analytics, add health check, commit pnpm config) | 1–2 h |
| VPS setup + staging deploy | 2–4 h |
| Staging tests | 2–4 h |
| Cutover + monitoring | 1–2 h |
| Cleanup / Vercel cancellation | 1 h |

**Biggest risks (details in §3)**

1. Copying `CONTENT_ENCRYPTION_KEY` incorrectly would make existing encrypted shares unreadable.
2. Changing/rotating `PRO_SECRET` or the Upstash token would invalidate existing Pro cookies.
3. `FILES_DELETE_SECRET` must match the files service’s `TSN_DELETE_SECRET`.
4. Without Cloudflare real-IP handling, every visitor would appear to come from a Cloudflare edge IP and share rate limits.
5. `pnpm-workspace.yaml` is currently **untracked** but needed by pnpm 12 to approve `esbuild`/`@parcel/watcher` build scripts. It must be committed before deploying.
6. Cloudflare must be set to **Full (strict)**, not Flexible, or the HTTP→HTTPS redirect can loop.
7. Do not touch the existing nginx vhosts or global nginx config. Add one new file, run `nginx -t`, then `reload` (not `restart`).

---

## Implementation status (2026-12-04)

Completed and live. Deviations from the original plan:

- **Process manager:** used the existing `deploy` user and PM2 daemon
  (`pm2-deploy.service`) instead of creating a dedicated user + systemd unit.
  The app is process `textsharenow` on `127.0.0.1:3100`, deployed as release
  directories under `/var/www/textsharenow/releases` with a `current` symlink.
- **Staging:** `next.textsharenow.com` is an nginx vhost with HTTP basic auth,
  proxying to PM2 process `textsharenow-staging` on `127.0.0.1:3101`. Staging
  uses `/var/www/textsharenow/.env.staging` with `EMAIL_SENDING=disabled`.
- **TLS:** Cloudflare Origin CA certificate for `textsharenow.com` +
  `*.textsharenow.com`, installed at `/etc/ssl/textsharenow/`, SSL mode
  **Full (strict)**.
- **DNS cutover (proxied):** apex `A` and `www` `A` now point to
  `207.180.206.89`; `next` `A` also points there. `files.textsharenow.com`
  remains **DNS-only** and untouched.
- **Rollback records (Vercel, proxied):** apex `A 216.198.79.1`; `www` `CNAME
  e535db8d5b73a10d.vercel-dns-017.com`.
- **Vercel Analytics** removed; GA4 kept. `vercel.json` may be deleted once the
  new origin has been stable for a while.
- **Secrets:** `FILES_DELETE_SECRET` copied from the files service
  `TSN_DELETE_SECRET`; lifetime Gumroad product ID
  `BBWKvKq7wz93pm5xvc_2JQ==`; Resend key recreated for the VPS.
- **Verified after cutover:** all main pages, `/healthz`, `/api/stats`, text
  share create/read, free image upload/download through the files service,
  CORS preflight for `https://www.textsharenow.com`, real client IP in nginx
  logs, security headers, apex → `www` 308, HTTP → HTTPS 308, Cloudflare cache
  purge.

---

## 1. What moves, what stays

| Component | Current | After migration |
|---|---|---|
| Nuxt SSR frontend + `/api/*` | Vercel (Hobby/free) | Contabo VPS, Nitro node-server on `127.0.0.1:3100` |
| Prerendered pages (`/`, `/blog`, `/tools`, …) | Vercel edge cache | Served by Nitro from `.output/public` |
| Upstash Redis | Upstash | **Unchanged** (external) |
| Gumroad license verification + ping | Gumroad → `www.textsharenow.com` | Same domain, new origin; webhook URL unchanged |
| Resend email | Resend | **Unchanged** |
| GA4 / Mediavine / AdSense | Browser scripts | **Unchanged** |
| Vercel Analytics | Vercel-only | **Removed** (GA4 already covers analytics) |
| `files.textsharenow.com` files service | Contabo VPS, nginx, DNS-only | **Unchanged** |
| Cloudflare DNS/proxy/WAF | Cloudflare | **Unchanged** except `www` + apex origin records |
| Other websites on the VPS | nginx/PHP/MySQL/etc. | **Untouched** (see §7) |

### Known facts from the live checks (2026-12-04)

- `www.textsharenow.com` and `textsharenow.com` are **proxied by Cloudflare**; apex returns `308` to `https://www.textsharenow.com<path>`.
- `files.textsharenow.com` resolves directly to **207.180.206.89** and returns `Server: nginx/1.24.0 (Ubuntu)`. This is the same Contabo VPS that will host the frontend.
- `www` returns Vercel cache headers (`x-vercel-cache: HIT`); Cloudflare itself reports `cf-cache-status: DYNAMIC` for HTML, so there is no “Cache Everything” rule on HTML today.
- The repo uses Nuxt `4.3.1`, Node `24.18.0`, pnpm `12.16.1`, lockfile `9.0`.
- Production build output is already `node-server` (`.output/nitro.json`).
- `pnpm-workspace.yaml` is untracked and contains the `allowBuilds` entries for `esbuild` and `@parcel/watcher`.

---

## 2. Decisions to confirm before execution

Recommended defaults are in bold.

| Decision | Recommendation | Why |
|---|---|---|
| Reverse proxy | **Use the existing nginx 1.24** | Already serving the files service; adding a vhost is the least invasive option. |
| Origin TLS | **Cloudflare Origin CA** for `textsharenow.com` + `*.textsharenow.com` | 15-year cert, trusted by Cloudflare Full (strict), no certbot interaction with other vhosts. Let’s Encrypt is an alternative if you ever need DNS-only/`next` access without Cloudflare. |
| Staging hostname | **`next.textsharenow.com`**, proxied + basic auth/Cloudflare Access + `noindex` | Lets you test the real Cloudflare path before touching `www`. |
| Files subdomain | **Keep DNS-only, do not proxy** | Cloudflare Free caps request bodies at 100 MB and has short origin timeouts; files already works direct. Do not change it. |
| Deploy method | **Manual release script on the VPS first**; GitHub Actions later | Fewer moving parts for cutover. The script builds into a new release directory and flips a symlink. |
| Redis | **Keep Upstash for now** | Zero data migration. Revisit self-hosting Redis only after the frontend is stable. |
| Canonical host | **Keep `www` canonical**, apex 308 → `www` | Matches current behavior and all canonical/SEO tags. |
| Vercel Analytics | **Remove** | It only works on Vercel; GA4 is already installed. |
| Node install | **Isolated under `/opt/textsharenow`** | Do not change the system-wide `node` binary used by other sites. |

If any of these are wrong, adjust the relevant section before running commands.

---

## 3. Non-negotiable data/secret invariants

Copy these **exactly** from the current Vercel production environment. Do not rotate them during the migration.

| Variable | Why it must match |
|---|---|
| `CONTENT_ENCRYPTION_KEY` | AES-256-GCM key for encrypted-at-rest shares. If it changes, existing standard/API/MCP shares cannot be decrypted. |
| `UPSTASH_REDIS_REST_URL` / `UPSTASH_REDIS_REST_TOKEN` | All shares, Pro cache, rate limits, tickets, receipts live there. Changing the token also changes the derived `PRO_SECRET` (see next row). |
| `PRO_SECRET` | If currently set, copy exactly. If currently unset, **leave it unset**; the app derives it as `sha256("tsn-pro:" + Upstash token)`. Changing it logs out every Pro user. |
| `FILES_DELETE_SECRET` | Must equal the files service’s `TSN_DELETE_SECRET`; otherwise dashboard deletes/signed callbacks fail. |
| `GUMROAD_PING_SECRET` | Must match the Ping URL configured in Gumroad (`?secret=...`). |
| `GUMROAD_PRODUCT_ID`, `GUMROAD_LIFETIME_PRODUCT_ID` | License verification would fail for existing products. |
| `RESEND_API_KEY`, `EMAIL_FROM`, `EMAIL_SENDING` | Email notifications/activation emails. |
| `GA4_MEASUREMENT_ID`, `GA4_API_SECRET` | Server-side GA4 events. |
| `NUXT_PUBLIC_FILES_API_URL` | `https://files.textsharenow.com`. |
| `NUXT_PUBLIC_API_BASE` | **Empty** in production, so the browser calls the same origin. Do not point it at `www` on the VPS. |
| `NODE_ENV` | Must be `production`; otherwise Pro cookies are not marked `Secure`. |

**Parity check without printing secrets** — run on the old `.env` and the new env file and compare the hashes:

```bash
for k in CONTENT_ENCRYPTION_KEY UPSTASH_REDIS_REST_URL UPSTASH_REDIS_REST_TOKEN \
         PRO_SECRET FILES_DELETE_SECRET GUMROAD_PING_SECRET \
         GUMROAD_PRODUCT_ID GUMROAD_LIFETIME_PRODUCT_ID \
         RESEND_API_KEY GA4_API_SECRET; do
  printf '%-32s ' "$k"
  grep -E "^${k}=" /path/to/env | sha256sum | cut -c1-12
done
```

The local `.env` also contains `PADDLE_*` values, but the current code uses Gumroad. Do **not** migrate unused Paddle secrets unless you confirm they are still needed.

**Pre-cutover proof test:** create a standard (non-E2E) text share and activate a Pro license **on Vercel**, then after cutover retrieve that share and call `/api/pro/status`. Both must still work with the same secrets. This is the best end-to-end check that the encryption key and cookie secret survived.

---

## 4. Phase 0 — Preflight discovery (read-only)

Run these on the VPS and record the output. Do not change anything yet.

```bash
# Host + capacity
uname -a
cat /etc/os-release
nproc
free -h
df -h /
uptime

# Existing web stack — snapshot before any change
nginx -v
sudo nginx -T > /root/nginx-before-$(date +%F).txt
sudo ls -la /etc/nginx/sites-enabled/
sudo ss -ltnp | grep -E ':(80|443|3000|3100|8000|8080)\b' || true
systemctl list-units --type=service --state=running --no-pager

# Node/pnpm currently on the host (do not replace system-wide)
node -v 2>/dev/null || true
which node 2>/dev/null || true
pnpm -v 2>/dev/null || true

# Certificates and ACME state
sudo certbot certificates 2>/dev/null || true
sudo ls -la /etc/letsencrypt/live 2>/dev/null || true

# Files service (read-only; note the service name and env paths)
sudo systemctl list-units --type=service --all | grep -iE 'file|tsn|nuxt|node' || true
sudo ls -la /var/lib/filesvc 2>/dev/null | head
```

Also record from the **Cloudflare dashboard** (screenshot or notes):

- DNS records for `www`, `@` (apex), and any `AAAA` records. Note type, content, proxy status, TTL.
- SSL/TLS mode (must be **Full (strict)**).
- Edge Certificates: Always Use HTTPS, HSTS, Minimum TLS.
- Speed: Rocket Loader (must be **off**), Brotli.
- Security: Bot Fight Mode / Under Attack (preserve current state; do not enable new challenges during migration).
- Cache Rules / Page Rules, especially anything like “Cache Everything”.
- Origin Server → whether Authenticated Origin Pulls is enabled.
- Any WAF rules that affect `/api/*`, `/go/*`, or server-to-server callbacks.

Record from **Vercel**:

```bash
# If the Vercel CLI is available and logged in:
vercel env pull .env.vercel.production --environment=production
```

- The exact DNS target currently used by Vercel (A record `76.76.21.21` or CNAME `cname.vercel-dns.com`). **You will need this for rollback.** Do not rely on `dig` — it only shows Cloudflare proxy IPs.
- The production deployment URL (`*.vercel.app`) and a note that it stays live during the transition.
- Any Vercel Analytics reports you want to keep.

Record from the **files service**:

- Its systemd service name and env file.
- `NITRO_API_BASE` / equivalent callback base (should be `https://www.textsharenow.com`).
- `TSN_DELETE_SECRET` (compare hash with the frontend’s `FILES_DELETE_SECRET`).
- CORS allowlist (does it include only `https://www.textsharenow.com`? If so, staging uploads need a temporary addition).
- Whether `client_max_body_size` is global or per-vhost (do not change it for this migration).

**Go/no-go to continue:** nginx is healthy, port `3100` is free, the VPS has enough RAM/disk, and the Cloudflare/Vercel DNS values are recorded.

---

## 5. Phase 1 — Small code changes (do before the final build)

These are cleanup/portability changes, not business-logic changes.

### 5.1 Remove Vercel Analytics

- `app.vue` — remove `import { Analytics } from "@vercel/analytics/nuxt"` and `<Analytics />`.
- `composables/useAnalytics.js` — remove `import { track as vercelTrack } from "@vercel/analytics"` and the `vercelTrack(...)` call in `trackEvent`. Keep all GA4 calls.
- `package.json` — remove `@vercel/analytics`; run `pnpm install` to update `pnpm-lock.yaml`.
- `pages/privacy.vue` — remove the two Vercel Analytics sentences (around lines 108 and 116). Keep the GA4 and AdSense text.
- `public/llms.txt` — change:
  - `Analytics: Vercel Analytics` → `Analytics: Google Analytics 4`
  - `Deployment: Vercel-compatible` → `Deployment: self-hosted on a Contabo VPS behind Cloudflare`
- Grep until clean: `grep -RIn --exclude-dir=node_modules --exclude-dir=.git --exclude-dir=.nuxt --exclude-dir=.output vercel .`
  (Historical docs under `docs/` may keep references; the active code/config should not.)

### 5.2 Commit the pnpm build-script approvals

`pnpm-workspace.yaml` is currently untracked:

```yaml
allowBuilds:
  '@parcel/watcher': true
  esbuild: true
```

Commit it. Without it, a fresh `pnpm install` on the VPS can skip the `esbuild`/`@parcel/watcher` build scripts and the Nuxt build may fail.

Do **not** commit the untracked `protonvpn-stable-release_1.0.10_all.deb`.

### 5.3 Make the build target explicit

In `nuxt.config.ts`, add `preset: "node-server"` to the existing `nitro` block:

```ts
nitro: {
  preset: "node-server",
  prerender: {
    ignore: ["/go", "/go/**"],
  },
},
```

This prevents Vercel auto-detection from ever influencing the build again.

### 5.4 Add a health endpoint

Create `server/routes/healthz.get.ts`:

```ts
export default defineEventHandler((event) => {
  setHeader(event, "Cache-Control", "no-store");
  return { ok: true };
});
```

Use it for the deploy script, systemd checks, and uptime monitoring. It deliberately does not touch Redis.

### 5.5 Pin the toolchain (recommended)

- `.nvmrc` already says `24.18.0`.
- Add `"packageManager": "pnpm@12.16.1"` to `package.json` so a future machine uses the same pnpm.
- Optionally add a `start` script: `"start": "node .output/server/index.mjs"` (systemd still calls Node directly).

### 5.6 Add deploy files to the repo (recommended)

Create a `deploy/` directory containing:

- `textsharenow.service` — the systemd unit from §6.5.
- `nginx-textsharenow.conf` — the vhost from §6.6 (as a template; do not include real cert paths if you prefer to fill them in on the server).
- `deploy.sh` — the release script from §8.
- `update-cloudflare-realip.sh` — regenerates the Cloudflare IP snippet.

This keeps the infrastructure reviewable and reproducible. Do not put secrets in the repo.

### 5.7 Keep `vercel.json` until after cutover

It is harmless once the app is off Vercel. Delete it in the cleanup phase, after the VPS has been stable for a few days. This keeps rollback simple.

---

## 6. Phase 2 — VPS setup (isolation-first)

> Everything below is additive: one new user, one new app directory, one new systemd unit, one new nginx vhost, one new cert path, one new port on `127.0.0.1`. No existing vhost, PHP pool, database, firewall rule, or system Node install is modified.

### 6.1 Create a dedicated user and directories

```bash
sudo useradd --create-home --home-dir /srv/textsharenow --shell /bin/bash tsn
sudo install -d -o tsn -g tsn -m 750 /srv/textsharenow/releases
sudo install -d -o tsn -g tsn -m 750 /srv/textsharenow/src
sudo install -d -o root -g tsn -m 750 /etc/textsharenow
```

If `tsn` already exists, reuse it and just fix ownership.

### 6.2 Install Node and pnpm in isolation

Do **not** replace `/usr/bin/node` or install Node globally. Install the official Node tarball under `/opt/textsharenow`.

```bash
# Run as root; adjust NODE_VERSION to match .nvmrc
NODE_VERSION="24.18.0"
case "$(uname -m)" in
  x86_64)  NODE_ARCH="x64" ;;
  aarch64) NODE_ARCH="arm64" ;;
  *) echo "Unsupported arch: $(uname -m)"; exit 1 ;;
esac

cd /tmp
curl -fsSLO "https://nodejs.org/dist/v${NODE_VERSION}/node-v${NODE_VERSION}-linux-${NODE_ARCH}.tar.xz"
sudo install -d -o root -g root -m 755 /opt/textsharenow
sudo tar -xJf "node-v${NODE_VERSION}-linux-${NODE_ARCH}.tar.xz" -C /opt/textsharenow
sudo mv "/opt/textsharenow/node-v${NODE_VERSION}-linux-${NODE_ARCH}" /opt/textsharenow/node

# Isolated pnpm (puts bin/pnpm under /opt/textsharenow)
sudo /opt/textsharenow/node/bin/npm install -g pnpm@12.16.1 --prefix /opt/textsharenow

# Verify
PATH=/opt/textsharenow/bin:/opt/textsharenow/node/bin:$PATH node -v
PATH=/opt/textsharenow/bin:/opt/textsharenow/node/bin:$PATH pnpm -v
```

The app service and deploy script will prepend these two directories to `PATH`; other sites keep their own Node.

### 6.3 Clone and build

Use a read-only SSH deploy key (or a GitHub fine-grained token) so the VPS can pull the repo. Do not store a personal token in the repo.

```bash
sudo -u tsn git clone git@github.com:aghazain10/textsharenow-frontend.git /srv/textsharenow/src
```

Create the production env file (§6.4), then build the first release:

```bash
sudo -u tsn env \
  PATH=/opt/textsharenow/bin:/opt/textsharenow/node/bin:/usr/local/bin:/usr/bin:/bin \
  bash -lc '
    set -euo pipefail
    set -a
    . /etc/textsharenow/frontend.env
    set +a
    cd /srv/textsharenow/src
    pnpm install --frozen-lockfile
    pnpm build
  '
```

Notes:

- The build needs outbound HTTPS for `@nuxt/fonts` (Google Fonts) and the pnpm registry.
- If the VPS is low on RAM, add a 2 GB swap file or build in GitHub Actions and rsync the `.output`. A Nuxt build can briefly use 1–2 GB.
- The build is done in `src` for the first run. The deploy script in §8 builds each release in its own directory so a failed build cannot break the running app.

### 6.4 Production env file

Create `/etc/textsharenow/frontend.env` (root:tsn, mode `0640`) with the exact production values. Example shape — **fill values from Vercel, do not commit this file**:

```dotenv
NODE_ENV=production

# Redis (same values as Vercel)
UPSTASH_REDIS_REST_URL=https://...
UPSTASH_REDIS_REST_TOKEN=...

# Encryption / sessions
CONTENT_ENCRYPTION_KEY=...          # exact copy — do not regenerate
# PRO_SECRET=...                    # only if it exists on Vercel today
# GUMROAD_PING_SECRET=...
GUMROAD_PRODUCT_ID=...
# GUMROAD_LIFETIME_PRODUCT_ID=...
# FILES_DELETE_SECRET=...           # must equal files service TSN_DELETE_SECRET

# Email
RESEND_API_KEY=...
EMAIL_FROM=TextShareNow <no-reply@mail.textsharenow.com>
# EMAIL_SENDING=disabled            # use only on staging to mute email

# GA4
GA4_MEASUREMENT_ID=G-PXW7CX14YN
# GA4_API_SECRET=...

# Public (non-secret)
NUXT_PUBLIC_FILES_API_URL=https://files.textsharenow.com
NUXT_PUBLIC_PRO_URL=https://textsharenow.gumroad.com/l/pro
NUXT_PUBLIC_PRO_LIFETIME_URL=https://textsharenow.gumroad.com/l/almip
NUXT_PUBLIC_API_BASE=
```

Permissions:

```bash
sudo chown root:tsn /etc/textsharenow/frontend.env
sudo chmod 640 /etc/textsharenow/frontend.env
```

**Build-time vs runtime note:** this plan builds with the env file sourced, so `useRuntimeConfig()` has the correct values in the server bundle. The systemd unit also loads the same file at runtime (needed for `CONTENT_ENCRYPTION_KEY`, which is read directly from `process.env`). This is the lowest-risk parity setup. Later you can move to `NUXT_`-prefixed runtime overrides and build without secrets, but test that mapping on staging first.

### 6.5 systemd unit

Create `/etc/systemd/system/textsharenow.service`:

```ini
[Unit]
Description=TextShareNow Nuxt frontend (Nitro node-server)
After=network-online.target
Wants=network-online.target

[Service]
Type=simple
User=tsn
Group=tsn
WorkingDirectory=/srv/textsharenow/current
EnvironmentFile=/etc/textsharenow/frontend.env
Environment=NODE_ENV=production
Environment=NITRO_HOST=127.0.0.1
Environment=NITRO_PORT=3100
Environment=TZ=UTC
ExecStart=/opt/textsharenow/node/bin/node /srv/textsharenow/current/.output/server/index.mjs
Restart=always
RestartSec=3
LimitNOFILE=65535

# Hardening (does not affect other services)
NoNewPrivileges=true
PrivateTmp=true
ProtectSystem=strict
ProtectHome=true
ReadWritePaths=/srv/textsharenow

# Optional guardrails once you know normal usage:
# MemoryHigh=512M
# MemoryMax=1G
# CPUQuota=200%

[Install]
WantedBy=multi-user.target
```

Why this is safe for other sites:

- It runs as `tsn`, not root.
- It binds only to `127.0.0.1:3100`; no new public port.
- `ProtectHome=true` hides `/home` from this service only.
- `MemoryHigh/MemoryMax` (if enabled) prevent this app from OOM-killing other sites.

Start and verify:

```bash
sudo systemctl daemon-reload
sudo systemctl enable --now textsharenow
sudo systemctl status textsharenow --no-pager
curl -fsS http://127.0.0.1:3100/healthz
sudo journalctl -u textsharenow -n 100 --no-pager
```

### 6.6 nginx vhost (new file only)

Create `/etc/nginx/snippets/cloudflare-realip.conf` first:

```bash
sudo install -d -m 755 /etc/nginx/snippets
{
  echo "# Cloudflare edge ranges — generated $(date -u +%FT%TZ)"
  curl -fsS https://www.cloudflare.com/ips-v4 | sed 's/^/set_real_ip_from /; s/$/;/'
  curl -fsS https://www.cloudflare.com/ips-v6 | sed 's/^/set_real_ip_from /; s/$/;/'
  echo "real_ip_header CF-Connecting-IP;"
  echo "real_ip_recursive on;"
} | sudo tee /etc/nginx/snippets/cloudflare-realip.conf >/dev/null
```

Create `/etc/nginx/snippets/textsharenow-headers.conf` with the same headers `vercel.json` used to send:

```nginx
add_header Strict-Transport-Security "max-age=31536000; includeSubDomains" always;
add_header X-Content-Type-Options "nosniff" always;
add_header X-Frame-Options "DENY" always;
add_header Referrer-Policy "strict-origin-when-cross-origin" always;
add_header Permissions-Policy "camera=(), microphone=(), geolocation=(), payment=()" always;
add_header Cross-Origin-Opener-Policy "same-origin" always;
```

Create `/etc/nginx/sites-available/textsharenow.conf`:

```nginx
# New file only. Existing vhosts — including files.textsharenow.com — are untouched.

server {
    listen 80;
    listen [::]:80;
    server_name textsharenow.com www.textsharenow.com;

    location /.well-known/acme-challenge/ {
        root /var/www/certbot;
    }

    location / {
        return 308 https://www.textsharenow.com$request_uri;
    }
}

server {
    listen 443 ssl http2;
    listen [::]:443 ssl http2;
    server_name textsharenow.com;

    ssl_certificate     /etc/ssl/textsharenow/origin.pem;
    ssl_certificate_key /etc/ssl/textsharenow/origin.key;
    ssl_protocols TLSv1.2 TLSv1.3;
    ssl_session_cache shared:TSN_SSL:10m;
    ssl_session_timeout 1d;

    include /etc/nginx/snippets/textsharenow-headers.conf;

    return 308 https://www.textsharenow.com$request_uri;
}

server {
    listen 443 ssl http2;
    listen [::]:443 ssl http2;
    server_name www.textsharenow.com;

    ssl_certificate     /etc/ssl/textsharenow/origin.pem;
    ssl_certificate_key /etc/ssl/textsharenow/origin.key;
    ssl_protocols TLSv1.2 TLSv1.3;
    ssl_session_cache shared:TSN_SSL:10m;
    ssl_session_timeout 1d;

    access_log /var/log/nginx/textsharenow.access.log;
    error_log  /var/log/nginx/textsharenow.error.log;

    # Real client IP from Cloudflare, scoped to this server block only.
    include /etc/nginx/snippets/cloudflare-realip.conf;

    include /etc/nginx/snippets/textsharenow-headers.conf;

    gzip on;
    gzip_vary on;
    gzip_min_length 1024;
    gzip_types text/plain text/css application/json application/javascript application/xml image/svg+xml;

    location / {
        proxy_pass http://127.0.0.1:3100;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;

        # IMPORTANT: overwrite, do not append. The app reads the raw header
        # for rate limiting; after real_ip this is the real client IP.
        proxy_set_header X-Forwarded-For $remote_addr;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_set_header X-Forwarded-Host $host;
        proxy_set_header Connection "";

        proxy_connect_timeout 5s;
        proxy_send_timeout 60s;
        proxy_read_timeout 60s;
    }
}
```

Why `include` is inside the `www` server block, not at the top of the file: `sites-enabled` files are included in the `http` context, so a top-level `set_real_ip_from` would affect every vhost. Inside the server block it only affects this site.

Enable it:

```bash
sudo ln -s /etc/nginx/sites-available/textsharenow.conf /etc/nginx/sites-enabled/textsharenow.conf
sudo nginx -t
sudo systemctl reload nginx      # graceful; do NOT use restart
```

If `nginx -t` fails, fix the new file — do not reload.

### 6.7 Cloudflare Origin certificate

In the Cloudflare dashboard: **SSL/TLS → Origin Server → Create Certificate**.

- Hostnames: `textsharenow.com`, `*.textsharenow.com` (the wildcard covers `www` and `next`).
- Validity: 15 years.
- Save the certificate and private key to a safe place.

Install on the VPS:

```bash
sudo install -d -o root -g root -m 700 /etc/ssl/textsharenow
sudo install -o root -g root -m 600 origin.pem /etc/ssl/textsharenow/origin.pem
sudo install -o root -g root -m 600 origin.key /etc/ssl/textsharenow/origin.key
sudo nginx -t && sudo systemctl reload nginx
```

Do not replace the existing certificate used by `files.textsharenow.com`.

### 6.8 Verify the app directly

```bash
curl -fsS http://127.0.0.1:3100/healthz
curl -fsS -H 'Host: www.textsharenow.com' http://127.0.0.1:3100/ | head
```

Then, before DNS cutover, test through nginx with `--resolve` (use `-k` because Origin CA is not publicly trusted):

```bash
curl -k -sS --resolve www.textsharenow.com:443:127.0.0.1 \
  https://www.textsharenow.com/healthz
```

### 6.9 Staging vhost (`next.textsharenow.com`)

Add a DNS `A` record for `next` → `207.180.206.89`, **proxied** (orange cloud). Add a copy of the `www` server block with:

- `server_name next.textsharenow.com;`
- Its own access/error log names.
- Basic auth or Cloudflare Access, plus `add_header X-Robots-Tag "noindex, nofollow" always;`.
- A separate staging env file if you want `EMAIL_SENDING=disabled` or want to avoid touching production rate-limit buckets.

Start a second systemd unit on `127.0.0.1:3101` using the same release/symlink but `/etc/textsharenow/frontend.staging.env`. This lets you test the real Cloudflare → nginx → Nitro path without changing `www`.

**Important staging caveats**

- Staging shares the same Upstash database, so it can see/create real share codes. Use test data and delete it.
- File uploads: the files service calls `https://www.textsharenow.com/api/...` (still Vercel during staging). To test the full upload path, temporarily point the files service’s callback base to `https://next.textsharenow.com`, test, then restore it. If its CORS allowlist only includes `www`, add `next` temporarily and remove it afterward. This is the only change that touches the files service; do it in a short, explicit window.
- Gumroad Ping is configured for `www`; test it after cutover.
- Do not send real emails from staging unless intended.

Remove the staging DNS record and vhost after cutover, or keep it behind auth as a permanent staging environment.

---

## 7. Isolation contract for the shared VPS

**Allowed**

- Add one user (`tsn`), one app tree (`/srv/textsharenow`), one systemd unit (`textsharenow`), one nginx vhost, one cert path (`/etc/ssl/textsharenow`), one log pair, one loopback port (`3100`).
- Add additive snippets under `/etc/nginx/snippets/textsharenow-*.conf` and `cloudflare-realip.conf`.
- Run `nginx -t` and `systemctl reload nginx`.
- Use `journalctl -u textsharenow` and the new nginx logs.

**Not allowed without explicit approval**

- Editing any existing file in `/etc/nginx/sites-available/` or `/etc/nginx/sites-enabled/`.
- Editing `/etc/nginx/nginx.conf` or global `http {}` settings.
- Changing global `client_max_body_size`, PHP-FPM pools, MySQL, Redis, Docker networks, or firewall rules.
- Installing/upgrading system-wide Node, npm, or pnpm (other sites may depend on the current version).
- Restarting nginx (use `reload`), PHP-FPM, MySQL, or the whole VPS.
- Changing DNS records for `files`, `mail`, or any other subdomain.
- Touching `/var/lib/filesvc` or its service during the frontend cutover (except the optional staging callback switch described in §6.9).

**Safety habits**

- `sudo cp -a /etc/nginx /root/nginx-backup-$(date +%F)` before adding the vhost.
- Always run `sudo nginx -t` before `reload`.
- Keep a second SSH session open while changing nginx.
- Watch `systemctl status nginx` and `journalctl -u nginx` after reload.
- If another site uses a shared TLS session cache name, our unique `TSN_SSL` avoids interference.

---

## 8. Deployment workflow

### 8.1 Release script

Put this at `/srv/textsharenow/deploy.sh` (or `deploy/deploy.sh` in the repo) and run it as `tsn`:

```bash
#!/usr/bin/env bash
set -euo pipefail

APP=/srv/textsharenow
SRC=$APP/src
ENV_FILE=/etc/textsharenow/frontend.env
export PATH=/opt/textsharenow/bin:/opt/textsharenow/node/bin:/usr/local/bin:/usr/bin:/bin

test -r "$ENV_FILE" || { echo "Missing $ENV_FILE"; exit 1; }

cd "$SRC"
git fetch --depth=1 origin main
COMMIT=$(git rev-parse --short FETCH_HEAD)
REL="$APP/releases/$(date -u +%Y%m%dT%H%M%SZ)-$COMMIT"

mkdir -p "$REL"
git archive FETCH_HEAD | tar -x -C "$REL"

cd "$REL"
set -a
. "$ENV_FILE"
set +a
pnpm install --frozen-lockfile
pnpm build

ln -sfn "$REL" "$APP/current.next"
mv -Tf "$APP/current.next" "$APP/current"
systemctl restart textsharenow

# Health check + automatic rollback
for _ in $(seq 1 20); do
  if curl -fsS http://127.0.0.1:3100/healthz >/dev/null; then
    echo "Deployed $REL"
    # Keep the current + two previous releases
    ls -1dt "$APP"/releases/* | tail -n +4 | xargs -r rm -rf
    exit 0
  fi
  sleep 1
done

echo "Health check failed — rolling back"
PREV=$(ls -1dt "$APP"/releases/* | sed -n '2p')
ln -sfn "$PREV" "$APP/current.next"
mv -Tf "$APP/current.next" "$APP/current"
systemctl restart textsharenow
exit 1
```

Run it with `sudo -u tsn /srv/textsharenow/deploy.sh` (the script itself calls `systemctl`, so either grant a narrow sudo rule for `systemctl restart textsharenow` or run the deploy as root with `sudo -u tsn` only for the build portion; choose one and document it).

Because `.output` lives in a new release directory, a failed build cannot corrupt the running app. The symlink flip plus `restart` gives ~1–2 seconds of downtime; acceptable for this site.

### 8.2 Optional: GitHub Actions

Once the manual flow is stable:

- Build on a GitHub runner with the same Node/pnpm versions.
- Rsync the release directory to `/srv/textsharenow/releases/...`.
- SSH in, flip the symlink, restart, health-check, roll back on failure.
- Keep secrets only in `/etc/textsharenow/frontend.env`; use `NUXT_` runtime overrides if you build without secrets.

Do not add CI before the first cutover; it adds a failure mode while you are also changing DNS.

---

## 9. Phase 3 — Staging test matrix

Run against `https://next.textsharenow.com` (with basic auth if enabled). Check both the HTTP response and the browser behavior.

### Pages / SEO

- [ ] `/` renders, fonts load, no console errors, no 404 for `/_nuxt/*`.
- [ ] `/blog`, `/blog/<slug>`, `/faq`, `/pricing`, `/tools`, `/how-it-works`, `/privacy`, `/terms`, `/security`, `/developers`.
- [ ] `/sitemap.xml` is valid XML and contains the blog URLs.
- [ ] `/robots.txt` matches the current file.
- [ ] `/ads.txt` returns the Mediavine 301.
- [ ] `/favicon.ico`, `/favicon.svg`, `/apple-touch-icon.png`.
- [ ] `/online-text-sharing` → `/` is a 301.
- [ ] `/go/pro?plan=monthly&loc=hero` is a 302 to Gumroad and has `X-Robots-Tag: noindex`.
- [ ] Apex `https://textsharenow.com/blog` → `https://www.textsharenow.com/blog` is a 308 (after cutover).
- [ ] HTTP → HTTPS redirect works.

### APIs / data

- [ ] `GET /api/stats` returns the same shape as production.
- [ ] Create a text share (`POST /api/share`), read it, check `meta`, `open`, and delete with the shared secret.
- [ ] Create a request link, submit to it, read the inbox, delete a submission.
- [ ] Password-protected and multi-read Pro shares still work.
- [ ] `GET /healthz` returns `{ ok: true }` with `Cache-Control: no-store`.

### Pro / Gumroad

- [ ] Activate a test license key via `/api/pro/activate`; `/api/pro/status` returns Pro.
- [ ] The `tsn_pro` cookie is `HttpOnly`, `Secure`, `SameSite=Lax`.
- [ ] Logout clears it.
- [ ] `/api/pro/gumroad-ping` with a wrong secret returns 401, not 404/500.
- [ ] After cutover, send a real Gumroad ping (or wait for one) and confirm the receipt/entitlement updates.

### Files (coordinate the temporary callback switch)

- [ ] Free file upload through the UI, download, expiry.
- [ ] Pro single-file upload >10 MB.
- [ ] Pro multi-file transfer → `/r?tcode=...` → individual download + “Download all” ZIP.
- [ ] Dashboard delete reaches the files service (proves `FILES_DELETE_SECRET` parity).
- [ ] E2E/private file upload and download.
- [ ] SVG/executable rejection still works.

### Security / proxy behavior

- [ ] `curl -I` shows all six security headers exactly once.
- [ ] HSTS is present (`max-age=31536000; includeSubDomains`).
- [ ] nginx access log shows the **real client IP**, not a Cloudflare edge IP.
- [ ] Rate limiting triggers per client, not globally (create shares from two networks or inspect the rate-limit behavior).
- [ ] `/api/*` responses are not cached by Cloudflare (`cf-cache-status: DYNAMIC` or `BYPASS`, no `age`).
- [ ] Cookies and redirects work over HTTPS with no mixed-content warnings.
- [ ] `gzip`/`br` is served for HTML/JS/CSS.
- [ ] 404 and 500 pages don’t leak stack traces.

### Compatibility

- [ ] A standard text share created on **Vercel before cutover** can be read on the VPS after cutover.
- [ ] A Pro cookie created on **Vercel before cutover** is accepted by the VPS after cutover.
- [ ] The files service can call the VPS endpoints after cutover.

---

## 10. Phase 4 — Cutover runbook

### T–24 h

- [ ] Freeze non-essential code/content changes.
- [ ] Run the full staging matrix one final time.
- [ ] Confirm the exact current Cloudflare DNS values for `www` and apex (for rollback).
- [ ] Confirm `CONTENT_ENCRYPTION_KEY`, Upstash token, `PRO_SECRET`, `FILES_DELETE_SECRET`, and Gumroad secrets match (hash comparison).
- [ ] Confirm Cloudflare SSL mode is **Full (strict)** and Rocket Loader is **off**.
- [ ] Confirm the VPS service is enabled and will survive a reboot (`systemctl is-enabled textsharenow`).
- [ ] Take a backup of `/etc/nginx`, the systemd unit, the env file (encrypted), and the Origin cert/key.

### T–0 (cutover, ~15 minutes)

1. Deploy the final release to the VPS and verify `/healthz` locally.
2. In Cloudflare DNS:
   - Change `www` to an `A` record pointing at `207.180.206.89` (keep **Proxied**).
   - Change apex `@` to the same `A` record (keep **Proxied**), unless it is already a redirect rule at the edge.
   - If there are origin `AAAA` records for `www`/`@` pointing at Vercel, delete them or replace them with the VPS IPv6 (if configured). Cloudflare can still serve IPv6 to clients via its proxy.
   - Do **not** touch `files`, `mail`, `_dmarc`, `_domainkey`, or other records.
3. Purge Cloudflare cache (**Purge Everything**) once.
4. Verify from outside:

```bash
curl -sSI https://www.textsharenow.com/ | sed -n '1,30p'
curl -sS  https://www.textsharenow.com/healthz
curl -sSI https://textsharenow.com/blog | grep -iE 'HTTP|location'
curl -sS  https://www.textsharenow.com/sitemap.xml | head
curl -sS  https://www.textsharenow.com/api/stats
```

You should see `server: cloudflare` and **no** `x-vercel-id` / `x-vercel-cache`.

5. Test the critical flows in this order:
   - Home page and a blog page.
   - Create a text share, read it on another device.
   - Read a pre-cutover share (encryption key check).
   - Check a pre-cutover Pro cookie (`/api/pro/status`).
   - Free file upload/download.
   - Pro upload/transfer (files service callback).
   - Gumroad ping endpoint (wrong secret → 401).
6. Watch for 10–15 minutes:

```bash
sudo journalctl -u textsharenow -f
sudo tail -f /var/log/nginx/textsharenow.error.log
```

Also watch Cloudflare Analytics for 5xx and the VPS `free -h`, `df -h`, and `systemctl status textsharenow`.

### Rollback (if needed)

Because the app is stateless and both origins share the same Upstash Redis, rollback is safe and fast:

1. In Cloudflare DNS, restore the **exact** previous `www` and apex records (the Vercel A/CNAME values you recorded).
2. Purge Cloudflare cache.
3. Verify `https://www.textsharenow.com/` shows `x-vercel-id` again.
4. Leave the VPS service running for debugging; it can be stopped later.
5. No data restore is needed: shares, Pro sessions, and tickets are in Upstash, and the files service never moved.

If the problem is app configuration (not the VPS itself), fix it on the VPS and keep DNS pointed there; DNS rollback is for severe/unknown failures.

---

## 11. Phase 5 — Cleanup and steady state

### First 48 hours

- [ ] Check Cloudflare 5xx, nginx errors, systemd restarts, memory/disk.
- [ ] Confirm cron-less behavior is fine (there are no Vercel crons in this repo).
- [ ] Confirm email delivery (Resend dashboard) and Gumroad pings.
- [ ] Confirm Cloudflare cache is serving static assets and not caching APIs.

### Week 1

- [ ] Remove `vercel.json` from the repo (headers now live in nginx).
- [ ] Remove the staging DNS record/vhost, or put it behind auth permanently.
- [ ] Update `README.md` with the VPS deploy instructions.
- [ ] Add an uptime monitor for `https://www.textsharenow.com/healthz` (and optionally a direct origin check).
- [ ] Document the rollback DNS values in a safe place.

### Week 2

- [ ] Detach `www`/apex from the Vercel project, then delete the project (keep the `.vercel.app` URL until you are confident).
- [ ] Cancel/ignore the Vercel Hobby plan; usage should drop to zero.
- [ ] Remove leftover Vercel TXT verification records if no longer needed (keep them until rollback is no longer a concern).
- [ ] Update privacy policy / `llms.txt` if anything still mentions Vercel Analytics or Vercel hosting.

### Ongoing

- [ ] Monthly: `apt upgrade`, Node/pnpm security updates (test on staging first), `nginx -t`.
- [ ] Quarterly: review Cloudflare IP ranges (`/etc/nginx/snippets/cloudflare-realip.conf`); regenerate if changed.
- [ ] Monitor Upstash free-tier usage. If it becomes the next bottleneck, plan a separate migration to a self-hosted Redis/Valkey on the VPS — **after** the frontend migration is stable.
- [ ] Keep the release script and at least two previous releases for quick rollback.
- [ ] Back up `/etc/nginx`, `/etc/systemd/system/textsharenow.service`, `/etc/textsharenow/frontend.env` (encrypted), and the Origin cert/key off-server.
- [ ] Consider Cloudflare WAF/rate-limit rules only after observing real traffic; the app already rate-limits by client IP.

---

## 12. Risk register

| Risk | Impact | Mitigation |
|---|---|---|
| `CONTENT_ENCRYPTION_KEY` mismatch | Old encrypted shares unreadable | Copy exact value; test a pre-cutover share after cutover |
| `PRO_SECRET`/Upstash token changed | All Pro users logged out | Keep both unchanged; don’t rotate during migration |
| `FILES_DELETE_SECRET` mismatch | Dashboard file/transfer deletes fail | Match files service `TSN_DELETE_SECRET`; test delete |
| Cloudflare real IP not configured | All users share few rate-limit buckets | `real_ip` snippet inside the `www` server block; `X-Forwarded-For $remote_addr`; verify logs |
| Cloudflare SSL mode Flexible | Redirect loop or wrong scheme | Set **Full (strict)** before cutover; Origin CA cert |
| Origin `AAAA` still points at Vercel | Some IPv6 requests hit the old origin | Delete/replace origin AAAA records in Cloudflare |
| nginx global config touched | Other sites go down | New vhost only; `nginx -t`; `reload`; backup |
| Build OOM | Deploy fails | Swap or build in CI; release directories protect the running app |
| pnpm build scripts blocked | Build fails on fresh install | Commit `pnpm-workspace.yaml` (`allowBuilds`) and pin pnpm |
| Vercel Analytics left in code | 404s + privacy-policy mismatch | Remove before final build; grep for `vercel` |
| Stale cache after cutover | Old HTML/assets served | Purge Cloudflare cache; hashed assets make this low-risk |
| Files service callback blocked by Cloudflare bot settings | Uploads fail | Preserve current CF security settings; test end-to-end; don’t enable Bot Fight Mode/Under Attack during cutover |
| VPS disk fills with releases/logs | App/other sites affected | Keep 3 releases; logrotate/journald; monitor `df` |
| Origin cert expires | HTTPS failure | Origin CA is 15 years; calendar reminder; or Let’s Encrypt with renewal timer |
| Upstash latency/limits | Slower APIs or quota | Monitor; keep region in mind; plan self-hosted Redis later |
| No zero-downtime deploy | 1–2 s restart | Acceptable; optional blue-green with two ports later |

---

## 13. Suggestions / questions to answer before execution

1. Confirm the frontend should use the **same VPS** as `files.textsharenow.com` (`207.180.206.89`).
2. Confirm nginx 1.24 is the only reverse proxy for this domain (no Apache/Caddy in front).
3. Choose Origin CA (recommended) vs Let’s Encrypt for the `www` origin.
4. Is `next.textsharenow.com` acceptable as the staging hostname?
5. Does the files service CORS allowlist only include `https://www.textsharenow.com`? If yes, we need a temporary `next` entry for staging uploads.
6. Does the VPS have IPv6? If not, we will remove origin `AAAA` records for `www`/apex and let Cloudflare proxy over IPv4.
7. Do you want the manual release script first, or GitHub Actions from day one?
8. Confirm whether `PRO_SECRET` is explicitly set on Vercel today (if not, leave it unset).
9. Confirm `FILES_DELETE_SECRET` currently matches the files service’s `TSN_DELETE_SECRET`.
10. Any other websites on the VPS that share the same nginx `server_name` or a catch-all `default_server`? We should check `nginx -T` before adding the vhost.

Once these are confirmed, the execution order is: **Phase 1 code cleanup → Phase 2 VPS + staging → Phase 3 tests → Phase 4 cutover → Phase 5 cleanup**.
