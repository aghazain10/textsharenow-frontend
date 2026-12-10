<template>
    <section v-if="!hidden" class="tile" :class="embedded ? '' : 'mt-6'" aria-labelledby="domain-title">
        <div class="flex flex-wrap items-start justify-between gap-3">
            <div class="flex items-start gap-3">
                <span class="grid h-10 w-10 shrink-0 place-items-center rounded-lg border border-line bg-surface-2/60 text-ink">
                    <TsnIcon name="globe" class="h-5 w-5" stroke="1.8" />
                </span>
                <div>
                    <h2 id="domain-title" class="text-[17px] font-semibold tracking-[-0.01em] text-ink">Custom domains</h2>
                    <p class="mt-0.5 max-w-[62ch] text-[13px] leading-relaxed text-muted">
                        Serve your share links from your own domains — e.g. <span class="font-mono text-ink">links.yourcompany.com/r?code=…</span> — with your name in the address bar. Included with Pro.
                    </p>
                </div>
            </div>
            <span v-if="limit > 0" class="rounded-full border border-line px-2.5 py-1 text-[11px] font-semibold uppercase tracking-[0.06em] text-muted">
                {{ domains.length }} of {{ limit }} used
            </span>
        </div>

        <!-- Loading -->
        <p v-if="loading" class="mt-4 text-[13px] text-muted">Checking your domains…</p>

        <template v-else>
            <!-- Registered domains -->
            <div v-if="domains.length" class="mt-4 grid gap-3">
                <article v-for="d in domains" :key="d.host" class="rounded-lg border border-line p-4">
                    <div class="flex flex-wrap items-center justify-between gap-2">
                        <div class="flex min-w-0 items-center gap-2">
                            <TsnIcon name="globe" class="h-4 w-4 shrink-0 text-muted" />
                            <p class="truncate font-mono text-[14px] font-semibold text-ink">{{ d.host }}</p>
                            <span v-if="d.isDefault" class="rounded-full bg-brand/10 px-2 py-0.5 text-[11px] font-semibold text-brand">Default</span>
                        </div>
                        <span class="rounded-full px-2.5 py-1 text-[11px] font-semibold uppercase tracking-[0.06em]" :class="statusBadgeClass(d.status)">{{ statusLabel(d.status) }}</span>
                    </div>

                    <!-- Pending: DNS instructions -->
                    <div v-if="d.status === 'pending_txt'" class="mt-3 rounded-lg border border-line bg-bg p-4">
                        <p class="text-[13px] font-medium text-ink">
                            Add {{ d.certTxtName ? "these three" : "these two" }} records at your DNS provider, then click
                            <span class="font-semibold">Verify &amp; activate</span>.
                        </p>
                        <p class="mt-1 text-[12px] text-muted">Use the Copy buttons — the other fields at your DNS provider stay empty unless noted.</p>

                        <div class="mt-4 grid gap-3">
                            <!-- Record 1: TXT ownership -->
                            <div class="overflow-hidden rounded-lg border border-line">
                                <div class="flex flex-wrap items-center gap-2 border-b border-line bg-surface-2/60 px-3 py-2">
                                    <span class="grid h-5 w-5 shrink-0 place-items-center rounded-full bg-ink text-[11px] font-semibold text-bg">1</span>
                                    <span class="text-[12px] font-semibold uppercase tracking-[0.05em] text-ink">TXT</span>
                                    <span class="text-[12px] text-muted">proves you own the domain</span>
                                </div>
                                <div class="grid gap-3 p-3 sm:grid-cols-2">
                                    <CopyField label="Name / Host" :value="txtNameShort(d)" />
                                    <CopyField label="Value / Content" :value="d.txtValue" />
                                </div>
                            </div>

                            <!-- Record 2: CNAME -->
                            <div class="overflow-hidden rounded-lg border border-line">
                                <div class="flex flex-wrap items-center gap-2 border-b border-line bg-surface-2/60 px-3 py-2">
                                    <span class="grid h-5 w-5 shrink-0 place-items-center rounded-full bg-ink text-[11px] font-semibold text-bg">2</span>
                                    <span class="text-[12px] font-semibold uppercase tracking-[0.05em] text-ink">CNAME</span>
                                    <span class="text-[12px] text-muted">sends your domain's traffic to us</span>
                                </div>
                                <div class="grid gap-3 p-3 sm:grid-cols-2">
                                    <CopyField label="Name / Host" :value="cnameNameShort(d)" />
                                    <CopyField label="Value / Target" :value="cnameTarget" />
                                </div>
                            </div>

                            <!-- Record 3: only when Cloudflare asks for TXT certificate validation -->
                            <div v-if="d.certTxtName" class="overflow-hidden rounded-lg border border-line">
                                <div class="flex flex-wrap items-center gap-2 border-b border-line bg-surface-2/60 px-3 py-2">
                                    <span class="grid h-5 w-5 shrink-0 place-items-center rounded-full bg-ink text-[11px] font-semibold text-bg">3</span>
                                    <span class="text-[12px] font-semibold uppercase tracking-[0.05em] text-ink">TXT</span>
                                    <span class="text-[12px] text-muted">lets us issue your HTTPS certificate</span>
                                </div>
                                <div class="grid gap-3 p-3 sm:grid-cols-2">
                                    <CopyField label="Name / Host" :value="certTxtNameShort(d)" />
                                    <CopyField label="Value / Content" :value="d.certTxtValue" />
                                </div>
                            </div>
                        </div>

                        <div class="mt-3 grid gap-1.5 text-[12px] leading-relaxed text-muted">
                            <p><span class="font-medium text-ink">Name / Host:</span> enter it exactly as shown. Most DNS providers automatically append the rest of your domain.</p>
                            <p><span class="font-medium text-ink">Cloudflare users:</span> set record 2's proxy status to <span class="font-medium text-ink">DNS only</span> (grey cloud), not Proxied (orange).</p>
                            <p v-if="d.certTxtName"><span class="font-medium text-ink">Record 3</span> is only needed for certificate validation — add it alongside the other two.</p>
                            <p>DNS changes can take 5–30 minutes to appear. When the records are saved, come back and verify.</p>
                        </div>
                    </div>

                    <!-- Pending: issuing certificate -->
                    <div v-else-if="d.status === 'pending_cert'" class="mt-3 rounded-lg border border-line bg-bg p-4">
                        <p class="flex items-center gap-2 text-[13px] font-medium text-ink">
                            <span class="inline-block h-3.5 w-3.5 animate-spin rounded-full border-2 border-brand/30 border-t-brand" aria-hidden="true" />
                            DNS verified — your HTTPS certificate is being issued.
                        </p>
                        <p class="mt-1.5 text-[12px] leading-relaxed text-muted">
                            Usually a minute or two. This page checks again automatically, and the domain activates as soon as the
                            certificate is ready. You can also press <span class="font-semibold text-ink">Verify &amp; activate</span>.
                        </p>
                    </div>

                    <!-- Suspended -->
                    <p v-else-if="d.status === 'suspended'" class="mt-3 rounded-lg border border-bad/30 bg-bad/5 px-4 py-3 text-[14px] text-bad">
                        <strong>Suspended.</strong> This domain is offline because the subscription lapsed. Renew anytime to restore it — links keep working again automatically.
                    </p>

                    <!-- Active -->
                    <div v-else class="mt-3 flex flex-wrap items-center justify-between gap-3">
                        <p class="text-[13px] text-muted">New links can use https://{{ d.host }}/r?code=… — scans and visitors stay on your domain.</p>
                        <label class="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-line bg-bg px-3 py-2 text-[13px] font-medium text-ink">
                            <input type="checkbox" class="accent-[var(--color-brand)]" :checked="d.isDefault" @change="toggleDefault(d)" />
                            Use for new links
                        </label>
                    </div>

                    <p v-if="d.lastError" class="mt-2 rounded-md border border-bad/30 bg-bad/5 px-3 py-2 text-[12px] text-bad">{{ d.lastError }}</p>
                    <p v-if="verifyMessages[d.host]" class="mt-2 text-[13px] text-muted" role="status">{{ verifyMessages[d.host] }}</p>
                    <p v-if="errors[d.host]" class="mt-2 text-[13px] text-bad" role="alert">{{ errors[d.host] }}</p>

                    <div class="mt-3 flex flex-wrap items-center gap-2">
                        <button
                            v-if="d.status === 'pending_txt' || d.status === 'pending_cert'"
                            type="button"
                            class="btn-primary !px-4"
                            :disabled="verifyingHost === d.host"
                            @click="verify(d)"
                        >{{ verifyingHost === d.host ? "Checking…" : "Verify & activate" }}</button>
                        <button type="button" class="btn-ghost !px-4" @click="remove(d)">
                            {{ d.status === "active" ? "Remove" : "Remove domain" }}
                        </button>
                    </div>
                </article>
            </div>
            <p v-else class="mt-4 text-[13px] text-muted">No custom domain yet. Add one below to start serving links from your own domain.</p>

            <!-- Add another domain while under the plan limit -->
            <form v-if="canAdd" class="mt-4 flex flex-col gap-2 sm:flex-row sm:items-center" @submit.prevent="addDomain">
                <input
                    v-model.trim="input"
                    type="text"
                    inputmode="url"
                    autocomplete="off"
                    spellcheck="false"
                    placeholder="links.yourcompany.com"
                    class="w-full min-w-0 rounded-md border border-line bg-bg px-3 py-2.5 text-[14px] text-ink placeholder:text-muted/70 sm:max-w-xs"
                    :disabled="saving"
                    aria-label="Domain to use for your links"
                />
                <button type="submit" class="btn-primary shrink-0" :disabled="saving || !input">
                    {{ saving ? "Adding…" : "Add domain" }}
                </button>
            </form>
            <p v-else class="mt-4 text-[13px] text-muted">
                You've added all {{ limit }} domains your plan includes. Remove one to add another.
            </p>
            <p v-if="addError" class="mt-2 text-[13px] text-bad" role="alert">{{ addError }}</p>
            <p v-if="canAdd" class="mt-2 text-[12px] text-muted">Subdomains only (e.g. <span class="font-mono">links.yourcompany.com</span>). Apex domains need CNAME-flattening DNS.</p>

            <p v-if="domains.length" class="mt-3 text-[12px] text-muted">The "Powered by TextShareNow" line stays on Pro; it disappears with the Business plan. Removing a domain never deletes your shares.</p>
        </template>
    </section>
