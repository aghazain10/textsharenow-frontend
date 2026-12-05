<template>
    <div class="min-w-0">
        <p class="text-[11px] font-medium uppercase tracking-[0.04em] text-muted">{{ label }}</p>
        <div class="mt-1.5 flex flex-wrap items-center gap-2">
            <code class="min-w-0 max-w-full break-all rounded-md border border-line bg-surface-2 px-2 py-1.5 font-mono text-[12px] text-ink">{{ value }}</code>
            <button
                type="button"
                class="inline-flex shrink-0 items-center gap-1.5 rounded-md border border-line bg-bg px-2.5 py-1.5 text-[11px] font-semibold text-ink shadow-sm transition hover:border-ink/30 hover:bg-surface-2 active:translate-y-px focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand"
                :aria-label="`Copy ${label}`"
                @click="copy"
            >
                <TsnIcon :name="copied ? 'check' : 'copy'" class="h-3.5 w-3.5" :stroke="copied ? '2.6' : '1.9'" />
                {{ copied ? "Copied" : "Copy" }}
            </button>
        </div>
    </div>
</template>

<script setup>
const props = defineProps({
    label: { type: String, required: true },
    value: { type: String, required: true },
});

const copied = ref(false);
let timer = null;

async function copy() {
    try {
        if (navigator.clipboard?.writeText) {
            await navigator.clipboard.writeText(props.value);
        } else {
            // Older browsers / insecure contexts: fall back to a hidden textarea.
            const el = document.createElement("textarea");
            el.value = props.value;
            el.setAttribute("readonly", "");
            el.style.position = "fixed";
            el.style.opacity = "0";
            document.body.appendChild(el);
            el.select();
            document.execCommand("copy");
            document.body.removeChild(el);
        }
    } catch {
        /* Leave the value selectable if the browser refuses clipboard access. */
    }
    copied.value = true;
    clearTimeout(timer);
    timer = setTimeout(() => (copied.value = false), 1500);
}

onBeforeUnmount(() => clearTimeout(timer));
</script>
