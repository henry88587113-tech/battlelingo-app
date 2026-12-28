# Dataset Dictionary — BattleLingo & Malmun Click Open Research Dataset v1 (2026-12-28)

**Title:** BattleLingo & Malmun Click Open Research Dataset v1 — Anonymized Aggregate Learning-Activity Statistics (2026-12-21 to 2026-12-28, KST)

**Version:** 1.0 (snapshot 0) · **Snapshot taken:** 2026-12-28 07:42:43 +09:00 (Asia/Seoul)

**Data steward / citation lead:** Jueun Kang (강주은)

**Provided jointly by:** KoreanClick International Education Institute (코리언클릭 국제교육원)

**Platforms covered:** BattleLingo (battlelingo.com) · Malmun Click (malmoonclick.com) · PlayOn Academy · PLAY ON 3D · YoungGo English (younggo.kr) · KO-EN Speak

**License:** Creative Commons Attribution 4.0 International (CC BY 4.0) — https://creativecommons.org/licenses/by/4.0/

**Contact:** KoreanClick International Education Institute — Open Research · henry7113@gmail.com

**Public landing page:** https://battlelingo.com/research/ · https://malmoonclick.com/research/

**Zenodo DOI (v1.0.0):** `10.5281/zenodo.25700588` — https://doi.org/10.5281/zenodo.25700588 · **Concept DOI (all versions):** `10.5281/zenodo.25700587` — https://doi.org/10.5281/zenodo.25700587 · **Zenodo record:** https://zenodo.org/records/25700588

---

## 1. Files in this package

| File | Rows | What it is |
|---|---:|---|
| `anonymous_summary_dataset_20261228.csv` | 41 | **Main dataset.** Site × day aggregate counts of anonymous activity events (6 sites, 2026-12-21 → 2026-12-28 KST). |
| `anonymous_site_totals_20261228.csv` | 6 | Whole-period totals per site + question-bank figures measured by the daily QA robot (2026-12-27) and the multiple-choice item audit (2026-12-24). |
| `question_bank_inventory_20261228.csv` | 9 | Question-bank inventory: items checked per site (daily full QA) and multiple-choice items / banks per site (answer-position audit). |
| `dataset_dictionary.md` | — | This document: field definitions, method, ethics, limitations, verification. |
| `OPEN_RESEARCH_PROPOSAL_EN.md` | — | Open Research Collaboration Agreement & Data-Sharing Proposal (English). |
| `PLATFORM_UPLOAD_GUIDE.md` | — | Step-by-step guide (Korean, with copy-paste English text) for registering this dataset on Zenodo, Figshare, Harvard Dataverse, ResearchGate, GitHub, and research communities. |
| `CITATION.cff` | — | Machine-readable citation metadata (GitHub / Zenodo friendly). |
| `LICENSE-CC-BY-4.0.md` | — | Licence note (CC BY 4.0) and conditions of use summary. |
| `RESEARCH_ONEPAGER_JUEUN_KANG.pdf` | — | One-page bilingual (EN/KO) research-openness brief for proposal attachments. |
| `README.md` | — | Package index and quick start. |
| `SHA256SUMS.txt` | — | SHA-256 of every data file at snapshot time. |

SHA-256 of the three CSV files at snapshot time (also in `SHA256SUMS.txt`):

| File | SHA-256 |
|---|---|
| `anonymous_summary_dataset_20261228.csv` | `086386bef1bebd293500694bbafd8b834808e32339d152c6d7b8c33ec9ca0c49` |
| `anonymous_site_totals_20261228.csv` | `0b60168ee88958207a45e35b5e960696d11a5d23d4b259f6203d3133de3670e7` |
| `question_bank_inventory_20261228.csv` | `a7dc9a1389faed7ecbce2c6ef0957dbbc11ea3a1f33e2e1a750df1d7a905cffe` |

> If the dataset is re-snapshotted later, the version (v1.1, v1.2, …) and hashes will change; this dictionary describes **v1.0** only.

---

## 2. Where the numbers come from (provenance and method)

### 2.1 Source records

The dataset is an **aggregation of the platforms' own anonymous activity log**, the Firestore collection `live_activity` in Google Cloud project `playon-academy` (one shared collection for all six web apps; public read access).

