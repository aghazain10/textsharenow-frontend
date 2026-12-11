<template>
    <div>
        <WorkspaceShell
            :meta="headerMeta"
            :title="headerTitle"
            :lead="headerLead"
            :nav="!!(isPro && checked)"
            :active="view === 'requests' ? 'requests' : 'shares'"
            :role="workspace?.role || null"
        >
            <template v-if="workspace" #badges>
                <span class="rounded-full border border-line bg-surface-2 px-2.5 py-0.5 text-[12px] font-semibold text-ink">Business</span>
            </template>
            <template v-if="isPro && checked" #actions>
                <button type="button" class="btn-ghost" :disabled="loading" @click="load">
                    {{ loading ? "Refreshing…" : "Refresh" }}
                </button>
                <button v-if="view === 'requests'" type="button" class="btn-primary" @click="createOpen = true">New request</button>
                <button v-else type="button" class="btn-primary" @click="openShareComposer('text')">New share</button>
            </template>
                <div v-if="!checked" class="tile flex items-center gap-3 text-[14px] text-muted">
                    <span class="h-2 w-2 animate-pulse rounded-full bg-brand" aria-hidden="true" />
                    Checking your Pro status…
                </div>

                <div v-else-if="workspace?.status === 'suspended'" class="tile max-w-2xl">
                    <span class="inline-flex items-center gap-1.5 rounded-full border border-bad/30 bg-bad/5 px-2.5 py-1 text-[12px] font-semibold text-bad">
                        Billing
                    </span>
                    <h2 class="mt-4 text-[24px] font-semibold tracking-[-0.03em] text-ink">This workspace is suspended</h2>
                    <p v-if="workspace.role === 'owner'" class="mt-2 max-w-[54ch] text-[15px] leading-7 text-muted">
                        Your Business subscription lapsed. Reactivate it with your license key — your shares, domains and files are kept.
                    </p>
                    <p v-else class="mt-2 max-w-[54ch] text-[15px] leading-7 text-muted">
                        The workspace's Business subscription lapsed. Ask the workspace owner to update billing. Your shares are kept and will return once the workspace is reactivated.
                    </p>
                    <div v-if="workspace.role === 'owner'" class="mt-5 flex flex-wrap gap-2">
                        <NuxtLink to="/pricing" class="btn-primary">Reactivate Business</NuxtLink>
                        <button type="button" class="btn-ghost" @click="openProModal('general', 'my_shares_suspended')">I have a key</button>
                    </div>
                </div>

                <div v-else-if="!isPro" class="tile max-w-2xl">
                    <span class="inline-flex items-center gap-1.5 rounded-full border border-line bg-surface-2 px-2.5 py-1 text-[12px] font-semibold text-ink">
                        <TsnIcon name="lock" class="h-3 w-3" stroke="2.2" />
                        Pro feature
                    </span>
                    <h2 class="mt-4 text-[24px] font-semibold tracking-[-0.03em] text-ink">My Shares is part of Pro</h2>
                    <p class="mt-2 max-w-[54ch] text-[15px] leading-7 text-muted">
                        Activate your license key on this device to see active shares, check how many reads are left, and remove links you no longer need.
                    </p>
                    <div class="mt-5 flex flex-wrap gap-2">
                        <button type="button" class="btn-primary" @click="openProModal('general', 'my_shares')">Activate Pro</button>
                        <NuxtLink to="/pricing" class="btn-ghost">See Pro features</NuxtLink>
                    </div>
                </div>

                <template v-else>
                    <div v-if="view === 'shares'">
                    <!-- Workspace context: the numbers that matter while sharing -->
                    <div v-if="isWorkspaceAdmin && teamCtx" class="mb-5 flex flex-wrap items-center gap-x-5 gap-y-2 rounded-lg border border-line bg-surface px-4 py-3 text-[13px] text-muted">
                        <span class="inline-flex items-center gap-1.5"><TsnIcon name="globe" class="h-4 w-4" stroke="1.8" />{{ teamCtx.domain || "No domain connected" }}</span>
                        <span class="inline-flex items-center gap-1.5"><TsnIcon name="users" class="h-4 w-4" stroke="1.8" />{{ teamCtx.members }} of {{ teamCtx.memberCap }} members</span>
                        <span class="inline-flex items-center gap-1.5"><TsnIcon name="folder" class="h-4 w-4" stroke="1.8" />{{ formatBytes(teamCtx.storageBytes) }} of {{ formatBytes(teamCtx.storageCap) }}</span>
                        <NuxtLink to="/team" class="ml-auto text-link">Workspace settings</NuxtLink>
                    </div>

                    <div class="flex flex-wrap items-end justify-between gap-4">
                        <div>
                            <h2 class="text-[24px] font-semibold tracking-[-0.03em] text-ink">Active shares</h2>
                            <p class="mt-1 text-[14px] text-muted">
                                {{ shares.length }} active · links disappear automatically when they expire, are read, or are downloaded
                            </p>
                        </div>
                    </div>

                    <DomainPanel v-if="!workspace" />

                    <!-- Search, filters and bulk actions -->
                    <div v-if="shares.length" class="mt-5 flex flex-wrap items-center gap-2">
                        <input v-model="search" type="search" class="field !h-9 !w-full sm:!w-56" placeholder="Search code or person…" aria-label="Search shares" />
                        <div class="flex gap-1.5">
                            <button
                                v-for="f in typeFilters"
                                :key="f.id"
                                type="button"
                                class="rounded-full border px-3 py-1 text-[13px] font-medium transition-colors"
                                :class="typeFilter === f.id ? 'border-brand bg-brand/10 text-brand' : 'border-line text-muted hover:text-ink'"
                                @click="typeFilter = f.id"
                            >{{ f.label }}</button>
                        </div>
                        <select v-if="isWorkspaceAdmin" v-model="memberFilter" class="field !h-9 !w-auto !py-0 !text-[13px]" aria-label="Filter by person">
                            <option value="all">Everyone</option>
                            <option value="owner">Owner</option>
                            <option v-for="m in workspaceMembers.filter((x) => x.role !== 'owner')" :key="m.id" :value="m.id">{{ displayName(m) }}</option>
                        </select>
                        <span class="ml-auto text-[12px] text-muted">{{ filteredShares.length }} shown</span>
                    </div>

                    <div v-if="selected.length" class="mt-3 flex flex-wrap items-center gap-3 rounded-lg border border-brand/30 bg-brand/5 px-4 py-2.5 text-[13px]">
                        <span class="font-medium text-ink">{{ selected.length }} selected</span>
                        <button type="button" class="font-medium text-bad hover:underline" @click="revokeSelected">Revoke selected</button>
                        <button type="button" class="text-muted hover:text-ink" @click="selected = []">Clear</button>
                    </div>

                    <p v-if="error" class="mt-5 rounded-lg border border-bad/30 bg-bad/5 px-4 py-3 text-[14px] text-bad" role="alert">
                        {{ error }}
                    </p>
                    <p v-if="notice" class="mt-5 rounded-lg border border-ok/30 bg-ok/5 px-4 py-3 text-[14px] text-ok" role="status">
                        {{ notice }}
                    </p>

                    <div
                        v-if="newCodes.size"
                        class="mt-5 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-brand/30 bg-brand/5 px-4 py-3"
                        role="status"
                    >
                        <p class="flex flex-wrap items-center gap-2 text-[14px] font-medium text-ink">
                            <span class="inline-flex items-center gap-1 rounded-full bg-brand px-2 py-0.5 text-[11px] font-semibold text-on-brand">
                                <span class="h-1.5 w-1.5 rounded-full bg-on-brand" aria-hidden="true" />New
                            </span>
                            {{ newCodes.size }} share{{ newCodes.size === 1 ? "" : "s" }} opened or downloaded since your last visit
                        </p>
                        <button type="button" class="text-[13px] font-medium text-muted underline decoration-line underline-offset-4 hover:text-ink" @click="dismissNew">
                            Dismiss
                        </button>
                    </div>

                    <div v-if="loading && !shares.length" class="tile mt-6 flex items-center gap-3 text-[14px] text-muted">
                        <span class="h-2 w-2 animate-pulse rounded-full bg-brand" aria-hidden="true" />
                        Loading your shares…
                    </div>

                    <div v-else-if="!shares.length" class="tile mt-6 flex flex-col items-center py-14 text-center">
                        <span class="grid h-12 w-12 place-items-center rounded-lg border border-line bg-bg text-ink">
                            <TsnIcon name="link" class="h-6 w-6" stroke="1.8" />
                        </span>
                        <h3 class="mt-4 text-[19px] font-semibold tracking-[-0.02em] text-ink">No active shares</h3>
                        <p class="mt-2 max-w-[42ch] text-[14px] leading-6 text-muted">
                            Text shares and multi-file transfers you create while Pro is active will appear here until they expire or are deleted.
                        </p>
                        <button type="button" class="btn-primary mt-5" @click="openShareComposer('text')">Create a share</button>
                    </div>

                    <ul v-else-if="filteredShares.length" class="mt-6 grid gap-3">
                        <li v-for="s in filteredShares" :key="s.code" class="tile overflow-hidden !p-0">
                            <div class="flex flex-col gap-4 p-5 sm:flex-row sm:items-center sm:justify-between">
                                <div class="min-w-0">
                                    <div class="flex flex-wrap items-center gap-2">
                                        <input
                                            type="checkbox"
                                            class="h-4 w-4 accent-brand"
                                            :checked="selected.includes(s.code)"
                                            :aria-label="`Select ${s.code}`"
                                            @change="toggleSelect(s.code)"
                                        />
                                        <code class="font-mono text-[17px] font-semibold tracking-wide text-ink">{{ s.code }}</code>
                                        <span v-if="isWorkspaceAdmin" class="inline-flex items-center gap-1.5 rounded-full border border-line bg-surface-2 px-2 py-0.5 text-[11px] font-medium text-muted" :title="`Created by ${ownerName(s)}`">
                                            <span class="grid h-4 w-4 place-items-center rounded-full bg-surface text-[8px] font-bold text-ink">{{ initials(ownerName(s)) }}</span>
                                            {{ ownerName(s) }}
                                        </span>
                                        <span v-if="hasNew(s)" class="inline-flex items-center gap-1 rounded-full border border-brand/40 bg-brand/10 px-2 py-0.5 text-[11px] font-semibold text-brand">
                                            <span class="h-1.5 w-1.5 rounded-full bg-brand" aria-hidden="true" />New
                                        </span>
                                        <span v-if="s.kind === 'transfer'" class="rounded-full border border-line bg-surface-2 px-2 py-0.5 text-[11px] font-medium text-muted">Files</span>
                                        <span v-if="s.custom" class="rounded-full border border-line bg-surface-2 px-2 py-0.5 text-[11px] font-medium text-muted">Custom</span>
                                        <span v-if="s.passwordRequired" class="inline-flex items-center gap-1 rounded-full border border-line bg-surface-2 px-2 py-0.5 text-[11px] font-medium text-muted">
                                            <TsnIcon name="lock" class="h-3 w-3" stroke="2" />Password
                                        </span>
                                    </div>
                                    <div class="mt-1.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-[13px] text-muted">
                                        <span class="inline-flex items-center gap-1.5">
                                            <TsnIcon name="clock" class="h-3.5 w-3.5" stroke="1.8" />{{ expiryText(s) }}
                                        </span>
                                        <span class="inline-flex items-center gap-1.5">
                                            <TsnIcon :name="s.kind === 'transfer' ? 'file' : 'eye'" class="h-3.5 w-3.5" stroke="1.8" />{{ readsText(s) }}
                                        </span>
                                        <span v-if="s.receipt" class="inline-flex items-center gap-1.5">
                                            <TsnIcon name="receipt" class="h-3.5 w-3.5" stroke="1.8" />{{ activityText(s) }}
                                        </span>
                                    </div>
                                </div>
                                <div class="flex shrink-0 flex-wrap items-center gap-2">
                                    <button v-if="s.kind === 'text'" type="button" :disabled="!s.editable" class="btn-ghost !h-9 !px-3" :title="s.editable ? 'Edit this link in place' : 'Private-mode shares can’t be edited — create a replacement link'" :aria-label="s.editable ? `Edit share ${s.code}` : 'Private-mode shares can’t be edited'" @click="editing = s.code">
                                        <TsnIcon name="edit" class="h-4 w-4" stroke="1.8" />Edit
                                    </button>
                                    <NuxtLink v-if="s.receipt" :to="`/receipts/${encodeURIComponent(s.code)}`" class="btn-ghost !h-9 !px-3">
                                        <TsnIcon name="receipt" class="h-4 w-4" stroke="1.8" />
                                        Receipt
                                    </NuxtLink>
                                    <button type="button" class="btn-ghost !h-9 !px-3" @click="copyLink(s)">
                                        <TsnIcon :name="copied === s.code ? 'check' : 'copy'" class="h-4 w-4" stroke="2" />
                                        {{ copied === s.code ? "Copied" : "Copy link" }}
                                    </button>
                                    <button
                                        type="button"
                                        class="btn-icon text-muted hover:!text-bad"
                                        :aria-label="`Delete ${s.kind === 'transfer' ? 'transfer' : 'share'} ${s.code}`"
                                        @click="confirming = s.code"
                                    >
                                        <TsnIcon name="trash" class="h-4 w-4" stroke="1.8" />
                                    </button>
                                </div>
                            </div>

                            <ShareEditor v-if="editing === s.code" :share="s" @close="editing = ''" @saved="onEditSaved" />

                            <div v-if="confirming === s.code" class="flex flex-wrap items-center justify-between gap-3 border-t border-line bg-surface-2 px-5 py-3">
                                <p class="text-[13px] text-ink">{{ s.kind === "transfer" ? "Delete this transfer? The link stops working and all remaining files are removed." : "Delete this share? The link stops working immediately." }}</p>
                                <div class="flex gap-2">
                                    <button type="button" class="btn-ghost !h-8 !px-3 !text-[13px]" @click="confirming = ''">Cancel</button>
                                    <button type="button" class="btn-primary !h-8 !bg-bad !px-3 !text-[13px] hover:!bg-bad/90" @click="remove(s)">Delete</button>
                                </div>
                            </div>
                        </li>
                    </ul>
                    <p v-else class="tile mt-6 py-10 text-center text-[14px] text-muted">No shares match these filters.</p>

                    <p v-if="truncated" class="mt-4 text-[13px] text-muted">
                        Showing the first 100 shares on this license.
                    </p>

                    </div><!-- /shares view -->

                    <!-- Incoming requests -->
                    <section v-if="view === 'requests'">
                        <div class="flex flex-wrap items-end justify-between gap-4">
                            <div>
                                <h2 class="text-[22px] font-semibold tracking-[-0.03em] text-ink">Incoming requests</h2>
                                <p class="mt-1 text-[14px] text-muted">Ask anyone for something — text (or, for Pro, files) — and collect it here. No account needed for them.</p>
                                <p v-if="isWorkspaceAdmin" class="mt-1 text-[12px] text-muted">Submissions stay private to the person who created the request — admins see metadata only.</p>
                            </div>
                            <button type="button" class="btn-primary" @click="createOpen = !createOpen">
                                {{ createOpen ? "Close" : "New request" }}
                            </button>
                        </div>

                        <!-- Create form -->
                        <div v-if="createOpen" class="tile mt-5">
                            <label class="text-[13px] font-medium text-muted" for="req-label">What do you need? (optional label)</label>
                            <input id="req-label" v-model="newLabel" type="text" maxlength="80" placeholder="e.g. Send me the Wi-Fi password, your address, that invoice…" class="mt-1.5 block w-full rounded-md border border-line bg-bg px-3 py-2 text-[15px] text-ink placeholder:text-muted/60 !outline-none focus:!outline-none" />
                            <div class="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                                <label class="grid gap-1 text-[13px] font-medium text-muted">
                                    Expiry
                                    <select v-model="newTtl" class="rounded-md border border-line bg-bg px-3 py-2 text-[14px] text-ink">
                                        <option :value="86400">24 hours</option>
                                        <option :value="604800">7 days</option>
                                        <option :value="2592000">30 days</option>
                                    </select>
                                </label>
                                <label class="grid gap-1 text-[13px] font-medium text-muted">
                                    Submissions allowed
                                    <select v-model="newMax" class="rounded-md border border-line bg-bg px-3 py-2 text-[14px] text-ink">
                                        <option :value="1">1</option>
                                        <option :value="5">5</option>
                                        <option :value="10">10</option>
                                        <option :value="25">25</option>
                                    </select>
                                </label>
                                <label class="grid gap-1 text-[13px] font-medium text-muted">
                                    Files
                                    <select v-model="newFiles" class="rounded-md border border-line bg-bg px-3 py-2 text-[14px] text-ink">
                                        <option :value="false">Text only</option>
                                        <option :value="true">Text + 1 file each</option>
                                    </select>
                                </label>
                                <label v-if="newFiles" class="grid gap-1 text-[13px] font-medium text-muted">
                                    Max file size
                                    <select v-model="newMaxBytes" class="rounded-md border border-line bg-bg px-3 py-2 text-[14px] text-ink">
                                        <option :value="5242880">5 MB</option>
                                        <option :value="26214400">25 MB</option>
                                        <option :value="104857600">100 MB</option>
                                    </select>
                                </label>
                            </div>
                            <label class="mt-3 flex w-fit cursor-pointer items-center gap-2 text-[13px] text-muted">
                                <input v-model="newNotify" type="checkbox" class="h-4 w-4 accent-brand" />
                                Email me when something arrives
                            </label>
                            <p v-if="createError" class="mt-3 flex items-center gap-2 text-[13px] text-bad" role="alert"><TsnIcon name="alert" class="h-4 w-4 shrink-0" stroke="1.8" />{{ createError }}</p>
                            <div class="mt-4 flex items-center gap-3">
                                <button type="button" class="btn-primary" :disabled="creating" @click="createRequest">
                                    {{ creating ? "Creating…" : "Create request link" }}
                                </button>
                                <p v-if="createSuccess" class="text-[13px] font-medium text-ok">{{ createSuccess }}</p>
                            </div>
                        </div>

                        <p v-if="requestsError" class="mt-4 rounded-lg border border-bad/30 bg-bad/5 px-4 py-3 text-[13px] text-bad" role="alert">{{ requestsError }}</p>

                        <div v-if="requestsLoading && !requests.length" class="tile mt-5 flex items-center gap-3 text-[13px] text-muted">
                            <span class="h-2 w-2 animate-pulse rounded-full bg-brand" aria-hidden="true" />Loading requests…
                        </div>

                        <ul class="mt-5 grid gap-2">
                            <li v-for="r in requests" :key="r.code" class="rounded-lg border border-line bg-surface px-4 py-3">
                                <div class="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                                    <div class="min-w-0">
                                        <div class="flex flex-wrap items-center gap-2">
                                            <code class="font-mono text-[15px] font-semibold tracking-wide text-ink">{{ r.code }}</code>
                                            <span v-if="r.label" class="max-w-[34ch] truncate text-[13px] text-muted" :title="r.label">{{ r.label }}</span>
                                            <span v-if="!r.live" class="rounded-full border border-line bg-surface-2 px-2 py-0.5 text-[11px] font-medium text-muted">Expired</span>
                                            <span v-if="r.files" class="rounded-full border border-line bg-surface-2 px-2 py-0.5 text-[11px] font-medium text-muted">Files</span>
                                            <span v-if="isWorkspaceAdmin" class="inline-flex items-center gap-1.5 rounded-full border border-line bg-surface-2 px-2 py-0.5 text-[11px] font-medium text-muted">
                                                <span class="grid h-4 w-4 place-items-center rounded-full bg-surface text-[8px] font-bold text-ink">{{ initials(ownerName(r)) }}</span>
                                                {{ ownerName(r) }}
                                            </span>
                                        </div>
                                        <p class="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-[13px] text-muted">
                                            <span>{{ r.submissions }} received · {{ r.left }} of {{ r.max }} left</span>
                                            <span>{{ reqExpiryText(r) }}</span>
                                            <span v-if="r.notify" class="inline-flex items-center gap-1"><TsnIcon name="mail" class="h-3.5 w-3.5" stroke="1.8" />Email on arrival</span>
                                        </p>
                                    </div>
                                    <div class="flex shrink-0 flex-wrap items-center gap-2">
                                        <button type="button" class="btn-ghost !h-9 !px-3" @click="copyRequestLink(r)">
                                            <TsnIcon :name="copied === r.code ? 'check' : 'copy'" class="h-4 w-4" stroke="2" />
                                            {{ copied === r.code ? "Copied" : "Copy link" }}
                                        </button>
                                        <template v-if="r.mine">
                                            <button type="button" class="btn-ghost !h-9 !px-3" @click="toggleRequestDetail(r)">
                                                <TsnIcon :name="expanded === r.code ? 'chevron-down' : 'arrow'" class="h-4 w-4" stroke="1.8" />
                                                {{ expanded === r.code ? "Hide" : "Open" }}
                                            </button>
                                            <button type="button" class="btn-icon text-muted hover:!text-bad" :aria-label="`Delete request ${r.code}`" @click="deleteRequest(r)">
                                                <TsnIcon name="trash" class="h-4 w-4" stroke="1.8" />
                                            </button>
                                        </template>
                                        <span v-else class="inline-flex items-center gap-1.5 text-[12px] text-muted">
                                            <TsnIcon name="lock" class="h-3.5 w-3.5" stroke="1.8" />Private to {{ ownerName(r) }}
                                        </span>
                                    </div>
                                </div>
                                <div v-if="expanded === r.code" class="mt-3 border-t border-line pt-3">
                                    <p v-if="!detailCache[r.code]" class="text-[13px] text-muted">Loading submissions…</p>
                                    <p v-else-if="!detailCache[r.code].submissions.length" class="text-[13px] text-muted">Nothing received yet.</p>
                                    <ul v-else class="grid gap-2">
                                        <li v-for="sub in detailCache[r.code].submissions" :key="sub.index" class="rounded-md border border-line bg-bg px-3 py-2.5">
                                            <div v-if="sub.kind === 'text'" class="flex items-start justify-between gap-3">
                                                <p class="whitespace-pre-wrap break-words text-[14px] leading-6 text-ink">{{ sub.text }}</p>
                                                <button type="button" class="btn-icon shrink-0 text-muted hover:!text-bad" :aria-label="`Delete submission ${sub.index + 1}`" @click="deleteSubmission(r.code, sub.index)">
                                                    <TsnIcon name="x" class="h-4 w-4" stroke="2" />
                                                </button>
                                            </div>
                                            <div v-else-if="sub.kind === 'file'" class="flex flex-wrap items-center justify-between gap-3">
                                                <p class="text-[14px] text-ink">
                                                    <TsnIcon name="file" class="mr-1.5 inline h-4 w-4 align-[-3px]" stroke="1.8" />File received · {{ formatBytes(sub.bytes) }}
                                                </p>
                                                <div class="flex items-center gap-2">
                                                    <NuxtLink :to="`/r?tcode=${encodeURIComponent(sub.code)}`" class="btn-ghost !h-8 !px-3 !text-[12px]">Download</NuxtLink>
                                                    <button type="button" class="btn-icon text-muted hover:!text-bad" :aria-label="`Dismiss file entry ${sub.index + 1}`" @click="deleteSubmission(r.code, sub.index)">
                                                        <TsnIcon name="x" class="h-4 w-4" stroke="2" />
                                                    </button>
                                                </div>
                                            </div>
                                        </li>
                                    </ul>
                                </div>
                            </li>
                        </ul>
                        <p v-if="!requestsLoading && !requests.length" class="mt-4 text-center text-[13px] text-muted">
                            {{ isWorkspaceAdmin ? "No requests in this workspace yet." : "No requests yet. Create one and share the link anywhere." }}
                        </p>
                    </section>

                    <section v-if="view === 'shares' && history.length" class="mt-10">
                        <div class="flex flex-wrap items-end justify-between gap-3">
                            <div>
                                <h2 class="text-[22px] font-semibold tracking-[-0.03em] text-ink">Receipt history</h2>
                                <p class="mt-1 text-[14px] text-muted">Expired, used-up, and deleted shares from the last 90 days.</p>
                            </div>
                        </div>
                        <ul class="mt-4 grid gap-2">
                            <li v-for="r in history" :key="r.code" class="flex flex-col gap-3 rounded-lg border border-line bg-surface px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
                                <div class="min-w-0">
                                    <div class="flex flex-wrap items-center gap-2">
                                        <code class="font-mono text-[15px] font-semibold tracking-wide text-ink">{{ r.code }}</code>
                                        <span v-if="hasNew(r)" class="inline-flex items-center gap-1 rounded-full border border-brand/40 bg-brand/10 px-2 py-0.5 text-[11px] font-semibold text-brand">
                                            <span class="h-1.5 w-1.5 rounded-full bg-brand" aria-hidden="true" />New
                                        </span>
                                        <span class="rounded-full border px-2 py-0.5 text-[11px] font-medium" :class="statusClass(r.status)">{{ statusLabel(r) }}</span>
                                        <span v-if="r.passwordRequired" class="inline-flex items-center gap-1 rounded-full border border-line bg-surface-2 px-2 py-0.5 text-[11px] font-medium text-muted">
                                            <TsnIcon name="lock" class="h-3 w-3" stroke="2" />Password
                                        </span>
                                    </div>
                                    <p class="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-[13px] text-muted">
                                        <span>{{ activityText(r) }}</span>
                                        <span>{{ formatDate(r.createdAt) }}</span>
                                    </p>
                                </div>
                                <NuxtLink :to="`/receipts/${encodeURIComponent(r.code)}`" class="btn-ghost !h-9 shrink-0 !px-3">
                                    <TsnIcon name="receipt" class="h-4 w-4" stroke="1.8" />View receipt
                                </NuxtLink>
                            </li>
                        </ul>
                    </section>

                    <div v-if="view === 'shares'" class="mt-8 flex flex-wrap items-center justify-between gap-3 border-t border-line pt-5 text-[13px] text-muted">
                        <p>Text shares and transfers created with this license appear here. Single files ride the transfer flow and show up too now. Receipts store event times only and are kept for 90 days after a share closes. Private-mode keys live only in the full link — we do not store them, so copy the full link from the share screen; it cannot be recovered here.</p>
                        <button type="button" class="font-medium text-muted underline decoration-line underline-offset-4 hover:text-ink" @click="deactivatePro">
                            {{ workspace ? "Sign out of this workspace" : "Deactivate Pro on this device" }}
                        </button>
                    </div>
                </template>
        </WorkspaceShell>
    </div>
