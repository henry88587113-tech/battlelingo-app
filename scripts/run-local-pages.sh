#!/usr/bin/env bash
# 로컬 dist(GitHub Pages base=/battlelingo-app/)를 띄우고 playwright 검증을 한 번에 실행한다.
set -uo pipefail
export PATH=/workspace/.local/node-v22.12.0-linux-x64/bin:$PATH
export LD_LIBRARY_PATH=/workspace/.libs/root/usr/lib/x86_64-linux-gnu:${LD_LIBRARY_PATH:-}
PORT="${PORT:-8133}"
cd /workspace/battlelingo-app
python3 scripts/serve.py "$PORT" dist /battlelingo-app > /tmp/serve.log 2>&1 &
SRV=$!
sleep 2
cd /workspace/tools/pw
BASE="http://127.0.0.1:${PORT}" "$@"
STATUS=$?
kill "$SRV" 2>/dev/null
exit $STATUS
