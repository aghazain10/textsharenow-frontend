<template>
    <div>
        <WorkspaceShell
            :meta="headerMeta"
            :title="headerTitle"
            :lead="headerLead"
            :nav="!!(isPro && workspace)"
            :active="workspace?.role === 'member' ? 'home' : tab"
            :role="workspace?.role || null"
        >
            <template #avatar>
                <span v-if="workspace" class="mt-0.5 grid h-11 w-11 shrink-0 place-items-center rounded-xl border border-line bg-surface-2 text-[15px] font-bold text-brand">
                    {{ initials(workspace.name) }}
                </span>
            </template>
            <template #badges>
                <span v-if="workspace" class="rounded-full border border-line bg-surface-2 px-2.5 py-0.5 text-[12px] font-semibold text-ink">Business</span>
                <span v-if="workspace?.role === 'member'" class="rounded-full border border-line px-2.5 py-0.5 text-[12px] font-medium text-muted">Member</span>
                <template v-else-if="workspace">
                    <span class="hidden rounded-full border border-line px-2.5 py-0.5 text-[12px] font-medium text-muted sm:inline"> {{ roleLabel }}</span>
                    <span class="rounded-full border px-2.5 py-0.5 text-[12px] font-medium" :class="statusChipClass">{{ statusLabel }}</span>
                </template>
            </template>

            <template v-if="isPro && workspace && workspace.role !== 'member'" #actions>
                <button type="button" class="btn-ghost hidden sm:inline-flex" title="Command menu (Ctrl or ⌘ K)" aria-label="Open command menu" @click="openPalette">
                    <TsnIcon name="search" class="h-4 w-4" />
                    <span class="text-[12px] text-muted">⌘K</span>
                </button>
                <button type="button" class="btn-ghost" :disabled="loading" @click="load">
                    {{ loading ? (data ? "Refreshing…" : "Loading…") : "Refresh" }}
                </button>
                <button type="button" class="btn-primary" @click="openShareComposer('text')">New share</button>
            </template>
            <template v-else-if="workspace" #actions>
                <button type="button" class="btn-primary" @click="openShareComposer('text')">New share</button>
            </template>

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
                    <div class="tile max-w-2xl">
                        <h2 class="text-[20px] font-semibold tracking-[-0.02em] text-ink">You're in {{ workspace.name }}</h2>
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
                    <p v-if="error" class="rounded-lg border border-bad/30 bg-bad/5 px-4 py-3 text-[14px] text-bad" role="alert">{{ error }}</p>

                    <div v-if="loading && !data" class="space-y-4">
                        <div class="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                            <div v-for="i in 4" :key="i" class="tile h-24 animate-pulse bg-surface-2/60" />
                        </div>
                        <div class="grid gap-4 lg:grid-cols-3">
                            <div class="tile h-80 animate-pulse bg-surface-2/60 lg:col-span-2" />
                            <div class="tile h-80 animate-pulse bg-surface-2/60" />
                        </div>
                    </div>

                    <template v-else>
                        <!-- Overview -->
                        <div v-if="tab === 'overview'" class="space-y-4">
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

                            <!-- Usage at a glance -->
                            <div class="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                                <button type="button" class="tile flex flex-col items-start text-left transition-colors hover:bg-surface-2/40" @click="tab = 'members'">
                                    <span class="flex items-center gap-2 text-[13px] font-medium text-muted"><TsnIcon name="users" class="h-4 w-4" />Members</span>
                                    <span class="mt-2 text-[24px] font-bold tracking-[-0.04em] text-ink">{{ counts.members }}<span class="text-[14px] font-medium text-muted"> / {{ limits.members }}</span></span>
                                    <span class="mt-1 text-[12px] text-muted">{{ counts.invites ? `${counts.invites} pending invite${counts.invites === 1 ? "" : "s"}` : "No pending invites" }}</span>
                                </button>
                                <button type="button" class="tile flex flex-col items-start text-left transition-colors hover:bg-surface-2/40" @click="tab = 'domains'">
                                    <span class="flex items-center gap-2 text-[13px] font-medium text-muted"><TsnIcon name="globe" class="h-4 w-4" />Domains</span>
                                    <span class="mt-2 text-[24px] font-bold tracking-[-0.04em] text-ink">{{ counts.domains }}<span class="text-[14px] font-medium text-muted"> / {{ domainLimit }}</span></span>
                                    <span class="mt-1 truncate text-[12px] text-muted">{{ defaultDomain || "No domain connected" }}</span>
                                </button>
                                <button type="button" class="tile flex flex-col items-start text-left transition-colors hover:bg-surface-2/40" @click="tab = 'billing'">
                                    <span class="flex items-center gap-2 text-[13px] font-medium text-muted"><TsnIcon name="folder" class="h-4 w-4" />Pooled storage</span>
                                    <span class="mt-2 text-[24px] font-bold tracking-[-0.04em] text-ink">{{ formatBytes(usage.storageBytes) }}<span class="text-[14px] font-medium text-muted"> / {{ formatBytes(limits.storageBytes) }}</span></span>
                                    <span class="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-surface-2">
                                        <span class="block h-full rounded-full" :class="meterClass(storagePct)" :style="{ width: storagePct + '%' }" />
                                    </span>
                                </button>
                                <button type="button" class="tile flex flex-col items-start text-left transition-colors hover:bg-surface-2/40" @click="tab = 'billing'">
                                    <span class="flex items-center gap-2 text-[13px] font-medium text-muted"><TsnIcon name="file" class="h-4 w-4" />Live transfers</span>
                                    <span class="mt-2 text-[24px] font-bold tracking-[-0.04em] text-ink">{{ usage.liveFiles }}<span class="text-[14px] font-medium text-muted"> / {{ limits.liveFiles }}</span></span>
                                    <span class="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-surface-2">
                                        <span class="block h-full rounded-full" :class="meterClass(livePct)" :style="{ width: livePct + '%' }" />
                                    </span>
                                </button>
                            </div>

                            <div class="grid gap-4 lg:grid-cols-3">
                                <div class="tile lg:col-span-2">
                                    <div class="flex items-center justify-between gap-3">
                                        <h3 class="text-[17px] font-semibold tracking-[-0.02em] text-ink">Recent activity</h3>
                                        <button type="button" class="text-[13px] font-medium text-brand hover:underline" @click="tab = 'activity'">View all</button>
                                    </div>
                                    <div v-if="recentAuditGroups.length" class="mt-3">
                                        <div v-for="g in recentAuditGroups" :key="g.key">
                                            <p class="mt-3 text-[11px] font-semibold uppercase tracking-[0.08em] text-muted first:mt-0">{{ g.label }}</p>
                                            <ul class="mt-1 divide-y divide-line">
                                                <li v-for="(e, i) in g.events" :key="i" class="flex items-start gap-3 py-2.5">
                                                    <span class="mt-0.5 grid h-7 w-7 shrink-0 place-items-center rounded-full bg-surface-2 text-muted"><TsnIcon :name="auditIcon(e)" class="h-3.5 w-3.5" /></span>
                                                    <div class="min-w-0 flex-1">
                                                        <p class="truncate text-[13px] text-ink">{{ auditLabel(e) }}</p>
                                                        <p class="text-[12px] text-muted">{{ e.actor?.name || "System" }} · {{ timeAgo(e.t) }}</p>
                                                    </div>
                                                </li>
                                            </ul>
                                        </div>
                                    </div>
                                    <p v-else class="mt-3 text-[13px] text-muted">{{ auditLoading ? "Loading activity…" : "No activity yet. Invite a teammate or connect a domain to get started." }}</p>
                                </div>

                                <div class="space-y-4">
                                    <div class="tile">
                                        <div class="flex items-center justify-between gap-3">
                                            <h3 class="text-[17px] font-semibold tracking-[-0.02em] text-ink">Your team</h3>
                                            <button type="button" class="text-[13px] font-medium text-brand hover:underline" @click="openInvite">Invite</button>
                                        </div>
                                        <ul v-if="members.length" class="mt-3 space-y-2.5">
                                            <li v-for="m in members.slice(0, 5)" :key="m.id" class="flex items-center gap-2.5">
                                                <span class="grid h-8 w-8 shrink-0 place-items-center rounded-full text-[12px] font-semibold" :class="avatarClass(m)">{{ initials(m.name) }}</span>
                                                <div class="min-w-0 flex-1">
                                                    <p class="truncate text-[13px] font-medium text-ink">{{ displayName(m) }}<span v-if="m.isYou" class="font-normal text-muted"> (you)</span></p>
                                                    <p class="truncate text-[12px] text-muted">{{ roleLabelFor(m.role) }} · {{ m.lastSeenAt ? timeAgo(m.lastSeenAt) : "Not yet active" }}</p>
                                                </div>
                                            </li>
                                        </ul>
                                        <p v-else class="mt-3 text-[13px] text-muted">No teammates yet.</p>
                                        <button
                                            v-if="members.length > 5"
                                            type="button"
                                            class="mt-3 text-[13px] font-medium text-muted hover:text-ink"
                                            @click="tab = 'members'"
                                        >View all {{ members.length }} members</button>
                                    </div>

                                    <div class="tile">
                                        <h3 class="text-[17px] font-semibold tracking-[-0.02em] text-ink">Quick actions</h3>
                                        <div class="mt-3 grid gap-2">
                                            <button type="button" class="flex items-center gap-3 rounded-lg border border-line px-3 py-2.5 text-left text-[14px] font-medium text-ink transition-colors hover:bg-surface-2/50" @click="openInvite">
                                                <TsnIcon name="mail" class="h-4 w-4 text-muted" />Invite a teammate
                                            </button>
                                            <button type="button" class="flex items-center gap-3 rounded-lg border border-line px-3 py-2.5 text-left text-[14px] font-medium text-ink transition-colors hover:bg-surface-2/50" @click="tab = 'domains'">
                                                <TsnIcon name="globe" class="h-4 w-4 text-muted" />Manage domains
                                            </button>
                                            <button type="button" class="flex items-center gap-3 rounded-lg border border-line px-3 py-2.5 text-left text-[14px] font-medium text-ink transition-colors hover:bg-surface-2/50" @click="tab = 'branding'">
                                                <TsnIcon name="shield" class="h-4 w-4 text-muted" />Configure white-label
                                            </button>
                                            <button type="button" class="flex items-center gap-3 rounded-lg border border-line px-3 py-2.5 text-left text-[14px] font-medium text-ink transition-colors hover:bg-surface-2/50" @click="openShareComposer('text')">
                                                <TsnIcon name="dashboard" class="h-4 w-4 text-muted" />Create a new share
                                            </button>
                                        </div>
                                    </div>
                                </div>
                            </div>
                        </div>

                        <!-- Members -->
                        <div v-else-if="tab === 'members'" class="space-y-4">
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
                                        <button type="button" class="flex min-w-0 items-center gap-2.5 text-left" :aria-label="`View ${m.name}`" @click="openMember(m)">
                                            <span class="grid h-8 w-8 shrink-0 place-items-center rounded-full text-[12px] font-semibold" :class="avatarClass(m)">{{ initials(m.name) }}</span>
                                            <div class="min-w-0">
                                                <p class="truncate text-[14px] font-medium text-ink">
                                                    {{ displayName(m) }}
                                                    <span v-if="m.isYou" class="text-[12px] font-normal text-muted">(you)</span>
                                                </p>
                                                <p class="truncate text-[13px] text-muted">{{ m.email || "No email" }}</p>
                                                <p v-if="m.role === 'member'" class="text-[11px] text-muted">{{ domainAccessLabel(m) }}</p>
                                            </div>
                                        </button>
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
                                            <p class="text-[13px] text-muted">{{ roleLabelFor(i.role) }} · {{ expiryText(i.expiresAt) }}<span v-if="i.createdAt"> · sent {{ timeAgo(i.createdAt) }}</span></p>
                                        </div>
                                        <div class="flex flex-wrap gap-2">
                                            <button v-if="i.email" type="button" class="btn-ghost !h-8 !px-2.5 !text-[13px]" :disabled="resending === i.token" @click="resendInvite(i)">
                                                {{ resending === i.token ? "Sending…" : "Resend" }}
                                            </button>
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
                        <div v-else-if="tab === 'domains'" class="space-y-4">
                            <DomainPanel embedded />
                            <div class="tile text-[13px] leading-6 text-muted">
                                <p><strong class="text-ink">Shared by the whole workspace.</strong> New links use the default domain. Members can see it, but only owners and admins can add or remove a domain.</p>
                            </div>
                        </div>

                        <!-- Policies -->
                        <div v-else-if="tab === 'policies'" class="space-y-4">
                            <div class="tile">
                                <div class="flex flex-wrap items-start justify-between gap-3">
                                    <div>
                                        <h3 class="text-[18px] font-semibold tracking-[-0.02em] text-ink">Link policy</h3>
                                        <p class="mt-1 text-[13px] text-muted">Applies to members and admins on new links. The workspace owner is exempt.</p>
                                    </div>
                                    <span class="rounded-full border border-line px-2.5 py-0.5 text-[12px] font-medium text-muted">Owner only</span>
                                </div>

                                <template v-if="isOwner">
                                    <div class="mt-5 grid gap-5 lg:grid-cols-2">
                                        <label class="grid gap-1.5 text-[13px] font-medium text-muted">
                                            Maximum link lifetime
                                            <select v-model.number="policyForm.maxExpiry" class="field !py-2">
                                                <option :value="0">No limit</option>
                                                <option :value="3600">1 hour</option>
                                                <option :value="86400">1 day</option>
                                                <option :value="604800">7 days</option>
                                                <option :value="2592000">30 days</option>
                                            </select>
                                            <span class="text-[12px] font-normal text-muted">Longer choices are clamped automatically; nothing breaks.</span>
                                        </label>

                                        <div class="grid gap-3">
                                            <label class="flex items-start gap-2.5 rounded-lg border border-line p-3">
                                                <input v-model="policyForm.requirePassword" type="checkbox" class="mt-0.5 h-4 w-4 accent-brand" />
                                                <span>
                                                    <span class="block text-[14px] font-medium text-ink">Require a password on text links</span>
                                                    <span class="block text-[12px] text-muted">Members must protect new text shares. File transfers have no password option.</span>
                                                </span>
                                            </label>
                                            <label class="flex items-start gap-2.5 rounded-lg border border-line p-3">
                                                <input v-model="policyForm.allowNeverExpire" type="checkbox" class="mt-0.5 h-4 w-4 accent-brand" />
                                                <span>
                                                    <span class="block text-[14px] font-medium text-ink">Allow links that never expire</span>
                                                    <span class="block text-[12px] text-muted">Turn this off to force a lifetime on every new link.</span>
                                                </span>
                                            </label>
                                            <label class="flex items-start gap-2.5 rounded-lg border border-line p-3">
                                                <input v-model="policyForm.allowCustomCodes" type="checkbox" class="mt-0.5 h-4 w-4 accent-brand" />
                                                <span>
                                                    <span class="block text-[14px] font-medium text-ink">Allow custom codes</span>
                                                    <span class="block text-[12px] text-muted">Custom codes are memorable but easier to guess.</span>
                                                </span>
                                            </label>
                                        </div>
                                    </div>

                                    <p v-if="policyError" class="mt-4 rounded-md border border-bad/30 bg-bad/5 px-3 py-2 text-[13px] text-bad" role="alert">{{ policyError }}</p>
                                    <div class="mt-5 flex flex-wrap items-center gap-3">
                                        <button type="button" class="btn-primary" :disabled="policySaving" @click="savePolicy">
                                            {{ policySaving ? "Saving…" : "Save policy" }}
                                        </button>
                                        <p v-if="policySaved" class="text-[13px] font-medium text-ok">Saved.</p>
                                    </div>
                                </template>
                                <p v-else class="mt-4 text-[13px] text-muted">Only the owner can change the link policy.</p>
                            </div>

                            <div class="tile text-[13px] leading-6 text-muted">
                                <p><strong class="text-ink">What it changes.</strong> The cap applies to new text shares and file transfers created by members and admins; the owner is exempt so support and recovery work are never blocked.</p>
                                <p class="mt-1">The server enforces every rule, and the composer shows the active policy before sending.</p>
                            </div>
                        </div>

                        <!-- Branding -->
                        <div v-else-if="tab === 'branding'" class="grid gap-4 lg:grid-cols-5">
                            <div class="tile lg:col-span-2">
                                <h3 class="text-[18px] font-semibold tracking-[-0.02em] text-ink">Workspace name</h3>
                                <p class="mt-1 text-[13px] text-muted">Shown to members in the dashboard and on invite emails. Never public.</p>
                                <form v-if="isOwner" class="mt-4 flex gap-2" @submit.prevent="renameWorkspace">
                                    <input v-model="renameTo" type="text" class="field" maxlength="60" placeholder="Workspace name" aria-label="Workspace name" />
                                    <button type="submit" class="btn-ghost shrink-0" :disabled="renaming">{{ renaming ? "Saving…" : "Save" }}</button>
                                </form>
                                <p v-else class="mt-4 text-[14px] text-ink">{{ workspace.name }}</p>
                                <p v-if="!isOwner" class="mt-3 text-[12px] text-muted">Only the owner can rename the workspace.</p>
                            </div>

                            <div class="tile lg:col-span-3">
                                <div class="flex items-start justify-between gap-3">
                                    <div>
                                        <h3 class="text-[18px] font-semibold tracking-[-0.02em] text-ink">White-label</h3>
                                        <p class="mt-1 text-[13px] text-muted">Your logo, no “Powered by TextShareNow”, on every custom domain.</p>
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

                                <div class="mt-4 flex flex-wrap items-center gap-4 rounded-lg border border-line bg-bg p-4">
                                    <div class="grid h-16 w-16 shrink-0 place-items-center overflow-hidden rounded-lg border border-line bg-surface">
                                        <img v-if="workspaceLogo" :src="workspaceLogo" alt="Workspace logo" class="h-full w-full object-contain p-2" />
                                        <span v-else class="text-[18px] font-bold text-brand">{{ initials(workspace.name) }}</span>
                                    </div>
                                    <div class="min-w-0 flex-1">
                                        <p class="text-[14px] font-medium text-ink">{{ workspaceLogo ? "Logo uploaded" : "No logo yet" }}</p>
                                        <p class="mt-0.5 text-[12px] text-muted">PNG, JPEG or WebP. Shown above the code box on your domains.</p>
                                    </div>
                                    <div v-if="isOwner" class="flex flex-wrap gap-2">
                                        <label class="btn-ghost !h-8 cursor-pointer !text-[13px]">
                                            {{ logoBusy ? "Uploading…" : workspaceLogo ? "Replace" : "Upload logo" }}
                                            <input
                                                type="file"
                                                accept="image/png,image/jpeg,image/webp"
                                                class="sr-only"
                                                :disabled="logoBusy"
                                                @change="onLogoChange"
                                            />
                                        </label>
                                        <button v-if="workspaceLogo" type="button" class="btn-ghost !h-8 !text-[13px] hover:!text-bad" :disabled="logoBusy" @click="saveLogo(null)">Remove</button>
                                    </div>
                                </div>

                                <div class="mt-4 rounded-xl border border-line bg-bg p-4">
                                    <p class="text-center text-[12px] font-semibold uppercase tracking-[0.1em] text-muted">Receive page preview</p>
                                    <div class="mx-auto mt-3 max-w-[300px] rounded-lg border border-line bg-surface p-4 text-center">
                                        <img v-if="workspaceLogo" :src="workspaceLogo" alt="" class="mx-auto mb-3 h-8 w-auto max-w-[160px] object-contain" />
                                        <p class="text-[14px] font-medium text-ink">Receive Text or Files</p>
                                        <div class="mx-auto mt-2 flex justify-center gap-1">
                                            <span v-for="i in 5" :key="i" class="grid h-8 w-6 place-items-center rounded border border-line bg-bg text-[12px] font-semibold text-ink">{{ ["Z","Q","W","D","L"][i-1] }}</span>
                                        </div>
                                        <p v-if="!data?.workspace?.whiteLabel" class="mt-3 text-[11px] text-muted">Powered by TextShareNow</p>
                                        <p v-else class="mt-3 text-[11px] font-medium text-brand">Your brand only</p>
                                    </div>
                                </div>
                                <p v-if="!isOwner" class="mt-3 text-[12px] text-muted">Only the owner can change branding.</p>
                            </div>
                        </div>

                        <!-- Billing -->
                        <div v-else-if="tab === 'billing'" class="space-y-4">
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
                        <div v-else-if="tab === 'activity'">
                            <div class="tile">
                                <div class="flex flex-wrap items-center justify-between gap-3">
                                    <h3 class="text-[18px] font-semibold tracking-[-0.02em] text-ink">Activity</h3>
                                    <span class="text-[12px] text-muted">Metadata only · last 200 events · kept 1 year</span>
                                </div>
                                <div class="mt-3 flex flex-wrap items-center gap-2">
                                    <div class="flex flex-wrap gap-1.5">
                                        <button
                                            v-for="f in activityFilters"
                                            :key="f.id"
                                            type="button"
                                            class="rounded-full border px-3 py-1 text-[13px] font-medium transition-colors"
                                            :class="activityFilter === f.id ? 'border-brand bg-brand/10 text-brand' : 'border-line text-muted hover:text-ink'"
                                            @click="activityFilter = f.id"
                                        >{{ f.label }}</button>
                                    </div>
                                    <span class="mx-1 hidden h-5 w-px bg-line sm:block" aria-hidden="true" />
                                    <select v-model="activityActor" class="field !h-8 !w-auto !py-0 !text-[13px]" aria-label="Filter by person">
                                        <option value="all">Everyone</option>
                                        <option v-for="name in activityActors" :key="name" :value="name">{{ name }}</option>
                                    </select>
                                    <select v-model.number="activityDays" class="field !h-8 !w-auto !py-0 !text-[13px]" aria-label="Filter by date range">
                                        <option :value="7">Last 7 days</option>
                                        <option :value="30">Last 30 days</option>
                                        <option :value="90">Last 90 days</option>
                                        <option :value="365">Last year</option>
                                        <option :value="0">All time</option>
                                    </select>
                                    <button type="button" class="btn-ghost !h-8 !text-[13px] sm:ml-auto" @click="exportAudit">
                                        <TsnIcon name="download" class="h-3.5 w-3.5" />Export CSV
                                    </button>
                                </div>
                                <div v-if="auditGroups.length" class="mt-4">
                                    <div v-for="g in auditGroups" :key="g.key">
                                        <p class="mt-4 text-[11px] font-semibold uppercase tracking-[0.08em] text-muted first:mt-0">{{ g.label }}</p>
                                        <ul class="mt-1 divide-y divide-line">
                                            <li v-for="(e, i) in g.events" :key="i" class="flex items-start gap-3 py-3">
                                                <span class="mt-0.5 grid h-7 w-7 shrink-0 place-items-center rounded-full bg-surface-2 text-muted"><TsnIcon :name="auditIcon(e)" class="h-3.5 w-3.5" /></span>
                                                <div class="min-w-0 flex-1">
                                                    <p class="text-[14px] text-ink">{{ auditLabel(e) }}</p>
                                                    <p class="text-[12px] text-muted">{{ e.actor?.name || "System" }} · {{ timeAgo(e.t) }}</p>
                                                </div>
                                                <span class="shrink-0 text-[12px] text-muted">{{ formatTime(e.t) }}</span>
                                            </li>
                                        </ul>
                                    </div>
                                </div>
                                <p v-else class="py-8 text-center text-[14px] text-muted">{{ auditLoading ? "Loading activity…" : "No activity matches these filters." }}</p>
                            </div>
                        </div>
                    </template>
                </template>
        </WorkspaceShell>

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

        <!-- Member detail drawer -->
        <div v-if="memberDrawer" class="fixed inset-0 z-[55] flex items-end justify-center bg-black/50 p-4 sm:items-center" role="presentation" @click.self="closeMember">
            <div class="w-full max-w-md rounded-xl border border-line bg-surface p-5 shadow-card" role="dialog" aria-modal="true" aria-labelledby="member-title">
                <div class="flex items-start justify-between gap-3">
                    <div class="flex min-w-0 items-center gap-3">
                        <span class="grid h-11 w-11 shrink-0 place-items-center rounded-full text-[14px] font-semibold" :class="avatarClass(memberDrawer.member)">{{ initials(memberDrawer.member.name) }}</span>
                        <div class="min-w-0">
                            <h2 id="member-title" class="truncate text-[18px] font-semibold tracking-[-0.02em] text-ink">{{ displayName(memberDrawer.member) }}</h2>
                            <p class="truncate text-[13px] text-muted">{{ memberDrawer.member.email || "No email" }}</p>
                        </div>
                    </div>
                    <button type="button" class="btn-icon" aria-label="Close" @click="closeMember"><TsnIcon name="x" class="h-4 w-4" /></button>
                </div>

                <dl class="mt-5 grid grid-cols-2 gap-3 text-[13px]">
                    <div class="rounded-lg border border-line p-3">
                        <dt class="text-muted">Role</dt>
                        <dd class="mt-0.5 font-medium capitalize text-ink">{{ roleLabelFor(memberDrawer.member.role) }}</dd>
                    </div>
                    <div class="rounded-lg border border-line p-3">
                        <dt class="text-muted">Last active</dt>
                        <dd class="mt-0.5 font-medium text-ink">{{ memberDrawer.member.lastSeenAt ? timeAgo(memberDrawer.member.lastSeenAt) : "Not yet" }}</dd>
                    </div>
                    <div class="rounded-lg border border-line p-3">
                        <dt class="text-muted">Joined</dt>
                        <dd class="mt-0.5 font-medium text-ink">{{ formatDate(memberDrawer.member.createdAt) || "—" }}</dd>
                    </div>
                    <div class="rounded-lg border border-line p-3">
                        <dt class="text-muted">Live shares</dt>
                        <dd class="mt-0.5 font-medium text-ink">{{ memberDrawerLoading ? "…" : (memberDrawer.stats?.shares ?? 0) }}</dd>
                    </div>
                    <div class="rounded-lg border border-line p-3 col-span-2">
                        <dt class="text-muted">Custom codes in use</dt>
                        <dd class="mt-0.5 font-medium text-ink">{{ memberDrawerLoading ? "…" : (memberDrawer.stats?.customCodes ?? 0) }} <span class="font-normal text-muted">of 20</span></dd>
                    </div>
                </dl>

                <div class="mt-4 rounded-lg border border-line p-3">
                    <div class="flex items-center justify-between gap-3">
                        <p class="text-[13px] font-medium text-ink">Custom domains</p>
                        <span v-if="memberDrawer.member.role === 'member'" class="text-[11px] text-muted">{{ domainAccessLabel(memberDrawer.member) }}</span>
                    </div>
                    <p v-if="memberDrawer.member.role !== 'member'" class="mt-1 text-[12px] text-muted">Admins and the owner can use every workspace domain.</p>
                    <template v-else-if="activeDomains.length">
                        <label class="mt-2 flex items-center gap-2 text-[13px] text-ink">
                            <input v-model="memberAllDomains" type="checkbox" class="h-4 w-4 accent-brand" />
                            All active domains
                        </label>
                        <div v-if="!memberAllDomains" class="mt-2 grid gap-1.5 pl-6">
                            <label v-for="d in activeDomains" :key="d.host" class="flex items-center gap-2 text-[13px] text-ink">
                                <input v-model="memberDomainSel" type="checkbox" :value="d.host" class="h-4 w-4 accent-brand" />
                                <span class="font-mono text-[12px]">{{ d.host }}</span>
                                <span v-if="d.isDefault" class="text-[11px] text-muted">default</span>
                            </label>
                        </div>
                        <p class="mt-2 text-[12px] text-muted">Members pick from their domains in the share tool.</p>
                        <p v-if="memberDomainsError" class="mt-2 text-[12px] text-bad" role="alert">{{ memberDomainsError }}</p>
                        <button type="button" class="btn-ghost mt-2 !h-8 !text-[12px]" :disabled="memberDomainsSaving" @click="saveMemberDomains">
                            {{ memberDomainsSaving ? "Saving…" : "Save domain access" }}
                        </button>
                    </template>
                    <p v-else class="mt-1 text-[12px] text-muted">Add a custom domain in Domains first.</p>
                </div>

                <p class="mt-4 text-[12px] leading-5 text-muted">You can see how many links this person owns, never their contents. Removing them ends their access immediately; their shares stay in the workspace.</p>

                <div class="mt-5 flex justify-end gap-2">
                    <button type="button" class="btn-ghost" @click="closeMember">Close</button>
                    <button
                        v-if="canRemove(memberDrawer.member)"
                        type="button"
                        class="btn bg-bad text-white hover:bg-bad/90"
                        @click="removeFromDrawer"
                    >Remove</button>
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
const { open: openShareComposer, version: composerVersion } = useShareComposer();
watch(composerVersion, () => {
    if (isPro.value) load();
});

