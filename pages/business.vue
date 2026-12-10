<template>
    <div>
        <PageHero
            meta="Business plan"
            title="TextShareNow Business"
            lead="One secure workspace for your whole company: up to 100 members, five custom domains, white-label receive pages, role-based admin and a metadata-only audit trail. Every person gets their own Pro-level account without ever sharing the license key."
        >
            <div class="mt-7 flex flex-wrap gap-3">
                <a :href="businessHref('monthly')" class="btn-primary">Start 7-day free trial</a>
                <a :href="businessHref('annual')" class="btn-ghost">Annual — $300/year</a>
            </div>
            <p class="mt-3 text-[13px] text-muted">
                $30/month or $300/year · 7-day free trial · No refunds after the trial · Billed via Gumroad
            </p>
        </PageHero>

        <!-- Quick facts strip -->
        <section class="border-t border-line bg-surface-2/40 px-4 py-5">
            <div class="wrap flex flex-wrap items-center justify-center gap-x-8 gap-y-2 text-[14px] text-muted">
                <span class="inline-flex items-center gap-1.5"><TsnIcon name="users" class="h-4 w-4 text-ok" stroke="2.2" />Up to 100 members</span>
                <span class="inline-flex items-center gap-1.5"><TsnIcon name="globe" class="h-4 w-4 text-ok" stroke="2.2" />5 custom domains</span>
                <span class="inline-flex items-center gap-1.5"><TsnIcon name="shield" class="h-4 w-4 text-ok" stroke="2.2" />Metadata-only admin view</span>
                <span class="inline-flex items-center gap-1.5"><TsnIcon name="folder" class="h-4 w-4 text-ok" stroke="2.2" />10 GB pooled storage</span>
                <span class="inline-flex items-center gap-1.5"><TsnIcon name="lock" class="h-4 w-4 text-ok" stroke="2.2" />No member passwords</span>
            </div>
        </section>

        <!-- What is it -->
        <section class="section" aria-labelledby="what-title">
            <div class="wrap grid gap-12 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,0.9fr)] lg:items-center">
                <div>
                    <h2 id="what-title" class="section-title">What Is TextShareNow Business?</h2>
                    <p class="mt-5 text-[17px] leading-8 text-muted">
                        TextShareNow Business is the team plan for the same tool you already use to send text and files:
                        a short code or link on one device, opened on another. Business puts your company on a single
                        shared <strong class="font-semibold text-ink">workspace</strong> instead of one person's license,
                        so colleagues can create their own shares, use your company domain, and be managed without
                        passing a license key around.
                    </p>
                    <p class="mt-4 text-[17px] leading-8 text-muted">
                        The owner buys one Business membership on Gumroad, activates it once, and invites people. Each
                        member signs in through an invite link and gets their own Pro-level account inside the
                        workspace. Nobody sees the billing key, and no member can read another member's shares.
                    </p>
                    <p class="mt-4 text-[17px] leading-8 text-muted">
                        For admins it adds governance: roles, a member list, shared custom domains, a white-label
                        receive page, and an audit trail of who did what. For everyone else it is simply
                        <NuxtLink to="/" class="text-link">TextShareNow</NuxtLink> that already knows where they work.
                    </p>
                </div>

                <!-- Workspace diagram (CSS infographic) -->
                <figure class="tile">
                    <figcaption class="text-[13px] font-semibold uppercase tracking-[0.08em] text-muted">How a workspace is shaped</figcaption>
                    <div class="mt-5 rounded-lg border border-brand/40 bg-brand/5 p-4 text-center">
                        <span class="inline-flex items-center gap-2 rounded-full border border-brand/40 bg-surface px-3 py-1 text-[13px] font-semibold text-ink">
                            <TsnIcon name="lock" class="h-3.5 w-3.5 text-brand" stroke="2.2" />
                            Owner · holds the license key
                        </span>
                        <div class="mx-auto mt-3 h-5 w-px bg-brand/50" aria-hidden="true" />
                        <div class="rounded-lg border border-line bg-surface p-4">
                            <p class="text-[14px] font-semibold text-ink">Business workspace</p>
                            <div class="mt-3 grid grid-cols-2 gap-2 text-[12px]">
                                <span class="rounded-md border border-line bg-bg px-2 py-1.5 text-muted"><strong class="text-ink">100</strong> members</span>
                                <span class="rounded-md border border-line bg-bg px-2 py-1.5 text-muted"><strong class="text-ink">5</strong> domains</span>
                                <span class="rounded-md border border-line bg-bg px-2 py-1.5 text-muted"><strong class="text-ink">10 GB</strong> storage</span>
                                <span class="rounded-md border border-line bg-bg px-2 py-1.5 text-muted"><strong class="text-ink">Audit</strong> metadata</span>
                            </div>
                            <div class="mt-3 flex flex-wrap justify-center gap-2 text-[12px]">
                                <span class="rounded-full border border-line bg-bg px-2.5 py-1 text-muted">Admin</span>
                                <span class="rounded-full border border-line bg-bg px-2.5 py-1 text-muted">Member</span>
                                <span class="rounded-full border border-line bg-bg px-2.5 py-1 text-muted">Member</span>
                                <span class="rounded-full border border-dashed border-line px-2.5 py-1 text-muted">+ 97 more</span>
                            </div>
                        </div>
                    </div>
                    <p class="mt-4 text-[13px] leading-6 text-muted">
                        Members never see the key in the owner's badge. Their session resolves to the workspace, so
                        domains, storage and billing stay shared while their own shares stay private.
                    </p>
                </figure>
            </div>
        </section>

        <!-- What's included -->
        <section class="section" aria-labelledby="included-title">
            <div class="wrap">
                <div class="max-w-2xl">
                    <h2 id="included-title" class="section-title">What Business Includes</h2>
                    <p class="section-lead">Everything in Pro, for every member, plus the controls a company needs to run it.</p>
                </div>
                <div class="mt-12 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                    <article v-for="f in features" :key="f.title" class="tile">
                        <span class="grid h-10 w-10 place-items-center rounded-lg border border-line bg-surface-2/60" aria-hidden="true">
                            <TsnIcon :name="f.icon" class="h-5 w-5 text-ink" stroke="1.8" />
                        </span>
                        <h3 class="mt-4 text-[17px] font-semibold tracking-[-0.02em] text-ink">{{ f.title }}</h3>
                        <p class="mt-2 text-[14px] leading-6 text-muted">{{ f.desc }}</p>
                    </article>
                </div>
            </div>
        </section>

        <!-- Who it's for -->
        <section class="section" aria-labelledby="who-title">
            <div class="wrap">
                <div class="max-w-2xl">
                    <h2 id="who-title" class="section-title">Who Is Business For?</h2>
                    <p class="section-lead">Any company where more than one person sends secrets, links, credentials or files.</p>
                </div>
                <div class="mt-12 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                    <article v-for="a in audiences" :key="a.title" class="tile">
                        <div class="flex items-center gap-2.5">
                            <TsnIcon :name="a.icon" class="h-5 w-5 text-brand" stroke="1.8" />
                            <h3 class="text-[16px] font-semibold text-ink">{{ a.title }}</h3>
                        </div>
                        <p class="mt-2 text-[14px] leading-6 text-muted">{{ a.desc }}</p>
                    </article>
                </div>
            </div>
        </section>

        <!-- Inside the dashboard (CSS product mock) -->
        <section class="section border-t border-line" aria-labelledby="inside-title">
            <div class="wrap">
                <div class="max-w-2xl">
                    <h2 id="inside-title" class="section-title">Inside the workspace</h2>
                    <p class="section-lead">A real dashboard, not a settings page bolted onto a checkout: people, domains, branding, billing and activity in one place.</p>
                </div>
                <div class="mt-10 overflow-hidden rounded-xl border border-line bg-surface shadow-card">
                    <div class="flex items-center gap-1.5 border-b border-line bg-surface-2/60 px-4 py-2.5">
                        <span class="h-2.5 w-2.5 rounded-full bg-line" aria-hidden="true" />
                        <span class="h-2.5 w-2.5 rounded-full bg-line" aria-hidden="true" />
                        <span class="h-2.5 w-2.5 rounded-full bg-line" aria-hidden="true" />
                        <span class="ml-3 rounded bg-bg px-2 py-0.5 text-[11px] text-muted">textsharenow.com/team</span>
                    </div>
                    <div class="p-4 sm:p-6">
                        <div class="flex flex-wrap items-center justify-between gap-3">
                            <div class="flex items-center gap-3">
                                <span class="grid h-10 w-10 shrink-0 place-items-center rounded-lg border border-line bg-brand/10 text-[13px] font-bold text-brand">AC</span>
                                <div>
                                    <p class="text-[15px] font-semibold text-ink">Acme Inc.</p>
                                    <p class="text-[11px] text-muted">12 of 100 members · 2 of 5 domains</p>
                                </div>
                            </div>
                            <span class="rounded-full border border-ok/30 bg-ok/5 px-2 py-0.5 text-[11px] font-medium text-ok">Active</span>
                        </div>
                        <div class="mt-4 flex gap-4 overflow-hidden border-b border-line text-[12px]">
                            <span class="-mb-px border-b-2 border-brand pb-2 font-medium text-ink">Overview</span>
                            <span class="pb-2 text-muted">Members</span>
                            <span class="pb-2 text-muted">Domains</span>
                            <span class="pb-2 text-muted">Branding</span>
                            <span class="hidden pb-2 text-muted sm:inline">Billing</span>
                            <span class="hidden pb-2 text-muted sm:inline">Activity</span>
                        </div>
                        <div class="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4">
                            <div class="rounded-lg border border-line p-3">
                                <p class="text-[11px] text-muted">Members</p>
                                <p class="mt-1 text-[16px] font-semibold text-ink">12 <span class="text-[11px] font-normal text-muted">/ 100</span></p>
                            </div>
                            <div class="rounded-lg border border-line p-3">
                                <p class="text-[11px] text-muted">Domains</p>
                                <p class="mt-1 text-[16px] font-semibold text-ink">2 <span class="text-[11px] font-normal text-muted">/ 5</span></p>
                            </div>
                            <div class="rounded-lg border border-line p-3">
                                <p class="text-[11px] text-muted">Storage</p>
                                <p class="mt-1 text-[16px] font-semibold text-ink">1.2 GB <span class="text-[11px] font-normal text-muted">/ 10 GB</span></p>
                            </div>
                            <div class="rounded-lg border border-line p-3">
                                <p class="text-[11px] text-muted">Live transfers</p>
                                <p class="mt-1 text-[16px] font-semibold text-ink">8 <span class="text-[11px] font-normal text-muted">/ 500</span></p>
                            </div>
                        </div>
                        <div class="mt-3 grid gap-2 sm:grid-cols-3">
                            <div class="rounded-lg border border-line p-3 sm:col-span-2">
                                <p class="text-[11px] font-semibold uppercase tracking-[0.06em] text-muted">Recent activity</p>
                                <div class="mt-2 space-y-2 text-[12px]">
                                    <p class="flex items-center gap-2 text-ink"><span class="h-1.5 w-1.5 rounded-full bg-brand" />White-label turned on <span class="ml-auto text-[11px] text-muted">2h ago</span></p>
                                    <p class="flex items-center gap-2 text-ink"><span class="h-1.5 w-1.5 rounded-full bg-brand" />Invited sam@acme.com <span class="ml-auto text-[11px] text-muted">5h ago</span></p>
                                    <p class="flex items-center gap-2 text-ink"><span class="h-1.5 w-1.5 rounded-full bg-brand" />Domain links.acme.com activated <span class="ml-auto text-[11px] text-muted">Yesterday</span></p>
                                </div>
                            </div>
                            <div class="rounded-lg border border-line p-3">
                                <p class="text-[11px] font-semibold uppercase tracking-[0.06em] text-muted">Your team</p>
                                <div class="mt-2 space-y-2 text-[12px]">
                                    <p class="flex items-center gap-2 text-ink"><span class="grid h-5 w-5 place-items-center rounded-full bg-brand/10 text-[9px] font-bold text-brand">OW</span>Owner</p>
                                    <p class="flex items-center gap-2 text-ink"><span class="grid h-5 w-5 place-items-center rounded-full bg-surface-2 text-[9px] font-bold text-muted">AV</span>Ava · Admin</p>
                                    <p class="flex items-center gap-2 text-ink"><span class="grid h-5 w-5 place-items-center rounded-full bg-surface-2 text-[9px] font-bold text-muted">MI</span>Mia · Member</p>
                                </div>
                            </div>
                        </div>
                    </div>
                </div>
                <p class="mt-3 text-[12px] text-muted">Illustrative workspace. Your dashboard shows your own members, domains and usage.</p>
            </div>
        </section>

        <!-- How to use -->
        <section class="section" aria-labelledby="how-title">
            <div class="wrap grid gap-12 lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)]">
                <div>
                    <h2 id="how-title" class="section-title">How to Set It Up</h2>
                    <p class="section-lead">Four steps from purchase to a working team. No new signup system, no passwords to reset.</p>
                    <div class="mt-8 rounded-xl border border-line bg-surface-2/40 p-5">
                        <p class="text-[13px] font-semibold uppercase tracking-[0.06em] text-muted">Good to know</p>
                        <p class="mt-2 text-[14px] leading-6 text-muted">
                            Invite links expire after 7 days. If someone loses their session, an admin issues a new invite
                            — there is no password-reset flow by design. Removing a member ends their access on their very
                            next request.
                        </p>
                    </div>
                </div>
                <ol class="grid gap-4">
                    <li v-for="(s, i) in steps" :key="s.title" class="tile flex gap-4">
                        <span class="grid h-8 w-8 shrink-0 place-items-center rounded-md border border-line bg-bg text-[14px] font-semibold text-ink shadow-card">{{ i + 1 }}</span>
                        <div>
                            <h3 class="text-[16px] font-semibold text-ink">{{ s.title }}</h3>
                            <p class="mt-1 text-[14px] leading-6 text-muted">{{ s.detail }}</p>
                        </div>
                    </li>
                </ol>
            </div>
        </section>

        <!-- Roles -->
        <section class="section" aria-labelledby="roles-title">
            <div class="wrap">
                <div class="max-w-2xl">
                    <h2 id="roles-title" class="section-title">Roles, Explained</h2>
                    <p class="section-lead">Three roles, modelled on what security teams expect from a secrets tool. Nobody can read anyone else's content.</p>
                </div>
                <div class="mt-10 overflow-x-auto rounded-xl border border-line bg-surface shadow-card">
                    <table class="w-full min-w-[640px] border-collapse text-left text-[15px]" aria-label="Business role permissions">
                        <thead>
                            <tr class="bg-surface-2/60">
                                <th scope="col" class="px-5 py-4 font-medium text-muted">Action</th>
                                <th v-for="r in ['Owner', 'Admin', 'Member']" :key="r" scope="col" class="px-5 py-4 font-semibold text-ink">{{ r }}</th>
                            </tr>
                        </thead>
                        <tbody>
                            <tr v-for="row in roleRows" :key="row[0]" class="border-t border-line">
                                <th scope="row" class="px-5 py-3.5 font-medium">{{ row[0] }}</th>
                                <td v-for="(cell, i) in row.slice(1)" :key="i" class="px-5 py-3.5">
                                    <span v-if="cell === true" class="inline-flex items-center gap-1.5 font-medium text-ink"><TsnIcon name="check" class="h-[18px] w-[18px] shrink-0" stroke="2.4" />Yes</span>
                                    <span v-else-if="cell === false" class="inline-flex items-center gap-1.5 text-muted"><TsnIcon name="x" class="h-4 w-4 shrink-0" stroke="2.2" />No</span>
                                    <span v-else class="text-muted">{{ cell }}</span>
                                </td>
                            </tr>
                        </tbody>
                    </table>
                </div>
                <p class="mt-6 max-w-[72ch] text-[14px] leading-6 text-muted">
                    Rules: nobody can be invited as Owner, nobody can remove the Owner, admins cannot remove other admins,
                    and members can leave on their own. Admins manage people and domains; only the Owner manages branding
                    and billing.
                </p>
            </div>
        </section>

        <!-- Limits table + chart -->
        <section class="section" aria-labelledby="limits-title">
            <div class="wrap">
                <div class="max-w-2xl">
                    <h2 id="limits-title" class="section-title">Limits: Free, Pro and Business</h2>
                    <p class="section-lead">Business is not a different engine. It is Pro limits for every member, plus workspace-wide caps.</p>
                </div>

                <div class="mt-10 overflow-x-auto rounded-xl border border-line bg-surface shadow-card">
                    <table class="w-full min-w-[720px] border-collapse text-left text-[15px]" aria-label="Free, Pro and Business limits">
                        <thead>
                            <tr class="bg-surface-2/60">
                                <th scope="col" class="px-5 py-4 font-medium text-muted">Limit</th>
                                <th scope="col" class="px-5 py-4 font-semibold text-ink">Free</th>
                                <th scope="col" class="px-5 py-4 font-semibold text-ink">Pro</th>
                                <th scope="col" class="bg-brand/5 px-5 py-4 font-semibold text-ink">Business</th>
                            </tr>
                        </thead>
                        <tbody>
                            <tr v-for="row in limitRows" :key="row[0]" class="border-t border-line">
                                <th scope="row" class="px-5 py-3.5 font-medium">{{ row[0] }}</th>
                                <td class="px-5 py-3.5 text-muted">{{ row[1] }}</td>
                                <td class="px-5 py-3.5 text-muted">{{ row[2] }}</td>
                                <td class="bg-brand/5 px-5 py-3.5 font-medium text-ink">{{ row[3] }}</td>
                            </tr>
                        </tbody>
                    </table>
                </div>

                <div class="mt-14 grid gap-5 md:grid-cols-2">
                    <figure v-for="chart in charts" :key="chart.label" class="tile">
                        <figcaption class="text-[15px] font-semibold text-ink">{{ chart.label }}</figcaption>
                        <div class="mt-5 space-y-4">
                            <div>
                                <div class="flex items-baseline justify-between text-[13px]">
                                    <span class="text-muted">Pro</span>
                                    <span class="tabular-nums text-muted">{{ chart.pro }}</span>
                                </div>
                                <div class="mt-1.5 h-4 overflow-hidden rounded-full bg-surface-2">
                                    <div class="h-full rounded-full bg-muted/50" :style="{ width: chart.proWidth + '%' }" aria-hidden="true" />
                                </div>
                            </div>
                            <div>
                                <div class="flex items-baseline justify-between text-[13px]">
                                    <span class="font-semibold text-brand">Business</span>
                                    <span class="tabular-nums font-semibold text-ink">{{ chart.business }}</span>
                                </div>
                                <div class="mt-1.5 h-4 overflow-hidden rounded-full bg-surface-2">
                                    <div class="h-full rounded-full bg-brand" :style="{ width: chart.businessWidth + '%' }" aria-hidden="true" />
                                </div>
                            </div>
                        </div>
                    </figure>
                </div>
                <p class="mt-6 text-[13px] text-muted">Bars are scaled for readability; the exact numbers are shown beside each bar.</p>
            </div>
        </section>

        <!-- Security -->
        <section class="section" aria-labelledby="security-title">
            <div class="wrap grid gap-12 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,0.9fr)] lg:items-start">
                <div>
                    <h2 id="security-title" class="section-title">Privacy That Survives a Team</h2>
                    <p class="mt-5 text-[17px] leading-8 text-muted">
                        A shared workspace usually means a shared view of everything. Business is deliberately not that.
                        Members see only their own shares and receipts. Owners and admins see
                        <strong class="font-semibold text-ink">metadata</strong> — who created what, when, and how often it
                        was opened or read — never the text or file contents.
                    </p>
                    <p class="mt-4 text-[17px] leading-8 text-muted">
                        Private mode still encrypts text and files in the browser with a key that never reaches the
                        server, so even an admin with every permission cannot read a private share. Standard shares are
                        encrypted at rest, and content is deleted when its read limit or timer is reached.
                    </p>
                    <p class="mt-4 text-[17px] leading-8 text-muted">
                        Read the full technical detail on <NuxtLink to="/security" class="text-link">Security</NuxtLink>.
                    </p>
                </div>
                <div class="tile">
                    <h3 class="text-[15px] font-semibold text-ink">What each person can see</h3>
                    <ul class="mt-4 grid gap-3 text-[14px] leading-6 text-muted">
                        <li class="flex gap-2.5"><TsnIcon name="check" class="mt-1 h-4 w-4 shrink-0 text-ok" stroke="2.6" /><span><strong class="text-ink">Member</strong> — their own shares, receipts and links.</span></li>
                        <li class="flex gap-2.5"><TsnIcon name="check" class="mt-1 h-4 w-4 shrink-0 text-ok" stroke="2.6" /><span><strong class="text-ink">Admin</strong> — all workspace share metadata, member list, domains, audit.</span></li>
                        <li class="flex gap-2.5"><TsnIcon name="check" class="mt-1 h-4 w-4 shrink-0 text-ok" stroke="2.6" /><span><strong class="text-ink">Owner</strong> — the same, plus branding and billing.</span></li>
                        <li class="flex gap-2.5"><TsnIcon name="x" class="mt-1 h-4 w-4 shrink-0 text-bad" stroke="2.4" /><span><strong class="text-ink">Nobody</strong> — another person's plaintext. Admins cannot read member content, and members cannot read each other's.</span></li>
                    </ul>
                    <div class="mt-5 rounded-lg border border-line bg-surface-2/50 p-4 text-[13px] leading-6 text-muted">
                        <strong class="text-ink">Audit trail:</strong> metadata-only events such as invites, joins,
                        removals, role changes and workspace billing changes. It stores no content, no IP addresses,
                        keeps the 200 most recent events, and expires after one year.
                    </div>
                </div>
            </div>
        </section>

        <!-- Billing -->
        <section class="section" aria-labelledby="billing-title">
            <div class="wrap">
                <div class="max-w-2xl">
                    <h2 id="billing-title" class="section-title">Simple, Flat Pricing</h2>
                    <p class="section-lead">One price for the whole workspace. No seat math, no per-member invoices.</p>
                </div>
                <div class="mt-12 grid gap-5 md:grid-cols-2">
                    <article class="tile relative flex flex-col !border-brand shadow-[0_0_0_1px_var(--color-brand)]">
                        <span class="absolute -top-3 left-5 rounded-full bg-brand px-2.5 py-0.5 text-[12px] font-semibold text-on-brand">Flexible</span>
                        <h3 class="text-[15px] font-semibold uppercase tracking-[0.06em] text-brand">Business Monthly</h3>
                        <p class="mt-4 flex items-baseline gap-2">
                            <span class="text-[44px] font-bold leading-none tracking-[-0.04em] text-ink">$30</span>
                            <span class="text-[15px] text-muted">/ month</span>
                        </p>
                        <p class="mt-3 flex-1 text-[15px] leading-relaxed text-muted">The whole workspace, billed monthly through Gumroad. Cancel from your Gumroad library whenever you like.</p>
                        <a :href="businessHref('monthly')" class="btn-primary mt-7 w-full">Start monthly trial</a>
                    </article>
                    <article class="tile flex flex-col">
                        <h3 class="text-[15px] font-semibold uppercase tracking-[0.06em] text-muted">Business Annual</h3>
                        <p class="mt-4 flex items-baseline gap-2">
                            <span class="text-[44px] font-bold leading-none tracking-[-0.04em] text-ink">$300</span>
                            <span class="text-[15px] text-muted">/ year</span>
                        </p>
                        <p class="mt-3 flex-1 text-[15px] leading-relaxed text-muted">Two months free compared with paying monthly, and one invoice a year for the whole team.</p>
                        <a :href="businessHref('annual')" class="btn-ghost mt-7 w-full">Start annual trial</a>
                    </article>
                </div>
                <div class="mt-8 grid gap-4 text-[14px] leading-6 text-muted sm:grid-cols-3">
                    <div class="rounded-lg border border-line bg-surface-2/40 p-4"><strong class="text-ink">7-day free trial</strong> on both options. You are not charged until the trial ends.</div>
                    <div class="rounded-lg border border-line bg-surface-2/40 p-4"><strong class="text-ink">No refunds after the trial.</strong> The trial is the evaluation window, so try members, domains and white-label first.</div>
                    <div class="rounded-lg border border-line bg-surface-2/40 p-4"><strong class="text-ink">If billing lapses,</strong> the workspace is suspended but members, domains, shares and files are kept. Reactivating the key restores it immediately.</div>
                </div>
            </div>
        </section>

        <!-- Business vs Pro -->
        <section class="section" aria-labelledby="compare-title">
            <div class="wrap">
                <div class="max-w-2xl">
                    <h2 id="compare-title" class="section-title">Business vs Pro</h2>
                    <p class="section-lead">Pro is for one person. Business is Pro for a company, with the controls to run it.</p>
                </div>
                <div class="mt-10 overflow-x-auto rounded-xl border border-line bg-surface shadow-card">
                    <table class="w-full min-w-[640px] border-collapse text-left text-[15px]" aria-label="Pro versus Business">
                        <thead>
                            <tr class="bg-surface-2/60">
                                <th scope="col" class="px-5 py-4 font-medium text-muted">Feature</th>
                                <th scope="col" class="px-5 py-4 font-semibold text-ink">Pro</th>
                                <th scope="col" class="bg-brand/5 px-5 py-4 font-semibold text-ink">Business</th>
                            </tr>
                        </thead>
                        <tbody>
                            <tr v-for="row in vsProRows" :key="row[0]" class="border-t border-line">
                                <th scope="row" class="px-5 py-3.5 font-medium">{{ row[0] }}</th>
                                <td class="px-5 py-3.5 text-muted">{{ row[1] }}</td>
                                <td class="bg-brand/5 px-5 py-3.5 font-medium text-ink">{{ row[2] }}</td>
                            </tr>
                        </tbody>
                    </table>
                </div>
            </div>
        </section>

        <!-- FAQ -->
        <section class="section" aria-label="Business FAQ">
            <div class="wrap grid gap-10 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.6fr)]">
                <div>
                    <h2 class="section-title">Business Questions</h2>
                    <p class="section-lead">Still unsure? <NuxtLink to="/contact" class="text-link">Talk to us</NuxtLink>.</p>
                </div>
                <div class="border-t border-line">
                    <details v-for="(item, i) in faqs" :key="i" class="faq border-b border-line" :open="i === 0">
                        <summary class="flex items-center justify-between gap-4 py-4 text-[15px] font-medium hover:underline hover:underline-offset-4">
                            {{ item.q }}
                            <span class="plus grid h-6 w-6 shrink-0 place-items-center text-muted"><TsnIcon name="plus" class="h-3.5 w-3.5" stroke="2.6" /></span>
                        </summary>
                        <p class="pb-5 text-[15px] leading-7 text-muted">{{ item.a }}</p>
                    </details>
                </div>
            </div>
        </section>

        <!-- Final CTA -->
        <section class="section">
            <div class="wrap">
                <div class="flex flex-col items-start justify-between gap-6 rounded-xl border border-line bg-surface p-8 shadow-card sm:flex-row sm:items-center">
                    <div>
                        <h2 class="text-[clamp(1.6rem,3.4vw,2.2rem)] font-bold tracking-[-0.035em] text-ink">Give your whole team one place to share safely</h2>
                        <p class="mt-2 max-w-[58ch] text-[15px] leading-7 text-muted">100 members, your domain, your brand, and admin controls that never expose anyone's content. $30/month or $300/year after a 7-day free trial.</p>
                    </div>
                    <div class="flex shrink-0 flex-wrap gap-3">
                        <a :href="businessHref('monthly')" class="btn-primary">Start free trial</a>
                        <NuxtLink to="/pricing" class="btn-ghost">See all plans</NuxtLink>
                    </div>
                </div>
            </div>
        </section>

        <!-- Mobile sticky CTA: the page is long and the buy path must stay reachable. -->
        <div class="fixed inset-x-0 bottom-0 z-40 border-t border-line bg-bg/95 px-4 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-3 backdrop-blur-xl sm:hidden">
            <div class="flex items-center gap-3">
                <div class="min-w-0 flex-1">
                    <p class="text-[13px] font-semibold text-ink">$30/month · 7-day trial</p>
                    <p class="truncate text-[11px] text-muted">$300/year · no refunds after trial</p>
                </div>
                <a :href="businessHref('monthly')" class="btn-primary shrink-0 !h-9">Start free trial</a>
            </div>
        </div>
        <div class="h-20 sm:hidden" aria-hidden="true" />
    </div>
