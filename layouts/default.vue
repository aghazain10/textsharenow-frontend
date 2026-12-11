<template>
    <div class="flex min-h-screen flex-col bg-bg font-sans text-[16px] leading-normal text-ink">
        <a
            href="#main"
            class="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-md focus:bg-brand focus:px-4 focus:py-2 focus:text-on-brand"
        >Skip to content</a>
        <AppHeader />
        <main id="main" class="flex-1">
            <slot />
        </main>
        <AppFooter v-if="!isAppRoute" />
        <!-- Slim footer for signed-in app pages: the marketing sitemap does not
             belong inside a dashboard. -->
        <footer v-else class="border-t border-line px-4 py-5">
            <div class="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-2 text-[12px] text-muted">
                <p>© {{ year }} TextShareNow</p>
                <nav class="flex flex-wrap items-center gap-4" aria-label="App footer">
                    <NuxtLink to="/pricing" class="hover:text-ink">Pricing</NuxtLink>
                    <NuxtLink to="/privacy" class="hover:text-ink">Privacy</NuxtLink>
                    <NuxtLink to="/terms" class="hover:text-ink">Terms</NuxtLink>
                    <a href="mailto:info@textsharenow.com" class="hover:text-ink">Support</a>
                </nav>
            </div>
        </footer>
        <ProModal />
        <ShareComposer />
    </div>
</template>

<script setup>
// Hydrate pro entitlement once per load — the signed session cookie decides.
const { checkStatus } = usePremium();
const route = useRoute();

// Dashboard-style pages: no marketing footer, account menu in the header.
const APP_ROUTES = /^\/(team|my-shares|receipts(\/|$)|join(\/|$))/;
const isAppRoute = computed(() => APP_ROUTES.test(route.path));
const year = new Date().getFullYear();

onMounted(() => {
    // Customer domains only serve the receive flow; /api/pro/* is jailed there.
    if (document.documentElement.hasAttribute("data-custom-host")) return;
    checkStatus();
});
</script>
