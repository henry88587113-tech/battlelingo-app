import json
import urllib.request

KEY = "AIzaSyC8pjfIjxip0xc-PY9Dl-HSU4YHv-raXGM"
BASE = "https://firestore.googleapis.com/v1/projects/battlelingo-app-gh/databases/(default)/documents"
HEAD = {"Content-Type": "application/json", "User-Agent": "Mozilla/5.0"}


def put(path, fields):
    req = urllib.request.Request(f"{BASE}/{path}?key={KEY}", data=json.dumps({"fields": fields}).encode(), headers=HEAD, method="PATCH")
    with urllib.request.urlopen(req, timeout=40) as res:
        print("put", path, res.status)


def delete(path):
    req = urllib.request.Request(f"{BASE}/{path}?key={KEY}", headers=HEAD, method="DELETE")
    try:
        with urllib.request.urlopen(req, timeout=40) as res:
            print("del", path, res.status)
    except Exception as exc:  # noqa: BLE001
        print("del fail", path, exc)


S = lambda v: {"stringValue": v}
I = lambda v: {"integerValue": str(v)}
A = lambda vs: {"arrayValue": {"values": [S(v) for v in vs]}}
M = lambda d: {"mapValue": {"fields": d}}

now = "2026-12-12T05:00:00.000Z"

put(
    "Tournament/verify-bc-tournament",
    {
        "name": S("중계 검수 대회 (자동삭제)"),
        "status": S("live"),
        "pipeline": S("open"),
        "scope": S("official"),
        "current_round": I(1),
        "created_date": S(now),
        "updated_date": S(now),
        "bracket": A([]),
    },
)

for idx, (team_a, team_b, code) in enumerate(
    [
        ("세종대왕", "한글정벌", "3PNQ4H"),
        ("훈민정음", "독도수호", "QSAHBN"),
    ],
    start=1,
):
    put(
        f"BracketMatch/verify-bc-m{idx}",
        {
            "tournament_id": S("verify-bc-tournament"),
            "round": I(1),
            "round_label": S("8강"),
            "stage_key": S("round1"),
            "match_key": S(f"M{idx}"),
            "team_a": S(team_a),
            "team_b": S(team_b),
            "players_a": A(["김하늘", "이도윤", "박서연"]),
            "players_b": A(["최민준", "정하윤", "한지우"]),
            "team_score_a": I(0),
            "team_score_b": I(0),
            "room_code": S(code),
            "status": S("live"),
            "winner": S(""),
            "created_date": S(now),
            "updated_date": S(now),
        },
    )

print("created")