</template>

<script setup>
import { businessCheckoutUrl } from "~/utils/checkout.js";

useSeo({
    title: "Business Plan for Teams: Secure Sharing at Work",
    description:
        "One workspace for your team: 100 members, 5 custom domains, white-label links, roles, audit and 10 GB storage. $30/month or $300/year with a 7-day trial.",
    pagePath: "/business",
});

const runtimeConfig = useRuntimeConfig();
const businessHref = (cadence) =>
    businessCheckoutUrl({
        base: runtimeConfig.public.BUSINESS_URL,
        cadence,
        location: "business_hero",
    });

const features = [
    { icon: "users", title: "100 members", desc: "Each person gets a Pro-level account with their own session. Pending invites count toward the cap." },
    { icon: "globe", title: "5 custom domains", desc: "Share them across the workspace. Every member's links use your company domain, with automatic TLS." },
    { icon: "shield", title: "White-label receive page", desc: "Hide “Powered by TextShareNow” on your custom domains so recipients only see your brand." },
    { icon: "lock", title: "Owner / Admin / Member", desc: "Admins manage people and domains. Only the owner controls branding and billing. Nobody reads anyone else's content." },
    { icon: "clipboard", title: "Metadata-only audit", desc: "Invites, joins, removals, role and billing changes, with 200 recent events kept for a year." },
    { icon: "folder", title: "10 GB pooled storage", desc: "Shared across the workspace, with 500 live file transfers. Enough for normal team use, capped for everyone's safety." },
    { icon: "edit", title: "20 custom codes per member", desc: "Readable codes like coffee-menu or q4-report, reserved per person inside the workspace." },
    { icon: "dashboard", title: "Pro tools for everyone", desc: "100K characters, 100 MB transfers, multi-reads, passwords, receipts, email notifications and the API/MCP server." },
];

