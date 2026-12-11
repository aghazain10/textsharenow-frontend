# TextShareNow Business — team guide

Support/internal guide for the Business (team workspace) tier. Covers what
customers can do today; anything not listed here is not built yet.

## What Business includes

- One workspace per company, up to **100 members** (active + pending invites).
- **5 custom domains**, shared by the workspace (white-label applies to them).
- **10 GB pooled file storage** and **500 live file transfers** on the existing
  file servers.
- **20 custom share codes per member**.
- Roles: **Owner / Admin / Member**.
- A metadata-only audit trail (200 most recent events, kept 1 year).
- $30/month or $300/year via Gumroad, **7-day free trial, no refunds** after it
  converts.

The workspace is not a shared license key: members get individual sessions and
never see the key.

## Owner setup

1. Buy Business on Gumroad (monthly or yearly). The receipt shows a license key.
2. Open textsharenow.com, use the ⭐ Pro panel → "I already have a license key",
   paste the key. A workspace is created automatically on first activation.
3. Open **Team** from the header. Rename the workspace if you like (2–60 chars).
4. Invite people, add domains, enable white-label.

Re-activating with the same key after a lapse brings the workspace back online.
Do not activate the same key in two different workspaces; the key maps to one.

## Navigation

Team and My Shares share one workspace shell: a sidebar on desktop and a
horizontal strip on mobile.

- **Work**: *Shares* (your own links; owners/admins see **All shares**) and
  *Requests*.
- **Workspace** (owner/admin): Overview, People, Domains, Policies, Branding,
  Billing, Activity. Members see a single *Workspace* home with their role and
  a link to My Shares.

Owners and admins see every workspace share with its creator, plus search,
type/person filters and bulk revoke. Members only ever see their own links.

## Share policy

Owner → Team → Policies sets limits for members and admins on new links. The
owner is always exempt, so recovery and support work cannot be blocked.

- **Maximum link lifetime** — longer choices are clamped to the cap.
- **Require a password on text links** — file transfers have no password
  option, so the rule applies to text shares.
- **Allow links that never expire** — turning it off forces a lifetime.
- **Allow custom codes** — off hides/disables the custom-code field.

The server enforces every rule, so an API client cannot bypass it. The
composer reads the policy from `/api/pro/status` and only shows allowed expiry
options, with a short note explaining the active rules.

## Creating a share from the dashboard

**New share** (Team or My shares, and the command menu) opens a composer without
leaving the workspace:

- **Text** — expiry, reads, optional password and custom code. Workspace policy
  filters the choices and requires a password when configured.
- **Files** — pick one or more files and an expiry; the transfer uses the
  workspace's default domain when one is active.

The link is shown with a copy button; new shares appear in All shares
immediately.

## Invites

- Owner/admin → Team → Invite. Choose role and (optionally) email.
- The invite is valid for **7 days**. The UI shows a copyable link even when
  email delivery is unavailable.
- **Resend** re-sends the email for the same link (button only appears when the
  invite has an email). **Revoke** kills the link immediately.
- If the invite has an email, the person must enter that address to join.
- Join page: `/join?token=...` → name → member session (`tsn_member`, 60 days).
- Removing a member revokes access on their next request (no session store to
  purge). They can rejoin only with a new invite.

## Members

- Click a person in Team → Members to open their detail drawer: role, joined
  date, last active, live share count and custom codes used (out of 20).
- Admins see counts and metadata only — never the contents of anyone's shares.
- Search filters by name or email. Roles are changed inline; removal asks for
  confirmation and keeps the person's existing links in the workspace.

## White-label

Owner → Team → Branding. When enabled, `/r` on the workspace's custom domains
hides "Powered by TextShareNow" and shows your **logo** above the code box.

- Upload a PNG, JPEG or WebP (downscaled in the browser; stored inline with the
  workspace, so there is no separate file host or bucket).
- Upload, replace or remove the logo from the same panel; the preview updates
  immediately.
