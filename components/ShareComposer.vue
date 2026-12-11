<template>
    <div
        v-if="visible"
        class="fixed inset-0 z-[70] flex items-end justify-center bg-black/50 p-4 sm:items-center"
        role="presentation"
        @click.self="requestClose"
    >
        <div class="max-h-[92vh] w-full max-w-lg overflow-y-auto rounded-xl border border-line bg-surface p-5 shadow-card" role="dialog" aria-modal="true" aria-labelledby="composer-title">
            <div class="flex items-start justify-between gap-3">
                <div>
                    <h2 id="composer-title" class="text-[19px] font-semibold tracking-[-0.02em] text-ink">New share</h2>
                    <p class="mt-1 text-[13px] text-muted">Create a link without leaving the dashboard.</p>
                </div>
                <button type="button" class="btn-icon" aria-label="Close" @click="requestClose"><TsnIcon name="x" class="h-4 w-4" /></button>
            </div>

            <!-- Result -->
            <template v-if="result">
                <div class="mt-5 rounded-lg border border-ok/30 bg-ok/5 p-4">
                    <p class="flex items-center gap-2 text-[14px] font-medium text-ink">
                        <TsnIcon name="check" class="h-4 w-4 text-ok" stroke="2.6" />
                        {{ result.kind === "files" ? "File transfer ready" : "Link created" }}
                    </p>
                    <p class="mt-2 font-mono text-[20px] font-semibold tracking-wide text-ink">{{ result.code }}</p>
                    <div class="mt-3 flex items-center gap-2">
                        <input :value="result.link" readonly class="field !h-9 flex-1 !text-[12px]" aria-label="Share link" />
                        <button type="button" class="btn-ghost !h-9 shrink-0" @click="copyLink">
                            <TsnIcon :name="copied ? 'check' : 'copy'" class="h-4 w-4" stroke="2" />{{ copied ? "Copied" : "Copy" }}
                        </button>
                    </div>
                    <p class="mt-2 text-[12px] text-muted">
                        {{ result.kind === "files" ? `Files are deleted after their first download${result.ttl ? ` or in ${expiryLabel(result.ttl)}` : ""}.` : (result.ttl ? `Expires in ${expiryLabel(result.ttl)}.` : "Never expires.") }}
                    </p>
                </div>
                <div class="mt-5 flex flex-wrap justify-end gap-2">
                    <button type="button" class="btn-ghost" @click="openMyShares">Open My shares</button>
                    <button type="button" class="btn-primary" @click="again">Create another</button>
                </div>
            </template>

            <!-- Composer -->
            <template v-else>
                <div class="mt-4 grid grid-cols-2 gap-1 rounded-lg bg-surface-2 p-1" role="tablist" aria-label="Share type">
                    <button
                        v-for="t in tabs"
                        :key="t.id"
                        type="button"
                        role="tab"
                        :aria-selected="mode === t.id"
                        class="rounded-md px-3 py-2 text-[14px] font-medium transition-colors"
                        :class="mode === t.id ? 'bg-surface text-ink shadow-card' : 'text-muted hover:text-ink'"
                        @click="mode = t.id"
                    >{{ t.label }}</button>
                </div>

                <!-- Text -->
                <form v-if="mode === 'text'" class="mt-4" @submit.prevent="createText">
                    <textarea
                        ref="textArea"
                        v-model="text"
                        rows="5"
                        maxlength="100000"
                        placeholder="Paste a note, a password, a link…"
                        class="field resize-y !text-[15px]"
                        aria-label="Text to share"
                    />

                    <div class="mt-3 grid gap-3 sm:grid-cols-2">
                        <div class="grid gap-1 text-[13px] font-medium text-muted">
                            Expiry
                            <ExpirySelect v-model="ttl" placement="workspace_composer" :max-ttl="maxTtl" :allow-never="allowNever" />
                        </div>
                        <label class="grid gap-1 text-[13px] font-medium text-muted">
                            Reads
                            <select v-model.number="reads" class="field !py-1.5 !text-[13px]">
                                <option v-for="o in READ_OPTIONS" :key="o.value" :value="o.value">{{ o.label }}</option>
                            </select>
                        </label>
                        <label class="grid gap-1 text-[13px] font-medium text-muted">
                            Password <span class="font-normal">(optional)</span>
                            <input v-model="password" type="password" autocomplete="new-password" class="field !py-1.5 !text-[13px]" placeholder="Protect this link" />
                        </label>
                        <label class="grid gap-1 text-[13px] font-medium text-muted">
                            Custom code <span class="font-normal">(optional)</span>
                            <input
                                v-model="customCode"
                                type="text"
                                class="field !py-1.5 !text-[13px]"
                                :disabled="!customCodesAllowed"
                                :placeholder="customCodesAllowed ? 'e.g. q3-report' : 'Custom codes are off'"
                                autocomplete="off"
                                spellcheck="false"
                            />
                        </label>
                    </div>

                    <DomainSelect class="mt-3" />

                    <label v-if="notifyAvailable" class="mt-3 flex w-fit cursor-pointer items-center gap-2 text-[13px] text-muted">
                        <input v-model="notify" type="checkbox" class="h-4 w-4 accent-brand" />
                        Email me when this link is read
                    </label>
                    <p v-if="policyNote" class="mt-3 text-[12px] text-muted">{{ policyNote }}</p>
                    <p v-if="error" class="mt-3 rounded-md border border-bad/30 bg-bad/5 px-3 py-2 text-[13px] text-bad" role="alert">{{ error }}</p>

                    <div class="mt-5 flex justify-end gap-2">
                        <button type="button" class="btn-ghost" @click="requestClose">Cancel</button>
                        <button type="submit" class="btn-primary" :disabled="busy || !text.trim()">
                            {{ busy ? "Creating…" : "Create link" }}
                        </button>
                    </div>
                </form>

                <!-- Files -->
                <form v-else class="mt-4" @submit.prevent="createFiles">
                    <label class="flex cursor-pointer flex-col items-center justify-center gap-2 rounded-lg border border-dashed border-line bg-bg px-4 py-8 text-center hover:bg-surface-2/40">
                        <TsnIcon name="upload" class="h-6 w-6 text-muted" stroke="1.8" />
                        <span class="text-[14px] font-medium text-ink">{{ files.length ? `${files.length} file${files.length === 1 ? "" : "s"} selected` : "Choose files" }}</span>
                        <span class="text-[12px] text-muted">Up to 100 MB per file. Each file is deleted after its first download.</span>
                        <input type="file" multiple class="sr-only" @change="onFiles" />
                    </label>
                    <ul v-if="files.length" class="mt-3 grid gap-1.5">
                        <li v-for="(f, i) in files" :key="i" class="flex items-center justify-between gap-3 rounded-md border border-line px-3 py-2 text-[13px]">
                            <span class="min-w-0 truncate text-ink">{{ f.name }}</span>
                            <span class="shrink-0 text-muted">{{ formatBytes(f.size) }}</span>
                        </li>
                    </ul>

                    <div class="mt-3 grid gap-3 sm:grid-cols-2">
                        <div class="grid gap-1 text-[13px] font-medium text-muted">
                            Expiry
                            <ExpirySelect v-model="fileTtl" :options="FILE_EXPIRY_OPTIONS" placement="workspace_composer" :max-ttl="maxTtl" :allow-never="false" />
                        </div>
                        <label v-if="notifyAvailable" class="mt-6 flex w-fit cursor-pointer items-center gap-2 text-[13px] text-muted">
                            <input v-model="fileNotify" type="checkbox" class="h-4 w-4 accent-brand" />
                            Email me on download
                        </label>
                    </div>
                    <DomainSelect class="mt-3" />
                    <p v-if="policyNote" class="mt-3 text-[12px] text-muted">{{ policyNote }}</p>
                    <p v-if="error" class="mt-3 rounded-md border border-bad/30 bg-bad/5 px-3 py-2 text-[13px] text-bad" role="alert">{{ error }}</p>
                    <div v-if="uploading" class="mt-3">
                        <div class="flex justify-between text-[12px] text-muted"><span>Uploading…</span><span>{{ uploadProgress }}%</span></div>
                        <div class="mt-1 h-1.5 overflow-hidden rounded-full bg-surface-2">
                            <div class="h-full rounded-full bg-brand transition-all" :style="{ width: uploadProgress + '%' }" />
                        </div>
                    </div>

                    <div class="mt-5 flex justify-end gap-2">
                        <button type="button" class="btn-ghost" :disabled="uploading" @click="requestClose">Cancel</button>
                        <button type="submit" class="btn-primary" :disabled="busy || !files.length">
                            {{ busy ? "Uploading…" : "Create transfer" }}
                        </button>
                    </div>
                </form>
            </template>
        </div>
    </div>