Each document in that collection is **one anonymous activity event**: a random session token, site id, event name, device class, route, and timestamp. By design the tracker **never sends** an email, name, phone number, birth date, face/image, IP address, user-agent string, or account id — the collation is documented in the tracker source header (`battlelingo-app/src/lib/liveActivityTracker.js`). A logged-in user's account is **not** attached to the activity event.

### 2.2 What we did to make this dataset (and what we did NOT do)

1. Read all documents of `live_activity` at 2026-12-28 07:42:43 KST (2,135 documents in total).
2. **Removed internal traffic:** 156 documents flagged `is_internal = true` (staff/owner accounts, QA/test accounts, automation) were excluded, leaving **1,979 documents** aggregated. `is_internal` is always kept out of the dataset as a filter, not as a column.
3. Counted events and distinct anonymous session tokens (`sid`) per **(site, KST calendar day)** and per site.
4. Wrote **only counts and percentages**. The dataset contains **no per-event rows, no session ids, no visitor ids, no routes, no timestamps more precise than the date**.

We did **not** estimate, impute, extrapolate, or smooth any value. Every number is a direct count from the snapshot; percentages are simple ratios of those counts. Blank cells mean *not measured / not applicable*, never zero.

### 2.3 Event definitions (as implemented in the tracker)

| Event | Meaning |
|---|---|
| `visit` | A session's first page view on the site that day. |
| `game_start` | The learner entered a game / escape room / battle / 3D room screen (start of a learning activity). |
| `game_complete` | The learner reached a result screen (game finished, escape succeeded, exam result). |
| `login_click` | Click on a log-in button (conversion intent — not a log-in). |
| `install_click` | Click on an app-install / add-to-home-screen button. |
| `leave` | Page hidden / left (the last screen of the session). |

`start_click` and `share_click` events exist only on the KO-EN Speak site (28 and 5 public events in this snapshot) and are **not** included in this dataset; only the six events above are counted.

### 2.4 Processing rules

- **Day boundary:** Asia/Seoul (KST, UTC+9). The `day` field stored by the tracker matches the KST calendar date of the event timestamp (0 mismatches in the snapshot).
- **Session:** the tracker's random per-tab session token. One `sessions` count = number of distinct tokens with at least one included event on that site-day.
- **Internal traffic:** excluded when `is_internal = true`. (See §5 — the flag exists only from 2026-12-27.)
- **Partial day:** the snapshot was taken at 07:42 KST on 2026-12-28, so **2026-12-28 is a partial day** (`is_partial_day = true`). Exclude it or treat it as censored when computing daily rates.
- **Site totals vs. sum of days:** a session that crosses KST midnight is counted on both days in the site × day file but once in the site-total file. That is why the site total `sessions` for Malmun Click (270) and PLAY ON 3D (112) is 1 smaller than the sum of their daily rows (271 and 113). Event counts (visits, starts, completes, clicks) sum exactly.

---

## 3. `anonymous_summary_dataset_20261228.csv` — field dictionary

One row per **(date_kst, site)** with at least one included public event. 41 rows = 6 sites × up to 8 days.

| Column | Type | Description |
|---|---|---|
| `date_kst` | date (YYYY-MM-DD) | Calendar day in Asia/Seoul (UTC+9). |
| `site` | string (enum) | `battlelingo` · `malmun` · `playon` · `playon3d` · `younggo` · `drive_tikitaka` (see §7 for names and URLs). |
| `sessions` | integer | Distinct anonymous session tokens with ≥1 event on this site-day. |
| `visits` | integer | Count of `visit` events (= sessions whose first page view happened that day). |
| `game_starts` | integer | Count of `game_start` events (activity starts; a session can start several games). |
| `game_completes` | integer | Count of `game_complete` events (results reached). |
| `start_rate_pct` | decimal, 1 dp | `100 × (sessions with ≥1 game_start) / sessions`. Share of sessions that actually started a learning activity. Blank if `sessions = 0`. |
| `completion_rate_pct` | decimal, 1 dp | `100 × game_completes / game_starts`. Share of started activities that reached a result screen. Blank if `game_starts = 0`. Can be 100.0 when small N. |
| `login_clicks` | integer | Count of `login_click` events. |
| `install_clicks` | integer | Count of `install_click` events. |
| `leaves` | integer | Count of `leave` events. |
| `is_partial_day` | boolean (`true`/`false`) | `true` only for the snapshot day 2026-12-28 (data up to 07:42 KST). |

