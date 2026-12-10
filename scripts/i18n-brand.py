#!/usr/bin/env python3
"""브랜드가 들어간 문장만 «BL» 같은 표식으로 다시 번역해 브랜드 표기를 고정한다."""
import json, re, time, urllib.parse, urllib.request

L = ["en", "id", "ar", "ja", "zh-CN", "my", "vi"]
BRANDS = [
    ("배틀링고", "«BL»", "BATTLE LINGO"),
    ("BATTLE LINGO", "«BL»", "BATTLE LINGO"),
    ("토스페이먼츠", "«TOSS»", "Toss Payments"),
    ("토스", "«TOSS»", "Toss"),
    ("코리언클릭", "«KC»", "KoreanClick"),
    ("세종대왕", "«KSJ»", "King Sejong"),
    ("세종학당", "«KSI»", "King Sejong Institute"),
]

def masked(src):
    out = src
    for ko, mark, _ in BRANDS:
        out = out.replace(ko, mark)
    return out

def unmask(text):
    out = text
    for _, mark, val in BRANDS:
        if mark == "«BL»":
            out = re.sub(r"[«《≪“\"'\[]*\s*BL\s*[»》≫”\"'\]]*|«بي إل»", val, out)
        elif mark == "«TOSS»":
            out = re.sub(r"[«《≪“\"'\[]*\s*TOSS\s*[»》≫”\"'\]]*", val, out)
        elif mark == "«KC»":
            out = re.sub(r"[«《≪“\"'\[]*\s*KC\s*[»》≫”\"'\]]*", val, out)
        elif mark == "«KSJ»":
            out = re.sub(r"[«《≪“\"'\[]*\s*KSJ\s*[»》≫”\"'\]]*", val, out)
        elif mark == "«KSI»":
            out = re.sub(r"[«《≪“\"'\[]*\s*KSI\s*[»》≫”\"'\]]*", val, out)
    return out

def translate(items, lang):
    qs = "&".join("q=" + urllib.parse.quote(x) for x in items)
    url = ("https://clients5.google.com/translate_a/t?client=dict-chrome-ex&sl=ko"
           f"&tl={lang}&{qs}")
    req = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0"})
    for attempt in range(3):
        try:
            data = json.loads(urllib.request.urlopen(req, timeout=40).read().decode())
            if isinstance(data, str):
                data = [data]
            flat = []
            for row in data:
                if isinstance(row, list):
                    flat.append(row[0] if len(row) == 1 and isinstance(row[0], str)
                                else " ".join(str(x[0]) for x in row if isinstance(x, list) and x))
                else:
                    flat.append(row)
            if len(flat) == len(items):
                return flat
        except Exception:
            pass
        time.sleep(1.5)
    return None

def main():
    d = json.load(open("i18n-translations.json"))
    todo = [k for k in d if masked(k) != k]
    print("brand entries", len(todo))
    for lang in L:
        # 20개씩
        for i in range(0, len(todo), 20):
            chunk = todo[i:i + 20]
            got = translate([masked(c) for c in chunk], lang)
            if not got:
                print("skip", lang, i)
                continue
            for src, tr in zip(chunk, got):
                d[src][lang] = unmask(tr)
            json.dump(d, open("i18n-translations.json", "w"), ensure_ascii=False, indent=0)
        print(lang, "done", flush=True)
        time.sleep(0.5)

if __name__ == "__main__":
    main()
