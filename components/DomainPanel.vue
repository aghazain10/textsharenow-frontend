<template>
    <section v-if="!hidden" class="tile mt-6" aria-labelledby="domain-title">
        <div class="flex flex-wrap items-start justify-between gap-3">
            <div class="flex items-start gap-3">
                <span class="grid h-10 w-10 shrink-0 place-items-center rounded-lg border border-line bg-surface-2/60 text-ink">
                    <TsnIcon name="globe" class="h-5 w-5" stroke="1.8" />
                </span>
                <div>
                    <h2 id="domain-title" class="text-[17px] font-semibold tracking-[-0.01em] text-ink">Custom domain</h2>
                    <p class="mt-0.5 max-w-[62ch] text-[13px] leading-relaxed text-muted">
                        Serve your share links from your own domain — e.g. <span class="font-mono text-ink">links.yourcompany.com/r?code=…</span> — with your name in the address bar. Included with Pro.
                    </p>
                </div>
            </div>
            <span v-if="domain" class="rounded-full px-2.5 py-1 text-[11px] font-semibold uppercase tracking-[0.06em]"
                  :class="statusBadgeClass">{{ statusLabel }}</span>
        </div>

        <!-- Loading -->
        <p v-if="loading" class="mt-4 text-[13px] text-muted">Checking your domain…</p>

        <!-- No domain yet: register one -->
        <template v-else-if="!domain">
            <form class="mt-4 flex flex-col gap-2 sm:flex-row sm:items-center" @submit.prevent="addDomain">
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
            <p v-if="error" class="mt-2 text-[13px] text-bad" role="alert">{{ error }}</p>
            <p class="mt-2 text-[12px] text-muted">Subdomains only (e.g. <span class="font-mono">links.yourcompany.com</span>). Apex domains need CNAME-flattening DNS. One domain per Pro plan.</p>
        </template>

        <!-- Pending: DNS instructions -->
        <template v-else-if="domain.status === 'pending_txt' || domain.status === 'pending_cert'">
            <div class="mt-4 rounded-lg border border-line bg-bg p-4">
                <template v-if="domain.status === 'pending_txt'">
                    <p class="text-[13px] font-medium text-ink">
                        Add {{ domain.certTxtName ? "these three" : "these two" }} records at your DNS provider, then click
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
                                <CopyField label="Name / Host" :value="txtNameShort" />
                                <CopyField label="Value / Content" :value="domain.txtValue" />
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
                                <CopyField label="Name / Host" :value="cnameNameShort" />
                                <CopyField label="Value / Target" :value="cnameTarget" />
                            </div>
                        </div>

                        <!-- Record 3: only when Cloudflare asks for TXT certificate validation -->
                        <div v-if="domain.certTxtName" class="overflow-hidden rounded-lg border border-line">
                            <div class="flex flex-wrap items-center gap-2 border-b border-line bg-surface-2/60 px-3 py-2">
                                <span class="grid h-5 w-5 shrink-0 place-items-center rounded-full bg-ink text-[11px] font-semibold text-bg">3</span>
                                <span class="text-[12px] font-semibold uppercase tracking-[0.05em] text-ink">TXT</span>
                                <span class="text-[12px] text-muted">lets us issue your HTTPS certificate</span>
                            </div>
                            <div class="grid gap-3 p-3 sm:grid-cols-2">
                                <CopyField label="Name / Host" :value="certTxtNameShort" />
                                <CopyField label="Value / Content" :value="domain.certTxtValue" />
                            </div>
                        </div>
                    </div>

                    <div class="mt-3 grid gap-1.5 text-[12px] leading-relaxed text-muted">
                        <p><span class="font-medium text-ink">Name / Host:</span> enter it exactly as shown. Most DNS providers automatically append the rest of your domain.</p>
                        <p><span class="font-medium text-ink">Cloudflare users:</span> set record 2's proxy status to <span class="font-medium text-ink">DNS only</span> (grey cloud), not Proxied (orange).</p>
                        <p v-if="domain.certTxtName"><span class="font-medium text-ink">Record 3</span> is only needed for certificate validation — add it alongside the other two.</p>
                        <p>DNS changes can take 5–30 minutes to appear. When the records are saved, come back and verify.</p>
                    </div>
                </template>

                <template v-else>
                    <p class="flex items-center gap-2 text-[13px] font-medium text-ink">
                        <span class="inline-block h-3.5 w-3.5 animate-spin rounded-full border-2 border-brand/30 border-t-brand" aria-hidden="true" />
                        DNS verified — your HTTPS certificate is being issued.
                    </p>
                    <p class="mt-1.5 text-[12px] leading-relaxed text-muted">
                        Usually a minute or two. This page checks again automatically, and the domain activates as soon as the
                        certificate is ready. You can also press <span class="font-semibold text-ink">Verify &amp; activate</span>.
                    </p>
                </template>

                <p v-if="domain.lastError" class="mt-2 rounded-md border border-bad/30 bg-bad/5 px-3 py-2 text-[12px] text-bad">{{ domain.lastError }}</p>
                <p v-if="verifyMessage" class="mt-2 text-[13px] text-muted" role="status">{{ verifyMessage }}</p>
                <div class="mt-4 flex flex-wrap items-center gap-2">
                    <button type="button" class="btn-primary !px-4" :disabled="verifying" @click="verify">{{ verifying ? 'Checking…' : 'Verify & activate' }}</button>
                    <button type="button" class="btn-ghost !px-4" @click="remove">Remove</button>
                </div>
            </div>
        </template>

        <!-- Suspended -->
        <template v-else-if="domain.status === 'suspended'">
            <p class="mt-4 rounded-lg border border-bad/30 bg-bad/5 px-4 py-3 text-[14px] text-bad">
                <strong>Suspended.</strong> This domain is offline because the Pro subscription lapsed. Renew anytime to restore it — links keep working again automatically.
            </p>
            <button type="button" class="btn-ghost mt-3" @click="remove">Remove domain</button>
        </template>

        <!-- Active -->
        <template v-else>
            <div class="mt-4 flex flex-wrap items-center justify-between gap-3">
                <div class="min-w-0">
                    <p class="flex items-center gap-2 font-mono text-[15px] font-semibold text-ink">
                        <TsnIcon name="check" class="h-4 w-4 text-ok" stroke="2.4" />{{ domain.host }}
                    </p>
                    <p class="mt-1 text-[13px] text-muted">New links will use https://{{ domain.host }}/r?code=… — scans and visitors stay on your domain.</p>
                </div>
                <div class="flex flex-wrap items-center gap-2">
                    <label class="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-line bg-bg px-3 py-2 text-[13px] font-medium text-ink">
                        <input type="checkbox" class="accent-[var(--color-brand)]" :checked="domain.isDefault" @change="toggleDefault" />
                        Use for new links
                    </label>
                    <button type="button" class="btn-ghost !px-3 text-[13px]" @click="remove">Remove</button>
                </div>
            </div>
            <p class="mt-3 text-[12px] text-muted">The "Powered by TextShareNow" line stays on Pro; it disappears with the Business plan. Removing the domain never deletes your shares — they keep working on textsharenow.com.</p>
        </template>
    </section>