</template>

<script setup>
import { trackProEvent } from "~/composables/useProTracking.js";
import { useMyDomain } from "~/composables/useMyDomain.js";

defineProps({
    embedded: { type: Boolean, default: false },
});

const cnameTarget = "custom.textsharenow.com";

const loading = ref(true);
const saving = ref(false);
const verifyingHost = ref("");
const addError = ref("");
const verifyMessages = ref({});
const errors = ref({});
const input = ref("");
const payload = ref(null);
const hidden = ref(false);

const domains = computed(() => payload.value?.domains || []);
const limit = computed(() => payload.value?.limit ?? 1);
const canAdd = computed(() => domains.value.length < limit.value);

const STATUS_LABELS = { pending_txt: "Pending DNS", pending_cert: "Issuing TLS", active: "Active", suspended: "Suspended" };
const STATUS_CLASSES = {
    pending_txt: "border border-amber-500/40 bg-amber-500/10 text-amber-600",
    pending_cert: "border border-amber-500/40 bg-amber-500/10 text-amber-600",
    active: "border border-ok/40 bg-ok/10 text-ok",
    suspended: "border border-bad/40 bg-bad/10 text-bad",
};
function statusLabel(status) {
    return STATUS_LABELS[status] || status;
}
function statusBadgeClass(status) {
    return STATUS_CLASSES[status] || "border border-line text-muted";
}

