#!/usr/bin/env python3
"""i18n-translations.json → src/lib/i18n-extra.js 생성 (브랜드/용어 정리 포함)."""
import json, re, sys

L = ["en", "id", "ar", "ja", "zh-CN", "my", "vi"]

# 언어별 후처리: 기계번역이 망친 브랜드·핵심 용어를 바로잡는다.
FIX = {
    "en": [
        (r"(?i)\bbattle\s*lingo\b", "BATTLE LINGO"),
        (r"(?i)\bbattlelingo\b", "BATTLE LINGO"),
        (r"(?i)\btos\s*payments?\b", "Toss Payments"),
        (r"(?i)\bcompetitions?\b", "tournament"),
        (r"(?i)\bcontest\b", "tournament"),
        (r"(?i)\bcompetition\b", "tournament"),
    ],
    "id": [(r"(?i)\bbattle\s*lingo\b", "BATTLE LINGO"), (r"(?i)\bbattlelingo\b", "BATTLE LINGO")],
    "ar": [(r"(?i)\bbattle\s*lingo\b", "BATTLE LINGO"), (r"(?i)\bbattlelingo\b", "BATTLE LINGO")],
    "ja": [(r"(?i)\bbattle\s*lingo\b", "BATTLE LINGO"), (r"(?i)\bbattlelingo\b", "BATTLE LINGO"),
           (r"対진", "対戦")],
    "zh-CN": [(r"(?i)\bbattle\s*lingo\b", "BATTLE LINGO"), (r"(?i)\bbattlelingo\b", "BATTLE LINGO")],
    "my": [(r"(?i)\bbattle\s*lingo\b", "BATTLE LINGO"), (r"(?i)\bbattlelingo\b", "BATTLE LINGO")],
    "vi": [(r"(?i)\bbattle\s*lingo\b", "BATTLE LINGO"), (r"(?i)\bbattlelingo\b", "BATTLE LINGO")],
}
# en 전용: 단수/복수 어색함 보정
EN_POST = [
    (r"\btournament\b(?= \()", "tournament"),
]

def fix(lang, text):
    out = text
    for pat, rep in FIX.get(lang, []):
        out = re.sub(pat, rep, out)
    if lang == "en":
        for pat, rep in EN_POST:
            out = re.sub(pat, rep, out)
        out = re.sub(r"\btournament\b(?=s\b)", "tournament", out)
    return out

def js(s):
    return json.dumps(s, ensure_ascii=False)

def main():
    data = json.load(open("i18n-translations.json"))
    # 손으로 쓴 UI 사전이 있으면 그쪽이 우선이므로 여기서는 뺀다
    overridden = set()
    try:
        src = open("src/lib/i18n-ui.js", encoding="utf-8").read()
        overridden = set(re.findall(r'^  "((?:[^"\\]|\\.)*)": \[', src, re.M))
        overridden = {json.loads('"%s"' % k) for k in overridden}
    except FileNotFoundError:
        pass
    lines = []
    lines.append("// 자동 생성 파일 — scripts/i18n-mt.py + scripts/i18n-gen.py 가 만든다.")
    lines.append("// 사람이 쓴 사전(src/lib/i18n-ui.js)이 항상 우선한다. 여기서는 직접 고치지 말 것.")
    lines.append("export const AUTO_DICT = {")
    n = 0
    for ko, tr in data.items():
        if ko in overridden:
            continue
        vals = [fix(l, tr.get(l) or "") for l in L]
        if not all(vals):
            continue
        lines.append("  %s: [%s]," % (js(ko), ", ".join(js(v) for v in vals)))
        n += 1
    lines.append("};")
    open("src/lib/i18n-extra.js", "w", encoding="utf-8").write("\n".join(lines) + "\n")
    print("wrote", n, "entries")

if __name__ == "__main__":
    main()
