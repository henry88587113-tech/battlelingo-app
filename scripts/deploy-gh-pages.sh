#!/usr/bin/env bash
# GitHub Pages 배포: main = 소스, gh-pages = 빌드 결과.
# 빌드는 npm 대신 vite 를 직접 실행한다(이 작업 환경의 npm 손상 회피).
set -euo pipefail
cd "$(dirname "$0")/.."

NODE_BIN="${NODE_BIN:-/workspace/.local/node-v22.12.0-linux-x64/bin}"
export PATH="$NODE_BIN:$PATH"

VITE_BASE=/battlelingo-app/ node ./node_modules/vite/bin/vite.js build
cp dist/index.html dist/404.html
touch dist/.nojekyll

REMOTE_URL="$(git remote get-url "${REMOTE:-origin}")"
TMP="$(mktemp -d /workspace/work/tmp/deploy-XXXXXX)"  # /tmp 은 128MB 라 큰 저장소가 안 들어간다.
cd "$TMP"
git init -q -b gh-pages
git remote add origin "$REMOTE_URL"
if git fetch -q --depth=1 origin gh-pages 2>/dev/null; then
  git reset -q --hard FETCH_HEAD
fi
cp -r "$OLDPWD/dist/." .
git add -A
git -c user.name="henry88587113-tech" -c user.email="henry88587113@gmail.com" commit -qm "deploy: $(date -u +%Y-%m-%dT%H:%M:%SZ)"
git push origin gh-pages
echo "deployed -> gh-pages ($REMOTE_URL)"