</template>

<script setup>
useSeo({
    title: "My Shares",
    description: "Edit live text links in place, manage transfers, and view private open, read and download receipts for your TextShareNow Pro license.",
    pagePath: "/my-shares",
});
useHead({ meta: [{ name: "robots", content: "noindex, nofollow" }] });

const { isPro, checked, checkStatus, deactivate, workspace } = usePremium();
const { open: openProModal } = useProModal();
const { open: openShareComposer, version: composerVersion } = useShareComposer();
watch(composerVersion, () => {
    if (isPro.value) load();
});

const shares = ref([]);
const receipts = ref([]);
const loading = ref(false);
const error = ref("");
const notice = ref("");
const truncated = ref(false);
const copied = ref("");
const confirming = ref("");
const editing = ref("");
const seenAt = ref(0);
const newCodes = ref(new Set());
let noticeTimer;

const history = computed(() => {
    const active = new Set(shares.value.map((s) => s.code));
    return receipts.value.filter((r) => r.status !== "active" && !active.has(r.code));
});

const route = useRoute();
const router = useRouter();
const view = computed(() => (route.query.view === "requests" ? "requests" : "shares"));
watch(
    () => route.query.view,
    (value) => {
        const next = value === "requests" ? "requests" : "shares";
        if (next === "requests") {
            // Deep link straight to the request composer when arriving from the nav.
            if (!shares.value.length && !requests.value.length) load();
        }
    },
);

