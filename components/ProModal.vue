<template>
    <Teleport to="body">
        <Transition name="pro">
            <div
                v-if="isOpen"
                class="fixed inset-0 z-[70] flex items-end justify-center p-4 sm:items-center"
                role="dialog"
                aria-modal="true"
                aria-labelledby="pro-modal-title"
                @mousedown.self="close"
                @keydown.esc="close"
            >
                <div class="absolute inset-0 bg-ink/40 backdrop-blur-[2px]" aria-hidden="true" />
                <div ref="panel" class="pro-panel relative flex max-h-[calc(100dvh-2rem)] w-full max-w-md flex-col rounded-xl border border-line bg-surface shadow-card">
                    <!-- Fixed header — stays visible while the body scrolls -->
                    <div class="relative shrink-0 px-6 pt-6 pb-4">
                        <button type="button" class="btn-icon absolute top-4 right-4" aria-label="Close" @click="close">
                            <TsnIcon name="x" class="h-4 w-4" stroke="2.2" />
                        </button>

                        <span class="inline-flex items-center gap-1.5 rounded-full border border-line bg-surface-2 px-2.5 py-1 text-[12px] font-semibold text-ink">
                            <TsnIcon name="lock" class="h-3 w-3" stroke="2.2" />
                            Premium feature
                        </span>

                        <h2 id="pro-modal-title" class="mt-3 text-[22px] font-bold tracking-[-0.02em] text-ink">{{ copy.title }}</h2>
                        <p class="mt-1.5 text-[14px] leading-relaxed text-muted">{{ copy.line }}</p>
                    </div>

                    <!-- Scrollable body -->
                    <div class="min-h-0 flex-1 overflow-y-auto px-6 pb-6">
                        <ul class="grid gap-2.5">
                            <li v-for="f in FEATURES" :key="f" class="flex items-start gap-2.5 text-[14px] text-ink">
                                <span class="mt-0.5 grid h-4.5 w-4.5 shrink-0 place-items-center rounded-full bg-brand-soft text-ink">
                                    <TsnIcon name="check" class="h-3 w-3" stroke="3" />
                                </span>
                                {{ f }}
                            </li>
                        </ul>

                        <div class="mt-5 rounded-lg border border-line bg-bg px-4 py-3">
                            <div class="flex items-baseline justify-between gap-3">
                                <span class="text-[15px] font-semibold text-ink">TextShareNow Pro</span>
                                <span class="text-[15px] font-bold text-ink">{{ planDisplay.price }}<span class="text-[13px] font-medium text-muted">{{ planDisplay.period }}</span></span>
                            </div>
                            <div class="mt-2 inline-flex rounded-md border border-line bg-surface-2 p-0.5" role="radiogroup" aria-label="Billing period">
                                <button
                                    type="button"
                                    role="radio"
                                    :aria-checked="plan === 'monthly'"
                                    class="rounded px-2.5 py-1 text-[12px] font-medium transition-colors"
                                    :class="plan === 'monthly' ? 'bg-surface text-ink shadow-card' : 'text-muted hover:text-ink'"
                                    @click="plan = 'monthly'"
                                >Monthly</button>
                                <button
                                    type="button"
                                    role="radio"
                                    :aria-checked="plan === 'annual'"
                                    class="rounded px-2.5 py-1 text-[12px] font-medium transition-colors"
                                    :class="plan === 'annual' ? 'bg-surface text-ink shadow-card' : 'text-muted hover:text-ink'"
                                    @click="plan = 'annual'"
                                >Annual <span class="ml-0.5 font-semibold text-brand">−17%</span></button>
                            </div>
                            <p v-if="plan === 'annual'" class="mt-1.5 text-[12px] text-muted">billed as $50/year — two months free</p>
                        </div>

                        <!-- Lifetime upsell: one-time digital product -->
                        <div class="mt-3 flex items-center justify-between gap-3 rounded-lg border border-dashed border-brand/60 bg-brand-soft/30 px-4 py-2.5">
                            <p class="text-[13px] leading-snug text-ink">
                                <span class="font-semibold">Prefer one payment?</span><br>
                                <span class="text-muted">Lifetime — $29 once, forever · only 20 keys</span>
                            </p>
                            <a
                                :href="lifetimeHref"
                                class="btn-primary shrink-0 !px-3 !py-1.5 text-[13px]"
                                @click="onLifetimeClick"
                            >Get Lifetime</a>
                        </div>

                        <!-- Already activated on this device -->
                        <div v-if="isPro" class="mt-4 rounded-lg border border-line bg-surface-2 p-4 text-center">
                            <p class="text-[14px] font-semibold text-ink">Pro is active on this device 🎉</p>
                            <p class="mt-1 text-[13px] text-muted">All power features are unlocked, including API &amp; MCP access.</p>
                            <p v-if="planLabel" class="mt-1 text-[12px] font-medium text-ink">{{ planLabel }}</p>
                            <NuxtLink to="/my-shares" class="btn-ghost mt-3 w-full" @click="close">Manage my shares</NuxtLink>
                            <button
                                type="button"
                                class="mt-2 rounded-md border border-line bg-bg px-3 py-1.5 text-[13px] font-medium text-muted transition-colors hover:text-ink"
                                @click="deactivate"
                            >
                                Deactivate Pro
                            </button>
                        </div>

                        <!-- Not activated: buy or redeem a key -->
                        <template v-else>
                            <a
                                :href="checkoutHref"
                                class="btn-primary mt-4 flex w-full items-center justify-center"
                                @click="onTrialClick"
                            >
                                Start 7-day free trial
                            </a>

                            <p class="mt-2 text-center text-[12px] text-muted">
                                No charge for 7 days · Then {{ planDisplay.afterTrial }} · Cancel anytime · Instant license key
                            </p>

                            <NuxtLink to="/pricing" class="btn-ghost mt-2 flex w-full items-center justify-center" @click="close">
                                See what Pro includes
                            </NuxtLink>

                            <button
                                type="button"
                                class="mt-3 w-full text-[13px] font-medium text-brand transition-colors hover:underline"
                                @click="showKey = !showKey"
                            >
                                {{ showKey ? "Hide license key entry" : "I already have a license key" }}
                            </button>

                            <p v-if="hasActivationMemory && !showKey" class="mt-2 text-center text-[12px] text-muted">
                                You activated Pro on this device before. Re-enter your key to unlock it again.
                            </p>

                            <div v-if="showKey" class="mt-2 flex gap-2">
                                <input
                                    v-model="licenseKey"
                                    type="text"
                                    placeholder="XXXX-XXXX-XXXX-XXXX"
                                    aria-label="License key"
                                    class="min-w-0 flex-1 rounded-md border border-line bg-bg px-3 py-2 font-mono text-[13px] text-ink placeholder:text-muted focus:outline-none focus:ring-1 focus:ring-brand"
                                    autocomplete="off"
                                    spellcheck="false"
                                    @keyup.enter="onActivate"
                                />
                                <button
                                    type="button"
                                    class="btn-primary !px-4"
                                    :disabled="activating || !licenseKey.trim()"
                                    @click="onActivate"
                                >
                                    {{ activating ? "…" : "Activate" }}
                                </button>
                            </div>

                            <p
                                v-if="feedback"
                                class="mt-2 text-center text-[13px]"
                                :class="feedbackOk ? 'text-ok' : 'text-bad'"
                                role="status"
                            >{{ feedback }}</p>

                            <button type="button" class="mt-2 w-full rounded-md py-2 text-[14px] font-medium text-muted transition-colors hover:text-ink" @click="close">
                                Maybe later
                            </button>
                        </template>
                    </div>
                </div>
            </div>
        </Transition>
    </Teleport>
