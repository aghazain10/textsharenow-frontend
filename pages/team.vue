<template>
    <div>
        <PageHero
            meta="Business workspace"
            title="Team"
            lead="One workspace for your company: invite employees, manage roles, share your custom domains and see who created what — without ever sharing the license key or reading anyone's content."
        />

        <section class="section">
            <div class="wrap">
                <div v-if="!checked" class="tile flex items-center gap-3 text-[14px] text-muted">
                    <span class="h-2 w-2 animate-pulse rounded-full bg-brand" aria-hidden="true" />
                    Checking your workspace…
                </div>

                <!-- Billing lapsed: the workspace exists but access is suspended -->
                <div v-else-if="workspace?.status === 'suspended'" class="tile max-w-2xl">
                    <span class="inline-flex items-center gap-1.5 rounded-full border border-bad/30 bg-bad/5 px-2.5 py-1 text-[12px] font-semibold text-bad">
                        Billing
                    </span>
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
                <div v-else-if="workspace.role === 'member'" class="tile max-w-2xl">
                    <p class="text-[13px] font-semibold uppercase tracking-[0.12em] text-muted">Member</p>
                    <h2 class="mt-2 text-[24px] font-semibold tracking-[-0.03em] text-ink">You're in {{ workspace.name }}</h2>
                    <p class="mt-2 max-w-[54ch] text-[15px] leading-7 text-muted">
                        Create and receive shares from <NuxtLink to="/my-shares" class="text-link">My Shares</NuxtLink>. Your links use the company's custom domain, and only you and the workspace admins can see their metadata — never their contents.
                    </p>
                    <div class="mt-5 flex flex-wrap gap-2">
                        <NuxtLink to="/my-shares" class="btn-primary">Open My Shares</NuxtLink>
                        <button type="button" class="btn-ghost" @click="leaveWorkspace">Leave workspace</button>
                    </div>
                    <p v-if="error" class="mt-4 text-[14px] text-bad" role="alert">{{ error }}</p>
                </div>

                <!-- Owner / admin -->
                <template v-else>
                    <div class="flex flex-wrap items-end justify-between gap-4">
                        <div>
                            <div class="flex flex-wrap items-center gap-2">
                                <h2 class="text-[26px] font-semibold tracking-[-0.03em] text-ink">{{ workspace.name }}</h2>
                                <span class="rounded-full border border-line bg-surface-2 px-2.5 py-0.5 text-[12px] font-semibold text-ink">Business</span>
                                <span class="rounded-full border border-line px-2.5 py-0.5 text-[12px] font-medium text-muted">{{ roleLabel }}</span>
                            </div>
                            <p class="mt-1 text-[14px] text-muted">
                                {{ data?.counts?.members || 0 }} of {{ data?.limits?.members || 100 }} members
                                · {{ data?.counts?.invites || 0 }} pending invite{{ (data?.counts?.invites || 0) === 1 ? "" : "s" }}
                                <!-- Gumroad owns the billing calendar (and the trial),
                                     so we don't show a derived renewal date here. -->
                                <span> · billed via Gumroad</span>
                            </p>
                        </div>
                        <div class="flex flex-wrap gap-2">
                            <button type="button" class="btn-ghost" :disabled="loading" @click="load">
                                {{ loading ? (data ? "Refreshing…" : "Loading…") : "Refresh" }}
                            </button>
                            <NuxtLink to="/my-shares" class="btn-primary">New share</NuxtLink>
                        </div>
                    </div>

                    <p v-if="error" class="mt-5 rounded-lg border border-bad/30 bg-bad/5 px-4 py-3 text-[14px] text-bad" role="alert">{{ error }}</p>
                    <p v-if="notice" class="mt-5 rounded-lg border border-ok/30 bg-ok/5 px-4 py-3 text-[14px] text-ok" role="status">{{ notice }}</p>

                    <div class="mt-6 grid gap-4 lg:grid-cols-3">
                        <!-- Members -->
                        <div class="tile lg:col-span-2">
                            <div class="flex flex-wrap items-center justify-between gap-3">
                                <h3 class="text-[18px] font-semibold tracking-[-0.02em] text-ink">Members</h3>
                                <span class="text-[13px] text-muted">{{ data?.counts?.members || 0 }} / {{ data?.limits?.members || 100 }}</span>
                            </div>

                            <ul class="mt-4 divide-y divide-line">
                                <li v-for="m in data?.members || []" :key="m.id" class="flex flex-wrap items-center justify-between gap-3 py-3">
                                    <div class="min-w-0">
                                        <p class="truncate text-[15px] font-medium text-ink">
                                            {{ m.name }}
                                            <span v-if="m.isYou" class="ml-1 text-[12px] font-normal text-muted">(you)</span>
                                        </p>
                                        <p class="truncate text-[13px] text-muted">{{ m.email || "No email" }}</p>
                                    </div>
                                    <div class="flex items-center gap-2">
                                        <select
                                            v-if="isOwner && m.role !== 'owner'"
                                            class="field !w-auto !py-1.5 text-[13px]"
                                            :value="m.role"
                                            @change="changeRole(m, $event.target.value)"
                                        >
                                            <option value="member">Member</option>
                                            <option value="admin">Admin</option>
                                        </select>
                                        <span v-else class="rounded-full border border-line px-2.5 py-0.5 text-[12px] font-medium text-muted">{{ m.role }}</span>
                                        <button
                                            v-if="canRemove(m)"
                                            type="button"
                                            class="btn-ghost !h-8 !px-2.5 !text-[13px]"
                                            @click="removeMember(m)"
                                        >Remove</button>
                                    </div>
                                </li>
                            </ul>
                        </div>

                        <!-- Invite -->
                        <div class="tile">
                            <h3 class="text-[18px] font-semibold tracking-[-0.02em] text-ink">Invite someone</h3>
                            <p class="mt-1 text-[13px] leading-6 text-muted">Email is optional — you can also copy the link.</p>
                            <form class="mt-4 space-y-3" @submit.prevent="sendInvite">
                                <div>
                                    <label class="field-label" for="invite-email">Email</label>
                                    <input id="invite-email" v-model="inviteEmail" type="email" class="field" placeholder="teammate@acme.com" autocomplete="off" />
                                </div>
                                <div v-if="isOwner">
                                    <label class="field-label" for="invite-role">Role</label>
                                    <select id="invite-role" v-model="inviteRole" class="field">
                                        <option value="member">Member</option>
                                        <option value="admin">Admin</option>
                                    </select>
                                </div>
                                <button type="submit" class="btn-primary w-full" :disabled="inviting">
                                    {{ inviting ? "Creating…" : "Create invite" }}
                                </button>
                            </form>

                            <div v-if="lastInvite" class="mt-4 rounded-lg border border-line bg-surface-2 p-3">
                                <p class="text-[12px] font-semibold uppercase tracking-[0.1em] text-muted">Invite link</p>
                                <p class="mt-1 break-all text-[13px] text-ink">{{ lastInvite.url }}</p>
                                <button type="button" class="btn-ghost mt-2 w-full !h-8 !text-[13px]" @click="copy(lastInvite.url, lastInvite.token)">
                                    {{ copied === lastInvite.token ? "Copied" : "Copy link" }}
                                </button>
                                <p v-if="lastEmailed" class="mt-2 text-[12px] text-ok">Email sent.</p>
                            </div>

                            <div v-if="data?.invites?.length" class="mt-5">
                                <p class="text-[12px] font-semibold uppercase tracking-[0.1em] text-muted">Pending</p>
                                <ul class="mt-2 space-y-2">
                                    <li v-for="i in data.invites" :key="i.token" class="rounded-lg border border-line px-3 py-2">
                                        <p class="truncate text-[13px] text-ink">{{ i.email || "Shareable link" }} · {{ i.role }}</p>
                                        <p class="text-[12px] text-muted">Expires {{ formatDate(i.expiresAt) }}</p>
                                        <div class="mt-2 flex gap-2">
                                            <button type="button" class="btn-ghost !h-7 !px-2 !text-[12px]" @click="copy(i.url, i.token)">
                                                {{ copied === i.token ? "Copied" : "Copy" }}
                                            </button>
                                            <button type="button" class="btn-ghost !h-7 !px-2 !text-[12px]" @click="revoke(i)">Revoke</button>
                                        </div>
                                    </li>
                                </ul>
                            </div>
                        </div>
                    </div>

                    <div class="mt-4 grid gap-4 lg:grid-cols-2">
                        <!-- Workspace settings -->
                        <div class="tile">
                            <h3 class="text-[18px] font-semibold tracking-[-0.02em] text-ink">Workspace</h3>
                            <form v-if="isOwner" class="mt-4 flex flex-col gap-3 sm:flex-row" @submit.prevent="renameWorkspace">
                                <input v-model="renameTo" type="text" class="field" maxlength="60" placeholder="Workspace name" />
                                <button type="submit" class="btn-ghost shrink-0" :disabled="renaming">{{ renaming ? "Saving…" : "Rename" }}</button>
                            </form>
                            <label class="mt-4 flex items-start gap-3 rounded-lg border border-line p-3">
                                <input
                                    type="checkbox"
                                    class="mt-0.5 h-4 w-4"
                                    :checked="!!data?.workspace?.whiteLabel"
                                    :disabled="!isOwner"
                                    @change="toggleWhiteLabel($event.target.checked)"
                                />
                                <span class="text-[14px] leading-6 text-ink">
                                    White-label receive page
                                    <span class="block text-[13px] text-muted">Hide “Powered by TextShareNow” on your custom domains.</span>
                                </span>
                            </label>

                            <div class="mt-4 rounded-lg border border-line p-3">
                                <p class="text-[13px] font-semibold text-ink">Custom domains</p>
                                <p class="mt-1 text-[13px] text-muted">
                                    {{ data?.counts?.domains || 0 }} of {{ data?.domainLimit || 5 }} used.
                                    Manage them in <NuxtLink to="/my-shares" class="text-link">My Shares</NuxtLink>.
                                </p>
                            </div>
                        </div>

                        <!-- Audit -->
                        <div class="tile">
                            <div class="flex items-center justify-between gap-3">
                                <h3 class="text-[18px] font-semibold tracking-[-0.02em] text-ink">Activity</h3>
                                <span class="text-[12px] text-muted">metadata only</span>
                            </div>
                            <ul v-if="audit.length" class="mt-3 space-y-2">
                                <li v-for="(e, i) in audit" :key="i" class="flex items-start justify-between gap-3 border-b border-line pb-2 last:border-0">
                                    <div class="min-w-0">
                                        <p class="text-[13px] text-ink">{{ auditLabel(e) }}</p>
                                        <p class="text-[12px] text-muted">{{ e.actor?.name || "System" }}</p>
                                    </div>
                                    <span class="shrink-0 text-[12px] text-muted">{{ formatDate(e.t) }}</span>
                                </li>
                            </ul>
                            <p v-else class="mt-3 text-[13px] text-muted">{{ auditLoading ? "Loading…" : "No activity yet." }}</p>
                        </div>
                    </div>
                </template>
            </div>
        </section>
    </div>