</template>

<script setup>
import { FILE_EXPIRY_OPTIONS, expiryLabel } from "~/utils/expiry.js";
import { READ_OPTIONS } from "~/utils/reads.js";
import { hashPassword } from "~/utils/hash.js";
import { normalizeCustomCode, isValidCustomCode } from "~/utils/customCode.js";
import { trackProEvent } from "~/composables/useProTracking.js";
import { useMyDomain } from "~/composables/useMyDomain.js";

const { visible, mode, close, created } = useShareComposer();
const { workspace } = usePremium();
const { activeHost, ensureLoaded } = useMyDomain();
const FILES_API = useRuntimeConfig().public.FILES_API_URL;

const tabs = [
    { id: "text", label: "Text" },
    { id: "files", label: "Files" },
];

const MAX_FILE = 100 * 1024 * 1024;

const text = ref("");
const ttl = ref(3600);
const reads = ref(1);
const password = ref("");
const customCode = ref("");
const notify = ref(false);
const notifyAvailable = ref(false);

const files = ref([]);
const fileTtl = ref(3600);
const fileNotify = ref(false);

const busy = ref(false);
const uploading = ref(false);
const uploadProgress = ref(0);
const error = ref("");
const result = ref(null);
const copied = ref(false);
const textArea = ref(null);

