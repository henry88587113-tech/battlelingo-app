#!/usr/bin/env bash
# 로컬 dist 서버(8132)를 띄우고 playwright 테스트를 한 번에 실행한다.
set -uo pipefail
export PATH=/workspace/.local/node-v22.12.0-linux-x64/bin:$PATH
export LD_LIBRARY_PATH=/workspace/.libs/root/usr/lib/x86_64-linux-gnu:${LD_LIBRARY_PATH:-}
PORT="${PORT:-8132}"
cd /workspace/battlelingo-app
python3 scripts/serve.py "$PORT" dist / > /tmp/serve.log 2>&1 &
SRV=$!
sleep 2
cd /workspace/tools/pw
"$@"
STATUS=$?
kill "$SRV" 2>/dev/null
exit $STATUS