const TABS = [
    { id: "overview", label: "Overview" },
    { id: "members", label: "Members" },
    { id: "domains", label: "Domains" },
    { id: "policies", label: "Policies" },
    { id: "branding", label: "Branding" },
    { id: "billing", label: "Billing" },
    { id: "activity", label: "Activity" },
];

const route = useRoute();
const router = useRouter();
const TAB_IDS = TABS.map((t) => t.id);
const initialTab = TAB_IDS.includes(String(route.query.tab)) ? String(route.query.tab) : "overview";
const tab = ref(initialTab);
watch(
    () => route.query.tab,
    (value) => {
        const next = TAB_IDS.includes(String(value)) ? String(value) : "overview";
        if (tab.value !== next) tab.value = next;
    },
);
watch(tab, (value) => {
    const current = String(route.query.tab || "");
    if ((value === "overview" && !current) || current === value) return;
    const query = { ...route.query };
    if (value === "overview") delete query.tab;
    else query.tab = value;
    router.replace({ query });
});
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
const activityActor = ref("all");
const activityDays = ref(30);
const onboardingHidden = ref(false);
const logoBusy = ref(false);
const policyForm = ref({ maxExpiry: 0, requirePassword: false, allowNeverExpire: true, allowCustomCodes: true });
const policySaving = ref(false);
const policyError = ref("");
const policySaved = ref(false);
const memberDrawer = ref(null);
const memberDrawerLoading = ref(false);
const memberAllDomains = ref(true);
const memberDomainSel = ref([]);
const memberDomainsSaving = ref(false);
const memberDomainsError = ref("");
const resending = ref("");
let toastSeq = 0;
let confirmResolve = null;