const audiences = [
    { icon: "laptop", title: "Engineering teams", desc: "Hand out API keys, staging credentials and logs to teammates without pasting them into chat." },
    { icon: "globe", title: "Agencies & studios", desc: "Give clients branded links on your own domain, per-project codes, and clean offboarding when a contract ends." },
    { icon: "mail", title: "Support & operations", desc: "Send one-off credentials or documents to customers from a shared workspace, with a record of who created what." },
    { icon: "shield", title: "Security & finance", desc: "Share contracts, access details and statements with people who only need their own view, not the whole company's." },
    { icon: "phone", title: "Distributed teams", desc: "Phone to laptop, office to home: the same short-code flow works across devices and time zones." },
    { icon: "user", title: "Founders & consultants", desc: "One workspace for a growing company without building a whole identity system. Invite, remove, done." },
];

const steps = [
    { title: "Buy the Business membership", detail: "Monthly ($30) or annual ($300) on Gumroad. Checkout starts a 7-day free trial; the receipt shows your license key." },
    { title: "Activate the key once", detail: "Open the Pro panel on textsharenow.com, choose “I already have a license key”, paste it. The workspace is created automatically." },
    { title: "Invite your people", detail: "Team → Invite. Pick a role, add an email or just copy the link. The invite is valid for 7 days; the person joins with their name and gets their own session." },
    { title: "Add domains and branding", detail: "My Shares → Domain to connect your subdomain; the owner can enable white-label on Team. Members start sharing right away." },
];

