#!/usr/bin/env bash
set -uo pipefail
export PATH=/workspace/.local/node-v22.12.0-linux-x64/bin:$PATH
export LD_LIBRARY_PATH=/workspace/tools/libroot/usr/lib/x86_64-linux-gnu:/workspace/tools/libroot/lib/x86_64-linux-gnu:/workspace/.libs/root/usr/lib/x86_64-linux-gnu:${LD_LIBRARY_PATH:-}
cd /workspace/battlelingo-app
PORT="${PORT:-8137}"
python3 scripts/serve.py "$PORT" dist > /tmp/serve-quick.log 2>&1 &
SRV=$!
sleep 1.5
BASE="${E2E_BASE:-http://battlelingo.com:${PORT}}" MAP_HOST="${MAP_HOST:-battlelingo.com}" RUN_LABEL="${RUN_LABEL:-local}" node scripts/quick-match-e2e.mjs
STATUS=$?
kill "$SRV" 2>/dev/null
exit $STATUS