</template>

<script setup>
import { proCheckoutPath } from "~/utils/checkout.js";
import { trackProEvent } from "~/composables/useProTracking.js";

const { isOpen, copy, reason, placement, close } = useProModal();
const { isPro, activating, activate, deactivate, plan: proPlan, renewalAt, endsAt } = usePremium();

// Activation memory: reminds returning users to re-enter their key, but never
// puts placeholder text in the license-key field itself.
const hasActivationMemory = ref(
    import.meta.client ? Boolean(localStorage.getItem("tsn_pro_activated")) : false,
);

const FEATURES = [
    "Up to 100,000 characters per share",
    "Up to 20 files per transfer, 100 MB total — any non-executable type",
    "Custom expiry: 1 day, 7 days, 30 days or never",
    "Read limits: 5, 10 or unlimited reads",
    "Password-protect any share",
    "Custom share codes (e.g. coffee-menu)",
    "My Shares dashboard for active links",
    "Edit a live link — change text, expiry, reads or password",
    "Open, read and download receipts for every share",
    "Email me when my link is read",
    "Send the link by email to anyone",
    "API & MCP access for scripts and AI agents",
    "Use your own domain for share links (1 included)",
];

const plan = ref("monthly");
const planDisplay = computed(() =>
    plan.value === "annual"
        ? { price: "$50", period: "/ year", afterTrial: "$50/year" }
        : { price: "$5", period: "/ month", afterTrial: "$5/month" },
);