> ⚠️ `start_rate_pct` uses **sessions** as the denominator; `completion_rate_pct` uses **game_start events** as the denominator. They answer different questions and must not be combined into one "conversion" figure without stating the denominator.

---

## 4. `anonymous_site_totals_20261228.csv` — field dictionary

One row per site. 6 rows.

| Column | Type | Description |
|---|---|---|
| `site` | string (enum) | Same codes as §3. |
| `site_name` | string | Display name. |
| `public_url` | URL | Public web app address. |
| `observed_from_kst` | date | First day with included activity on this site. |
| `observed_to_kst` | date | Last day with included activity on this site (2026-12-28 = partial snapshot day). |
| `days_observed` | integer | Number of distinct days with ≥1 included event. |
| `sessions` | integer | Distinct anonymous session tokens over the whole period (site-level; see §2.4 about midnight-crossing sessions). |
| `visits` | integer | Sum of `visit` events. |
| `game_starts` | integer | Sum of `game_start` events. |
| `game_completes` | integer | Sum of `game_complete` events. |
| `start_rate_pct` | decimal, 1 dp | `100 × (sessions with ≥1 game_start) / sessions`. |
| `completion_rate_pct` | decimal, 1 dp | `100 × game_completes / game_starts`. Blank if `game_starts = 0`. |
| `login_clicks` | integer | Sum of `login_click` events. |
| `install_clicks` | integer | Sum of `install_click` events. |
| `daily_full_qa_items_20261227` | integer or blank | Number of question-bank items checked by the platform's **daily full QA robot** at 2026-12-27 06:11 KST (all items, 0 problems found). Blank = site not covered by that robot (PLAY ON 3D, KO-EN Speak) or not part of the 4-site daily check. |
| `mc_audit_items_20261224` | integer or blank | Number of **multiple-choice** items counted in the read-only audit of 2026-12-24 22:45 KST (all five game sites; 12,284 items in total). Not the same measure as the daily QA figure — see §6. |
| `mc_audit_banks_20261224` | integer or blank | Number of question-bank records covered by that audit (110 in total). |

---

## 5. `question_bank_inventory_20261228.csv` — field dictionary

One row per (site, check type). 9 rows = 4 daily-QA rows + 5 multiple-choice audit rows.

| Column | Type | Description |
|---|---|---|
| `site` | string (enum) | Site code (§7). |
| `check_type` | string (enum) | `daily_full_qa` — automated daily check of every question bank (answer present, options non-empty, no duplicates, etc.). `mc_answer_position_audit` — read-only research audit that measured where correct answers sit among options (answer-position bias) across all multiple-choice banks. |
| `checked_at_kst` | ISO-8601 datetime | When that check ran. |
| `reported_bank_categories` | integer | For `daily_full_qa`: number of breakdown categories reported by the robot. For `mc_answer_position_audit`: number of question-bank records audited. (Categories are not necessarily disjoint — see `breakdown_reported`.) |
| `items_checked` | integer | Items included in that check. |
| `problems_found` | integer or blank | For `daily_full_qa`: number of problem items flagged (0 = clean). Blank for the audit row (that audit reports findings separately and is not a pass/fail count). |
| `source_commit` | string | Commit hash of the repository snapshot the check ran against (audit row for Malmun Click records the commit sequence during the audit). |
| `breakdown_reported` | text | As reported by the source. For `daily_full_qa` some categories overlap or are subtotals (e.g., PlayOn Academy reports "문제은행(6코스) 1,652 · 방탈출 풀(4코스) 328 · 방탈출 미션 80" while the checked total is 1,732), so **do not sum** this string; use `items_checked`. |

---

## 6. Numbers you will see quoted elsewhere — and what each means

The platforms are actively developed, so several defensible "question count" figures circulate. They use different definitions and different dates; none is wrong, but they are not interchangeable.

| Figure | What it counts | When / source |
|---:|---|---|
| **4,661** | Items checked by the daily full QA robot across 4 sites: BattleLingo 1,104 · YoungGo 531 · Malmun Click 1,294 · PlayOn Academy 1,732. 0 problems. | 2026-12-27 06:11 KST · `bmn-monitor/full-qa.json` (robot re-run of the 2026-12-26 full audit) |
| **12,284** | Multiple-choice items across 5 sites: BattleLingo 832 · Malmun Click 7,711 · YoungGo 999 · PlayOn Academy 2,260 · PLAY ON 3D 482 (110 banks). | 2026-12-24 22:45 KST · read-only answer-position audit (`downloads/audit-all-5-sites-20261224/summary.json`) |
| **10,836** | All Malmun Click game items after the legacy-content migration (12 games, 2026-12-23). Includes items that the daily robot does not walk through. | 2026-12-23 · Malmun Click release note v1.1.32 |
| **10** | Items per game round in a BattleLingo 5-game relay (one round = one game type, 10 questions). | BattleLingo game rule |