const policy = computed(() => (workspace.value?.role === "owner" ? null : workspace.value?.policy || null));
const maxTtl = computed(() => policy.value?.maxExpiry || 0);
const allowNever = computed(() => policy.value?.allowNeverExpire !== false);
const customCodesAllowed = computed(() => policy.value?.allowCustomCodes !== false);
const policyNote = computed(() => {
    if (!policy.value) return "";
    const bits = [];
    if (policy.value.maxExpiry) bits.push(`links expire within ${expiryLabel(policy.value.maxExpiry)}`);
    if (policy.value.requirePassword) bits.push("a password is required for text");
    if (policy.value.allowNeverExpire === false) bits.push("never-expire links are off");
    if (policy.value.allowCustomCodes === false) bits.push("custom codes are off");
    return bits.length ? `Workspace policy: ${bits.join(" · ")}.` : "";
});

watch([maxTtl, allowNever], () => {
    if (maxTtl.value && ttl.value > maxTtl.value) ttl.value = maxTtl.value;
    if (maxTtl.value && fileTtl.value > maxTtl.value) fileTtl.value = maxTtl.value;
    if (!allowNever.value && ttl.value === 0) ttl.value = maxTtl.value || 3600;
});

watch(visible, (open) => {
    if (typeof document === "undefined") return;
    document.body.style.overflow = open ? "hidden" : "";
    if (open) {
        result.value = null;
        error.value = "";
        copied.value = false;
        busy.value = false;
        uploading.value = false;
        uploadProgress.value = 0;
        nextTick(() => textArea.value?.focus());
    }
});

function requestClose() {
    // Never hide an in-flight create/upload: it would still finish in the
    // background and the user would lose the link.
    if (busy.value) return;
    close();
}

function onKey(e) {
    if (e.key === "Escape" && visible.value) requestClose();
}
onMounted(() => window.addEventListener("keydown", onKey));
onBeforeUnmount(() => {
    window.removeEventListener("keydown", onKey);
    document.body.style.overflow = "";
});

function formatBytes(n) {
    const v = Number(n) || 0;
    if (v < 1024) return `${v} B`;
    if (v < 1048576) return `${(v / 1024).toFixed(1)} KB`;
    return `${(v / 1048576).toFixed(1)} MB`;
}

function origin() {
    if (typeof window !== "undefined" && /(^|\.)textsharenow\.com$/.test(window.location.hostname)) return window.location.origin;
    return "https://www.textsharenow.com";
}