// [action, owner, admin, member] — true/false or a short string
const roleRows = [
    ["Create and manage own shares", true, true, true],
    ["See all workspace share metadata", true, true, false],
    ["Read share contents", false, false, "Own only"],
    ["Invite a member", true, true, false],
    ["Invite an admin", true, false, false],
    ["Change roles / remove members", true, true, false],
    ["Remove an admin or the owner", false, false, false],
    ["Add, verify or delete domains", true, true, false],
    ["Rename workspace, white-label, billing", true, false, false],
];

const limitRows = [
    ["Text per share", "10,000 characters", "100,000 characters", "100,000 characters"],
    ["Files per transfer", "1 file", "Up to 20 files", "Up to 20 files"],
    ["Transfer size", "10 MB", "100 MB total", "100 MB total"],
    ["Share expiry", "10 min – 1 hour", "1–30 days, or never (text)", "1–30 days, or never (text)"],
    ["Reads per share", "1 (single-use)", "5, 10 or unlimited", "5, 10 or unlimited"],
    ["Password protection", "No", "Yes", "Yes"],
    ["Custom share codes", "No", "20", "20 per member"],
    ["People on the plan", "1", "1", "Up to 100"],
    ["Custom domains", "0", "1", "5"],
    ["Pooled file storage", "—", "2 GB", "10 GB"],
    ["Live file transfers", "—", "50", "500"],
    ["White-label receive page", "No", "No", "Yes"],
];