const isWorkspaceAdmin = computed(() => !!workspace.value && workspace.value.role !== "member");
const headerTitle = computed(() => {
    if (view.value === "requests") return "Requests";
    return isWorkspaceAdmin.value ? "All shares" : "My shares";
});
const headerMeta = computed(() => (workspace.value ? `${workspace.value.name} · ${workspace.value.role}` : "Pro dashboard"));
const headerLead = computed(() => {
    if (view.value === "requests") return "Ask anyone for something — text or files — and collect it here. No account needed for them.";
    if (isWorkspaceAdmin.value) return "Every link in the workspace, with who created it. Metadata only — contents stay private to each person.";
    if (workspace.value) return "Your own links. Workspace admins can see their metadata, never their contents.";
    return "Manage the text shares and transfers created with your Pro license: edit live links, open receipts, or delete them.";
});

const teamCtx = ref(null);
async function loadWorkspaceContext() {
    if (!isWorkspaceAdmin.value) return;
    try {
        const res = await $fetch("/api/team");
        const active = res.domains?.find((d) => d.isDefault) || res.domains?.find((d) => d.status === "active");
        teamCtx.value = {
            members: res.counts?.members || 0,
            memberCap: res.limits?.members || 100,
            storageBytes: res.usage?.storageBytes || 0,
            storageCap: res.limits?.storageBytes || 0,
            domain: active?.host || null,
            membersList: res.members || [],
        };
    } catch {
        // Context is a convenience; never block the page.
    }
}

