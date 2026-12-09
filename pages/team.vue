<template>
    <div>
        <PageHero
            meta="Business workspace"
            title="Team"
            lead="Your company workspace: people, roles, domains, branding and billing in one place. Members never see the license key, and nobody can read anyone else's content."
        />

        <section class="section">
            <div class="wrap">
                <div v-if="!checked" class="tile flex items-center gap-3 text-[14px] text-muted">
                    <span class="h-2 w-2 animate-pulse rounded-full bg-brand" aria-hidden="true" />
                    Checking your workspace…
                </div>

                <!-- Billing lapsed: the workspace exists but access is suspended -->
                <div v-else-if="workspace?.status === 'suspended'" class="tile max-w-2xl">
                    <span class="inline-flex items-center gap-1.5 rounded-full border border-bad/30 bg-bad/5 px-2.5 py-1 text-[12px] font-semibold text-bad">Billing</span>
                    <h2 class="mt-4 text-[24px] font-semibold tracking-[-0.03em] text-ink">This workspace is suspended</h2>
                    <p v-if="workspace.role === 'owner'" class="mt-2 max-w-[54ch] text-[15px] leading-7 text-muted">
                        Your Business subscription lapsed. Reactivate it with your license key to bring the team back online — members, shares, domains and files are kept.
                    </p>
                    <p v-else class="mt-2 max-w-[54ch] text-[15px] leading-7 text-muted">
                        The workspace's Business subscription lapsed. Ask the workspace owner to update billing. Your shares are kept and will be available again once the workspace is reactivated.
                    </p>
                    <div class="mt-5 flex flex-wrap gap-2">
                        <template v-if="workspace.role === 'owner'">
                            <NuxtLink to="/pricing" class="btn-primary">Reactivate Business</NuxtLink>
                            <button type="button" class="btn-ghost" @click="openProModal('general', 'team_suspended')">I have a key</button>
                        </template>
                    </div>
                </div>

                <div v-else-if="!isPro" class="tile max-w-2xl">
                    <span class="inline-flex items-center gap-1.5 rounded-full border border-line bg-surface-2 px-2.5 py-1 text-[12px] font-semibold text-ink">
                        <TsnIcon name="lock" class="h-3 w-3" stroke="2.2" />
                        Business
                    </span>
                    <h2 class="mt-4 text-[24px] font-semibold tracking-[-0.03em] text-ink">Team access is part of Business</h2>
                    <p class="mt-2 max-w-[54ch] text-[15px] leading-7 text-muted">
                        Business gives your company one workspace: up to 100 employees, five custom domains, white-label links and a metadata-only audit trail — for a flat $30/month.
                    </p>
                    <div class="mt-5 flex flex-wrap gap-2">
                        <NuxtLink to="/pricing" class="btn-primary">See Business</NuxtLink>
                        <button type="button" class="btn-ghost" @click="openProModal('general', 'team_page')">I have a key</button>
                        <NuxtLink to="/business" class="btn-ghost">What's in Business?</NuxtLink>
                    </div>
                </div>

                <!-- Signed in with a licence that has no workspace yet -->
                <div v-else-if="!workspace" class="tile max-w-2xl">
                    <h2 class="text-[24px] font-semibold tracking-[-0.03em] text-ink">Set up your workspace</h2>
                    <p class="mt-2 max-w-[54ch] text-[15px] leading-7 text-muted">
                        Give your company a name. It appears to employees when they join and on nothing public. You can rename it any time.
                    </p>
                    <form class="mt-5 flex max-w-md flex-col gap-3 sm:flex-row" @submit.prevent="createWorkspace">
                        <input v-model="newName" type="text" class="field" placeholder="Acme Inc." maxlength="60" />
                        <button type="submit" class="btn-primary shrink-0" :disabled="creating">
                            {{ creating ? "Creating…" : "Create workspace" }}
                        </button>
                    </form>
                    <p v-if="error" class="mt-4 text-[14px] text-bad" role="alert">{{ error }}</p>
                </div>

                <!-- Plain employee -->
                <template v-else-if="workspace.role === 'member'">
                    <div class="flex items-center gap-3">
                        <span class="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-brand/10 text-[16px] font-bold text-brand">{{ initials(workspace.name) }}</span>
                        <div class="min-w-0">
                            <div class="flex flex-wrap items-center gap-2">
                                <h2 class="truncate text-[22px] font-semibold tracking-[-0.03em] text-ink">{{ workspace.name }}</h2>
                                <span class="rounded-full border border-line bg-surface-2 px-2.5 py-0.5 text-[12px] font-semibold text-ink">Business</span>
                                <span class="rounded-full border border-line px-2.5 py-0.5 text-[12px] font-medium text-muted">Member</span>
                            </div>
                            <p class="mt-1 text-[13px] text-muted">You're a member of this workspace.</p>
                        </div>
                    </div>
                    <div class="tile mt-5 max-w-2xl">
                        <h2 class="text-[22px] font-semibold tracking-[-0.03em] text-ink">You're in {{ workspace.name }}</h2>
                        <p class="mt-2 max-w-[54ch] text-[15px] leading-7 text-muted">
                            Create and receive shares from <NuxtLink to="/my-shares" class="text-link">My Shares</NuxtLink>. Your links use the company's custom domain, and only you and the workspace admins can see their metadata — never their contents.
                        </p>
                        <div class="mt-5 flex flex-wrap gap-2">
                            <NuxtLink to="/my-shares" class="btn-primary">Open My Shares</NuxtLink>
                            <button type="button" class="btn-ghost" @click="leaveWorkspace">Leave workspace</button>
                        </div>
                        <p v-if="error" class="mt-4 text-[14px] text-bad" role="alert">{{ error }}</p>
                    </div>
                </template>

                <!-- Owner / admin -->
                <template v-else>
                    <!-- Workspace header -->
                    <div class="tile !p-5 sm:!p-6">
                        <div class="flex flex-wrap items-start justify-between gap-4">
                            <div class="flex min-w-0 items-center gap-3">
                                <span class="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-brand/10 text-[16px] font-bold text-brand">{{ initials(workspace.name) }}</span>
                                <div class="min-w-0">
                                    <div class="flex flex-wrap items-center gap-2">
                                        <h2 class="truncate text-[22px] font-semibold tracking-[-0.03em] text-ink">{{ workspace.name }}</h2>
                                        <span class="rounded-full border border-line bg-surface-2 px-2.5 py-0.5 text-[12px] font-semibold text-ink">Business</span>
                                        <span class="rounded-full border border-line px-2.5 py-0.5 text-[12px] font-medium text-muted">{{ roleLabel }}</span>
                                        <span class="rounded-full border px-2.5 py-0.5 text-[12px] font-medium" :class="statusChipClass">{{ statusLabel }}</span>
                                    </div>
                                    <p class="mt-1 text-[13px] text-muted">
                                        {{ counts.members }} of {{ limits.members }} members
                                        · {{ counts.invites }} pending invite{{ counts.invites === 1 ? "" : "s" }}
                                        · {{ counts.domains }} of {{ domainLimit }} domains
                                    </p>
                                </div>
                            </div>
                            <div class="flex flex-wrap gap-2">
                                <button type="button" class="btn-ghost hidden sm:inline-flex" title="Command menu (Ctrl or ⌘ K)" aria-label="Open command menu" @click="openPalette">
                                    <TsnIcon name="search" class="h-4 w-4" />
                                    <span class="text-[12px] text-muted">⌘K</span>
                                </button>
                                <button type="button" class="btn-ghost" :disabled="loading" @click="load">
                                    {{ loading ? (data ? "Refreshing…" : "Loading…") : "Refresh" }}
                                </button>
                                <NuxtLink to="/my-shares" class="btn-primary">New share</NuxtLink>
                            </div>
                        </div>

                        <nav class="mt-5 flex gap-1 overflow-x-auto border-t border-line pt-3" role="tablist" aria-label="Workspace sections">
                            <button
                                v-for="t in TABS"
                                :key="t.id"
                                type="button"
                                role="tab"
                                :aria-selected="tab === t.id"
                                class="inline-flex shrink-0 items-center gap-1.5 rounded-md px-3 py-2 text-[14px] font-medium transition-colors"
                                :class="tab === t.id ? 'bg-surface-2 text-ink' : 'text-muted hover:text-ink'"
                                @click="tab = t.id"
                            >
                                {{ t.label }}
                                <span v-if="t.id === 'members' && counts.invites" class="rounded-full bg-brand/10 px-1.5 text-[11px] font-semibold text-brand">{{ counts.invites }}</span>
                            </button>
                        </nav>
                    </div>

                    <p v-if="error" class="mt-5 rounded-lg border border-bad/30 bg-bad/5 px-4 py-3 text-[14px] text-bad" role="alert">{{ error }}</p>

                    <div v-if="loading && !data" class="mt-6 grid gap-4 lg:grid-cols-3">
                        <div v-for="i in 3" :key="i" class="tile h-28 animate-pulse bg-surface-2/60" />
                    </div>

                    <template v-else>
                        <!-- Overview -->
                        <div v-if="tab === 'overview'" class="mt-6 space-y-4">
                            <div v-if="showOnboarding" class="tile">
                                <div class="flex flex-wrap items-center justify-between gap-3">
                                    <div>
                                        <h3 class="text-[18px] font-semibold tracking-[-0.02em] text-ink">Finish setting up your workspace</h3>
                                        <p class="mt-1 text-[13px] text-muted">{{ onboardingDone }} of {{ onboardingSteps.length }} done</p>
                                    </div>
                                    <button type="button" class="text-[13px] text-muted hover:text-ink" @click="hideOnboarding">Hide</button>
                                </div>
                                <div class="mt-4 h-1.5 overflow-hidden rounded-full bg-surface-2">
                                    <div class="h-full rounded-full bg-brand transition-all" :style="{ width: (onboardingDone / onboardingSteps.length) * 100 + '%' }" />
                                </div>
                                <ul class="mt-4 grid gap-2">
                                    <li v-for="s in onboardingSteps" :key="s.key" class="flex flex-wrap items-center gap-3 rounded-lg border border-line px-3 py-2.5">
                                        <span class="grid h-6 w-6 shrink-0 place-items-center rounded-full border" :class="s.done ? 'border-ok/30 bg-ok/10 text-ok' : 'border-line text-muted'">
                                            <TsnIcon :name="s.done ? 'check' : 'arrow'" class="h-3.5 w-3.5" stroke="2.6" />
                                        </span>
                                        <div class="min-w-0 flex-1">
                                            <p class="text-[14px] font-medium text-ink" :class="s.done ? 'opacity-60 line-through decoration-line' : ''">{{ s.title }}</p>
                                            <p class="text-[13px] text-muted">{{ s.desc }}</p>
                                        </div>
                                        <button v-if="!s.done" type="button" class="btn-ghost !h-8 !text-[13px]" @click="tab = s.tab">{{ s.action }}</button>
                                    </li>
                                </ul>
                            </div>

                            <div class="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                                <button type="button" class="tile flex flex-col items-start text-left transition-colors hover:bg-surface-2/40" @click="tab = 'members'">
                                    <span class="flex items-center gap-2 text-[13px] font-medium text-muted"><TsnIcon name="users" class="h-4 w-4" />Members</span>
                                    <span class="mt-2 text-[26px] font-bold tracking-[-0.04em] text-ink">{{ counts.members }}<span class="text-[14px] font-medium text-muted"> / {{ limits.members }}</span></span>
                                    <span class="mt-1 text-[12px] text-muted">{{ counts.invites }} pending invite{{ counts.invites === 1 ? "" : "s" }}</span>
                                </button>
                                <button type="button" class="tile flex flex-col items-start text-left transition-colors hover:bg-surface-2/40" @click="tab = 'domains'">
                                    <span class="flex items-center gap-2 text-[13px] font-medium text-muted"><TsnIcon name="globe" class="h-4 w-4" />Domains</span>
                                    <span class="mt-2 text-[26px] font-bold tracking-[-0.04em] text-ink">{{ counts.domains }}<span class="text-[14px] font-medium text-muted"> / {{ domainLimit }}</span></span>
                                    <span class="mt-1 truncate text-[12px] text-muted">{{ defaultDomain || "No domain connected" }}</span>
                                </button>
                                <button type="button" class="tile flex flex-col items-start text-left transition-colors hover:bg-surface-2/40" @click="tab = 'branding'">
                                    <span class="flex items-center gap-2 text-[13px] font-medium text-muted"><TsnIcon name="shield" class="h-4 w-4" />White-label</span>
                                    <span class="mt-2 text-[26px] font-bold tracking-[-0.04em] text-ink">{{ data?.workspace?.whiteLabel ? "On" : "Off" }}</span>
                                    <span class="mt-1 text-[12px] text-muted">on your custom domains</span>
                                </button>
                                <button type="button" class="tile flex flex-col items-start text-left transition-colors hover:bg-surface-2/40" @click="tab = 'billing'">
                                    <span class="flex items-center gap-2 text-[13px] font-medium text-muted"><TsnIcon name="clipboard" class="h-4 w-4" />Plan</span>
                                    <span class="mt-2 text-[26px] font-bold tracking-[-0.04em] text-ink">Business</span>
                                    <span class="mt-1 text-[12px] text-muted">{{ statusLabel }} · billed via Gumroad</span>
                                </button>
                            </div>

                            <div class="grid gap-4 lg:grid-cols-2">
                                <div class="tile">
                                    <div class="flex items-center justify-between gap-3">
                                        <h3 class="text-[18px] font-semibold tracking-[-0.02em] text-ink">Recent activity</h3>
                                        <button type="button" class="text-[13px] font-medium text-brand hover:underline" @click="tab = 'activity'">View all</button>
                                    </div>
                                    <ul v-if="recentAudit.length" class="mt-3 divide-y divide-line">
                                        <li v-for="(e, i) in recentAudit" :key="i" class="flex items-start gap-2.5 py-2.5">
                                            <span class="mt-0.5 grid h-7 w-7 shrink-0 place-items-center rounded-full bg-surface-2 text-muted"><TsnIcon :name="auditIcon(e)" class="h-3.5 w-3.5" /></span>
                                            <div class="min-w-0 flex-1">
                                                <p class="truncate text-[13px] text-ink">{{ auditLabel(e) }}</p>
                                                <p class="text-[12px] text-muted">{{ e.actor?.name || "System" }} · {{ timeAgo(e.t) }}</p>
                                            </div>
                                        </li>
                                    </ul>
                                    <p v-else class="mt-3 text-[13px] text-muted">{{ auditLoading ? "Loading…" : "No activity yet." }}</p>
                                </div>

                                <div class="tile">
                                    <h3 class="text-[18px] font-semibold tracking-[-0.02em] text-ink">Quick actions</h3>
                                    <div class="mt-3 grid gap-2">
                                        <button type="button" class="flex items-center gap-3 rounded-lg border border-line px-3 py-2.5 text-left text-[14px] font-medium text-ink transition-colors hover:bg-surface-2/50" @click="openInvite">
                                            <TsnIcon name="mail" class="h-4 w-4 text-muted" />Invite a teammate
                                        </button>
                                        <NuxtLink to="/my-shares" class="flex items-center gap-3 rounded-lg border border-line px-3 py-2.5 text-left text-[14px] font-medium text-ink transition-colors hover:bg-surface-2/50">
                                            <TsnIcon name="globe" class="h-4 w-4 text-muted" />Add or manage a domain
                                        </NuxtLink>
                                        <button type="button" class="flex items-center gap-3 rounded-lg border border-line px-3 py-2.5 text-left text-[14px] font-medium text-ink transition-colors hover:bg-surface-2/50" @click="tab = 'branding'">
                                            <TsnIcon name="shield" class="h-4 w-4 text-muted" />Configure white-label
                                        </button>
                                        <NuxtLink to="/my-shares" class="flex items-center gap-3 rounded-lg border border-line px-3 py-2.5 text-left text-[14px] font-medium text-ink transition-colors hover:bg-surface-2/50">
                                            <TsnIcon name="dashboard" class="h-4 w-4 text-muted" />Create a new share
                                        </NuxtLink>
                                    </div>
                                </div>
                            </div>
                        </div>

                        <!-- Members -->
                        <div v-else-if="tab === 'members'" class="mt-6 space-y-4">
                            <div class="tile">
                                <div class="flex flex-wrap items-center justify-between gap-3">
                                    <div>
                                        <h3 class="text-[18px] font-semibold tracking-[-0.02em] text-ink">Members</h3>
                                        <p class="mt-1 text-[13px] text-muted">{{ members.length }} of {{ limits.members }} seats used</p>
                                    </div>
                                    <div class="flex flex-wrap items-center gap-2">
                                        <input v-model="memberSearch" type="search" class="field !h-9 !w-44 sm:!w-52" placeholder="Search people…" aria-label="Search members" />
                                        <button type="button" class="btn-primary !h-9" @click="openInvite">Invite people</button>
                                    </div>
                                </div>

                                <div class="mt-4 hidden gap-3 border-b border-line pb-2 text-[12px] font-semibold uppercase tracking-[0.06em] text-muted sm:grid sm:grid-cols-[minmax(0,1fr)_110px_120px_80px]">
                                    <span>Person</span>
                                    <span>Role</span>
                                    <span>Last active</span>
                                    <span class="text-right">Actions</span>
                                </div>
                                <ul class="divide-y divide-line">
                                    <li v-for="m in filteredMembers" :key="m.id" class="grid gap-2 py-3 sm:grid-cols-[minmax(0,1fr)_110px_120px_80px] sm:items-center sm:gap-3">
                                        <div class="flex min-w-0 items-center gap-2.5">
                                            <span class="grid h-8 w-8 shrink-0 place-items-center rounded-full text-[12px] font-semibold" :class="avatarClass(m)">{{ initials(m.name) }}</span>
                                            <div class="min-w-0">
                                                <p class="truncate text-[14px] font-medium text-ink">
                                                    {{ m.name }}
                                                    <span v-if="m.isYou" class="text-[12px] font-normal text-muted">(you)</span>
                                                </p>
                                                <p class="truncate text-[13px] text-muted">{{ m.email || "No email" }}</p>
                                            </div>
                                        </div>
                                        <div>
                                            <select
                                                v-if="isOwner && m.role !== 'owner'"
                                                class="field !w-auto !py-1 !text-[13px]"
                                                :value="m.role"
                                                :aria-label="`Role for ${m.name}`"
                                                @change="changeRole(m, $event.target.value)"
                                            >
                                                <option value="member">Member</option>
                                                <option value="admin">Admin</option>
                                            </select>
                                            <span v-else class="inline-flex rounded-full border border-line px-2.5 py-0.5 text-[12px] font-medium capitalize text-muted">{{ m.role }}</span>
                                        </div>
                                        <p class="text-[13px] text-muted">{{ m.isYou ? "Active now" : m.lastSeenAt ? timeAgo(m.lastSeenAt) : "Not yet" }}</p>
                                        <div class="sm:text-right">
                                            <button v-if="canRemove(m)" type="button" class="text-[13px] font-medium text-muted hover:text-bad" @click="removeMember(m)">Remove</button>
                                        </div>
                                    </li>
                                </ul>
                                <p v-if="!filteredMembers.length" class="py-8 text-center text-[14px] text-muted">No one matches “{{ memberSearch }}”.</p>
                            </div>

                            <div class="tile">
                                <div class="flex flex-wrap items-center justify-between gap-3">
                                    <div>
                                        <h3 class="text-[18px] font-semibold tracking-[-0.02em] text-ink">Pending invites</h3>
                                        <p class="mt-1 text-[13px] text-muted">Invites expire after 7 days.</p>
                                    </div>
                                    <span class="rounded-full bg-surface-2 px-2.5 py-0.5 text-[12px] font-semibold text-muted">{{ pendingInvites.length }}</span>
                                </div>
                                <p v-if="!pendingInvites.length" class="mt-4 text-[13px] text-muted">No pending invites.</p>
                                <ul v-else class="mt-3 divide-y divide-line">
                                    <li v-for="i in pendingInvites" :key="i.token" class="flex flex-wrap items-center gap-3 py-3">
                                        <span class="grid h-8 w-8 shrink-0 place-items-center rounded-full border border-dashed border-line text-muted"><TsnIcon name="mail" class="h-4 w-4" /></span>
                                        <div class="min-w-0 flex-1">
                                            <p class="truncate text-[14px] font-medium text-ink">{{ i.email || "Shareable link" }}</p>
                                            <p class="text-[13px] text-muted">{{ roleLabelFor(i.role) }} · {{ expiryText(i.expiresAt) }}</p>
                                        </div>
                                        <div class="flex gap-2">
                                            <button type="button" class="btn-ghost !h-8 !px-2.5 !text-[13px]" @click="copy(i.url, i.token)">
                                                {{ copied === i.token ? "Copied" : "Copy link" }}
                                            </button>
                                            <button type="button" class="btn-ghost !h-8 !px-2.5 !text-[13px] hover:!text-bad" @click="revoke(i)">Revoke</button>
                                        </div>
                                    </li>
                                </ul>
                            </div>
                        </div>

                        <!-- Domains -->
                        <div v-else-if="tab === 'domains'" class="mt-6 space-y-4">
                            <div class="tile">
                                <div class="flex flex-wrap items-center justify-between gap-3">
                                    <div>
                                        <h3 class="text-[18px] font-semibold tracking-[-0.02em] text-ink">Custom domains</h3>
                                        <p class="mt-1 text-[13px] text-muted">{{ counts.domains }} of {{ domainLimit }} used · shared by the whole workspace</p>
                                    </div>
                                    <NuxtLink to="/my-shares" class="btn-ghost">Manage in My Shares</NuxtLink>
                                </div>

                                <div v-if="domains.length" class="mt-4 grid gap-3">
                                    <article v-for="d in domains" :key="d.host" class="rounded-lg border border-line p-3.5">
                                        <div class="flex flex-wrap items-center justify-between gap-2">
                                            <div class="flex min-w-0 items-center gap-2.5">
                                                <TsnIcon name="globe" class="h-4 w-4 shrink-0 text-muted" />
                                                <p class="truncate text-[14px] font-medium text-ink">{{ d.host }}</p>
                                                <span v-if="d.isDefault" class="rounded-full bg-brand/10 px-2 py-0.5 text-[11px] font-semibold text-brand">Default</span>
                                            </div>
                                            <span class="rounded-full border px-2.5 py-0.5 text-[12px] font-medium" :class="domainStatus(d.status).cls">{{ domainStatus(d.status).label }}</span>
                                        </div>

                                        <ol v-if="d.status !== 'suspended'" class="mt-3 flex flex-wrap items-center gap-y-1 text-[12px]">
                                            <li v-for="(s, i) in domainSteps(d)" :key="s.label" class="flex items-center">
                                                <span
                                                    class="grid h-5 w-5 place-items-center rounded-full border text-[10px] font-semibold"
                                                    :class="s.state === 'done' ? 'border-ok/30 bg-ok/10 text-ok' : s.state === 'current' ? 'border-brand bg-brand/10 text-brand' : 'border-line text-muted'"
                                                >
                                                    <TsnIcon v-if="s.state === 'done'" name="check" class="h-3 w-3" stroke="3" />
                                                    <template v-else>{{ i + 1 }}</template>
                                                </span>
                                                <span class="ml-1.5" :class="s.state === 'todo' ? 'text-muted' : 'text-ink'">{{ s.label }}</span>
                                                <span v-if="i < domainSteps(d).length - 1" class="mx-2 h-px w-5 bg-line" aria-hidden="true" />
                                            </li>
                                        </ol>

                                        <div v-if="d.status === 'pending_txt'" class="mt-3 rounded-md border border-line bg-surface-2/60 p-2.5">
                                            <p class="text-[12px] font-semibold text-ink">Ownership TXT record</p>
                                            <p class="mt-1 break-all text-[12px] text-muted">{{ d.txtName }} → {{ d.txtValue }}</p>
                                            <button type="button" class="btn-ghost mt-2 !h-7 !px-2 !text-[12px]" @click="copy(d.txtValue, d.txtName)">
                                                {{ copied === d.txtName ? "Copied" : "Copy value" }}
                                            </button>
                                        </div>

                                        <div v-if="d.certTxtName" class="mt-2 rounded-md border border-line bg-surface-2/60 p-2.5">
                                            <p class="text-[12px] font-semibold text-ink">Certificate validation TXT record</p>
                                            <p class="mt-1 break-all text-[12px] text-muted">{{ d.certTxtName }} → {{ d.certTxtValue }}</p>
                                            <button type="button" class="btn-ghost mt-2 !h-7 !px-2 !text-[12px]" @click="copy(d.certTxtValue, d.certTxtName)">
                                                {{ copied === d.certTxtName ? "Copied" : "Copy value" }}
                                            </button>
                                        </div>

                                        <p v-if="d.status === 'pending_cert'" class="mt-2 text-[12px] text-muted">DNS is verified. The TLS certificate is being issued automatically.</p>
                                        <p v-if="d.lastError" class="mt-2 text-[12px] text-bad">{{ d.lastError }}</p>

                                        <div class="mt-3 flex flex-wrap items-center justify-between gap-2">
                                            <p class="text-[12px] text-muted">TLS is issued automatically once DNS resolves.</p>
                                            <div class="flex gap-2">
                                                <button type="button" class="btn-ghost !h-7 !px-2 !text-[12px]" :disabled="loading" @click="load">Check again</button>
                                                <NuxtLink to="/my-shares" class="btn-ghost !h-7 !px-2 !text-[12px]">Manage</NuxtLink>
                                            </div>
                                        </div>
                                    </article>
                                </div>

                                <div v-else class="mt-4 rounded-lg border border-dashed border-line p-6 text-center">
                                    <TsnIcon name="globe" class="mx-auto h-6 w-6 text-muted" />
                                    <p class="mt-2 text-[14px] font-medium text-ink">No custom domain yet</p>
                                    <p class="mx-auto mt-1 max-w-[46ch] text-[13px] text-muted">Point a subdomain like links.yourcompany.com at TextShareNow with a CNAME. TLS is issued automatically.</p>
                                    <NuxtLink to="/my-shares" class="btn-primary mt-4 !h-9">Add a domain</NuxtLink>
                                </div>

                                <p class="mt-4 text-[13px] text-muted">Members can use the workspace domain, but only owners and admins can add or remove domains.</p>
                            </div>

                            <div class="tile">
                                <h3 class="text-[18px] font-semibold tracking-[-0.02em] text-ink">How it works</h3>
                                <ol class="mt-3 grid gap-2 text-[14px] leading-6 text-muted">
                                    <li>1. Add the subdomain in My Shares → Domain.</li>
                                    <li>2. Create the CNAME record it shows at your DNS provider.</li>
                                    <li>3. Wait for verification and the certificate (usually minutes).</li>
                                    <li>4. Set it as default so every new link uses it.</li>
                                </ol>
                            </div>
                        </div>

                        <!-- Branding -->
                        <div v-else-if="tab === 'branding'" class="mt-6 grid gap-4 lg:grid-cols-2">
                            <div class="tile">
                                <h3 class="text-[18px] font-semibold tracking-[-0.02em] text-ink">Workspace name</h3>
                                <p class="mt-1 text-[13px] text-muted">Shown to members when they join. Never public.</p>
                                <form v-if="isOwner" class="mt-4 flex gap-2" @submit.prevent="renameWorkspace">
                                    <input v-model="renameTo" type="text" class="field" maxlength="60" placeholder="Workspace name" aria-label="Workspace name" />
                                    <button type="submit" class="btn-ghost shrink-0" :disabled="renaming">{{ renaming ? "Saving…" : "Save" }}</button>
                                </form>
                                <p v-else class="mt-4 text-[14px] text-ink">{{ workspace.name }}</p>
                                <p v-if="!isOwner" class="mt-3 text-[12px] text-muted">Only the owner can rename the workspace.</p>
                            </div>

                            <div class="tile">
                                <div class="flex items-start justify-between gap-3">
                                    <div>
                                        <h3 class="text-[18px] font-semibold tracking-[-0.02em] text-ink">White-label</h3>
                                        <p class="mt-1 text-[13px] text-muted">Hide “Powered by TextShareNow” on your custom domains.</p>
                                    </div>
                                    <button
                                        type="button"
                                        role="switch"
                                        :aria-checked="!!data?.workspace?.whiteLabel"
                                        :disabled="!isOwner"
                                        class="relative mt-1 inline-flex h-6 w-11 shrink-0 items-center rounded-full border transition-colors disabled:opacity-40"
                                        :class="data?.workspace?.whiteLabel ? 'border-brand bg-brand' : 'border-line bg-surface-2'"
                                        aria-label="White-label receive page"
                                        @click="toggleWhiteLabel(!data?.workspace?.whiteLabel)"
                                    >
                                        <span class="inline-block h-4 w-4 rounded-full bg-surface shadow-card transition-transform" :class="data?.workspace?.whiteLabel ? 'translate-x-6 bg-on-brand' : 'translate-x-1'" />
                                    </button>
                                </div>

                                <div class="mt-4 rounded-xl border border-line bg-bg p-4">
                                    <p class="text-center text-[12px] font-semibold uppercase tracking-[0.1em] text-muted">Receive page preview</p>
                                    <div class="mx-auto mt-3 max-w-[260px] rounded-lg border border-line bg-surface p-3 text-center">
                                        <p class="text-[13px] font-medium text-ink">Receive Text or Files</p>
                                        <div class="mx-auto mt-2 h-9 w-full rounded-md border border-line bg-bg" />
                                        <p v-if="!data?.workspace?.whiteLabel" class="mt-3 text-[11px] text-muted">Powered by TextShareNow</p>
                                        <p v-else class="mt-3 text-[11px] font-medium text-brand">Your brand only</p>
                                    </div>
                                </div>
                                <p v-if="!isOwner" class="mt-3 text-[12px] text-muted">Only the owner can change branding.</p>
                            </div>
                        </div>

                        <!-- Billing -->
                        <div v-else-if="tab === 'billing'" class="mt-6 space-y-4">
                            <div class="tile">
                                <div class="flex flex-wrap items-start justify-between gap-4">
                                    <div>
                                        <div class="flex flex-wrap items-center gap-2">
                                            <h3 class="text-[20px] font-semibold tracking-[-0.02em] text-ink">Business</h3>
                                            <span class="rounded-full border px-2.5 py-0.5 text-[12px] font-medium" :class="statusChipClass">{{ statusLabel }}</span>
                                        </div>
                                        <p class="mt-1 text-[14px] text-muted">$30/month or $300/year · billed via Gumroad</p>
                                    </div>
                                    <a
                                        v-if="isOwner"
                                        href="https://gumroad.com/library"
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        class="btn-ghost"
                                    >Manage on Gumroad</a>
                                    <p v-else class="text-[13px] text-muted">Ask the owner to manage billing.</p>
                                </div>

                                <div class="mt-5 grid gap-5 sm:grid-cols-2">
                                    <div>
                                        <div class="flex justify-between text-[13px]">
                                            <span class="flex items-center gap-1.5 text-muted"><TsnIcon name="users" class="h-3.5 w-3.5" />Members</span>
                                            <span class="font-medium text-ink">{{ counts.members }} / {{ limits.members }}</span>
                                        </div>
                                        <div class="mt-1.5 h-2 overflow-hidden rounded-full bg-surface-2">
                                            <div class="h-full rounded-full" :class="meterClass(memberPct)" :style="{ width: memberPct + '%' }" />
                                        </div>
                                    </div>
                                    <div>
                                        <div class="flex justify-between text-[13px]">
                                            <span class="flex items-center gap-1.5 text-muted"><TsnIcon name="globe" class="h-3.5 w-3.5" />Domains</span>
                                            <span class="font-medium text-ink">{{ counts.domains }} / {{ domainLimit }}</span>
                                        </div>
                                        <div class="mt-1.5 h-2 overflow-hidden rounded-full bg-surface-2">
                                            <div class="h-full rounded-full" :class="meterClass(domainPct)" :style="{ width: domainPct + '%' }" />
                                        </div>
                                    </div>
                                    <div>
                                        <div class="flex justify-between text-[13px]">
                                            <span class="flex items-center gap-1.5 text-muted"><TsnIcon name="folder" class="h-3.5 w-3.5" />Pooled storage</span>
                                            <span class="font-medium text-ink">{{ formatBytes(usage.storageBytes) }} / {{ formatBytes(limits.storageBytes) }}</span>
                                        </div>
                                        <div class="mt-1.5 h-2 overflow-hidden rounded-full bg-surface-2">
                                            <div class="h-full rounded-full" :class="meterClass(storagePct)" :style="{ width: storagePct + '%' }" />
                                        </div>
                                    </div>
                                    <div>
                                        <div class="flex justify-between text-[13px]">
                                            <span class="flex items-center gap-1.5 text-muted"><TsnIcon name="file" class="h-3.5 w-3.5" />Live transfers</span>
                                            <span class="font-medium text-ink">{{ usage.liveFiles }} / {{ limits.liveFiles }}</span>
                                        </div>
                                        <div class="mt-1.5 h-2 overflow-hidden rounded-full bg-surface-2">
                                            <div class="h-full rounded-full" :class="meterClass(livePct)" :style="{ width: livePct + '%' }" />
                                        </div>
                                    </div>
                                </div>
                                <p class="mt-3 text-[12px] text-muted">Storage counts files that are still live. Files free their space automatically when they expire or are downloaded.</p>
                            </div>

                            <div class="tile text-[13px] leading-6 text-muted">
                                <p><strong class="text-ink">7-day free trial.</strong> You are not charged until the trial ends.</p>
                                <p class="mt-1"><strong class="text-ink">No refunds after the trial.</strong> The trial is the evaluation window.</p>
                                <p class="mt-1">If billing lapses, the workspace is suspended, but members, domains, shares and files are kept.</p>
                                <p class="mt-3">Need more than 100 members? <NuxtLink to="/contact" class="text-link">Contact us</NuxtLink>.</p>
                            </div>
                        </div>

                        <!-- Activity -->
                        <div v-else-if="tab === 'activity'" class="mt-6">
                            <div class="tile">
                                <div class="flex flex-wrap items-center justify-between gap-3">
                                    <h3 class="text-[18px] font-semibold tracking-[-0.02em] text-ink">Activity</h3>
                                    <span class="text-[12px] text-muted">Metadata only · last 200 events · kept 1 year</span>
                                </div>
                                <div class="mt-3 flex flex-wrap gap-1.5">
                                    <button
                                        v-for="f in activityFilters"
                                        :key="f.id"
                                        type="button"
                                        class="rounded-full border px-3 py-1 text-[13px] font-medium transition-colors"
                                        :class="activityFilter === f.id ? 'border-brand bg-brand/10 text-brand' : 'border-line text-muted hover:text-ink'"
                                        @click="activityFilter = f.id"
                                    >{{ f.label }}</button>
                                </div>
                                <ul v-if="filteredAudit.length" class="mt-4 divide-y divide-line">
                                    <li v-for="(e, i) in filteredAudit" :key="i" class="flex items-start gap-3 py-3">
                                        <span class="mt-0.5 grid h-7 w-7 shrink-0 place-items-center rounded-full bg-surface-2 text-muted"><TsnIcon :name="auditIcon(e)" class="h-3.5 w-3.5" /></span>
                                        <div class="min-w-0 flex-1">
                                            <p class="text-[14px] text-ink">{{ auditLabel(e) }}</p>
                                            <p class="text-[12px] text-muted">{{ e.actor?.name || "System" }} · {{ timeAgo(e.t) }}</p>
                                        </div>
                                        <span class="shrink-0 text-[12px] text-muted">{{ formatDate(e.t) }}</span>
                                    </li>
                                </ul>
                                <p v-else class="py-8 text-center text-[14px] text-muted">{{ auditLoading ? "Loading…" : "No activity in this category yet." }}</p>
                            </div>
                        </div>
                    </template>
                </template>
            </div>
        </section>

        <!-- Invite modal -->
        <div v-if="inviteOpen" class="fixed inset-0 z-50 flex items-end justify-center bg-black/50 p-4 sm:items-center" role="presentation" @click.self="closeInvite">
            <div class="w-full max-w-md rounded-xl border border-line bg-surface p-5 shadow-card" role="dialog" aria-modal="true" aria-labelledby="invite-title">
                <div class="flex items-start justify-between gap-3">
                    <div>
                        <h2 id="invite-title" class="text-[19px] font-semibold tracking-[-0.02em] text-ink">Invite people</h2>
                        <p class="mt-1 text-[13px] text-muted">They join with a link. No password, no license key.</p>
                    </div>
                    <button type="button" class="btn-icon" aria-label="Close" @click="closeInvite"><TsnIcon name="x" class="h-4 w-4" /></button>
                </div>

                <form class="mt-4 space-y-3" @submit.prevent="sendInvite">
                    <div>
                        <label for="invite-email" class="field-label">Email <span class="font-normal text-muted">(optional)</span></label>
                        <input id="invite-email" ref="inviteEmailInput" v-model="inviteEmail" type="email" class="field" placeholder="teammate@acme.com" autocomplete="off" />
                        <p class="mt-1 text-[12px] text-muted">Leave it empty to create a copyable link.</p>
                    </div>
                    <div>
                        <p class="field-label">Role</p>
                        <div class="grid gap-2">
                            <label
                                v-for="r in inviteRoles"
                                :key="r.value"
                                class="flex cursor-pointer items-start gap-2.5 rounded-lg border p-2.5 transition-colors"
                                :class="inviteRole === r.value ? 'border-brand bg-brand/5' : 'border-line hover:bg-surface-2/40'"
                            >
                                <input v-model="inviteRole" type="radio" :value="r.value" class="mt-1 h-4 w-4" />
                                <span>
                                    <span class="block text-[14px] font-medium text-ink">{{ r.label }}</span>
                                    <span class="block text-[12px] leading-5 text-muted">{{ r.desc }}</span>
                                </span>
                            </label>
                        </div>
                    </div>
                    <p v-if="modalError" class="rounded-md border border-bad/30 bg-bad/5 px-3 py-2 text-[13px] text-bad" role="alert">{{ modalError }}</p>
                    <button type="submit" class="btn-primary w-full" :disabled="inviting">{{ inviting ? "Creating…" : "Create invite" }}</button>
                </form>

                <div v-if="lastInvite" class="mt-4 rounded-lg border border-line bg-surface-2 p-3">
                    <p class="text-[12px] font-semibold uppercase tracking-[0.1em] text-muted">Invite link</p>
                    <p class="mt-1 break-all text-[13px] text-ink">{{ lastInvite.url }}</p>
                    <button type="button" class="btn-ghost mt-2 w-full !h-8 !text-[13px]" @click="copy(lastInvite.url, lastInvite.token)">
                        {{ copied === lastInvite.token ? "Copied" : "Copy link" }}
                    </button>
                    <p v-if="lastEmailed" class="mt-2 text-[12px] text-ok">Email sent.</p>
                    <p v-else-if="lastInvite.email" class="mt-2 text-[12px] text-muted">Email could not be sent — copy the link instead.</p>
                </div>
            </div>
        </div>
        <!-- Confirm dialog -->
        <div v-if="confirmState" class="fixed inset-0 z-[60] flex items-center justify-center bg-black/50 p-4" role="presentation" @click.self="resolveConfirm(false)">
            <div class="w-full max-w-sm rounded-xl border border-line bg-surface p-5 shadow-card" role="alertdialog" aria-modal="true" aria-labelledby="confirm-title">
                <h2 id="confirm-title" class="text-[18px] font-semibold tracking-[-0.02em] text-ink">{{ confirmState.title }}</h2>
                <p class="mt-2 text-[14px] leading-6 text-muted">{{ confirmState.message }}</p>
                <div class="mt-5 flex justify-end gap-2">
                    <button type="button" class="btn-ghost" @click="resolveConfirm(false)">Cancel</button>
                    <button
                        type="button"
                        :class="confirmState.danger ? 'btn bg-bad text-white hover:bg-bad/90' : 'btn-primary'"
                        @click="resolveConfirm(true)"
                    >{{ confirmState.confirmLabel }}</button>
                </div>
            </div>
        </div>

        <!-- Command menu -->
        <div v-if="paletteOpen" class="fixed inset-0 z-[65] flex items-start justify-center bg-black/40 p-4 pt-[12vh]" role="presentation" @click.self="closePalette">
            <div class="w-full max-w-md overflow-hidden rounded-xl border border-line bg-surface shadow-card" role="dialog" aria-modal="true" aria-label="Command menu">
                <div class="flex items-center gap-2 border-b border-line px-3">
                    <TsnIcon name="search" class="h-4 w-4 shrink-0 text-muted" />
                    <input
                        ref="paletteInput"
                        v-model="paletteQuery"
                        type="text"
                        class="h-11 w-full bg-transparent text-[14px] text-ink !outline-none placeholder:text-muted/70"
                        placeholder="Search actions…"
                        aria-label="Search actions"
                    />
                    <kbd class="rounded border border-line px-1.5 py-0.5 text-[11px] text-muted">esc</kbd>
                </div>
                <ul class="max-h-[320px] overflow-y-auto p-1.5">
                    <li v-for="(a, i) in filteredActions" :key="a.id">
                        <button
                            type="button"
                            class="flex w-full items-center gap-2.5 rounded-md px-2.5 py-2 text-left text-[14px] text-ink"
                            :class="i === paletteIndex ? 'bg-surface-2' : ''"
                            @mouseenter="paletteIndex = i"
                            @click="runPaletteAction(a)"
                        >
                            <TsnIcon :name="a.icon" class="h-4 w-4 text-muted" />
                            <span class="flex-1">{{ a.label }}</span>
                            <span class="text-[11px] uppercase tracking-[0.06em] text-muted">{{ a.hint }}</span>
                        </button>
                    </li>
                    <li v-if="!filteredActions.length" class="px-3 py-6 text-center text-[13px] text-muted">No matching actions.</li>
                </ul>
            </div>
        </div>

        <!-- Toasts -->
        <div class="pointer-events-none fixed bottom-4 right-4 z-[70] flex w-[min(92vw,360px)] flex-col gap-2" aria-live="polite">
            <div
                v-for="t in toasts"
                :key="t.id"
                class="pointer-events-auto flex items-start gap-2 rounded-lg border bg-surface px-4 py-3 text-[14px] shadow-card"
                :class="t.type === 'bad' ? 'border-bad/30' : 'border-ok/30'"
            >
                <TsnIcon :name="t.type === 'bad' ? 'alert' : 'check'" class="mt-0.5 h-4 w-4 shrink-0" :class="t.type === 'bad' ? 'text-bad' : 'text-ok'" stroke="2.4" />
                <span class="text-ink">{{ t.message }}</span>
            </div>
        </div>
    </div>
