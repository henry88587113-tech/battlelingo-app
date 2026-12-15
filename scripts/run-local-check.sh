#!/usr/bin/env bash
# 로컬 dist 서버 + playwright 스크립트를 한 번에 실행한다(서버는 이 셸이 끝날 때 함께 종료).
set -uo pipefail
export PATH=/workspace/.local/node-v22.12.0-linux-x64/bin:$PATH
export LD_LIBRARY_PATH=/workspace/.libs/root/usr/lib/x86_64-linux-gnu:${LD_LIBRARY_PATH:-}
# /tmp 이 작아(128MB) 크로미움 렌더러가 죽는다 — 작업공간으로 옮긴다.
mkdir -p /workspace/tmp/pw-tmp
export TMPDIR=/workspace/tmp/pw-tmp
PORT="${PORT:-8133}"
cd /workspace/work/bl_main
python3 scripts/serve.py "$PORT" dist /battlelingo-app > /workspace/work/bl_main/serve-qr.log 2>&1 &
SRV=$!
trap 'kill $SRV 2>/dev/null' EXIT
for i in $(seq 1 40); do
  code=$(curl -s -o /dev/null -w '%{http_code}' "http://127.0.0.1:${PORT}/battlelingo-app/" || true)
  [ "$code" = "200" ] && break
  sleep 0.25
done
BASE="http://127.0.0.1:${PORT}/battlelingo-app" "$@"
STATUS=$?
kill "$SRV" 2>/dev/null
exit $STATUS
