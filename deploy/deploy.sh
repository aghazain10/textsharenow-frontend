#!/usr/bin/env bash
#
# Deploy TextShareNow to the Contabo VPS.
#
# Run as the `deploy` user:
#   /var/www/textsharenow/deploy.sh
#
# Builds into a new release directory, flips the `current` symlink, restarts
# only the `textsharenow` PM2 process, then health-checks and rolls back on
# failure. Other PM2 apps are never touched.
set -euo pipefail

APP=/var/www/textsharenow
SRC=$APP/src
ENV_FILE=$APP/.env

# Non-interactive SSH sessions do not source ~/.bashrc, so resolve nvm first.
export NVM_DIR="${NVM_DIR:-$HOME/.nvm}"
if [ -d "$NVM_DIR/versions/node" ]; then
    NODE_BIN="$(ls -d "$NVM_DIR"/versions/node/*/bin 2>/dev/null | sort -V | tail -1)"
    [ -n "$NODE_BIN" ] && export PATH="$NODE_BIN:$PATH"
fi

test -r "$ENV_FILE" || { echo "Missing $ENV_FILE"; exit 1; }
test -d "$SRC/.git" || { echo "Missing git checkout at $SRC"; exit 1; }
mkdir -p "$APP/releases" "$APP/logs"

cd "$SRC"
git fetch --depth=1 origin main
COMMIT=$(git rev-parse --short FETCH_HEAD)
REL="$APP/releases/$(date -u +%Y%m%dT%H%M%SZ)-$COMMIT"

mkdir -p "$REL"
git archive FETCH_HEAD | tar -x -C "$REL"

cd "$REL"

# Bake the same values into Nuxt runtimeConfig that the service will also get
# at runtime. CONTENT_ENCRYPTION_KEY is read directly from process.env.
set -a
. "$ENV_FILE"
set +a

pnpm install --frozen-lockfile
pnpm build

ln -sfn "$REL" "$APP/current.next"
mv -Tf "$APP/current.next" "$APP/current"

pm2 startOrReload "$APP/ecosystem.config.cjs" --update-env

# Health check. If the new release does not come up, restore the previous one.
for _ in $(seq 1 20); do
    if curl -fsS "http://127.0.0.1:3100/healthz" >/dev/null 2>&1; then
        pm2 save
        echo "Deployed $REL"
        # Keep current + two previous releases.
        ls -1dt "$APP"/releases/* | tail -n +4 | xargs -r rm -rf
        exit 0
    fi
    sleep 1
done

echo "Health check failed — rolling back"
PREV=$(ls -1dt "$APP"/releases/* | sed -n '2p')
if [ -n "$PREV" ]; then
    ln -sfn "$PREV" "$APP/current.next"
    mv -Tf "$APP/current.next" "$APP/current"
    pm2 restart textsharenow --update-env
fi
exit 1