</template>

<script setup>
import { trackProEvent } from "~/composables/useProTracking.js";
import { useMyDomain } from "~/composables/useMyDomain.js";

const cnameTarget = "custom.textsharenow.com";

const loading = ref(true);
const saving = ref(false);
const verifying = ref(false);
const error = ref("");
const verifyMessage = ref("");
const input = ref("");
const payload = ref(null);
const hidden = ref(false);

const domain = computed(() => payload.value?.domains?.[0] || null);

// Name-field shorthand: DNS providers auto-append the zone, so the panel shows
// "_tsn-verify.links" (not the full FQDN) — what the user actually types.
const PUBLIC_SUFFIXES = new Set(["co.uk", "org.uk", "com.au", "co.nz", "co.in", "co.za", "com.br", "com.mx", "co.jp"]);
const registrable = computed(() => {
    if (!domain.value) return "";
    const labels = domain.value.host.split(".");
    const keep = PUBLIC_SUFFIXES.has(labels.slice(-2).join(".")) ? labels.slice(-3) : labels.slice(-2);
    return keep.join(".");
});
const txtNameShort = computed(() => {
    const full = domain.value?.txtName || "";
    return full.endsWith("." + registrable.value) ? full.slice(0, -(registrable.value.length + 1)) : full;
});
const cnameNameShort = computed(() => {
    const full = domain.value?.host || "";
    return full.endsWith("." + registrable.value) ? full.slice(0, -(registrable.value.length + 1)) : full;
});
const certTxtNameShort = computed(() => {
    const full = domain.value?.certTxtName || "";
    return full.endsWith("." + registrable.value) ? full.slice(0, -(registrable.value.length + 1)) : full;
});

