#!/usr/bin/env bash
#
# Regenerate the Cloudflare real-IP snippet used only by the TextShareNow
# nginx server block. Run as root (or with sudo); it does not reload nginx.
set -euo pipefail

OUT=${1:-/etc/nginx/snippets/cloudflare-realip.conf}
TMP=$(mktemp)
trap 'rm -f "$TMP"' EXIT

{
    echo "# Cloudflare edge ranges — generated $(date -u +%FT%TZ)"
    echo "# Source: https://www.cloudflare.com/ips-v4 and /ips-v6"
    curl -fsS https://www.cloudflare.com/ips-v4 | sed 's/^/set_real_ip_from /; s/$/;/'
    curl -fsS https://www.cloudflare.com/ips-v6 | sed 's/^/set_real_ip_from /; s/$/;/'
    echo "real_ip_header CF-Connecting-IP;"
    echo "real_ip_recursive on;"
} > "$TMP"

install -m 644 "$TMP" "$OUT"
echo "Wrote $OUT"