---

## 7. Site codes

| `site` | Name | Public URL | What it is |
|---|---|---|---|
| `battlelingo` | BattleLingo | https://battlelingo.com | Korean & English learning battle-game arena (1:1, 2:2, 3:3 real-time team battles, 8 game types, escape rooms, 5-game relay, bracket tournaments, live casting). |
| `malmun` | Malmun Click | https://malmoonclick.com | Korean-learning site (12 games, textbooks, TOPIK mock exams, 2027 KoreanClick programme pages). |
| `playon` | PlayOn Academy | https://henry88587113-tech.github.io/younggo-academy/ | Academy (hagwon) management & class-battle platform; KoreanClick International Education Institute is a direct academy inside it. |
| `playon3d` | PLAY ON 3D | https://henry88587113-tech.github.io/playon-3d/ | 3D learning worlds & 3D escape rooms hub. |
| `younggo` | YoungGo English | https://younggo.kr | English-learning site (15 games, 191 basic verbs, listening textbooks, web magazine). |
| `drive_tikitaka` | KO-EN Speak (drive-tikitaka) | https://henry88587113-tech.github.io/drive-tikitaka/ | Korean–English speaking practice app. |

---

## 8. Privacy and ethics

### What this dataset does **not** contain (verified by automated scan at build time)

- No names, emails, phone numbers, birth dates, addresses, photos or faces.
- No student records, grades linked to a person, survey answers or free-text responses.
- No account ids, email logins, IP addresses, user-agent strings, device ids, or location.
- No session ids (`sid`), visitor ids (`vid`), routes or per-event timestamps.
- No row describes a person. Every row is a count of events over at least one anonymous session.

### Why aggregate counts are not personal data

The activity log is collected by the platforms for their public "real-time visitor" dashboard without any account, cookie-based identifier, or network identifier. The published dataset is a **second-level aggregation** (counts per site-day), and any cell with very small N (the smallest observed cell is 1 session) contains no attribute that could single a person out. Researchers must **not attempt re-identification** or linkage with other data.

### Consent and stewardship

The dataset is published under the name of **Jueun Kang (강주은)** with the joint attribution **KoreanClick International Education Institute (코리언클릭 국제교육원)**, with her explicit consent given on 2026-12-28 under the condition that it contains **zero student personal information** and **anonymized statistics only**.

### Ethics review

The dataset contains no identifiable human-subjects data, so it is normally exempt from IRB review; however, **researchers are responsible for their own institution's ethics determination**. On request we will send a short data-provenance statement (how the data were collected and why they are non-identifiable) for your ethics application.

### Important limitations (please read before analysing)

1. **Small pilot sample.** 8 days (2026-12-21 → 2026-12-28, KST), 1,979 public event documents, 795 sessions across 6 sites. This is an early-stage pilot; treat all rates as descriptive, not generalisable.
2. **Snapshot is partial on the last day** (2026-12-28 up to 07:42 KST, `is_partial_day = true`).
3. **Internal traffic flag exists only from 2026-12-27.** Before that date the tracker blocked automation at write time (headless browsers, QA flags, localhost) but could not flag owner/staff visits; earlier days may therefore include a small amount of staff activity that cannot be separated retroactively.
4. **`is_internal=true` documents (156) were excluded** from this snapshot. They are retained only in the live collection.
5. **Events are capped per session.** The tracker sends at most 20 events per session, so very long sessions are under-counted in `leaves` and later events.
6. **`login_click` / `install_click` are clicks, not conversions.** They are not log-ins or installs.
7. **Site-total sessions vs. sum of days** can differ by 0–1 per site because of midnight-crossing sessions (§2.4).
8. **Question-bank counts come from two different checks on two different dates** (§6) and the daily robot covers 4 of the 6 sites.
9. **No visit-level covariates.** The dataset has no age, country, language, proficiency or device-level columns (device is not exported to keep cells small). Any study of learner characteristics needs its own data collection with consent.
10. **`start_rate_pct` / `completion_rate_pct` at tiny N** can be 0.0 or 100.0 by chance; always report the counts alongside.

