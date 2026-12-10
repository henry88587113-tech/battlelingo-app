#!/usr/bin/env python3
"""i18n 누락 문자열 기계번역 생성기 (clients5 dict-chrome-ex 엔드포인트).

입력: i18n-missing.json (scripts/i18n-audit.mjs 산출물)
출력: i18n-translations.json  { "ko문장": {"en": "...", "id": "...", ...} }
재시작 가능(중간 저장).
"""
import json, os, sys, time, urllib.parse, urllib.request, re

LANGS = ["en", "id", "ar", "ja", "zh-CN", "my", "vi"]

# 학습 콘텐츠·샘플 데이터: 번역하면 안 됨(게임 문제/보기/데모 이름)
IGNORE_EXACT = {
    # 데모 문제·보기 (한국어 학습 콘텐츠)
    "도서관에 갈 거예요.", "도서관에서 공부해요.", "도서관이 멀어요.", "도서관이 좋아요.",
    "오늘은 친구와 도서관에 갑니다.", "저는 매일 아침 한국어를 공부해요.",
    "주말에 친구를 ___ 만났어요.", "만나서", "만나고", "만나면", "만났지만",
    "가다 → (과거형)", "마셔요", "왔어요", "다음 빈칸에 알맞은 말은?",
    # 샘플 이름/팀명
    "김하늘", "이도윤", "박서연", "최민준", "정하린", "강태오", "도윤", "지훈", "서연", "수아",
    "서울 타이거즈", "부산 웨이브", "인천 팰컨스", "대구 라이온스", "광주 피닉스",
    "대전 스톰", "제주 오라클", "수원 블레이즈",
}

# 브랜드는 기계번역이 망가뜨리므로 고정 표기
GLOSSARY = [
    (r"배틀링고", "BATTLE LINGO"),
    (r"토스페이먼츠", "Toss Payments"),
    (r"토스", "Toss"),
    (r"세종대왕", "King Sejong"),
    (r"세종학당", "King Sejong Institute"),
    (r"코리언클릭", "KoreanClick"),
    (r"K-Lingo", "K-Lingo"),
]

def sq(t):
    return re.sub(r"\s+", " ", t).strip()

def pick(texts, path, out):
    if not os.path.exists(out):
        json.dump({}, open(out, "w"), ensure_ascii=False)
    done = json.load(open(out))
    todo = []
    for t in texts:
        key = sq(t)
        if not key or key in IGNORE_EXACT:
            continue
        # 아주 짧은 단위·라벨은 기계번역이 오역(개→dog)하므로 손으로 쓴다
        if len(key) <= 4 and " " not in key:
            continue
        # 엔드포인트 URL 한계를 넘는 아주 긴 문단은 건너뛴다(따로 수작업)
        if len(urllib.parse.quote(key)) > 1400:
            continue
        rec = done.get(key)
        if rec and all(rec.get(l) for l in LANGS):
            continue
        todo.append(key)
    return done, todo

def batch(items, limit=3500):
    cur, size = [], 0
    for it in items:
        q = urllib.parse.quote(it)
        if cur and size + len(q) + 12 > limit:
            yield cur
            cur, size = [], 0
        cur.append(it)
        size += len(q) + 12
    if cur:
        yield cur

def translate(chunk, lang):
    qs = "&".join("q=" + urllib.parse.quote(x) for x in chunk)
    url = ("https://clients5.google.com/translate_a/t?client=dict-chrome-ex&sl=ko"
           f"&tl={lang}&{qs}")
    req = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0"})
    for attempt in range(4):
        try:
            raw = urllib.request.urlopen(req, timeout=40).read().decode()
            data = json.loads(raw)
            # 단일 항목이면 문자열 하나로 올 수도 있다
            if isinstance(data, str):
                data = [data]
            flat = []
            for row in data:
                if isinstance(row, list):
                    if len(row) == 1 and isinstance(row[0], str):
                        flat.append(row[0])
                    else:
                        # [[translated, original, ...], ...]
                        flat.append(" ".join(str(x[0]) for x in row if isinstance(x, list) and x))
                elif isinstance(row, str):
                    flat.append(row)
            if len(flat) == len(chunk):
                return flat
            # 개수가 안 맞으면 개별 요청으로 내려간다
            out = []
            for one in chunk:
                try:
                    r = translate([one], lang)
                    out.append(r[0] if r else "")
                except Exception:
                    out.append("")
                time.sleep(0.25)
            return out
        except Exception as e:
            if attempt == 3:
                raise
            time.sleep(1.5 * (attempt + 1))
    return [""] * len(chunk)

def main():
    rows = json.load(open("i18n-missing.json"))
    texts = [r["text"] for r in rows]
    out_path = "i18n-translations.json"
    done, todo = pick(texts, "i18n-missing.json", out_path)
    print(f"total={len(texts)} todo={len(todo)}")
    only = sys.argv[1] if len(sys.argv) > 1 else None
    for lang in LANGS:
        if only and lang != only:
            continue
        chunks = list(batch(todo))
        for i, chunk in enumerate(chunks):
            got = translate(chunk, lang)
            for src, tr in zip(chunk, got):
                done.setdefault(src, {})[lang] = tr
            json.dump(done, open(out_path, "w"), ensure_ascii=False, indent=0)
            print(lang, f"{i+1}/{len(chunks)}", flush=True)
            time.sleep(0.4)
    print("done", len(done))

if __name__ == "__main__":
    main()