const charts = [
    { label: "People on one plan", pro: "1", proWidth: 2, business: "Up to 100", businessWidth: 100 },
    { label: "Custom domains", pro: "1", proWidth: 20, business: "5", businessWidth: 100 },
    { label: "Pooled file storage", pro: "2 GB", proWidth: 20, business: "10 GB", businessWidth: 100 },
    { label: "Live file transfers", pro: "50", proWidth: 10, business: "500", businessWidth: 100 },
];

const vsProRows = [
    ["Who it covers", "One person", "Up to 100 people"],
    ["Custom domains", "1", "5, shared by the workspace"],
    ["White-label receive page", "No", "Yes"],
    ["Team roles", "No", "Owner, Admin, Member"],
    ["Audit trail", "No", "Metadata only"],
    ["Member visibility", "Everything on the key", "Own shares only"],
    ["Price", "$5/month or $50/year", "$30/month or $300/year"],
];

const faqs = [
    {
        q: "What exactly is a Business workspace?",
        a: "It is one shared account for your company. The owner holds the Business license key; everyone else joins with an invite and gets their own member session. Shares, custom domains, storage and billing are workspace-wide, while each person's shares stay private to them.",
    },
    {
        q: "How many people can I add?",
        a: "Up to 100 members, counting pending invites. That is the flat $30/month price. If you need more than 100, contact us and we will work something out.",
    },
    {
        q: "Do members need their own license or a password?",
        a: "No. An invite link is the only credential. The person enters their name (and the invited email, if the invite was bound to one) and is signed in for up to 60 days. There is no password to reset; if a session is lost, an admin sends a new invite.",
    },
    {
        q: "Can an admin read what my team shares?",
        a: "No. Admins see metadata: who created a share or transfer, when, and how many times it was opened or read. They never see text or file contents. Private-mode shares are end-to-end encrypted, so nobody at all can read them, including us.",
    },
    {
        q: "What happens when someone leaves the company?",
        a: "The owner or an admin removes them and access ends on their next request. Their existing shares remain under the workspace until they expire, and admins can see their metadata. Members can also leave on their own.",
    },
    {
        q: "Can members add custom domains?",
        a: "No. Members can see the workspace's domain list, but only owners and admins can add, verify, delete or set the default domain. That prevents a member from quietly repointing company links.",
    },
    {
        q: "What does white-label hide?",
        a: "On your custom domains, it hides the “Powered by TextShareNow” footer on the receive page, so a recipient sees only your brand. More branding options are planned; the toggle is available to the owner under Team.",
    },
    {
        q: "How does billing work?",
        a: "Through Gumroad, like Pro. $30/month or $300/year for the whole workspace, with a 7-day free trial on both. You can switch between monthly and annual later by reactivating with the new key. Cancel from your Gumroad library.",
    },
    {
        q: "Do you offer refunds?",
        a: "No refunds after the trial converts. Every Business plan starts with a 7-day free trial precisely so you can test the workspace before paying; use it to invite people, connect a domain and try white-label.",
    },
    {
        q: "What happens if the subscription lapses?",
        a: "The workspace is suspended: members cannot create or read shares, but members, domains, shares and files are kept. The owner reactivates with the license key and everything comes back immediately. Nothing is deleted because of a lapse.",
    },
    {
        q: "Is 10 GB enough for our team?",
        a: "It is a lot for text and normal file transfers. Storage is pooled and files usually expire in days, so old files free up space automatically. The cap exists to isolate abuse on shared infrastructure, not to nickel-and-dime you. If your team genuinely needs more, contact us.",
    },
    {
        q: "Can we get SSO, SCIM or per-member API tokens?",
        a: "Not yet. Business supports invite-based member sessions and roles. SSO/SAML, directory sync and per-member API tokens are on the roadmap; tell us if they are a blocker for your company.",
    },
    {
        q: "How do I get help?",
        a: "Email info@textsharenow.com. We answer within 1–2 business days. The Team page and My Shares also explain every state, including a suspended workspace.",
    },
];