const workspaceMembers = computed(() => teamCtx.value?.membersList || []);

function displayName(m) {
    if (!m) return "Member";
    if (m.name && m.name !== "Owner") return m.name;
    if (m.email) return m.email;
    return m.role === "owner" ? "Owner" : m.name || "Member";
}

function initials(name) {
    return String(name || "?").trim().split(/\s+/).slice(0, 2).map((p) => p[0]).join("").toUpperCase() || "?";
}

function ownerName(s) {
    if (!s?.memberId) return "Owner";
    const m = workspaceMembers.value.find((x) => x.id === s.memberId);
    return m ? displayName(m) : "Member";
}

const search = ref("");
const typeFilter = ref("all");
const memberFilter = ref("all");
const selected = ref([]);
const typeFilters = [
    { id: "all", label: "All" },
    { id: "text", label: "Text" },
    { id: "files", label: "Files" },
];

const filteredShares = computed(() => {
    const q = search.value.trim().toLowerCase();
    return shares.value.filter((s) => {
        if (typeFilter.value === "text" && s.kind !== "text") return false;
        if (typeFilter.value === "files" && s.kind !== "transfer") return false;
        if (memberFilter.value === "owner" && s.memberId) return false;
        if (memberFilter.value !== "all" && memberFilter.value !== "owner" && s.memberId !== memberFilter.value) return false;
        if (q && !`${s.code} ${ownerName(s)}`.toLowerCase().includes(q)) return false;
        return true;
    });
});