const checkoutHref = computed(() => proCheckoutPath({ plan: plan.value, location: "pro_modal" }));

// Lifetime: separate one-time Gumroad product (/go/pro?plan=lifetime).
const lifetimeHref = proCheckoutPath({ plan: "lifetime", location: "pro_modal" });
function onLifetimeClick() {
    trackProEvent("pro_cta_click", { location: "pro_modal", plan: "lifetime" });
    trackProEvent("checkout_started", { location: "pro_modal", plan: "lifetime" });
}

function formatDate(iso) {
    try {
        return new Date(iso).toLocaleDateString(undefined, { year: "numeric", month: "short", day: "numeric" });
    } catch {
        return "";
    }
}

const planLabel = computed(() => {
    if (!isPro.value) return "";
    if (proPlan.value === "lifetime") return "Lifetime · yours forever";
    const name = proPlan.value === "annual" ? "Annual" : proPlan.value === "monthly" ? "Monthly" : "";
    const date = renewalAt.value || endsAt.value;
    const when = date ? formatDate(date) : "";
    if (name && when) return `${name} plan · ${renewalAt.value ? "renews" : "ends"} ${when}`;
    if (name) return `${name} plan`;
    return "";
});

function onTrialClick() {
    trackProEvent("pro_cta_click", { location: "pro_modal", plan: plan.value, reason: reason.value, placement: placement.value, trial: true });
    trackProEvent("checkout_started", { location: "pro_modal", plan: plan.value, reason: reason.value, placement: placement.value, trial: true });
}

const showKey = ref(false);
const licenseKey = ref("");
const feedback = ref("");
const feedbackOk = ref(false);

async function onActivate() {
    const key = licenseKey.value.trim();
    if (!key || activating.value) return;
    feedback.value = "";
    const res = await activate(key, { source: "pro_modal" });
    feedbackOk.value = res.ok;
    feedback.value = res.message;
    if (res.ok) {
        trackProEvent("pro_activated", { source: "modal" });
        licenseKey.value = "";
        // Remember that Pro was activated so future visits can skip the modal (client-only)
        if (import.meta.client) {
            try { localStorage.setItem("tsn_pro_activated", Date.now().toString()); } catch {}
        }
        setTimeout(() => {
            feedback.value = "";
            close();
        }, 1200);
    }
}

async function onDeactivate() {
    await deactivate();
    feedback.value = "";
}

const panel = ref(null);
let lastFocus = null;

function onKey(e) {
    if (e.key === "Escape") close();
}

watch(isOpen, (open) => {
    if (open) {
        lastFocus = document.activeElement;
        document.body.style.overflow = "hidden";
        document.addEventListener("keydown", onKey);
        feedback.value = "";
        nextTick(() => panel.value?.querySelector("button")?.focus());
    } else {
        document.body.style.overflow = "";
        document.removeEventListener("keydown", onKey);
        lastFocus?.focus?.();
    }
});

onBeforeUnmount(() => {
    document.body.style.overflow = "";
    document.removeEventListener("keydown", onKey);
});
</script>

<style scoped>
.pro-enter-active, .pro-leave-active { transition: opacity 0.18s ease; }
.pro-enter-active .pro-panel, .pro-leave-active .pro-panel { transition: transform 0.18s ease; }
.pro-enter-from, .pro-leave-to { opacity: 0; }
.pro-enter-from .pro-panel, .pro-leave-to .pro-panel { transform: translateY(10px) scale(0.98); }
</style>