// Name-field shorthand: DNS providers auto-append the zone, so the panel shows
// "_tsn-verify.links" (not the full FQDN) — what the user actually types.
const PUBLIC_SUFFIXES = new Set(["co.uk", "org.uk", "com.au", "co.nz", "co.in", "co.za", "com.br", "com.mx", "co.jp"]);
function registrable(host) {
    const labels = String(host || "").split(".").filter(Boolean);
    const keep = PUBLIC_SUFFIXES.has(labels.slice(-2).join(".")) ? labels.slice(-3) : labels.slice(-2);
    return keep.join(".");
}
function shortName(full, host) {
    const reg = registrable(host);
    return full && reg && full.endsWith("." + reg) ? full.slice(0, -(reg.length + 1)) : full || "";
}
function txtNameShort(d) {
    return shortName(d.txtName, d.host);
}
function cnameNameShort(d) {
    return shortName(d.host, d.host);
}
function certTxtNameShort(d) {
    return shortName(d.certTxtName, d.host);
}

const { invalidate } = useMyDomain();

async function refresh() {
    try {
        payload.value = await $fetch("/api/pro/domain");
    } catch (e) {
        const status = e?.status || e?.statusCode || e?.response?.status;
        if (status === 404) {
            // Feature disabled on this deployment — render nothing.
            hidden.value = true;
        } else {
            addError.value = e?.data?.message || "Couldn't load your domain settings.";
        }
    } finally {
        loading.value = false;
    }
}