</template>

<script setup>
useSeo({
    title: "Team",
    description: "Manage your TextShareNow Business workspace: members, roles, invites, domains, branding and activity.",
    pagePath: "/team",
});
useHead({ meta: [{ name: "robots", content: "noindex, nofollow" }] });

const { isPro, checked, workspace, checkStatus } = usePremium();
const { open: openProModal } = useProModal();

const TABS = [
    { id: "overview", label: "Overview" },
    { id: "members", label: "Members" },
    { id: "domains", label: "Domains" },
    { id: "branding", label: "Branding" },
    { id: "billing", label: "Billing" },
    { id: "activity", label: "Activity" },
];

const tab = ref("overview");
const data = ref(null);
const audit = ref([]);
const auditLoading = ref(false);
const loading = ref(false);
const error = ref("");
const toasts = ref([]);
const confirmState = ref(null);
const paletteOpen = ref(false);
const paletteQuery = ref("");
const paletteIndex = ref(0);
const paletteInput = ref(null);
const modalError = ref("");
const creating = ref(false);
const inviting = ref(false);
const renaming = ref(false);
const newName = ref("");
const renameTo = ref("");
const inviteOpen = ref(false);
const inviteEmail = ref("");
const inviteRole = ref("member");
const inviteEmailInput = ref(null);
const lastInvite = ref(null);
const lastEmailed = ref(false);
const copied = ref("");
const memberSearch = ref("");
const activityFilter = ref("all");
const onboardingHidden = ref(false);
let toastSeq = 0;
let confirmResolve = null;