function toggleSelect(code) {
    selected.value = selected.value.includes(code)
        ? selected.value.filter((c) => c !== code)
        : [...selected.value, code];
}

async function revokeSelected() {
    const codes = [...selected.value];
    if (!codes.length) return;
    if (!window.confirm(`Revoke ${codes.length} link${codes.length === 1 ? "" : "s"}? They stop working immediately.`)) return;
    for (const code of codes) {
        const share = shares.value.find((s) => s.code === code);
        const endpoint = share?.kind === "transfer" ? "/api/pro/transfers" : "/api/share";
        try {
            await $fetch(`${endpoint}/${encodeURIComponent(code)}`, { method: "DELETE" });
        } catch {
            // Keep going: one stale code must not block the rest.
        }
    }
    selected.value = [];
    notice.value = `${codes.length} link${codes.length === 1 ? "" : "s"} revoked.`;
    clearTimeout(noticeTimer);
    noticeTimer = setTimeout(() => (notice.value = ""), 4000);
    await load();
}

// ── Incoming requests ───────────────────────────────────────────────────────
const requests = ref([]);
const requestsError = ref("");
const createOpen = ref(false);
const creating = ref(false);
const createError = ref("");
const createSuccess = ref("");
const newLabel = ref("");
const newTtl = ref(604800);
const newMax = ref(5);
const newFiles = ref(false);
const newMaxBytes = ref(26214400);
const newNotify = ref(true);
const expanded = ref("");
const detailCache = ref({});