const isOwner = computed(() => workspace.value?.role === "owner");
const roleLabel = computed(() => (workspace.value?.role === "admin" ? "Admin" : "Owner"));

const members = computed(() => data.value?.members || []);
const pendingInvites = computed(() => data.value?.invites || []);
const domains = computed(() => data.value?.domains || []);
const activeDomains = computed(() => domains.value.filter((d) => d.status === "active"));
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
const workspaceLogo = computed(() => data.value?.workspace?.logo || null);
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
    { id: "shares", label: "Shares" },
    { id: "billing", label: "Billing" },
    { id: "workspace", label: "Workspace" },
];
const activityActors = computed(() => {
    const names = new Set();
    for (const e of audit.value) names.add(e.actor?.name || "System");
    return [...names].sort((a, b) => a.localeCompare(b));
});
const filteredAudit = computed(() => {
    const since = activityDays.value ? Math.floor(Date.now() / 1000) - activityDays.value * 86400 : 0;
    return audit.value.filter((e) => {
        if (activityFilter.value !== "all" && eventCategory(e) !== activityFilter.value) return false;
        if (activityActor.value !== "all" && (e.actor?.name || "System") !== activityActor.value) return false;
        if (since && e.t < since) return false;
        return true;
    });
});
const auditGroups = computed(() => groupEvents(filteredAudit.value));