const isOwner = computed(() => workspace.value?.role === "owner");
const roleLabel = computed(() => (workspace.value?.role === "admin" ? "Admin" : "Owner"));

const members = computed(() => data.value?.members || []);
const pendingInvites = computed(() => data.value?.invites || []);
const domains = computed(() => data.value?.domains || []);
const counts = computed(() => data.value?.counts || { members: 0, invites: 0, domains: 0 });
const limits = computed(() => data.value?.limits || { members: 100, domains: 5 });
const domainLimit = computed(() => data.value?.domainLimit || limits.value.domains || 5);

const defaultDomain = computed(
    () => domains.value.find((d) => d.isDefault)?.host || domains.value.find((d) => d.status === "active")?.host || null,
);
const filteredMembers = computed(() => {
    const q = memberSearch.value.trim().toLowerCase();
    if (!q) return members.value;
    return members.value.filter((m) => `${m.name} ${m.email || ""}`.toLowerCase().includes(q));
});

const statusLabel = computed(() => {
    const s = workspace.value?.status || data.value?.workspace?.status || "active";
    return { active: "Active", grace: "Grace period", suspended: "Suspended" }[s] || s;
});
const statusChipClass = computed(() => {
    const s = workspace.value?.status || data.value?.workspace?.status || "active";
    if (s === "suspended") return "border-bad/30 bg-bad/5 text-bad";
    if (s === "grace") return "border-brand/30 bg-brand/5 text-brand";
    return "border-ok/30 bg-ok/5 text-ok";
});