function reqExpiryText(r) {
    if (!r.expiresAt) return "";
    const leftMs = Number(r.expiresAt) * 1000 - Date.now();
    if (leftMs <= 0) return "Expired";
    const days = Math.floor(leftMs / 86400000);
    const hours = Math.floor((leftMs % 86400000) / 3600000);
    if (days) return `Expires in ${days}d`;
    if (hours) return `Expires in ${hours}h`;
    return "Expires within the hour";
}

function requestUrl(r) {
    return `${window.location.origin}/request/${encodeURIComponent(r.code)}`;
}

async function copyRequestLink(r) {
    try {
        await navigator.clipboard.writeText(requestUrl(r));
        copied.value = r.code;
        setTimeout(() => {
            if (copied.value === r.code) copied.value = "";
        }, 1600);
    } catch {
        requestsError.value = "Could not copy. Open the link from the list and copy it from the address bar.";
    }
}

async function refreshRequests() {
    requestsError.value = "";
    try {
        const res = await $fetch("/api/pro/requests");
        requests.value = res?.requests || [];
    } catch (e) {
        requestsError.value = e?.data?.message || "Could not load requests.";
    }
}

async function createRequest() {
    if (creating.value) return;
    creating.value = true;
    createError.value = "";
    createSuccess.value = "";
    try {
        const res = await $fetch("/api/request/create", {
            method: "POST",
            body: {
                label: newLabel.value,
                ttl: newTtl.value,
                maxSubmissions: newMax.value,
                files: !!newFiles.value,
                maxBytes: Number(newMaxBytes.value),
                notify: !!newNotify.value,
            },
        });
        createSuccess.value = `Request ${res?.code} created — link copied!`;
        try { await navigator.clipboard.writeText(`${window.location.origin}/request/${res?.code}`); } catch {}
        newLabel.value = "";
        newTtl.value = 604800;
        newMax.value = 5;
        newFiles.value = false;
        newMaxBytes.value = 26214400;
        newNotify.value = true;
        createOpen.value = false;
        await refreshRequests();
    } catch (e) {
        createError.value = e?.data?.message || "Could not create the request. Try again.";
    } finally {
        creating.value = false;
    }
}