function groupEvents(list) {
    const groups = [];
    for (const e of list) {
        const key = dayKey(e.t);
        let group = groups.find((g) => g.key === key);
        if (!group) {
            group = { key, label: dayLabel(e.t), events: [] };
            groups.push(group);
        }
        group.events.push(e);
    }
    return groups;
}

const recentAuditGroups = computed(() => groupEvents(audit.value.slice(0, 6)));

const headerMeta = computed(() => "Business workspace");
const headerTitle = computed(() => workspace.value?.name || "Team");
const headerLead = computed(() => {
    if (workspace.value?.role === "member") {
        return "You're a member of this workspace. Create and receive shares from My Shares — admins see metadata, never content.";
    }
    if (isPro.value && workspace.value && data.value) {
        const invites = counts.value.invites;
        return `${counts.value.members} of ${limits.value.members} members · ${invites} pending invite${invites === 1 ? "" : "s"} · ${counts.value.domains} of ${domainLimit.value} domains`;
    }
    return "Your company workspace: people, roles, domains, branding and billing in one place. Members never see the license key, and nobody can read anyone else's content.";
});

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

// The owner record is created before we know their real name; fall back to the
// billing email instead of showing a generic "Owner" everywhere.
function displayName(m) {
    if (!m) return "Member";
    if (m.name && m.name !== "Owner") return m.name;
    if (m.email) return m.email;
    return m.role === "owner" ? "Workspace owner" : m.name || "Member";
}