---

## 9. Verification performed (2026-12-28)

- Source snapshot: 2,135 documents read; 156 `is_internal = true` excluded; 1,979 included.
- KST day consistency: 0 mismatches between event timestamp (UTC→KST) and stored `day`.
- Site totals vs. daily rows: all event totals equal the sum of daily rows; `sessions` equal for 4 sites and differ by exactly 1 for `malmun` (270 vs 271) and `playon3d` (112 vs 113) — explained by midnight-crossing sessions (§2.4).
- `start_rate_pct` / `completion_rate_pct` recomputed from raw counts for every row.
- Automated personal-data scan of all CSV files (email regex, Korean phone-number regex, session/visitor id prefixes, personal names): **0 matches**.
- Row counts: 41 / 6 / 9 (+1 header each). UTF-8, LF line endings, comma-separated, no quoting ambiguity.
- SHA-256 recorded in §1 and `SHA256SUMS.txt`.

---

## 10. How to cite

> Kang, J. (2026). *BattleLingo & Malmun Click Open Research Dataset v1: Anonymized Aggregate Learning-Activity Statistics (2026-12-21 to 2026-12-28, KST)* [Data set]. KoreanClick International Education Institute. https://doi.org/10.5281/zenodo.25700588

- **DOI (version v1.0.0):** https://doi.org/10.5281/zenodo.25700588 (`10.5281/zenodo.25700588`) · **Concept DOI (all versions):** https://doi.org/10.5281/zenodo.25700587 (`10.5281/zenodo.25700587`) · **Zenodo record:** https://zenodo.org/records/25700588
- Archived in CERN Zenodo (public data repository) as a dataset DOI — not a journal publication. License: CC BY 4.0.

---

## 11. 한국어 요약 (Korean summary)

- **무엇**: 배틀링고·말문클릭 등 6개 학습 게임 사이트의 익명 활동 기록을 **사이트×날짜 집계(숫자만)**로 묶은 v1 데이터셋입니다. 스냅샷 시각 `2026-12-28 07:42:43 KST`.
- **누구 명의**: 대표 연구자/데이터 스튜어드 **강주은 (Jueun Kang)**, 공동 제공 **코리언클릭 국제교육원**. (학생 개인정보 0건·익명 통계만 포함 조건으로 2026-12-28 본인 동의 확인.)
- **무엇이 들었나**: `anonymous_summary_dataset_20261228.csv`(41행: 6개 사이트×8일), `anonymous_site_totals_20261228.csv`(6행), `question_bank_inventory_20261228.csv`(9행: 매일 전 문항 자동검사 `4,661문항`·객관식 문항 전수조사 `12,284문항`).
- **무엇이 없나**: 이름·이메일·전화번호·생년월일·얼굴·계정·IP·위치·세션 ID·방문자 ID·개별 사건 행 **전혀 없음**. 모든 값은 집계 수치.
- **주의**: 8일치 소규모 파일럿, 마지막 날(`2026-12-28`)은 오전 7:42까지의 **부분 집계**, `is_internal` 구분은 `2026-12-27`부터 적용(이전 날짜는 운영진 방문 일부가 섞였을 수 있음), 사이트 합계 세션은 자정을 넘긴 세션 때문에 일별 합보다 0~1 작을 수 있음.
- **집계 규칙**: 내부(`is_internal=true`) 156건 제외 → 공개 1,979건 집계. `시작률 = 게임을 1개 이상 시작한 세션 ÷ 세션`, `완주율 = 완주 이벤트 ÷ 시작 이벤트`.
- **라이선스**: CC BY 4.0 (출처 표시). 인용: `Kang, J. (2026). BattleLingo & Malmun Click Open Research Dataset v1 … KoreanClick International Education Institute.`
- **DOI**: 버전 v1.0.0 `10.5281/zenodo.25700588` (https://doi.org/10.5281/zenodo.25700588) · 대표(Concept) `10.5281/zenodo.25700587` (https://doi.org/10.5281/zenodo.25700587) · Zenodo 공개 기록 https://zenodo.org/records/25700588 — CERN Zenodo 공개 데이터셋 DOI(학술지 논문 등재 아님)
- **문의**: henry7113@gmail.com (코리언클릭 국제교육원 · Open Research)
