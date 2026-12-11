<template>
    <!-- Shown only when the member can choose between two or more domains. -->
    <label v-if="allowedHosts.length > 1" class="inline-flex items-center gap-1.5 text-[13px] text-muted">
        <TsnIcon name="globe" class="h-3.5 w-3.5 shrink-0" stroke="1.8" />
        <span class="max-[420px]:hidden">Domain</span>
        <select
            :value="activeHost || allowedHosts[0]"
            class="max-w-[190px] truncate rounded-md border border-line bg-bg px-2 py-1 text-[12px] font-medium text-ink"
            aria-label="Custom domain for this link"
            @change="onChange"
        >
            <option v-for="host in allowedHosts" :key="host" :value="host">{{ host }}</option>
        </select>
    </label>
</template>

<script setup>
import { useMyDomain } from "~/composables/useMyDomain.js";

const { activeHost, allowedHosts, ensureLoaded, setActiveHost } = useMyDomain();
onMounted(ensureLoaded);

function onChange(e) {
    setActiveHost(e.target.value);
}
</script>
