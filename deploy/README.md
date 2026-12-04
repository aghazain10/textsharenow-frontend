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