const memberPct = computed(() => Math.min(100, Math.round((counts.value.members / (limits.value.members || 100)) * 100)));
const domainPct = computed(() => Math.min(100, Math.round((counts.value.domains / (domainLimit.value || 5)) * 100)));
const usage = computed(() => data.value?.usage || { storageBytes: 0, liveFiles: 0 });
const storagePct = computed(() => Math.min(100, Math.round((usage.value.storageBytes / (limits.value.storageBytes || 1)) * 100)));
const livePct = computed(() => Math.min(100, Math.round((usage.value.liveFiles / (limits.value.liveFiles || 1)) * 100)));

function meterClass(pct) {
    if (pct >= 80) return "bg-bad";
    if (pct >= 60) return "bg-brand/80";
    return "bg-brand";
}

function formatBytes(n) {
    const v = Number(n) || 0;
    if (v >= 1073741824) return `${(v / 1073741824).toFixed(v >= 10737418240 ? 1 : 2)} GB`;
    if (v >= 1048576) return `${(v / 1048576).toFixed(1)} MB`;
    if (v >= 1024) return `${Math.round(v / 1024)} KB`;
    return `${v} B`;
}

const inviteRoles = computed(() => [
    { value: "member", label: "Member", desc: "Creates and manages only their own shares. Never sees the workspace key." },
    ...(isOwner.value
        ? [{ value: "admin", label: "Admin", desc: "Manages people and domains, and sees metadata. Never sees content." }]
        : []),
]);

