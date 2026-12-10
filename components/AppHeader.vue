<template>
    <header data-site-chrome class="sticky top-[env(safe-area-inset-top,0px)] z-40 border-b border-line bg-bg/80 px-4 backdrop-blur-xl">
        <div class="mx-auto flex h-14 max-w-6xl items-center justify-between gap-3">
            <NuxtLink to="/" class="flex items-center gap-2 text-[16px] font-bold tracking-[-0.03em]" aria-label="TextShareNow home">
                <TsnLogo class="h-7 w-7 shrink-0" />
                TextShareNow
            </NuxtLink>

            <nav class="hidden items-center lg:flex" aria-label="Main">
                <NuxtLink v-for="l in LINKS" :key="l.to" :to="l.to" class="nav-link" exact-active-class="!text-ink">{{ l.label }}</NuxtLink>
            </nav>

            <div class="flex items-center gap-1">
                <template v-if="!isAppRoute">
                    <NuxtLink
                        v-if="isPro"
                        to="/my-shares"
                        class="nav-link hidden sm:inline-flex"
                        exact-active-class="!text-ink"
                        title="Manage your Pro shares"
                    >Dashboard</NuxtLink>
                    <NuxtLink
                        v-if="workspace"
                        to="/team"
                        class="nav-link hidden sm:inline-flex"
                        exact-active-class="!text-ink"
                        :title="`Team — ${workspace.name}`"
                    >Team</NuxtLink>
                    <button
                        v-else
                        type="button"
                        class="inline-flex h-9 items-center gap-1.5 rounded-full border border-brand/40 bg-brand/10 px-3 text-[13px] font-semibold text-brand transition-colors hover:bg-brand/20"
                        title="Unlock TextShareNow Pro"
                        @click="openProModal('general', 'app_header')"
                    >
                        <span aria-hidden="true">⭐</span> Pro
                    </button>
                </template>

                <!-- Signed-in app pages: one account menu instead of nav links. -->
                <div v-if="isAppRoute && isPro" ref="accountRef" class="relative">
                    <button
                        type="button"
                        class="flex h-9 items-center gap-1.5 rounded-full border border-line bg-bg pl-1 pr-2 text-ink transition-colors hover:bg-surface-2"
                        :aria-expanded="accountOpen"
                        aria-haspopup="menu"
                        aria-label="Account menu"
                        @click="accountOpen = !accountOpen"
                    >
                        <span class="grid h-7 w-7 place-items-center rounded-full bg-brand/10 text-[11px] font-bold text-brand">{{ accountInitials }}</span>
                        <TsnIcon name="chevron" class="h-3.5 w-3.5 text-muted" />
                    </button>
                    <div
                        v-if="accountOpen"
                        class="absolute right-0 mt-2 w-60 overflow-hidden rounded-lg border border-line bg-surface p-1 shadow-card"
                        role="menu"
                    >
                        <div class="border-b border-line px-3 py-2.5">
                            <p class="truncate text-[14px] font-semibold text-ink">{{ workspace?.name || "TextShareNow Pro" }}</p>
                            <p class="mt-0.5 text-[12px] capitalize text-muted">{{ workspace ? `${workspace.role} · Business` : "Pro" }}</p>
                        </div>
                        <NuxtLink to="/my-shares" class="flex items-center gap-2.5 rounded-md px-3 py-2 text-[14px] text-ink hover:bg-surface-2" role="menuitem">
                            <TsnIcon name="dashboard" class="h-4 w-4 text-muted" />My shares
                        </NuxtLink>
                        <NuxtLink v-if="workspace" to="/team" class="flex items-center gap-2.5 rounded-md px-3 py-2 text-[14px] text-ink hover:bg-surface-2" role="menuitem">
                            <TsnIcon name="users" class="h-4 w-4 text-muted" />Team
                        </NuxtLink>
                        <button
                            type="button"
                            class="flex w-full items-center gap-2.5 rounded-md px-3 py-2 text-left text-[14px] text-ink hover:bg-surface-2"
                            role="menuitem"
                            @click="signOut"
                        >
                            <TsnIcon name="logout" class="h-4 w-4 text-muted" />Sign out
                        </button>
                    </div>
                </div>

                <button type="button" class="btn-icon" :aria-label="dark ? 'Switch to light theme' : 'Switch to dark theme'" @click="toggleTheme">
                    <TsnIcon :name="dark ? 'sun' : 'moon'" class="h-[18px] w-[18px]" stroke="1.9" />
                </button>
                <NuxtLink v-if="!isAppRoute" to="/#tool" class="btn-primary hidden !h-9 sm:inline-flex">Share now</NuxtLink>
                <button
                    type="button"
                    class="btn-icon lg:hidden"
                    :aria-expanded="open"
                    aria-controls="mobile-nav"
                    :aria-label="open ? 'Close menu' : 'Open menu'"
                    @click="open = !open"
                >
                    <TsnIcon :name="open ? 'x' : 'menu'" class="h-5 w-5" stroke="1.9" />
                </button>
            </div>
        </div>

        <nav v-if="open" id="mobile-nav" class="mx-auto mb-3 max-w-6xl rounded-lg border border-line bg-bg p-1 shadow-card lg:hidden" aria-label="Mobile">
            <NuxtLink
                v-for="l in LINKS"
                :key="l.to"
                :to="l.to"
                class="nav-link block !py-2.5 !text-[15px] hover:!bg-surface-2"
            >{{ l.label }}</NuxtLink>
            <NuxtLink
                v-if="isPro"
                to="/my-shares"
                class="nav-link block !py-2.5 !text-[15px] hover:!bg-surface-2"
                exact-active-class="!text-ink"
            >Dashboard</NuxtLink>
            <NuxtLink
                v-if="workspace"
                to="/team"
                class="nav-link block !py-2.5 !text-[15px] hover:!bg-surface-2"
                exact-active-class="!text-ink"
            >Team</NuxtLink>
        </nav>
    </header>