async function deleteRequest(r) {
    if (!confirm(`Delete request ${r.code}? Anyone who opens the link will see it's gone.`)) return;
    const prev = requests.value;
    requests.value = requests.value.filter((x) => x.code !== r.code);
    try {
        await $fetch(`/api/pro/requests/${encodeURIComponent(r.code)}`, { method: "DELETE" });
    } catch (e) {
        requests.value = prev;
        requestsError.value = e?.data?.message || "Could not delete that request.";
    }
}

async function toggleRequestDetail(r) {
    if (!r.mine) return;
    if (expanded.value === r.code) {
        expanded.value = "";
        return;
    }
    expanded.value = r.code;
    if (!detailCache.value[r.code]) {
        try {
            detailCache.value = {
                ...detailCache.value,
                [r.code]: await $fetch(`/api/pro/requests/${encodeURIComponent(r.code)}`),
            };
        } catch (e) {
            requestsError.value = e?.data?.message || "Could not load that request's submissions.";
            expanded.value = "";
        }
    }
}

async function deleteSubmission(code, index) {
    try {
        const res = await $fetch(`/api/pro/requests/${encodeURIComponent(code)}/submissions/${index}`, { method: "DELETE" });
        const detail = detailCache.value[code];
        if (detail) {
            detail.submissions = (detail.submissions || []).filter((s) => s.index !== index);
            detailCache.value = { ...detailCache.value, [code]: detail };
        }
        const entry = requests.value.find((x) => x.code === code);
        if (entry) entry.submissions = Math.max(0, (entry.submissions || 1) - 1);
    } catch (e) {
        requestsError.value = e?.data?.message || "Could not delete that submission.";
    }
}

onMounted(async () => {
    await checkStatus();
    if (isPro.value) {
        await load();
        await loadWorkspaceContext();
    }
});

watch(isPro, (value) => {
    if (value && !shares.value.length && !loading.value) load();
});

onBeforeUnmount(() => clearTimeout(noticeTimer));

async function load() {
    if (loading.value) return;
    loading.value = true;
    error.value = "";
    const [sharesResult, receiptsResult, requestsResult] = await Promise.allSettled([
        $fetch("/api/pro/shares"),
        $fetch("/api/pro/receipts"),
        $fetch("/api/pro/requests"),
    ]);
    if (sharesResult.status === "fulfilled") {
        shares.value = sharesResult.value?.shares || [];
        truncated.value = !!sharesResult.value?.truncated;
        seenAt.value = Number(sharesResult.value?.seenAt) || 0;
    } else {
        error.value = sharesResult.reason?.data?.message || "Could not load your shares. Please try again.";
    }
    receipts.value = receiptsResult.status === "fulfilled" ? receiptsResult.value?.receipts || [] : [];
    if (requestsResult.status === "fulfilled") {
        requests.value = requestsResult.value?.requests || [];
    } else {
        requestsError.value = requestsResult.reason?.data?.message || "Could not load requests.";
    }
    newCodes.value = new Set(
        [...shares.value, ...receipts.value].filter(activitySinceSeen).map((item) => item.code),
    );
    if (newCodes.value.size) markSeen();
    loading.value = false;
}

