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

## Invites

- Owner/admin → Team → Invite. Choose role and (optionally) email.
- The invite is valid for **7 days**. The UI shows a copyable link even when
  email delivery is unavailable.
- If the invite has an email, the person must enter that address to join.
- Join page: `/join?token=...` → name → member session (`tsn_member`, 60 days).
- Removing a member revokes access on their next request (no session store to
  purge). They can rejoin only with a new invite.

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

- My Shares → Domain panel (only visible with a workspace/Pro).
- Add `links.company.com`, add the shown CNAME at your DNS provider, wait for
  verification and TLS activation.
- One active domain can be the workspace default; new links use it. Members
  inherit the workspace default automatically.
- Members see the domain list but cannot change it.

## White-label

Owner → Team → White-label. When enabled, `/r` on the workspace's custom
domains hides "Powered by TextShareNow". Logo/name customization is v1.1.
The toggle is cached for up to 5 minutes on the receive page.

## Audit trail

Team → Audit shows metadata events only: workspace created/updated/suspended/
reactivated, member invited/joined/removed/left/role changed, invite revoked.
It never contains shared text or file contents. Events are capped at the 200
most recent and expire after 1 year.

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
  per-member API tokens, SSO/SAML/SCIM, multiple workspaces, logo upload.
- Grace period before suspension (currently immediate once Gumroad reports the
  subscription ended/cancelled).
- Renewal/trial dates are not shown in the UI (Gumroad owns that calendar).
