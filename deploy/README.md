# TextShareNow VPS deployment

This directory contains the non-secret deployment files for the Contabo VPS.
The full migration plan is in `docs/vercel-to-contabo-migration-plan.md`.

## Layout on the server

```
/var/www/textsharenow/
├── src/                 # git checkout (public repo)
├── releases/            # one directory per deploy
├── current -> releases/...
├── .env                 # production secrets, mode 0600, never committed
├── ecosystem.config.cjs # PM2 definition (copied from deploy/)
├── deploy.sh            # release script (copied from deploy/)
└── logs/                # PM2 stdout/stderr
```

The app runs as the existing `deploy` user on `127.0.0.1:3100`, managed by the
existing PM2 daemon (`pm2-deploy.service`). Other PM2 apps are not touched:
always use `pm2 restart textsharenow`, never `pm2 restart all`.

## Deploying a change

```bash
# Push to main first, then on the VPS:
/var/www/textsharenow/deploy.sh
```

The script fetches `origin/main`, builds a new `releases/<timestamp>-<sha>`
directory, flips `current`, reloads only `textsharenow`, saves the PM2 process
list, and health-checks `http://127.0.0.1:3100/healthz`. On failure it restores
the previous release.

`.env` is sourced for the build and also passed to Node via
`--env-file=/var/www/textsharenow/.env`. Values containing spaces or shell
metacharacters **must be quoted**, e.g.:

```dotenv
EMAIL_FROM="TextShareNow <no-reply@mail.textsharenow.com>"
```

An unquoted value like that makes `deploy.sh` fail at `source` before building.

Most values in `nuxt.config.ts` are baked into the Nitro bundle at build time.
Changing them in `.env` therefore requires a new `deploy.sh` run (a rebuild),
not just `pm2 restart textsharenow`. `CONTENT_ENCRYPTION_KEY` is the exception:
it is read from `process.env` at runtime by the server code.

## Staging

`next.textsharenow.com` is protected by HTTP basic auth and proxies to PM2
process `textsharenow-staging` on `127.0.0.1:3101`.

```bash
# Refresh staging env from production and restart only staging
cp /var/www/textsharenow/.env /var/www/textsharenow/.env.staging
printf 'EMAIL_SENDING=disabled\n' >> /var/www/textsharenow/.env.staging
chmod 600 /var/www/textsharenow/.env.staging
pm2 restart textsharenow-staging --update-env
```

The htpasswd file is `/etc/nginx/.htpasswd-textsharenow`. Remove the `next`
DNS record and `textsharenow-next.conf` when staging is no longer needed.

## First-time setup

1. Clone the repo to `/var/www/textsharenow/src`.
2. Create `/var/www/textsharenow/.env` with the production values (see the
   migration plan §3 and §6.4). Mode `0600`, owner `deploy`.
3. Copy `deploy/ecosystem.config.cjs` to `/var/www/textsharenow/ecosystem.config.cjs`.
4. Copy `deploy/deploy.sh` to `/var/www/textsharenow/deploy.sh`, `chmod +x`.
5. Install pnpm for the deploy user (`npm install -g pnpm@12.16.1`).
6. Run `/var/www/textsharenow/deploy.sh`.

## nginx

The vhost is `deploy/nginx-textsharenow.conf`, installed as
`/etc/nginx/sites-available/textsharenow.conf` and symlinked into
`sites-enabled`. Before enabling it:

- install the Cloudflare Origin CA certificate at
  `/etc/ssl/textsharenow/origin.pem` and `origin.key`;
- run `deploy/update-cloudflare-realip.sh` with sudo to create
  `/etc/nginx/snippets/cloudflare-realip.conf`;
- run `sudo nginx -t` and `sudo systemctl reload nginx`.

Do not edit the `files.textsharenow.com` vhost or any other site's config.

## DNS and rollback

Production is proxied through Cloudflare:

| Record | Value |
|---|---|
| `textsharenow.com` | `A 207.180.206.89`, proxied |
| `www` | `A 207.180.206.89`, proxied |
| `next` | `A 207.180.206.89`, proxied (staging) |
| `files` | unchanged, DNS-only |

Rollback to Vercel: set apex back to `A 216.198.79.1` and `www` back to
`CNAME e535db8d5b73a10d.vercel-dns-017.com` (both proxied), then purge
Cloudflare cache.

After a DNS cutover or a visible deploy, purge Cloudflare cache (Caching →
Configuration → Purge Everything). HTML is `DYNAMIC`, but purging avoids stale
edges and old hashed assets.