const statusLabel = computed(() => ({
    pending_txt: "Pending DNS",
    pending_cert: "Issuing TLS",
    active: "Active",
    suspended: "Suspended",
}[domain.value?.status] || domain.value?.status));
const statusBadgeClass = computed(() => ({
    pending_txt: "border border-amber-500/40 bg-amber-500/10 text-amber-600",
    pending_cert: "border border-amber-500/40 bg-amber-500/10 text-amber-600",
    active: "border border-ok/40 bg-ok/10 text-ok",
    suspended: "border border-bad/40 bg-bad/10 text-bad",
}[domain.value?.status] || "border border-line text-muted"));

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
            error.value = e?.data?.message || "Couldn't load your domain settings.";
        }
    } finally {
        loading.value = false;
    }
}

onMounted(refresh);

// While the certificate is being issued, poll quietly so the badge flips as
// soon as Cloudflare finishes instead of waiting for the 30-minute cron tick.
// 18 checks × 25s ≈ 7.5 minutes, well under the 60 verifications/hour limit.
const POLL_INTERVAL = 25000;
const POLL_MAX = 18;
let pollTimer = null;
let pollCount = 0;

function stopPolling() {
    if (pollTimer) clearTimeout(pollTimer);
    pollTimer = null;
}

function schedulePoll() {
    stopPolling();
    if (domain.value?.status !== "pending_cert") return;
    if (pollCount >= POLL_MAX) {
        verifyMessage.value = "Still issuing the certificate. It activates automatically within 30 minutes; you can also press Verify & activate again.";
        return;
    }
    pollTimer = setTimeout(async () => {
        pollCount++;
        try {
            const res = await $fetch("/api/pro/domain/verify", { method: "POST", body: { host: domain.value.host } });
            invalidate();
            await refresh();
            if (res.ok && res.status === "active") {
                verifyMessage.value = "Domain verified and live 🎉";
                trackProEvent("domain_activated", {});
                return;
            }
        } catch {
            /* transient failure: keep polling */
        }
        schedulePoll();
    }, POLL_INTERVAL);
}

watch(
    () => domain.value?.status,
    (status) => {
        if (status === "pending_cert") {
            pollCount = 0;
            schedulePoll();
        } else {
            stopPolling();
        }
    },
);
onBeforeUnmount(stopPolling);

async function addDomain() {
    error.value = "";
    saving.value = true;
    try {
        await $fetch("/api/pro/domain", { method: "POST", body: { host: input.value } });
        trackProEvent("domain_added", {});
        input.value = "";
        invalidate();
        await refresh();
    } catch (e) {
        error.value = e?.data?.message || "Couldn't add that domain.";
    } finally {
        saving.value = false;
    }
}

async function verify() {
    if (!domain.value) return;
    verifying.value = true;
    verifyMessage.value = "";
    error.value = "";
    try {
        const res = await $fetch("/api/pro/domain/verify", { method: "POST", body: { host: domain.value.host } });
        if (res.ok && res.status === "active") {
            verifyMessage.value = "Domain verified and live 🎉";
            trackProEvent("domain_activated", {});
        } else if (res.ok) {
            verifyMessage.value = "DNS checks out — issuing your TLS certificate. This page checks again automatically.";
        } else {
            verifyMessage.value = res.message || "Not verified yet.";
        }
        invalidate();
        await refresh();
        // The status watch won't fire if it stayed pending_cert, so re-arm here.
        if (domain.value?.status === "pending_cert") {
            pollCount = 0;
            schedulePoll();
        }
    } catch (e) {
        verifyMessage.value = e?.data?.message || "Couldn't verify right now. Try again in a minute.";
    } finally {
        verifying.value = false;
    }
}

async function toggleDefault() {
    if (!domain.value) return;
    try {
        await $fetch("/api/pro/domain/default", {
            method: "POST",
            body: { host: domain.value.isDefault ? null : domain.value.host },
        });
        invalidate();
        await refresh();
    } catch {
        /* keep current state on failure */
    }
}

async function remove() {
    if (!domain.value) return;
    if (!window.confirm(`Remove ${domain.value.host}? Links already created keep working on textsharenow.com.`)) return;
    try {
        await $fetch(`/api/pro/domain/${encodeURIComponent(domain.value.host)}`, { method: "DELETE" });
        trackProEvent("domain_removed", {});
        invalidate();
        await refresh();
    } catch (e) {
        error.value = e?.data?.message || "Couldn't remove the domain.";
    }
}
</script>
