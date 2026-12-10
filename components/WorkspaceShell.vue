<template>
    <!-- Shared shell for signed-in workspace pages: compact page header, then a
         sidebar on desktop / horizontal nav on mobile beside the content. -->
    <div>
        <AppPageHeader :meta="meta" :title="title" :lead="lead">
            <template #avatar><slot name="avatar" /></template>
            <template #badges><slot name="badges" /></template>
            <template #actions><slot name="actions" /></template>
        </AppPageHeader>

        <div class="mx-auto max-w-6xl px-4 pb-10 pt-6">
            <div class="lg:grid lg:grid-cols-[200px_minmax(0,1fr)] lg:gap-8">
                <WorkspaceNav v-if="nav" :active="active" :role="role" />
                <div class="min-w-0" :class="nav ? 'mt-4 lg:mt-0' : ''">
                    <slot />
                </div>
            </div>
        </div>
    </div>
</template>

<script setup>
defineProps({
    title: { type: String, required: true },
    meta: { type: String, default: "" },
    lead: { type: String, default: "" },
    nav: { type: Boolean, default: true },
    active: { type: String, default: "shares" },
    role: { type: String, default: null },
});
</script>