onMounted(refresh);

// While certificates are being issued, poll quietly so badges flip as soon as
// Cloudflare finishes instead of waiting for the 30-minute cron tick. One host
// per tick (round-robin), 18 checks per host max (~7.5 min each), which keeps a
// full 5-domain workspace well under the 60 verifications/hour limit.
const POLL_INTERVAL = 25000;
const POLL_MAX_PER_HOST = 18;
let pollTimer = null;
let pollCursor = 0;
const pollCounts = new Map();

function stopPolling() {
    if (pollTimer) clearTimeout(pollTimer);
    pollTimer = null;
}

function schedulePoll() {
    stopPolling();
    const pending = domains.value.filter((d) => d.status === "pending_cert" && (pollCounts.get(d.host) || 0) < POLL_MAX_PER_HOST);
    if (!pending.length) return;
    pollTimer = setTimeout(async () => {
        const d = pending[pollCursor++ % pending.length];
        pollCounts.set(d.host, (pollCounts.get(d.host) || 0) + 1);
        try {
            const res = await $fetch("/api/pro/domain/verify", { method: "POST", body: { host: d.host } });
            if (res.ok && res.status === "active") {
                verifyMessages.value = { ...verifyMessages.value, [d.host]: "Domain verified and live 🎉" };
                trackProEvent("domain_activated", {});
                pollCounts.delete(d.host);
            }
            invalidate();
            await refresh();
        } catch {
            /* transient failure: keep polling */
        }
        schedulePoll();
    }, POLL_INTERVAL);
}

watch(
    () => domains.value.map((d) => `${d.host}:${d.status}`).join(","),
    () => schedulePoll(),
);
onBeforeUnmount(stopPolling);

async function addDomain() {
    addError.value = "";
    saving.value = true;
    try {
        await $fetch("/api/pro/domain", { method: "POST", body: { host: input.value } });
        trackProEvent("domain_added", {});
        input.value = "";
        invalidate();
        await refresh();
    } catch (e) {
        addError.value = e?.data?.message || "Couldn't add that domain.";
    } finally {
        saving.value = false;
    }
}

async function verify(d) {
    verifyingHost.value = d.host;
    verifyMessages.value = { ...verifyMessages.value, [d.host]: "" };
    errors.value = { ...errors.value, [d.host]: "" };
    try {
        const res = await $fetch("/api/pro/domain/verify", { method: "POST", body: { host: d.host } });
        if (res.ok && res.status === "active") {
            verifyMessages.value = { ...verifyMessages.value, [d.host]: "Domain verified and live 🎉" };
            trackProEvent("domain_activated", {});
        } else if (res.ok) {
            verifyMessages.value = { ...verifyMessages.value, [d.host]: "DNS checks out — issuing your TLS certificate. This page checks again automatically." };
        } else {
            verifyMessages.value = { ...verifyMessages.value, [d.host]: res.message || "Not verified yet." };
        }
        invalidate();
        await refresh();
        // The status watch won't fire if it stayed pending_cert, so re-arm here.
        schedulePoll();
    } catch (e) {
        verifyMessages.value = { ...verifyMessages.value, [d.host]: e?.data?.message || "Couldn't verify right now. Try again in a minute." };
    } finally {
        verifyingHost.value = "";
    }
}

async function toggleDefault(d) {
    errors.value = { ...errors.value, [d.host]: "" };
    try {
        await $fetch("/api/pro/domain/default", {
            method: "POST",
            body: { host: d.isDefault ? null : d.host },
        });
        invalidate();
        await refresh();
    } catch (e) {
        errors.value = { ...errors.value, [d.host]: e?.data?.message || "Couldn't update the default domain." };
    }
}

async function remove(d) {
    if (!window.confirm(`Remove ${d.host}? Links already created keep working on textsharenow.com.`)) return;
    errors.value = { ...errors.value, [d.host]: "" };
    try {
        await $fetch(`/api/pro/domain/${encodeURIComponent(d.host)}`, { method: "DELETE" });
        trackProEvent("domain_removed", {});
        invalidate();
        await refresh();
    } catch (e) {
        errors.value = { ...errors.value, [d.host]: e?.data?.message || "Couldn't remove the domain." };
    }
}
</script>
