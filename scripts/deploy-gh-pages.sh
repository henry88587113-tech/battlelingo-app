#!/usr/bin/env bash
# GitHub Pages 배포: main = 소스, gh-pages = 빌드 결과.
# 빌드는 npm 대신 vite 를 직접 실행한다(이 작업 환경의 npm 손상 회피).
set -euo pipefail
cd "$(dirname "$0")/.."

# ── 배포 전 자동 차단기 (문항·오타·NFC·미로 도달성) ────────────────
# 검사에서 하나라도 걸리면 배포하지 않는다. 일부러 건너뛰려면 SKIP_GATE=1
if [ "${SKIP_GATE:-0}" != "1" ] && [ -f qa-gate/gate.mjs ]; then
  GATE_NODE="$(command -v node || true)"
  if [ -z "$GATE_NODE" ]; then
    for c in /workspace/tools/node-v22.14.0-linux-x64/bin/node /workspace/.local/node-v22.12.0-linux-x64/bin/node; do
      [ -x "$c" ] && GATE_NODE="$c" && break
    done
  fi
  if [ -z "$GATE_NODE" ]; then
    echo "⚠️  node 를 찾지 못해 배포 전 검사를 건너뜁니다." >&2
  else
    echo "🛡️  배포 전 검사(qa-gate/gate.mjs) 실행…"
    if ! "$GATE_NODE" qa-gate/gate.mjs; then
      echo "❌ 배포 전 검사 실패 — 배포를 중단합니다. (건너뛰려면 SKIP_GATE=1)" >&2
      exit 1
    fi
  fi
fi

NODE_BIN="${NODE_BIN:-/workspace/.local/node-v22.12.0-linux-x64/bin}"
export PATH="$NODE_BIN:$PATH"

# 2026-12-23 정식 도메인 https://battlelingo.com/ 루트 배포 (public/CNAME = battlelingo.com)
VITE_BASE=/ node ./node_modules/vite/bin/vite.js build
cp dist/index.html dist/404.html
# /escape 딥링크는 GitHub Pages 가 escape.html 을 먼저 찾아 그 파일로 응답한다(200).
# 예전에는 이 파일을 "gh-pages 에만 있는 껍데기"라며 그대로 보존했는데, 그래서 /escape 화면만
# 몇 달 전 번들(옛 플로팅 버튼·옛 CSS)을 계속 보여 주고 있었다(2026-12-17 확인).
# 이제는 매 배포마다 새 index.html 로 갱신한다 — 화면은 늘 최신 배포본과 같아진다.
cp dist/index.html dist/escape.html
# /1219 단톡방·전단지용 짧은 주소도 GitHub Pages 가 1219.html 로 응답한다(200).
# 2026-12-24 이전에는 파일이 없어 404.html 로 열렸고 HTTP 상태가 404 였다
# (12/24 06:00 로봇: 공개 화면 battlelingo.com/1219 404 + 콘솔 404 2건).
cp dist/index.html dist/1219.html
# /mypage 도 mypage.html 로 응답되게 둔다(200) — 404.html 폴백으로 열리면 문서 응답이 404 라
# 브라우저 콘솔에 'Failed to load resource: 404' 가 3번 찍힌다(2026-12-25 확인).
cp dist/index.html dist/mypage.html
# 2026-12-28 awelist 재심사: 리뷰어가 직접 여는 대표 페이지도 HTTP 200으로 응답하게 한다
# (전에는 404.html 폴백으로 화면은 떴지만 문서 상태가 404였다 — /faq·/english-battle·/korean-battle·/tournaments·/rankings).
# /team-register · /login 도 <page>.html 로 응답되게 둔다(200) — 404.html 폴백으로 열리면 문서 응답이 404 라
# 브라우저 콘솔에 404가 찍히고, 23:00 대회 직전 「팀 합류」·로그인 화면이 불안해 보인다(2026-12-29 방문자 잡기 홈 점검).
# 2026-12-30 R16-1 후속: 공개 중계 화면 /broadcast 도 broadcast.html 로 200 응답(404.html 폴백이면 문서 상태 404 콘솔 오류 2건).
for _page in faq english-battle korean-battle tournaments rankings spelling-bee team-register login broadcast; do cp dist/index.html "dist/${_page}.html"; done
# 매치룸(/english-battle/rooms · /korean-battle/rooms)도 HTTP 200으로 열리게 둔다(공개 대회 결과 페이지에서 바로 링크).
for _dir in english-battle/rooms korean-battle/rooms; do mkdir -p "dist/${_dir}"; cp dist/index.html "dist/${_dir}/index.html"; done
# 2027-01-01 ⚡ 오늘의 10초 문제 · [▶ 1판 더 (타이핑 배틀)] · [▶ 다음 1판 바로 하기] 목적지도 HTTP 200으로 연다.
#   전에는 /korean-battle/typing 같은 주소가 404.html 폴백(HTTP 404)으로 열려 브라우저 콘솔에 404가 찍혔다.
#   GitHub Pages 는 /korean-battle/typing 요청을 korean-battle/typing.html 로 응답한다(확장자 없는 예쁜 주소).
for _lang in korean-battle english-battle; do
  mkdir -p "dist/${_lang}"
  for _game in typing sentence-order verb-typing fill-blank listening listening-dictation image-click tikkitaka preliminary; do
    cp dist/index.html "dist/${_lang}/${_game}.html"
  done
done
cp dist/index.html "dist/korean-battle/topik.html"
mkdir -p dist/escape && cp dist/index.html dist/escape/practice.html
cp dist/index.html dist/games.html
cp dist/index.html dist/register.html
touch dist/.nojekyll

REMOTE_URL="$(git remote get-url "${REMOTE:-origin}")"
TMP="$(mktemp -d /workspace/work/tmp/deploy-XXXXXX)"  # /tmp 은 128MB 라 큰 저장소가 안 들어간다.
cd "$TMP"
git init -q -b gh-pages
git remote add origin "$REMOTE_URL"
if git fetch -q --depth=1 origin gh-pages 2>/dev/null; then
  git reset -q --hard FETCH_HEAD
fi
# (예전) gh-pages 에만 있던 escape.html 을 보존하던 코드 — 이제 dist/escape.html 로 매번 새로 만든다.
cp -r "$OLDPWD/dist/." .
git add -A
git -c user.name="henry88587113-tech" -c user.email="henry88587113@gmail.com" commit -qm "${DEPLOY_MSG:-deploy} · $(date -u +%Y-%m-%dT%H:%M:%SZ)"
git push origin gh-pages
echo "deployed -> gh-pages ($REMOTE_URL)"
