#!/usr/bin/env python3
"""검증용으로 만든 테스트 데이터를 이 배포판 전용 Firebase 프로젝트에서만 정리한다.
운영 배틀링고(battlelingo-7f5e1 / battle-lingo-v5)는 절대 건드리지 않는다."""
import json
import urllib.parse
import urllib.request

PROJECT = "battlelingo-app-gh"
KEY = "AIzaSyC8pjfIjxip0xc-PY9Dl-HSU4YHv-raXGM"
BASE = f"https://firestore.googleapis.com/v1/projects/{PROJECT}/databases/(default)/documents"
HEADERS = {"User-Agent": "Mozilla/5.0"}


def get(url):
    req = urllib.request.Request(url, headers=HEADERS)
    return json.load(urllib.request.urlopen(req, timeout=40))


def delete(doc_name):
    url = f"https://firestore.googleapis.com/v1/{doc_name}?key={KEY}"
    req = urllib.request.Request(url, method="DELETE", headers=HEADERS)
    try:
        urllib.request.urlopen(req, timeout=40)
        return True
    except Exception as exc:  # noqa: BLE001
        print("delete failed", doc_name[-40:], exc)
        return False


def docs(collection):
    out = []
    token = None
    while True:
        url = f"{BASE}/{collection}?pageSize=300&key={KEY}"
        if token:
            url += f"&pageToken={urllib.parse.quote(token)}"
        data = get(url)
        out += data.get("documents", [])
        token = data.get("nextPageToken")
        if not token:
            return out


def text(fields, key):
    v = fields.get(key, {})
    return v.get("stringValue") or v.get("integerValue") or ""


removed = 0

# 1) 테스트 매치룸
for doc in docs("MatchRoom"):
    f = doc.get("fields", {})
    if text(f, "code") == "P8LKPT" or "자동점검" in text(f, "title"):
        removed += delete(doc["name"])

# 2) 테스트 대회 + 스테이지
tournament_ids = set()
for doc in docs("Tournament"):
    f = doc.get("fields", {})
    if "자동점검" in text(f, "title") or "자동점검" in text(f, "name"):
        tournament_ids.add(doc["name"].split("/")[-1])
        removed += delete(doc["name"])

for collection in ("TournamentStage", "BracketMatch", "TournamentEntry", "TeamRegistration", "GameScore", "MatchRoom"):
    for doc in docs(collection):
        f = doc.get("fields", {})
        if text(f, "tournament_id") in tournament_ids or text(f, "room_code") == "P8LKPT":
            removed += delete(doc["name"])

# 3) 테스트 공지
for doc in docs("Announcement"):
    f = doc.get("fields", {})
    if "자동점검" in text(f, "title"):
        removed += delete(doc["name"])

# 4) 실시간 노드(테스트 방 코드)
for doc in docs("_rt"):
    f = doc.get("fields", {})
    path = text(f, "path")
    if "P8LKPT" in path:
        removed += delete(doc["name"])

# 5) 헤드리스 테스트로 남은 푸시 구독
for doc in docs("PushToken"):
    f = doc.get("fields", {})
    if text(f, "token").startswith("local-"):
        removed += delete(doc["name"])

print("removed", removed)
