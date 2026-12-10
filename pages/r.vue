<template>
    <!-- Receive-only page: where QR codes land, and a quick page for people who only want to receive -->
    <section class="receive-shell relative isolate flex flex-col overflow-hidden px-4 pb-20 pt-12 sm:pt-16">
        <div data-custom-hide class="hero-grid absolute inset-0 -z-10" aria-hidden="true" />
        <div data-custom-hide class="mx-auto max-w-xl text-center">
            <h1 class="text-[clamp(2.2rem,6vw,3.4rem)] font-bold leading-[1.05] tracking-[-0.045em]">Receive Text or Files</h1>
            <p class="mx-auto mt-4 max-w-[44ch] text-[17px] leading-relaxed text-muted">Type the 5-character code from your other device. Text is copied to your clipboard, single files download straight away, and multi-file transfers let you pick what you need.</p>
        </div>
        <div v-if="logo" data-custom-only class="mx-auto mb-6 mt-2 flex justify-center">
            <img :src="logo" alt="" class="h-10 w-auto max-w-[220px] object-contain" />
        </div>
        <div class="receive-card tool-glow mx-auto w-full max-w-xl rounded-xl border border-line bg-surface p-3 sm:p-4" :class="logo ? 'mt-4' : 'mt-10'">
            <ReceiveCode :initial-code="code" :initial-kind="kind" />
        </div>
        <p data-custom-hide class="mx-auto mt-6 max-w-xl text-center text-[14px] text-muted">
            Want to send something instead? <NuxtLink to="/#tool" class="text-link">Open the full tool</NuxtLink>
        </p>
        <p v-if="!whiteLabel" data-custom-only class="mx-auto mt-7 max-w-xl text-center text-[12px] text-muted">
            Powered by
            <a
                href="https://www.textsharenow.com"
                class="font-medium text-ink underline decoration-line underline-offset-2 hover:decoration-ink"
            >TextShareNow</a>
        </p>
    </section>
</template>

<script setup>
useSeo({
    title: "Receive Text or Files",
    description: "Enter your 5-character TextShareNow code to receive text or files from your other device.",
    pagePath: "/r",
});
// A utility page with no content of its own, so keep it out of search results
useHead({ meta: [{ name: "robots", content: "noindex, follow" }] });

const route = useRoute();
const router = useRouter();
const code = ref("");
const kind = ref("");
// White-label v1: on a custom domain whose workspace enabled it, hide the
// "Powered by TextShareNow" footer. Defaults to showing it; the endpoint is
// host-jailed and any error fails branded rather than broken.
const whiteLabel = ref(false);
const logo = ref(null);
const clean = (v) => (v || "").toString().trim().replace(/[^A-Za-z0-9_-]/g, "").slice(0, 30);

onMounted(async () => {
    try {
        const brand = await $fetch("/api/domain/brand");
        whiteLabel.value = !!brand?.whiteLabel;
        logo.value = brand?.logo || null;
    } catch {}
});

onMounted(() => {
    const c = clean(route.query.code);
    const f = clean(route.query.fcode);
    const t = clean(route.query.tcode);
    if (c.length >= 3 || f.length >= 3 || t.length >= 3) {
        kind.value = c.length >= 3 ? "text" : f.length >= 3 ? "file" : "transfer";
        code.value = c.length >= 3 ? c : f.length >= 3 ? f : t;
        router.replace({ query: {} });
    }
});
</script>
