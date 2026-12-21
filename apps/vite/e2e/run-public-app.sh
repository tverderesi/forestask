#!/usr/bin/env bash
set -euo pipefail

app=$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)
work=$(mktemp -d)
cleanup() {
  if [[ -n "${preview_pid:-}" ]]; then
    kill "$preview_pid" 2>/dev/null || true
    wait "$preview_pid" 2>/dev/null || true
  fi
  rm -rf -- "$work"
}
trap cleanup EXIT

# Match the isolated browser tools used by the signed fixture CI. No browser
# dependency or browser download is added to the production app.
if [[ -n "${FORESTASK_BROWSER_TOOLS:-}" ]]; then
  ln -s "$FORESTASK_BROWSER_TOOLS/node_modules" "$work/node_modules"
else
  npm install --prefix "$work" --no-package-lock --no-audit --no-fund --ignore-scripts playwright-core@1.58.2
fi
cp "$app/e2e/public-app.integration.ts" "$work/public-app.integration.mts"

export FORESTASK_CHROMIUM="${FORESTASK_CHROMIUM:-$(command -v google-chrome || command -v chromium)}"
export FORESTASK_PUBLIC_PORT="${FORESTASK_PUBLIC_PORT:-37019}"
[[ -x "$FORESTASK_CHROMIUM" ]]
[[ "$FORESTASK_PUBLIC_PORT" =~ ^[0-9]{4,5}$ && "$FORESTASK_PUBLIC_PORT" -ge 1024 && "$FORESTASK_PUBLIC_PORT" -le 65535 ]]
(
  cd "$app"
  exec node node_modules/vite/bin/vite.js preview --host 127.0.0.1 --port "$FORESTASK_PUBLIC_PORT" --strictPort
) > "$work/preview.log" 2>&1 &
preview_pid=$!
ready=false
for attempt in {1..30}; do
  if ! kill -0 "$preview_pid" 2>/dev/null; then break; fi
  if curl --noproxy '*' --fail --silent --max-time 2 "http://127.0.0.1:$FORESTASK_PUBLIC_PORT/" > /dev/null; then
    ready=true
    break
  fi
  sleep 1
done
if [[ "$ready" != true ]]; then cat "$work/preview.log"; exit 1; fi
node --experimental-strip-types --test "$work/public-app.integration.mts"
