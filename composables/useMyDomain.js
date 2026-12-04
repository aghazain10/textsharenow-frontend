// The caller's active custom domain (Pro). Fetched lazily and cached for
// the session so link creation can use it without an extra round-trip per
// share. `null` means "no active custom domain"; `undefined` = not loaded.
export function useMyDomain() {
    const activeHost = useState("my-domain-host", () => undefined);

    async function ensureLoaded() {
        if (activeHost.value !== undefined) return activeHost.value;
        try {
            const res = await $fetch("/api/pro/domain");
            const domains = Array.isArray(res?.domains) ? res.domains : [];
            const pick =
                domains.find((d) => d.status === "active" && d.isDefault) ||
                domains.find((d) => d.status === "active") ||
                null;
            activeHost.value = pick?.host || null;
        } catch {
            activeHost.value = null;
        }
        return activeHost.value;
    }

    function invalidate() {
        activeHost.value = undefined;
    }

    return { activeHost, ensureLoaded, invalidate };
}
