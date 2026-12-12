import json
import urllib.request
import urllib.parse

KEY = "AIzaSyC8pjfIjxip0xc-PY9Dl-HSU4YHv-raXGM"
BASE = "https://firestore.googleapis.com/v1/projects/battlelingo-app-gh/databases/(default)/documents"
HEAD = {"User-Agent": "Mozilla/5.0"}

CODES = {"BU9VNZ", "WPS9WD", "9V4EFE", "QSAHBN", "3PNQ4H", "VERI3V", "H48HN7", "KX8ER4", "SJXHZ5"}

def docs(collection, page_size=300):
    out, token = [], None
    while True:
        url = f"{BASE}/{collection}?pageSize={page_size}&key={KEY}"
        if token:
            url += f"&pageToken={urllib.parse.quote(token)}"
        with urllib.request.urlopen(urllib.request.Request(url, headers=HEAD), timeout=60) as res:
            data = json.load(res)
        out += data.get("documents", [])
        token = data.get("nextPageToken")
        if not token:
            return out

def text(fields, key):
    v = fields.get(key, {})
    return v.get("stringValue") or v.get("integerValue") or ""

def delete(name):
    url = f"https://firestore.googleapis.com/v1/{name}?key={KEY}"
    try:
        with urllib.request.urlopen(urllib.request.Request(url, headers=HEAD, method="DELETE"), timeout=60) as res:
            return res.status
    except Exception as exc:  # noqa: BLE001
        print("delete failed", name[-50:], exc)
        return None

removed = 0

for doc in docs("MatchRoom"):
    if text(doc.get("fields", {}), "code") in CODES:
        removed += delete(doc["name"]) is not None
        print("room", text(doc["fields"], "code"))

for doc in docs("BracketMatch"):
    f = doc.get("fields", {})
    if text(f, "tournament_id") == "verify-bc-tournament" or doc["name"].split("/")[-1].startswith("verify-bc-"):
        removed += delete(doc["name"]) is not None
        print("match", doc["name"].split("/")[-1])

for doc in docs("Tournament"):
    if doc["name"].split("/")[-1] == "verify-bc-tournament":
        removed += delete(doc["name"]) is not None
        print("tournament removed")

for doc in docs("GameScore"):
    f = doc.get("fields", {})
    if text(f, "room_code") in CODES:
        removed += delete(doc["name"]) is not None

rt = docs("_rt", 500)
for doc in rt:
    f = doc.get("fields", {})
    path = text(f, "path")
    if any(code in path for code in CODES):
        removed += delete(doc["name"]) is not None

print("removed", removed)