async function createText() {
    if (busy.value || !text.value.trim()) return;
    error.value = "";
    if (policy.value?.requirePassword && !password.value) {
        error.value = "Your workspace requires a password on new text links.";
        return;
    }
    const custom = customCode.value.trim();
    if (custom && !customCodesAllowed.value) {
        error.value = "Your workspace has disabled custom codes.";
        return;
    }
    if (custom && !isValidCustomCode(normalizeCustomCode(custom))) {
        error.value = "Codes are 3–30 characters: letters, numbers, - and _.";
        return;
    }
    busy.value = true;
    try {
        const body = { text: text.value, ttl: ttl.value, pro: true, maxReads: reads.value, ...(activeHost.value ? { domain: activeHost.value } : {}) };
        if (password.value) body.passwordHash = await hashPassword(password.value);
        if (custom) body.customCode = normalizeCustomCode(custom);
        if (notify.value) body.notify = true;
        const res = await $fetch("/api/share", { method: "POST", body });
        result.value = {
            kind: "text",
            code: res.code,
            ttl: res.ttl,
            link: res.url || `${origin()}/r?code=${res.code}`,
        };
        created();
    } catch (e) {
        error.value = e?.data?.message || e?.statusMessage || "Couldn't create the link. Try again.";
    } finally {
        busy.value = false;
    }
}

function onFiles(e) {
    const list = [...(e.target.files || [])];
    e.target.value = "";
    const tooBig = list.find((f) => f.size > MAX_FILE);
    if (tooBig) {
        error.value = `${tooBig.name} is over 100 MB.`;
        return;
    }
    files.value = list;
    error.value = "";
}

function upload(form) {
    return new Promise((resolve, reject) => {
        const xhr = new XMLHttpRequest();
        xhr.open("POST", `${FILES_API}/transfer`);
        xhr.upload.onprogress = (ev) => {
            if (ev.lengthComputable) uploadProgress.value = Math.round((ev.loaded / ev.total) * 100);
        };
        xhr.onload = () => {
            if (xhr.status >= 200 && xhr.status < 300) {
                try { resolve(JSON.parse(xhr.responseText)); } catch { reject(new Error("Unexpected response from the file service.")); }
            } else {
                let message = "The upload failed. Try again.";
                try {
                    const parsed = JSON.parse(xhr.responseText);
                    message = parsed?.message || parsed?.error || message;
                } catch {}
                reject(new Error(message));
            }
        };
        xhr.onerror = () => reject(new Error("Couldn't reach the file service. Check your connection."));
        xhr.send(form);
    });
}

async function createFiles() {
    if (busy.value || !files.value.length) return;
    error.value = "";
    busy.value = true;
    uploading.value = true;
    uploadProgress.value = 0;
    try {
        const manifest = files.value.map((f) => ({
            name: f.name,
            type: f.type || "application/octet-stream",
            size: f.size,
            path: f.webkitRelativePath || f.name,
        }));
        const ticket = await $fetch("/api/pro/transfer-ticket", {
            method: "POST",
            body: { expires: fileTtl.value, enc: false, notify: fileNotify.value, files: manifest, ...(activeHost.value ? { domain: activeHost.value } : {}) },
        });
        const form = new FormData();
        form.append("ticket", ticket.ticket);
        form.append("expires", String(fileTtl.value));
        form.append("manifest", JSON.stringify(manifest));
        for (const f of files.value) form.append("files", f, f.name);
        const data = await upload(form);
        const host = ticket.domain || activeHost.value || (await ensureLoaded());
        const link = host ? `https://${host}/r?code=${data.code}` : `${origin()}/r?code=${data.code}`;
        result.value = { kind: "files", code: data.code, ttl: fileTtl.value, link };
        created();
        trackProEvent("transfer_created", { source: "workspace_composer" });
    } catch (e) {
        error.value = e?.data?.message || e?.message || "Couldn't create the transfer. Try again.";
    } finally {
        busy.value = false;
        uploading.value = false;
    }
}

async function copyLink() {
    if (!result.value) return;
    try {
        await navigator.clipboard.writeText(result.value.link);
        copied.value = true;
        setTimeout(() => (copied.value = false), 1600);
    } catch {
        error.value = "Could not copy. Select the link and copy it manually.";
    }
}

function again() {
    result.value = null;
    error.value = "";
    text.value = "";
    password.value = "";
    customCode.value = "";
    notify.value = false;
    files.value = [];
    fileNotify.value = false;
    nextTick(() => textArea.value?.focus());
}

function openMyShares() {
    close();
    navigateTo("/my-shares");
}

// Only offer the "email me" toggle when this account has a notify address.
onMounted(async () => {
    ensureLoaded();
    try {
        const status = await $fetch("/api/pro/status");
        notifyAvailable.value = !!status?.email;
    } catch {
        notifyAvailable.value = false;
    }
});
</script>