const activityFilters = [
    { id: "all", label: "All" },
    { id: "people", label: "People" },
    { id: "billing", label: "Billing" },
    { id: "workspace", label: "Workspace" },
];
const filteredAudit = computed(() =>
    activityFilter.value === "all" ? audit.value : audit.value.filter((e) => eventCategory(e) === activityFilter.value),
);

const recentAudit = computed(() => audit.value.slice(0, 5));

const onboardingSteps = computed(() => [
    {
        key: "invite",
        title: "Invite your first teammate",
        desc: "Members get their own account and never see the license key.",
        done: members.value.length > 1 || pendingInvites.value.length > 0,
        action: "Invite people",
        tab: "members",
    },
    {
        key: "domain",
        title: "Connect a custom domain",
        desc: "Use links.yourcompany.com on everything your team shares.",
        done: counts.value.domains > 0,
        action: "View domains",
        tab: "domains",
    },
    {
        key: "brand",
        title: "Turn on white-label",
        desc: "Hide “Powered by TextShareNow” on your domains.",
        done: !!data.value?.workspace?.whiteLabel && counts.value.domains > 0,
        action: "Open branding",
        tab: "branding",
    },
]);
const onboardingDone = computed(() => onboardingSteps.value.filter((s) => s.done).length);
const showOnboarding = computed(() => !onboardingHidden.value && onboardingDone.value < onboardingSteps.value.length);

