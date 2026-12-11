// The domains a share may use, filtered by the member's workspace allocation.
// `activeHost` is the currently selected domain (null = canonical site);
// `allowedHosts` is the list the switcher offers; `defaultHost` is what a new
// share starts on. Cached for the session.
export function useMyDomain() {
    const activeHost = useState("my-domain-host", () => undefined);
    const allowedHosts = useState("my-allowed-hosts", () => []);
    const defaultHost = useState("my-default-host", () => null);
    const loaded = useState("my-domains-loaded", () => false);

    async function ensureLoaded() {
        if (loaded.value) return activeHost.value;
        try {
            // The endpoint already filters members to their allocated domains.
            const res = await $fetch("/api/pro/domain");
            const allowed = (Array.isArray(res?.domains) ? res.domains : []).filter((d) => d.status === "active");
            allowedHosts.value = allowed.map((d) => d.host);
            const fallback = allowed.find((d) => d.isDefault)?.host || allowed[0]?.host || null;
            defaultHost.value = fallback;
            activeHost.value = allowed.some((d) => d.host === activeHost.value) ? activeHost.value : fallback;
        } catch {
            activeHost.value = null;
            allowedHosts.value = [];
            defaultHost.value = null;
        }
        loaded.value = true;
        return activeHost.value;
    }

    function setActiveHost(host) {
        if (host === null || host === undefined) {
            activeHost.value = null;
            return;
        }
        if (allowedHosts.value.includes(host)) activeHost.value = host;
    }

    function invalidate() {
        activeHost.value = undefined;
        allowedHosts.value = [];
        defaultHost.value = null;
        loaded.value = false;
    }

    return { activeHost, allowedHosts, defaultHost, ensureLoaded, setActiveHost, invalidate };
}