</template>

<script setup>
useSeo({
    title: "Team",
    description: "Manage your TextShareNow Business workspace: members, roles, invites and activity.",
    pagePath: "/team",
});
useHead({ meta: [{ name: "robots", content: "noindex, nofollow" }] });

const { isPro, checked, workspace, checkStatus } = usePremium();
const { open: openProModal } = useProModal();

const data = ref(null);
const audit = ref([]);
const auditLoading = ref(false);
const loading = ref(false);
const error = ref("");
const notice = ref("");
const creating = ref(false);
const inviting = ref(false);
const renaming = ref(false);
const newName = ref("");
const renameTo = ref("");
const inviteEmail = ref("");
const inviteRole = ref("member");
const lastInvite = ref(null);
const lastEmailed = ref(false);
const copied = ref("");
let noticeTimer;

const isOwner = computed(() => workspace.value?.role === "owner");
const roleLabel = computed(() => (workspace.value?.role === "admin" ? "Admin" : "Owner"));

function flash(message) {
    notice.value = message;
    clearTimeout(noticeTimer);
    noticeTimer = setTimeout(() => (notice.value = ""), 4000);
}

function formatDate(value) {
    if (!value) return "";
    const date = typeof value === "number" ? new Date(value * 1000) : new Date(value);
    if (Number.isNaN(date.getTime())) return "";
    return date.toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" });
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

function canRemove(m) {
    if (m.role === "owner" || m.isYou) return false;
    if (isOwner.value) return true;
    return m.role === "member";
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
        auditLoading.value = true;
        try {
            audit.value = (await $fetch("/api/team/audit?limit=12"))?.events || [];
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
        flash("Workspace created.");
    } catch (e) {
        error.value = e?.data?.message || "Could not create the workspace.";
    } finally {
        creating.value = false;
    }
}

async function sendInvite() {
    if (inviting.value) return;
    inviting.value = true;
    error.value = "";
    try {
        const res = await $fetch("/api/team/invites", {
            method: "POST",
            body: { email: inviteEmail.value.trim(), role: inviteRole.value },
        });
        lastInvite.value = res.invite;
        lastEmailed.value = !!res.emailed;
        inviteEmail.value = "";
        await load();
        flash("Invite created.");
    } catch (e) {
        error.value =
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
    try {
        await $fetch(`/api/team/invites/${encodeURIComponent(invite.token)}`, { method: "DELETE" });
        if (lastInvite.value?.token === invite.token) lastInvite.value = null;
        await load();
        flash("Invite revoked.");
    } catch (e) {
        error.value = e?.data?.message || "Could not revoke the invite.";
    }
}

async function changeRole(member, role) {
    try {
        await $fetch(`/api/team/members/${member.id}`, { method: "PATCH", body: { role } });
        await load();
        flash("Role updated.");
    } catch (e) {
        error.value = e?.data?.message || "Could not update the role.";
        await load();
    }
}

async function removeMember(member) {
    if (!confirm(`Remove ${member.name}? Their links stay in the workspace; their access ends immediately.`)) return;
    try {
        await $fetch(`/api/team/members/${member.id}`, { method: "DELETE" });
        await load();
        flash("Member removed.");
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
        flash("Workspace renamed.");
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
        flash(value ? "White-label enabled." : "White-label disabled.");
    } catch (e) {
        error.value = e?.data?.message || "Could not update branding.";
        await load();
    }
}

async function leaveWorkspace() {
    if (!confirm("Leave this workspace? You will need a new invite to return.")) return;
    try {
        await $fetch("/api/team/leave", { method: "POST" });
        workspace.value = null;
        await checkStatus(true);
        flash("You left the workspace.");
        await navigateTo("/");
    } catch (e) {
        error.value = e?.data?.message || "Could not leave the workspace.";
    }
}

onMounted(async () => {
    await checkStatus();
    if (isPro.value) await load();
});
</script>
