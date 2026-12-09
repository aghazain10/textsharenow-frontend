<template>
    <div>
        <section class="section">
            <div class="wrap">
                <div class="mx-auto max-w-md">
                    <div v-if="loading" class="tile flex items-center gap-3 text-[14px] text-muted">
                        <span class="h-2 w-2 animate-pulse rounded-full bg-brand" aria-hidden="true" />
                        Checking your invite…
                    </div>

                    <div v-else-if="!invite?.valid" class="tile text-center">
                        <h1 class="text-[24px] font-semibold tracking-[-0.03em] text-ink">This invite isn't valid</h1>
                        <p class="mt-2 text-[15px] leading-7 text-muted">
                            It may have expired (invites last 7 days), already been used, or been revoked. Ask a workspace admin for a new link.
                        </p>
                        <NuxtLink to="/" class="btn-primary mt-5">Go to TextShareNow</NuxtLink>
                    </div>

                    <div v-else class="tile">
                        <p class="text-[13px] font-semibold uppercase tracking-[0.12em] text-muted">Join workspace</p>
                        <h1 class="mt-2 text-[26px] font-semibold tracking-[-0.03em] text-ink">{{ invite.workspace.name }}</h1>
                        <p class="mt-2 text-[15px] leading-7 text-muted">
                            You'll get your own account inside this workspace. No password and no license key — this browser stays signed in.
                        </p>

                        <form class="mt-5 space-y-4" @submit.prevent="join">
                            <div>
                                <label class="field-label" for="join-name">Your name</label>
                                <input id="join-name" v-model="name" type="text" class="field" maxlength="60" autocomplete="name" required />
                            </div>
                            <div>
                                <label class="field-label" for="join-email">Email</label>
                                <input
                                    v-if="invite.emailRequired"
                                    id="join-email"
                                    :value="invite.email"
                                    type="email"
                                    class="field"
                                    readonly
                                />
                                <input
                                    v-else
                                    id="join-email"
                                    v-model="email"
                                    type="email"
                                    class="field"
                                    placeholder="you@company.com (optional)"
                                    autocomplete="email"
                                />
                                <p class="mt-1 text-[12px] text-muted">
                                    {{ invite.emailRequired ? "This invite is tied to the address above." : "Used so admins can recognise you. Never shown publicly." }}
                                </p>
                            </div>

                            <p v-if="error" class="rounded-lg border border-bad/30 bg-bad/5 px-3 py-2 text-[14px] text-bad" role="alert">{{ error }}</p>

                            <button type="submit" class="btn-primary w-full" :disabled="joining">
                                {{ joining ? "Joining…" : "Join workspace" }}
                            </button>
                        </form>
                    </div>
                </div>
            </div>
        </section>
    </div>
</template>

<script setup>
useSeo({
    title: "Join a workspace",
    description: "Accept your TextShareNow Business workspace invite.",
    pagePath: "/join",
});
useHead({ meta: [{ name: "robots", content: "noindex, nofollow" }] });

const route = useRoute();
const { checkStatus } = usePremium();

const token = computed(() => String(route.query.token || ""));
const invite = ref(null);
const loading = ref(true);
const joining = ref(false);
const error = ref("");
const name = ref("");
const email = ref("");

onMounted(async () => {
    if (!token.value) {
        invite.value = { valid: false };
        loading.value = false;
        return;
    }
    try {
        invite.value = await $fetch(`/api/team/invites/${encodeURIComponent(token.value)}`);
        if (invite.value?.email) email.value = invite.value.email;
    } catch {
        invite.value = { valid: false };
    } finally {
        loading.value = false;
    }
});

async function join() {
    if (joining.value) return;
    joining.value = true;
    error.value = "";
    try {
        await $fetch("/api/team/join", {
            method: "POST",
            body: { token: token.value, name: name.value.trim(), email: email.value.trim() },
        });
        await checkStatus(true);
        await navigateTo("/my-shares");
    } catch (e) {
        error.value = e?.data?.message || "Could not join the workspace.";
    } finally {
        joining.value = false;
    }
}
</script>