function toast(message, type = "ok") {
    const id = ++toastSeq;
    toasts.value = [...toasts.value, { id, message, type }];
    setTimeout(() => {
        toasts.value = toasts.value.filter((t) => t.id !== id);
    }, 4200);
}

function initials(name) {
    const parts = String(name || "").trim().split(/\s+/).slice(0, 2);
    return parts.map((p) => p[0]).join("").toUpperCase() || "W";
}

function avatarClass(m) {
    if (m.role === "owner") return "bg-brand/10 text-brand";
    if (m.role === "admin") return "bg-ink/10 text-ink";
    return "bg-surface-2 text-muted";
}

function roleLabelFor(role) {
    return { owner: "Owner", admin: "Admin", member: "Member" }[role] || role;
}

function formatDate(value) {
    if (!value) return "";
    const date = typeof value === "number" ? new Date(value * 1000) : new Date(value);
    if (Number.isNaN(date.getTime())) return "";
    return date.toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" });
}

function timeAgo(value) {
    if (!value) return "";
    const date = typeof value === "number" ? new Date(value * 1000) : new Date(value);
    if (Number.isNaN(date.getTime())) return "";
    const seconds = Math.max(1, Math.floor((Date.now() - date.getTime()) / 1000));
    if (seconds < 60) return "just now";
    const minutes = Math.floor(seconds / 60);
    if (minutes < 60) return `${minutes}m ago`;
    const hours = Math.floor(minutes / 60);
    if (hours < 24) return `${hours}h ago`;
    const days = Math.floor(hours / 24);
    if (days < 30) return `${days}d ago`;
    return formatDate(value);
}