function formatDate(value) {
    if (!value) return "";
    const date = typeof value === "number" ? new Date(value * 1000) : new Date(value);
    if (Number.isNaN(date.getTime())) return "";
    return date.toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" });
}

function formatTime(value) {
    if (!value) return "";
    const date = typeof value === "number" ? new Date(value * 1000) : new Date(value);
    if (Number.isNaN(date.getTime())) return "";
    return date.toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit" });
}

function exportAudit() {
    const params = new URLSearchParams({
        type: activityFilter.value,
        actor: activityActor.value,
        days: String(activityDays.value),
    });
    window.location.href = `/api/team/audit/export?${params.toString()}`;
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

function dayKey(value) {
    const date = typeof value === "number" ? new Date(value * 1000) : new Date(value);
    return `${date.getFullYear()}-${date.getMonth()}-${date.getDate()}`;
}

function dayLabel(value) {
    const date = typeof value === "number" ? new Date(value * 1000) : new Date(value);
    const today = new Date();
    const start = new Date(today.getFullYear(), today.getMonth(), today.getDate()).getTime();
    const day = new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();
    const diff = Math.round((start - day) / 86400000);
    if (diff === 0) return "Today";
    if (diff === 1) return "Yesterday";
    return date.toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric" });
}

function auditLabel(e) {
    const meta = e.meta || {};
    const labels = {
        "workspace.created": "Workspace created",
        "workspace.suspended": "Workspace suspended (billing)",
        "workspace.reactivated": "Workspace reactivated",
        "member.left": "A member left the workspace",
        "invite.revoked": "Invite revoked",
    };
    if (e.e === "workspace.updated") {
        if (meta.whiteLabel !== undefined) return meta.whiteLabel ? "White-label turned on" : "White-label turned off";
        if (meta.name) return `Workspace renamed to “${meta.name}”`;
        return "Workspace settings updated";
    }
    if (e.e === "share.created") return `Created a ${meta.kind === "transfer" ? "file transfer" : "text share"}${meta.code ? ` (${meta.code})` : ""}`;
    if (e.e === "share.updated") return `Edited ${meta.code || "a share"}${meta.fields ? ` — ${String(meta.fields).split(",").join(", ")}` : ""}`;
    if (e.e === "share.revoked") return `Revoked ${meta.code || "a share"}`;
    if (e.e === "member.domains_changed") {
        return meta.count === "all"
            ? `Domain access reset to all for ${meta.member || "a member"}`
            : `Domain access updated for ${meta.member || "a member"}`;
    }
    if (e.e === "member.invited") return meta.email ? `Invited ${meta.email}` : "Invite link created";
    if (e.e === "member.joined") return meta.email ? `${meta.email} joined` : "A member joined";
    if (e.e === "member.removed") return meta.member ? `Removed ${meta.member}` : "Member removed";
    if (e.e === "member.role_changed") return meta.member ? `${meta.member} is now ${meta.role}` : "Member role changed";
    return labels[e.e] || e.e;
}

function eventCategory(e) {
    if (e.e.startsWith("member.") || e.e.startsWith("invite.")) return "people";
    if (e.e.startsWith("share.")) return "shares";
    if (e.e.includes("suspended") || e.e.includes("reactivated")) return "billing";
    return "workspace";
}

function auditIcon(e) {
    if (e.e.startsWith("share.")) return e.meta?.kind === "transfer" ? "file" : "link";
    if (e.e === "workspace.updated" && e.meta?.whiteLabel !== undefined) return "shield";
    if (e.e === "workspace.updated" && e.meta?.name) return "edit";
    if (e.e === "member.invited") return "mail";
    if (e.e === "member.joined") return "users";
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
    { id: "new-share", label: "Create a new share", hint: "Action", icon: "plus", run: () => openShareComposer("text") },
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
        else if (memberDrawer.value) closeMember();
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
        if (res?.workspace?.policy) policyForm.value = { ...policyForm.value, ...res.workspace.policy };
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

async function openMember(m) {
    memberDrawer.value = { member: m, stats: null };
    memberDrawerLoading.value = true;
    try {
        memberDrawer.value = await $fetch(`/api/team/members/${encodeURIComponent(m.id)}`);
        const access = memberDrawer.value?.member?.domainAccess;
        memberAllDomains.value = !Array.isArray(access);
        memberDomainSel.value = Array.isArray(access)
            ? [...access]
            : activeDomains.value.map((d) => d.host);
        memberDomainsError.value = "";
    } catch (e) {
        toast(e?.data?.message || "Couldn't load that member.", "bad");
        memberDrawer.value = null;
    } finally {
        memberDrawerLoading.value = false;
    }
}

function closeMember() {
    memberDrawer.value = null;
}

async function saveMemberDomains() {
    const m = memberDrawer.value?.member;
    if (!m || m.role !== "member" || memberDomainsSaving.value) return;
    memberDomainsSaving.value = true;
    memberDomainsError.value = "";
    try {
        const res = await $fetch(`/api/team/members/${encodeURIComponent(m.id)}`, {
            method: "PATCH",
            body: { domainAccess: memberAllDomains.value ? null : memberDomainSel.value },
        });
        if (memberDrawer.value?.member) {
            memberDrawer.value.member.domainAccess = res.member.domainAccess;
            const access = res.member.domainAccess;
            memberAllDomains.value = !Array.isArray(access);
            memberDomainSel.value = Array.isArray(access) ? [...access] : activeDomains.value.map((d) => d.host);
        }
        await load();
        toast("Domain access updated.");
    } catch (e) {
        memberDomainsError.value = e?.data?.message || "Couldn't update domain access.";
    } finally {
        memberDomainsSaving.value = false;
    }
}

function domainAccessLabel(m) {
    if (!m || m.role !== "member") return "";
    if (!Array.isArray(m.domainAccess)) return "All domains";
    if (!m.domainAccess.length) return "No custom domain";
    return `${m.domainAccess.length} domain${m.domainAccess.length === 1 ? "" : "s"}`;
}

function removeFromDrawer() {
    const m = memberDrawer.value?.member;
    if (!m) return;
    closeMember();
    removeMember(m);
}

async function resendInvite(invite) {
    if (resending.value) return;
    resending.value = invite.token;
    try {
        const res = await $fetch(`/api/team/invites/${encodeURIComponent(invite.token)}/resend`, { method: "POST" });
        toast(res.emailed ? "Invite email sent again." : "Email could not be sent. Copy the link instead.", res.emailed ? "ok" : "bad");
    } catch (e) {
        toast(e?.data?.message || "Couldn't resend the invite.", "bad");
    } finally {
        resending.value = "";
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

// Downscale the uploaded logo in the browser: the server stores it inline in
// the workspace record (no new storage), so keep it small and predictable.
function shrinkLogo(file) {
    return new Promise((resolve, reject) => {
        const img = new Image();
        const url = URL.createObjectURL(file);
        img.onload = () => {
            const MAX = 320;
            const scale = Math.min(1, MAX / Math.max(img.width || 1, img.height || 1));
            const canvas = document.createElement("canvas");
            canvas.width = Math.max(1, Math.round(img.width * scale));
            canvas.height = Math.max(1, Math.round(img.height * scale));
            const ctx = canvas.getContext("2d");
            ctx.clearRect(0, 0, canvas.width, canvas.height);
            ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
            URL.revokeObjectURL(url);
            let data = canvas.toDataURL("image/png");
            if (data.length > 140000) data = canvas.toDataURL("image/webp", 0.9);
            if (data.length > 140000) {
                const small = document.createElement("canvas");
                const s2 = Math.min(1, 192 / Math.max(canvas.width, canvas.height));
                small.width = Math.max(1, Math.round(canvas.width * s2));
                small.height = Math.max(1, Math.round(canvas.height * s2));
                small.getContext("2d").drawImage(canvas, 0, 0, small.width, small.height);
                data = small.toDataURL("image/webp", 0.85);
            }
            resolve(data);
        };
        img.onerror = () => {
            URL.revokeObjectURL(url);
            reject(new Error("That image could not be read."));
        };
        img.src = url;
    });
}

async function onLogoChange(e) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    if (!/^image\/(png|jpeg|webp)$/.test(file.type)) {
        toast("Use a PNG, JPEG or WebP image.", "bad");
        return;
    }
    logoBusy.value = true;
    try {
        const dataUrl = await shrinkLogo(file);
        await saveLogo(dataUrl);
    } catch (err) {
        toast(err?.message || "Couldn't read that image.", "bad");
    } finally {
        logoBusy.value = false;
    }
}

async function saveLogo(logo) {
    try {
        const res = await $fetch("/api/team", { method: "PATCH", body: { logo } });
        if (data.value?.workspace) data.value.workspace.logo = res.workspace.logo;
        toast(logo ? "Logo updated." : "Logo removed.");
    } catch (e) {
        toast(e?.data?.message || "Couldn't save the logo.", "bad");
    }
}

async function savePolicy() {
    if (policySaving.value) return;
    policySaving.value = true;
    policyError.value = "";
    policySaved.value = false;
    try {
        const body = { ...policyForm.value };
        if (!body.allowNeverExpire && !body.maxExpiry) body.maxExpiry = 3600;
        const res = await $fetch("/api/team", { method: "PATCH", body: { policy: body } });
        if (data.value?.workspace) data.value.workspace.policy = res.workspace.policy;
        policyForm.value = { ...res.workspace.policy };
        policySaved.value = true;
        setTimeout(() => (policySaved.value = false), 3000);
        toast("Link policy updated.");
    } catch (e) {
        policyError.value = e?.data?.message || "Couldn't save the policy.";
    } finally {
        policySaving.value = false;
    }
}

watch(
    () => policyForm.value.allowNeverExpire,
    (value) => {
        if (!value && !policyForm.value.maxExpiry) policyForm.value.maxExpiry = 3600;
    },
);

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