</template>

<script setup>
const LINKS = [
    { to: "/", label: "Tool" },
    { to: "/how-it-works", label: "How It Works" },
    { to: "/pricing", label: "Pricing" },
    { to: "/faq", label: "FAQ" },
    { to: "/blog", label: "Blog" },
    { to: "/about", label: "About" },
    { to: "/contact", label: "Contact" },
    { to: "/tools", label: "Free Tools" },
];

const { isPro, workspace, checkStatus } = usePremium();
const { open: openProModal } = useProModal();

const open = ref(false);
const dark = ref(false);
const accountOpen = ref(false);
const accountRef = ref(null);
const route = useRoute();
const isAppRoute = computed(() => /^\/(team|my-shares|receipts(\/|$)|join(\/|$))/.test(route.path));
const accountInitials = computed(() => {
    const parts = String(workspace.value?.name || "Pro").trim().split(/\s+/).slice(0, 2);
    return parts.map((p) => p[0]).join("").toUpperCase() || "P";
});

async function signOut() {
    accountOpen.value = false;
    try {
        await $fetch("/api/pro/logout", { method: "POST" });
    } catch {}
    await checkStatus?.();
    await navigateTo("/");
}

function onPointerDown(e) {
    if (accountOpen.value && accountRef.value && !accountRef.value.contains(e.target)) accountOpen.value = false;
}

watch(() => route.fullPath, () => {
    open.value = false;
    accountOpen.value = false;
});

function readTheme() {
    const t = document.documentElement.dataset.theme;
    dark.value = t ? t === "dark" : window.matchMedia("(prefers-color-scheme: dark)").matches;
}
function toggleTheme() {
    const next = dark.value ? "light" : "dark";
    document.documentElement.dataset.theme = next;
    try { localStorage.setItem("tsn-theme", next); } catch {}
    dark.value = next === "dark";
}

onMounted(() => {
    readTheme();
    const mq = window.matchMedia("(prefers-color-scheme: dark)");
    mq.addEventListener("change", readTheme);
    const onKey = (e) => {
        if (e.key !== "Escape") return;
        open.value = false;
        accountOpen.value = false;
    };
    window.addEventListener("keydown", onKey);
    document.addEventListener("pointerdown", onPointerDown);
    onBeforeUnmount(() => {
        mq.removeEventListener("change", readTheme);
        window.removeEventListener("keydown", onKey);
        document.removeEventListener("pointerdown", onPointerDown);
    });
});
</script>
