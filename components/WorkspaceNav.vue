<template>
    <nav aria-label="Workspace" class="lg:sticky lg:top-20 lg:self-start">
        <p class="mb-2 hidden px-2 text-[11px] font-semibold uppercase tracking-[0.08em] text-muted lg:block">Work</p>
        <div class="flex gap-1 overflow-x-auto pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden lg:flex-col lg:gap-0.5 lg:overflow-visible lg:pb-0">
            <NuxtLink
                v-for="item in workItems"
                :key="item.id"
                :to="item.to"
                class="inline-flex shrink-0 items-center gap-2 rounded-md px-3 py-2 text-[14px] font-medium transition-colors"
                :class="active === item.id ? 'bg-surface-2 text-ink' : 'text-muted hover:bg-surface-2/60 hover:text-ink'"
                :aria-current="active === item.id ? 'page' : undefined"
            >
                <TsnIcon :name="item.icon" class="h-4 w-4 shrink-0" />
                {{ item.label }}
            </NuxtLink>
        </div>

        <template v-if="workspaceItems.length">
            <p class="mb-2 mt-4 hidden px-2 text-[11px] font-semibold uppercase tracking-[0.08em] text-muted lg:block">Workspace</p>
            <div class="mt-2 flex gap-1 overflow-x-auto pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden lg:mt-0 lg:flex-col lg:gap-0.5 lg:overflow-visible lg:pb-0">
                <NuxtLink
                    v-for="item in workspaceItems"
                    :key="item.id"
                    :to="item.to"
                    class="inline-flex shrink-0 items-center gap-2 rounded-md px-3 py-2 text-[14px] font-medium transition-colors"
                    :class="active === item.id ? 'bg-surface-2 text-ink' : 'text-muted hover:bg-surface-2/60 hover:text-ink'"
                    :aria-current="active === item.id ? 'page' : undefined"
                >
                    <TsnIcon :name="item.icon" class="h-4 w-4 shrink-0" />
                    {{ item.label }}
                </NuxtLink>
            </div>
        </template>
    </nav>
</template>

<script setup>
const props = defineProps({
    active: { type: String, default: "shares" },
    role: { type: String, default: null },
});

const workItems = [
    { id: "shares", label: "Shares", to: "/my-shares", icon: "link" },
    { id: "requests", label: "Requests", to: "/my-shares?view=requests", icon: "mail" },
];

const workspaceItems = computed(() => {
    if (!props.role) return [];
    if (props.role === "member") {
        return [{ id: "home", label: "Workspace", to: "/team", icon: "dashboard" }];
    }
    return [
        { id: "overview", label: "Overview", to: "/team", icon: "dashboard" },
        { id: "members", label: "People", to: "/team?tab=members", icon: "users" },
        { id: "domains", label: "Domains", to: "/team?tab=domains", icon: "globe" },
        ...(props.role === "owner"
            ? [
                { id: "policies", label: "Policies", to: "/team?tab=policies", icon: "lock" },
                { id: "branding", label: "Branding", to: "/team?tab=branding", icon: "shield" },
              ]
            : []),
        { id: "billing", label: "Billing", to: "/team?tab=billing", icon: "clipboard" },
        { id: "activity", label: "Activity", to: "/team?tab=activity", icon: "clock" },
    ];
});
</script>
