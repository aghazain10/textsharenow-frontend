<template>
    <!-- Compact header for signed-in app pages (Team, My shares). Deliberately
         not the marketing PageHero: no dot grid, no 4rem headline, no hero
         padding. The tab strip sticks below the site header while scrolling. -->
    <div class="border-b border-line bg-bg">
        <div class="mx-auto max-w-6xl px-4 pb-5 pt-6 sm:pt-7">
            <div class="flex flex-wrap items-end justify-between gap-4">
                <div class="flex min-w-0 items-start gap-3">
                    <slot name="avatar" />
                    <div class="min-w-0">
                        <p v-if="meta" class="text-[12px] font-medium uppercase tracking-[0.08em] text-muted">{{ meta }}</p>
                        <div class="mt-1 flex flex-wrap items-center gap-2">
                            <h1 class="truncate text-[26px] font-semibold tracking-[-0.03em] text-ink sm:text-[30px]">{{ title }}</h1>
                            <slot name="badges" />
                        </div>
                        <p v-if="lead" class="mt-2 line-clamp-3 max-w-[70ch] text-[14px] leading-6 text-muted sm:line-clamp-none">{{ lead }}</p>
                    </div>
                </div>
                <div v-if="$slots.actions" class="flex flex-wrap items-center gap-2">
                    <slot name="actions" />
                </div>
            </div>
        </div>
    </div>

    <div v-if="$slots.nav" class="sticky top-14 z-30 border-b border-line bg-bg/95 backdrop-blur-xl">
        <div class="mx-auto max-w-6xl px-4">
            <div class="relative">
                <slot name="nav" />
                <div class="pointer-events-none absolute inset-y-0 right-0 w-12 bg-gradient-to-l from-bg via-bg/80 to-transparent sm:hidden" aria-hidden="true" />
            </div>
        </div>
    </div>
</template>

<script setup>
defineProps({
    title: { type: String, required: true },
    meta: { type: String, default: "" },
    lead: { type: String, default: "" },
});
</script>
