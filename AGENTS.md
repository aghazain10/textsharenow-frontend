# AGENTS.md

TextShareNow is a Nuxt 4 marketing site plus share API, deployed as a Nitro `node-server` on a Contabo VPS. The repo root is the main app; `mcp/` is a separate published npm package.

## Commands

- Node `24.18.0` (`.nvmrc`), pnpm `12.16.1` (`packageManager`). Use pnpm, not npm/yarn.
- `pnpm install` — also runs `nuxt prepare` via `postinstall`.
- `pnpm dev` — local dev server on `http://localhost:3000`.
- `pnpm build` — production build into `.output/` (node-server preset, prerenders routes in `nuxt.config.ts`). Use this to verify routing/SSR/prerender changes.
- `pnpm preview` or `pnpm start` after a build (`.output/server/index.mjs`).
- There is no lint, test, or typecheck script and no CI workflow. Do not invent `pnpm test` / `pnpm lint`; `pnpm build` is the available end-to-end check.
- `mcp/` is not part of the root pnpm workspace and has its own lockfile: `cd mcp && pnpm install && pnpm build` (tsc → `dist/`).

## Architecture & File Map

**Stack**

- Framework: Nuxt `4.3.1` / Vue 3 SSR, Nitro `node-server`; Tailwind v4 through `@tailwindcss/vite`.
- Deploy: Contabo VPS, nginx + PM2, Cloudflare in front; `deploy/` holds the scripts/config.
- Data: Upstash Redis over its REST API. There is **no SQL database, ORM, schema file, or migrations**.
- Email: Resend (`server/utils/mail.ts`). Payments: Gumroad license keys + ping webhook (`server/utils/pro.ts`, `server/api/pro/gumroad-ping.post.ts`). `PADDLE_*` env values are unused legacy.
- Analytics/ads: GA4 client (`composables/useAnalytics.js`) and server (`server/utils/funnel.ts`); Mediavine script is in `nuxt.config.ts`.

**Frontend and dashboards**

- Nuxt 4 still uses the legacy root layout: `app.vue`, `layouts/default.vue`, `pages/`, `components/`, `composables/`, `plugins/` are at the repo root — not under `app/`.
- Home/tool flow: `pages/index.vue` → `components/ShareTool.vue` → `components/SendText.vue`, `components/SendFile.vue`, `components/ReceiveCode.vue`.
- Public routes: `pages/r.vue` (receive), `pages/request/[code].vue`, `pages/blog/index.vue` + `pages/blog/[slug].vue`, `pages/author/zain-rizvee.vue`, and the tool pages `pages/{tools,image-compressor,pdf-tools,exif-remover,qr-code-generator}.vue`.
- There is no `/admin` route. The management UI is `pages/my-shares.vue` (Pro dashboard), `pages/receipts/[code].vue` (receipt detail), `pages/team.vue` (Business members/domains/branding/billing/activity), and `pages/join.vue` (invite acceptance).

**Server, data, and email**

- File-based handlers: `server/api/**` (share, pro, team, request, transfers, stats), `server/routes/healthz.get.ts`, `server/routes/go/pro.get.ts`, `server/routes/sitemap.xml.ts`, and `server/middleware/host.ts`.
- Pro auth/entitlement: `server/utils/pro.ts`, `session.ts`, `teamAuth.ts`; shared Redis helpers: `server/utils/shareCode.ts`, `proStorage.ts`.
- Redis data model: key layouts are documented at the top of `server/utils/shareCode.ts`, `requestStore.ts`, `team.ts`, `receipts.ts`, `domains.ts`, and `proTransfers.ts`; storage-ledger keys/caps live in `proStorage.ts`. Payload versions (`__tsn: 1/2`, `enc:v1:`) and key prefixes are compatibility contracts.
- Email templates: transport + HTML shell in `server/utils/mail.ts`; every message template in `server/utils/notify.ts`; link-email endpoint in `server/api/pro/share/email.post.ts`. There is no separate templates directory.

## Environment

- Share APIs require Upstash Redis (`UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN`) and `CONTENT_ENCRYPTION_KEY` (32 bytes as hex or base64). Without the key, `server/utils/cipher.ts` throws and create/read fails; pages may still render.
- Assume `runtimeConfig` values are baked at build time; changing `.env` requires a rebuild. Exceptions read directly from `process.env` at runtime include `CONTENT_ENCRYPTION_KEY` and the custom-domain/Cloudflare settings (`CUSTOM_DOMAINS_*`, `CLOUDFLARE_*`).
- Payments are Gumroad. The `PADDLE_*` values in `.env` are unused legacy leftovers; don't wire them into new code.