function expiryText(expiresAt) {
    if (!expiresAt) return "";
    const days = Math.max(0, Math.ceil((expiresAt * 1000 - Date.now()) / 86400000));
    if (days === 0) return "expires today";
    return `expires in ${days} day${days === 1 ? "" : "s"}`;
}

const DOMAIN_STATUS = {
    active: { label: "Active", cls: "border-ok/30 bg-ok/5 text-ok" },
    pending_txt: { label: "Waiting for DNS", cls: "border-brand/30 bg-brand/5 text-brand" },
    pending_cert: { label: "Issuing certificate", cls: "border-brand/30 bg-brand/5 text-brand" },
    suspended: { label: "Suspended", cls: "border-bad/30 bg-bad/5 text-bad" },
};
function domainStatus(status) {
    return DOMAIN_STATUS[status] || { label: status, cls: "border-line bg-surface-2 text-muted" };
}

function domainSteps(d) {
    if (d.status === "active") {
        return [
            { label: "DNS record", state: "done" },
            { label: "Verified", state: "done" },
            { label: "Certificate", state: "done" },
            { label: "Active", state: "done" },
        ];
    }
    if (d.status === "pending_cert") {
        return [
            { label: "DNS record", state: "done" },
            { label: "Verified", state: "done" },
            { label: "Certificate", state: "current" },
            { label: "Active", state: "todo" },
        ];
    }
    return [
        { label: "DNS record", state: "current" },
        { label: "Verified", state: "todo" },
        { label: "Certificate", state: "todo" },
        { label: "Active", state: "todo" },
    ];
}

function auditLabel(e) {
    const labels = {
        "workspace.created": "Workspace created",
        "workspace.updated": "Workspace settings updated",
        "workspace.suspended": "Workspace suspended (billing)",
        "workspace.reactivated": "Workspace reactivated",
        "member.invited": "Member invited",
        "member.joined": "Member joined",
        "member.removed": "Member removed",
        "member.left": "Member left",
        "member.role_changed": "Member role changed",
        "invite.revoked": "Invite revoked",
    };
    return labels[e.e] || e.e;
}

function eventCategory(e) {
    if (e.e.startsWith("member.") || e.e.startsWith("invite.")) return "people";
    if (e.e.includes("suspended") || e.e.includes("reactivated")) return "billing";
    return "workspace";
}

function auditIcon(e) {
    const category = eventCategory(e);
    if (category === "people") return "users";
    if (category === "billing") return "alert";
    return "dashboard";
}

function canRemove(m) {
    if (m.role === "owner" || m.isYou) return false;
    if (isOwner.value) return true;
    return m.role === "member";
}

function hideOnboarding() {
    onboardingHidden.value = true;
    try {
        if (data.value?.workspace?.id) localStorage.setItem(`tsn-team-onboarding:${data.value.workspace.id}`, "1");
    } catch {}
}

function openInvite() {
    inviteOpen.value = true;
    inviteEmail.value = "";
    lastInvite.value = null;
    lastEmailed.value = false;
    modalError.value = "";
    if (!isOwner.value) inviteRole.value = "member";
    document.body.style.overflow = "hidden";
    nextTick(() => inviteEmailInput.value?.focus());
}

function closeInvite() {
    inviteOpen.value = false;
    document.body.style.overflow = "";
}