// Schema must come after `faqs` (TDZ otherwise).
useHead({
    script: [
        {
            type: "application/ld+json",
            innerHTML: JSON.stringify({
                "@context": "https://schema.org",
                "@type": "FAQPage",
                mainEntity: faqs.map((f) => ({
                    "@type": "Question",
                    name: f.q,
                    acceptedAnswer: { "@type": "Answer", text: f.a },
                })),
            }),
        },
        {
            type: "application/ld+json",
            innerHTML: JSON.stringify({
                "@context": "https://schema.org",
                "@type": "Product",
                name: "TextShareNow Business",
                description:
                    "Team workspace for TextShareNow: up to 100 members, 5 custom domains, white-label receive pages, roles, metadata-only audit and 10 GB pooled storage.",
                url: "https://www.textsharenow.com/business",
                offers: [
                    {
                        "@type": "Offer",
                        name: "Business Monthly",
                        price: "30.00",
                        priceCurrency: "USD",
                        availability: "https://schema.org/InStock",
                        url: "https://www.textsharenow.com/business",
                    },
                    {
                        "@type": "Offer",
                        name: "Business Annual",
                        price: "300.00",
                        priceCurrency: "USD",
                        availability: "https://schema.org/InStock",
                        url: "https://www.textsharenow.com/business",
                    },
                ],
            }),
        },
    ],
});
</script>
