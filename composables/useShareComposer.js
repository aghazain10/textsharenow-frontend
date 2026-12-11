// Global state for the in-dashboard "New share" composer. Mounted once in the
// default layout, opened from Team / My shares / the command palette.
export function useShareComposer() {
    const visible = useState("share-composer-open", () => false);
    const mode = useState("share-composer-mode", () => "text");
    // Bumped after a successful create so the open dashboard can refresh.
    const version = useState("share-composer-version", () => 0);

    function open(next = "text") {
        mode.value = next === "files" ? "files" : "text";
        visible.value = true;
    }
    function close() {
        visible.value = false;
    }
    function created() {
        version.value += 1;
    }

    return { visible, mode, version, open, close, created };
}