function activitySinceSeen(share) {
    const last = Number(share?.lastEventAt) || 0;
    return last > 0 && last > (Number(seenAt.value) || 0);
}

function hasNew(share) {
    return newCodes.value.has(share?.code);
}

function markSeen() {
    // Advance the server marker without clearing this visit's badges — the
    // owner should still see what changed when they land on the page.
    $fetch("/api/pro/shares/seen", { method: "POST" }).catch(() => {});
}

function dismissNew() {
    newCodes.value = new Set();
}

async function loadReceipts() {
    try {
        const res = await $fetch("/api/pro/receipts");
        receipts.value = res?.receipts || [];
    } catch {
        // The live-share list still works if the receipt index is unavailable.
    }
}

function shareUrl(s) {
    const param = s.kind === "transfer" ? "tcode" : "code";
    return `${window.location.origin}/r?${param}=${encodeURIComponent(s.code)}`;
}

async function copyLink(s) {
    try {
        await navigator.clipboard.writeText(shareUrl(s));
        copied.value = s.code;
        setTimeout(() => {
            if (copied.value === s.code) copied.value = "";
        }, 1600);
    } catch {
        error.value = "Could not copy the link. Open the share page and copy it from the address bar.";
    }
}

function formatBytes(bytes) {
    const v = Number(bytes) || 0;
    if (v < 1024) return `${v} B`;
    if (v < 1048576) return `${(v / 1024).toFixed(1)} KB`;
    if (v < 1073741824) return `${(v / 1048576).toFixed(1)} MB`;
    return `${(v / 1073741824).toFixed(v >= 10737418240 ? 1 : 2)} GB`;
}

function expiryText(s) {
    if (s.ttl === null) return "Never expires";
    if (s.ttl <= 0) return "Expiring now";
    const days = Math.floor(s.ttl / 86400);
    const hours = Math.floor((s.ttl % 86400) / 3600);
    const minutes = Math.max(1, Math.floor((s.ttl % 3600) / 60));
    if (days) return `Expires in ${days}d ${hours}h`;
    if (hours) return `Expires in ${hours}h ${minutes}m`;
    return `Expires in ${minutes}m`;
}

function readsText(s) {
    if (s.kind === "transfer") return `${s.fileCount} file${s.fileCount === 1 ? "" : "s"} · ${formatBytes(Number(s.bytes) || 0)}`;
    if (s.maxReads === 0 || s.readsLeft === null) return "Unlimited reads";
    if (s.readsLeft === 0) return "No reads left";
    return s.readsLeft === 1 ? "1 read left" : `${s.readsLeft} reads left`;
}

function activityText(item) {
    if (item.kind === "transfer") {
        const downloads = Number(item.downloads) || 0;
        const total = Number(item.fileCount) || 0;
        if (!total) return `${downloads} file${downloads === 1 ? "" : "s"} downloaded`;
        return `${downloads} of ${total} file${total === 1 ? "" : "s"} downloaded`;
    }
    const opens = Number(item.opens) || 0;
    const reads = Number(item.reads) || 0;
    return `${opens} open${opens === 1 ? "" : "s"} · ${reads} read${reads === 1 ? "" : "s"}`;
}

function statusLabel(item) {
    const status = item?.status;
    if (status === "exhausted") return item?.kind === "transfer" ? "All files downloaded" : "Read limit reached";
    if (status === "deleted") return "Deleted";
    if (status === "expired") return "Expired";
    return "Active";
}

function statusClass(status) {
    if (status === "deleted") return "border-bad/30 bg-bad/5 text-bad";
    if (status === "exhausted") return "border-line bg-surface-2 text-ink";
    return "border-line bg-surface-2 text-muted";
}

function formatDate(value) {
    if (!value) return "";
    const date = new Date(Number(value) * 1000);
    if (Number.isNaN(date.getTime())) return "";
    return date.toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" });
}

async function onEditSaved(changed) {
    editing.value = "";
    clearTimeout(noticeTimer);
    const labels = { text: "text", expiry: "expiry", reads: "read limit", password: "password" };
    const parts = changed.map((field) => labels[field] || field);
    notice.value = parts.length
        ? `Link updated — ${parts.join(", ")} changed. Existing links now show the new version.`
        : "Link updated.";
    noticeTimer = setTimeout(() => (notice.value = ""), 5000);
    await load();
    await loadReceipts();
}

async function remove(share) {
    confirming.value = "";
    const code = share.code;
    const before = shares.value;
    shares.value = shares.value.filter((s) => s.code !== code);
    try {
        const endpoint = share.kind === "transfer" ? "/api/pro/transfers" : "/api/share";
        await $fetch(`${endpoint}/${encodeURIComponent(code)}`, { method: "DELETE" });
        notice.value = `${share.kind === "transfer" ? "Transfer" : "Share"} ${code} deleted.`;
        clearTimeout(noticeTimer);
        noticeTimer = setTimeout(() => (notice.value = ""), 4000);
        if (share.kind === "text") await loadReceipts();
    } catch (e) {
        shares.value = before;
        error.value = e?.data?.message || "Could not delete that share. Please try again.";
    }
}

async function deactivatePro() {
    await deactivate();
    shares.value = [];
    receipts.value = [];
}
</script>