- The brand response is cached for up to 5 minutes on the receive page.

## Audit trail

Team → Activity shows metadata events only: workspace created/updated/suspended/
reactivated, member invited/joined/removed/left/role changed, invite revoked,
and share created/edited/revoked (with the person who did it).
Each row names the event and the person it affected (for example "Invited
sam@acme.com", "White-label turned on"), grouped by day.

Filters: category (including **Shares**), person and date range (7/30/90 days or
all time). **Export CSV** downloads exactly the filtered view. It never contains shared text or file
contents. Events are capped at the 200 most recent and expire after 1 year.

## Roles

| Action | Owner | Admin | Member |
|---|---|---|---|
| Create/edit shares and transfers | ✅ | ✅ | ✅ (own) |
| See all workspace share metadata | ✅ | ✅ | ❌ (own only) |
| See share contents | ❌ | ❌ | own only |
| Invite member | ✅ | ✅ | ❌ |
| Invite admin / change roles | ✅ | ❌ | ❌ |
| Remove member | ✅ | ✅ | ❌ |
| Remove admin / owner | ❌ | ❌ | ❌ |
| Add/verify/delete domains, set default | ✅ | ✅ | ❌ (read-only list) |
| Rename workspace, white-label, billing | ✅ | ❌ | ❌ |

Nobody can be invited as Owner; nobody can remove the Owner; admins cannot
remove other admins; members can leave on their own.

## Domains

- Team → Domains (workspace shell → Workspace → Domains). Solo Pro manages
  domains from My Shares instead, where the panel stays visible.
- Add `links.company.com`, add the shown CNAME at your DNS provider, wait for
  verification and TLS activation.
- One active domain can be the workspace default; new links use it. Members
  inherit the workspace default automatically.
- Members see the domain list but cannot change it.

### Domain access per member

Team → People → open a member → **Custom domains**:

- **All active domains** (default): the member may use any active workspace domain.
- **Selected domains**: tick the hosts this person may use.
- **None**: untick everything to keep that member on `textsharenow.com` only.

Admins and the owner always use every workspace domain. When a member has two
or more domains, the share tool and the dashboard composer show a **Domain**
switcher; the chosen host is validated server-side for both text shares and
file-transfer tickets, so an allocation cannot be bypassed from the API.
Changes apply on the member's next page load.

## Requests

Incoming request links follow the same workspace model as shares:

- Members see and manage only their own requests; owners/admins see every
  request's metadata (label, creator, counts, expiry).
- **Submissions are private to the person who created the request.** Admins
  see metadata and a "Private to …" label, never the collected text or files.
  The detail, delete and submission-delete endpoints enforce this server-side.

## Offboarding

- Remove the person in Team → their access ends immediately.
- Their existing shares stay under the workspace until they expire; admins can
  see the metadata.
- Members can also leave themselves (Team → Leave workspace).
- Lost session: issue a new invite; there is no password reset.

## Billing lapse

If the Gumroad subscription ends (trial not converted, cancelled, refunded) the
workspace is **suspended**: members cannot create or read shares, but members,
domains, shares and files are kept. The Team and My Shares pages explain the
lapse and the owner can reactivate with the license key. Reactivation restores
everything immediately.

## DPA / privacy

The customer company is the controller of member data; TextShareNow is the
processor. We store member name, optional email, role, join/last-seen times and
metadata-only audit events. A data processing agreement is available on
request. Admin cannot read member content, and neither can we in Private mode.

## Support

- Email: **info@textsharenow.com**
- Response time: **within 1–2 business days**.

## Known gaps (don't promise these)

- Ownership transfer, workspace delete, in-app license swap (monthly ↔ annual),
  per-member API tokens, SSO/SAML/SCIM, multiple workspaces.
- Grace period before suspension (currently immediate once Gumroad reports the
  subscription ended/cancelled).
- Renewal/trial dates are not shown in the UI (Gumroad owns that calendar).