## SEO and Content Rules

- Call `useSeo({ title, description, pagePath })` once per page from `composables/useSeo.js`. It owns title, description, OG/Twitter title+description+URL, canonical, and the GSC verification tag; do not duplicate those in `useHead`.
- Canonical and JSON-LD URLs must be absolute `https://www.textsharenow.com/...` (the apex 308-redirects to `www`). `pagePath` is root-relative and should be the canonical path for that page.
- Add JSON-LD inline via `useHead({ script: [{ type: "application/ld+json", innerHTML: JSON.stringify(...) }] })`. Existing patterns: `WebApplication` (`pages/index.vue`, tool pages), `FAQPage` (`pages/faq.vue`, `pages/pricing.vue`, `pages/business.vue`), `Product`/`Offer` (`pages/pricing.vue`, `pages/business.vue`), `Article` (`pages/blog/[slug].vue`), `Person` (`pages/author/zain-rizvee.vue`), `@graph` (`pages/compare.vue`). There is no central schema module.
- FAQ JSON-LD must match the visible FAQ text. Define the source array before the `useHead` call (a later `JSON.stringify` over a `const` hits TDZ).
- Private/utility pages (`/r`, `/my-shares`, `/team`, `/receipts/*`, `/request/*`, `/join`) keep `robots: noindex`; `/r` uses `noindex, follow`. Don't make them indexable.
- To publish a blog post: add `data/posts/<slug>.js` (default-export object with `slug`, `title`, dates, and `content` blocks), then import and append it in `data/blog-posts.js` — prerender and `/sitemap.xml` both derive from that array.
- A new public page needs a `routeRules` prerender entry in `nuxt.config.ts` and a `staticPages` entry with `lastmod` in `server/routes/sitemap.xml.ts`. `/go/**` stays excluded from prerendering.
- Images live in `public/` and are referenced root-absolute (`public/zain-rizvee.jpg` → `/zain-rizvee.jpg`); never write `/public/...` or import content images from `assets/` (currently CSS-only). JSON-LD image URLs use the absolute `https://www.textsharenow.com/...` form.

## Coding Conventions

- Pages/components use plain JS `<script setup>` (`app.vue` is the TS exception); server code is TypeScript. Nuxt auto-imports (`ref`, `computed`, `useRoute`, `defineEventHandler`) — don't import those manually.
- Aliases: `~/` for client/shared root paths, `~~/utils/*` for shared constants inside server code. Shared limits/formats live in `utils/*.js` (premium, hash, expiry, customCode, filePolicy) and are imported by both sides — never fork a second copy.
- No ESLint/Prettier config. Match each file's style: client files use 4-space indent, double quotes, semicolons; server files mostly use 2-space indent, single quotes, no semicolons.
- Server conventions: `defineEventHandler`, `createError({ statusCode, message })`, raw Upstash `fetch` helpers, rate limits via `INCR` + always-refreshed `EXPIRE`, and best-effort analytics/email wrapped in `try/catch` so they never block the core flow.
- Resolve Pro with `resolvePro(event)` (signed `tsn_pro` cookie or `Authorization: Bearer <license-key>`); never trust a client-supplied `pro` flag outside development.
- Don't break compatibility contracts: Redis key prefixes, `__tsn` payload versions, `enc:v1:` envelopes, share-code/custom-code formats, cookie names, and `#k=` E2E keys. Never log or forward the fragment key.
- Keep the custom-domain jail in `server/middleware/host.ts` and its pre-hydration script in `nuxt.config.ts` in sync. Nitro's AST scan also rejects `N * IDENT` expressions in exported arrays/objects (see the note in `server/utils/requestStore.ts`) — use literal numbers there.

## Deploy and Ops

- Production deploys from `main`: push, then run `/var/www/textsharenow/deploy.sh` on the VPS. It builds a release, flips `current`, and health-checks `/healthz`.
- The PM2 process is `textsharenow` on `127.0.0.1:3100`; staging is `textsharenow-staging` on `3101`. Never run `pm2 restart all` — target `textsharenow` explicitly, and don't touch the separate `files.textsharenow.com` vhost or other sites on that server.
- `deploy.sh` sources `.env`, so quote values containing spaces or shell metacharacters (for example `EMAIL_FROM="TextShareNow <no-reply@mail.textsharenow.com>"`) or the deploy fails before building.
- `deploy/README.md` is the current operations reference. Most files in `docs/` (especially `*-plan.md`) are design history and may describe behavior that has since changed.