const paletteActions = computed(() => [
    ...TABS.map((t) => ({
        id: `tab-${t.id}`,
        label: `Go to ${t.label}`,
        hint: "Section",
        icon: { overview: "dashboard", members: "users", domains: "globe", branding: "shield", billing: "clipboard", activity: "clock" }[t.id] || "arrow",
        run: () => { tab.value = t.id },
    })),
    { id: "invite", label: "Invite people", hint: "Action", icon: "mail", run: () => openInvite() },
    { id: "new-share", label: "Create a new share", hint: "Action", icon: "plus", run: () => navigateTo("/my-shares") },
    { id: "my-shares", label: "Open My Shares", hint: "Page", icon: "external", run: () => navigateTo("/my-shares") },
    { id: "gumroad", label: "Manage billing on Gumroad", hint: "External", icon: "external", run: () => window.open("https://gumroad.com/library", "_blank", "noopener") },
]);
const filteredActions = computed(() => {
    const q = paletteQuery.value.trim().toLowerCase();
    return q ? paletteActions.value.filter((a) => a.label.toLowerCase().includes(q)) : paletteActions.value;
});

function openPalette() {
    if (!data.value) return;
    paletteOpen.value = true;
    paletteQuery.value = "";
    paletteIndex.value = 0;
    nextTick(() => paletteInput.value?.focus());
}
function closePalette() {
    paletteOpen.value = false;
}
function runPaletteAction(action) {
    if (!action) return;
    closePalette();
    action.run();
}

// Promise-based confirm dialog so destructive actions can be styled and explained.
function askConfirm({ title, message, confirmLabel = "Confirm", danger = false }) {
    return new Promise((resolve) => {
        confirmResolve = resolve;
        confirmState.value = { title, message, confirmLabel, danger };
    });
}
function resolveConfirm(value) {
    confirmState.value = null;
    confirmResolve?.(value);
    confirmResolve = null;
}

function onKeydown(e) {
    if ((e.metaKey || e.ctrlKey) && String(e.key).toLowerCase() === "k") {
        e.preventDefault();
        paletteOpen.value ? closePalette() : openPalette();
        return;
    }
    if (e.key === "Escape") {
        if (confirmState.value) resolveConfirm(false);
        else if (paletteOpen.value) closePalette();
        else if (inviteOpen.value) closeInvite();
        return;
    }
    if (!paletteOpen.value) return;
    if (e.key === "ArrowDown") {
        e.preventDefault();
        paletteIndex.value = Math.min(paletteIndex.value + 1, filteredActions.value.length - 1);
    } else if (e.key === "ArrowUp") {
        e.preventDefault();
        paletteIndex.value = Math.max(paletteIndex.value - 1, 0);
    } else if (e.key === "Enter") {
        e.preventDefault();
        runPaletteAction(filteredActions.value[paletteIndex.value]);
    }
}

async function load() {
    if (!isPro.value) return;
    if (workspace.value?.role === "member") return;
    loading.value = true;
    error.value = "";
    try {
        const res = await $fetch("/api/team");
        data.value = res;
        renameTo.value = res?.workspace?.name || "";
        try {
            onboardingHidden.value = localStorage.getItem(`tsn-team-onboarding:${res?.workspace?.id}`) === "1";
        } catch {}
        auditLoading.value = true;
        try {
            audit.value = (await $fetch("/api/team/audit?limit=50"))?.events || [];
        } catch { audit.value = []; } finally { auditLoading.value = false; }
    } catch (e) {
        const code = e?.data?.data?.code;
        if (code === "no_workspace" || e?.statusCode === 422) {
            data.value = null;
        } else if (e?.statusCode === 401) {
            data.value = null;
            error.value = "";
        } else {
            error.value = e?.data?.message || "Could not load the workspace.";
        }
    } finally {
        loading.value = false;
    }
}

async function createWorkspace() {
    if (creating.value) return;
    creating.value = true;
    error.value = "";
    try {
        const res = await $fetch("/api/team/create", { method: "POST", body: { name: newName.value } });
        await checkStatus(true);
        workspace.value = { id: res.workspace.id, name: res.workspace.name, role: "owner" };
        await load();
        toast("Workspace created.");
    } catch (e) {
        error.value = e?.data?.message || "Could not create the workspace.";
    } finally {
        creating.value = false;
    }
}

async function sendInvite() {
    if (inviting.value) return;
    inviting.value = true;
    modalError.value = "";
    try {
        const res = await $fetch("/api/team/invites", {
            method: "POST",
            body: { email: inviteEmail.value.trim(), role: inviteRole.value },
        });
        lastInvite.value = res.invite;
        lastEmailed.value = !!res.emailed;
        inviteEmail.value = "";
        await load();
        toast("Invite created.");
    } catch (e) {
        modalError.value =
            e?.data?.message ||
            e?.data?.statusMessage ||
            e?.statusMessage ||
            e?.message ||
            "Could not create the invite.";
    } finally {
        inviting.value = false;
    }
}

async function copy(url, id) {
    try {
        await navigator.clipboard.writeText(url);
        copied.value = id;
        setTimeout(() => { if (copied.value === id) copied.value = ""; }, 1600);
    } catch {
        error.value = "Could not copy. Select the link and copy it manually.";
    }
}

async function revoke(invite) {
    const ok = await askConfirm({
        title: "Revoke this invite?",
        message: `The link for ${invite.email || "this invite"} stops working immediately.`,
        confirmLabel: "Revoke",
        danger: true,
    });
    if (!ok) return;
    try {
        await $fetch(`/api/team/invites/${encodeURIComponent(invite.token)}`, { method: "DELETE" });
        if (lastInvite.value?.token === invite.token) lastInvite.value = null;
        await load();
        toast("Invite revoked.");
    } catch (e) {
        error.value = e?.data?.message || "Could not revoke the invite.";
    }
}

async function changeRole(member, role) {
    try {
        await $fetch(`/api/team/members/${member.id}`, { method: "PATCH", body: { role } });
        await load();
        toast("Role updated.");
    } catch (e) {
        error.value = e?.data?.message || "Could not update the role.";
        await load();
    }
}

async function removeMember(member) {
    const ok = await askConfirm({
        title: `Remove ${member.name}?`,
        message: "Their links stay in the workspace, but their access ends immediately.",
        confirmLabel: "Remove",
        danger: true,
    });
    if (!ok) return;
    try {
        await $fetch(`/api/team/members/${member.id}`, { method: "DELETE" });
        await load();
        toast("Member removed.");
    } catch (e) {
        error.value = e?.data?.message || "Could not remove the member.";
    }
}

async function renameWorkspace() {
    if (renaming.value) return;
    renaming.value = true;
    error.value = "";
    try {
        const res = await $fetch("/api/team", { method: "PATCH", body: { name: renameTo.value } });
        workspace.value = { ...workspace.value, name: res.workspace.name };
        await load();
        toast("Workspace renamed.");
    } catch (e) {
        error.value = e?.data?.message || "Could not rename the workspace.";
    } finally {
        renaming.value = false;
    }
}

async function toggleWhiteLabel(value) {
    error.value = "";
    try {
        await $fetch("/api/team", { method: "PATCH", body: { whiteLabel: !!value } });
        await load();
        toast(value ? "White-label enabled." : "White-label disabled.");
    } catch (e) {
        error.value = e?.data?.message || "Could not update branding.";
        await load();
    }
}

async function leaveWorkspace() {
    const ok = await askConfirm({
        title: "Leave this workspace?",
        message: "You will need a new invite from an admin to return.",
        confirmLabel: "Leave",
        danger: true,
    });
    if (!ok) return;
    try {
        await $fetch("/api/team/leave", { method: "POST" });
        workspace.value = null;
        await checkStatus(true);
        toast("You left the workspace.");
        await navigateTo("/");
    } catch (e) {
        error.value = e?.data?.message || "Could not leave the workspace.";
    }
}

onMounted(async () => {
    window.addEventListener("keydown", onKeydown);
    await checkStatus();
    if (isPro.value) await load();
});

onBeforeUnmount(() => {
    window.removeEventListener("keydown", onKeydown);
    document.body.style.overflow = "";
});
</script>
