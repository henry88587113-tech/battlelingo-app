# Open Research Collaboration & Data-Sharing Proposal

**BattleLingo · Malmun Click · KoreanClick International Education Institute**

| | |
|---|---|
| **Version** | 1.0 — 2026-12-28 |
| **Data steward / citation lead** | Jueun Kang (강주은) |
| **Provided jointly by** | KoreanClick International Education Institute (코리언클릭 국제교육원) |
| **Landing page** | https://battlelingo.com/research/ · https://malmoonclick.com/research/ |
| **Contact** | henry7113@gmail.com — subject: `[Open Research]` |
| **Dataset licence** | CC BY 4.0 (attribution) |

---

## 1. Purpose of this document

This document explains what data and collaboration we offer to university students, graduate researchers, faculty and independent scholars, and on what terms. It is written so that you can paste it into a thesis proposal, an ethics application, a grant application, or a supervisor email.

We are a small non-profit Korean-language education institute and game-learning platform team. We are opening our anonymized learning-activity statistics and our learning games to researchers **free of charge**, in exchange for nothing more than proper attribution. We hope that studies based on real learning-game data will make both our platforms and the field better.

---

## 2. Who we are

**KoreanClick International Education Institute (코리언클릭 국제교육원)** is a non-profit Korean-language education institute operating a daily online Korean programme and a 2027 cohort (40 learners: 20 beginner, 20 intermediate; one live game-based Zoom class per week plus three guided self-study sessions). It is the direct academy (가맹점) inside the PlayOn Academy platform.

We build and operate six free web apps for Korean and English learning:

| Platform | URL | What it is |
|---|---|---|
| **BattleLingo** | https://battlelingo.com | Korean & English learning battle arena — 1:1, 2:2 and 3:3 real-time team battles, 8 game types (typing, sentence ordering, verb conjugation, fill-in-the-blank, listening, listening dictation, image click, free talk), 25-door escape rooms, 5-game relay, automatic tournament brackets and live casting. |
| **Malmun Click** | https://malmoonclick.com | Korean-learning site — 12 game types, a 32-book textbook library, TOPIK mock exams (24 sets), 1,700 initial-consonant word items, study planner. |
| **PlayOn Academy** | https://henry88587113-tech.github.io/younggo-academy/ | Academy management platform and class-battle rooms (6 courses × 18 games, 1,652 items) used by KoreanClick and partner academies. |
| **PLAY ON 3D** | https://henry88587113-tech.github.io/playon-3d/ | 3D learning worlds and 3D escape rooms. |
| **YoungGo English** | https://younggo.kr | English-learning site — 15 game types, 191 basic verbs (1,320 items), listening textbooks, 20-volume web magazine. |
| **KO-EN Speak** | https://henry88587113-tech.github.io/drive-tikitaka/ | Korean–English speaking-practice app with sentence correction. |

All six apps are free to use. Most of the content is Korean-as-a-second-language or English-as-a-foreign-language practice material written and reviewed by the team (no machine translation).

---

## 3. What we offer researchers

### 3.1 Anonymized aggregate dataset (CC BY 4.0)

*BattleLingo & Malmun Click Open Research Dataset v1* — site × day aggregate activity statistics for all six apps, 2026-12-21 → 2026-12-28 (KST). See §4 and `dataset_dictionary.md`.

- Files: `anonymous_summary_dataset_20261228.csv` (41 site-day rows), `anonymous_site_totals_20261228.csv` (6 site rows), `question_bank_inventory_20261228.csv` (9 rows).
- **No personal data of any kind** — no names, emails, phone numbers, birth dates, faces, accounts, IP addresses, session ids, routes, or per-event rows. Counts and percentages only.
- **No fee, no registration, no licence negotiation** — download and use under CC BY 4.0 with the citation in §8.

### 3.2 Question-bank inventory and content statistics

The inventory files report the size and automated-QA status of the question banks (e.g., **4,661 items** checked by the daily full-QA robot on 2026-12-27 with 0 problems across BattleLingo, YoungGo, Malmun Click and PlayOn Academy; **12,284 multiple-choice items in 110 banks** across five sites audited on 2026-12-24 for answer-position bias). Definitions differ by check — the dictionary explains each figure (§6 of the dictionary) so your methods section can cite the right one.

### 3.3 Access to the platforms for a study

You may use the public apps (free account) in your own class, lab or learner group. If your study needs it, we can:

- provide a short **data-provenance statement** (how the activity log is collected and why it is non-identifiable) for your ethics application;
- point you to the public game catalogue and rules (game types, scoring, round structure) so your protocol describes them accurately;
- discuss **joint study design** (e.g., a class-battle session for your participants) — subject to feasibility and to our student-privacy rules.

We do **not** promise participant recruitment, and any study with human participants remains your own responsibility (consent, ethics review, data protection).

### 3.4 Authorship and output

- You own your study, your manuscript and its authorship. **We do not claim co-authorship** of your paper and **do not require a review or approval of your manuscript**.
- We will happily offer a **factual accuracy check of platform statistics** before you submit (to make sure the numbers and feature descriptions are right) — optional.
- If you wish to acknowledge us: "We thank Jueun Kang and the KoreanClick International Education Institute for providing the anonymized BattleLingo/Malmun Click dataset v1."

---

## 4. Dataset at a glance (snapshot 2026-12-28 07:42 KST)

| Site | Sessions | Visits | Game starts | Game completes | Start rate | Completion rate | Daily QA items (2026-12-27) |
|---|---:|---:|---:|---:|---:|---:|---:|
| BattleLingo | 224 | 219 | 152 | 72 | 29.9% | 47.4% | 1,104 |
| Malmun Click | 270 | 263 | 46 | 19 | 8.5% | 41.3% | 1,294 |
| PlayOn Academy | 87 | 84 | 35 | 23 | 40.2% | 65.7% | 1,732 |
| PLAY ON 3D | 112 | 112 | 16 | 1 | 10.7% | 6.2% | — |
| YoungGo English | 49 | 49 | 49 | 18 | 51.0% | 36.7% | 531 |
| KO-EN Speak | 53 | 51 | 0 | 0 | 0.0% | — | — |
| **All six sites** | **795** | **778** | **298** | **133** | **20.4%** | **44.6%** | **4,661** |

- *Start rate* = sessions with ≥1 game start ÷ sessions. *Completion rate* = game completes ÷ game starts.
- 41 site-day rows cover 2026-12-21 → 2026-12-28; the last day is **partial** (to 07:42 KST).
- 156 internal events (staff/QA) were excluded; 1,979 public events were aggregated.
- **These are pilot-scale numbers.** Please report counts with percentages and do not treat them as representative of all Korean learners.

---

## 5. Terms of use (Open Research Data Terms v1.0)

By downloading or using the dataset you agree to:

1. **Attribution.** Cite the dataset as shown in §8 in any publication, presentation, thesis, report or derived work.
2. **No re-identification and no linkage.** Do not attempt to identify any person, and do not combine the dataset with other data in a way that could identify a person.
3. **Aggregate use.** Analyse the data at the level provided (site-day or site totals). Do not imply the data describe named individuals or use them to make claims about identifiable persons.
4. **No resale.** Do not sell the dataset or a redistribution of it for a fee.
5. **Share derivatives alike.** If you publish a derived dataset, licence it under CC BY 4.0 (or an equivalent open licence) with attribution.
6. **No warranty.** The data are provided "as is", without warranty of accuracy, completeness or fitness for purpose. Findings are your own responsibility; please describe the pilot scale and limitations honestly.
7. **Notify us (optional but welcome).** Tell us when you publish or present work using the data, so we can list it on the research page and keep the data useful.
8. **Our licence and rights.** We license the dataset under CC BY 4.0 and retain the right to publish later versions. The terms do not give co-authorship or editorial control over your work to us, nor us ownership of your publication.
9. **Corrections.** If you find an error in the dataset, please write to us. We will publish a corrected version and record the change.

---

## 6. What we do **not** provide

- Individual-level data, raw event logs, session ids, routes, or timestamps.
- Any personal information about learners, students, teachers, parents or applicants (names, emails, phone numbers, birth dates, faces, grades linked to a person, messages).
- Student survey responses, interview recordings, or private class recordings.
- Any data about minors beyond anonymous aggregate counts.
- Legal, ethics or institutional guarantees — your institution's requirements apply to you.

---

## 7. How to start (4 steps)

1. **Download and read** the dataset and `dataset_dictionary.md`.
2. **Send a short proposal** to **henry7113@gmail.com** with subject `[Open Research]`:
   - your name, affiliation, and supervisor (if any);
   - the research question in 1–2 sentences;
   - which files/variables you will use;
   - your institution and the status of your ethics review (or "exempt: aggregate only");
   - the expected output (term paper, thesis, conference presentation, journal article) and timeline.
3. **We reply within 7 days** with confirmation and, if you ask, a data-provenance statement and the factual details of the platform features you cite.
4. **Do your study.** Send us the citation when you publish (optional), and tell us any correction.

You do not need our permission to use the CC BY 4.0 dataset — the proposal step is only so we can help you with provenance statements, feature descriptions and corrections.

---

## 8. Citation and licence

**Citation (APA 7):**
> Kang, J. (2026). *BattleLingo & Malmun Click Open Research Dataset v1: Anonymized Aggregate Learning-Activity Statistics (2026-12-21 to 2026-12-28, KST)* [Data set]. KoreanClick International Education Institute. https://doi.org/10.5281/zenodo.25700588

**DOI (version v1.0.0):** https://doi.org/10.5281/zenodo.25700588 · **Concept DOI (all versions):** https://doi.org/10.5281/zenodo.25700587 · **Zenodo record:** https://zenodo.org/records/25700588
Archived in CERN Zenodo (public data repository) as a dataset DOI — not a journal publication.

**Licence:** Creative Commons Attribution 4.0 International (CC BY 4.0) — https://creativecommons.org/licenses/by/4.0/

**BibTeX:**
```bibtex
@misc{kang2026battlelingo,
  author       = {Kang, Jueun},
  title        = {BattleLingo \& Malmun Click Open Research Dataset v1:
                  Anonymized Aggregate Learning-Activity Statistics
                  (2026-12-21 to 2026-12-28, KST)},
  year         = {2026},
  publisher    = {KoreanClick International Education Institute},
  doi          = {10.5281/zenodo.25700588},
  url          = {https://doi.org/10.5281/zenodo.25700588},
  note         = {Data set, CC BY 4.0 · Zenodo record: https://zenodo.org/records/25700588}
}
```

---

## Appendix A — Variables in the dataset (quick reference)

| Column | Meaning |
|---|---|
| `date_kst` | KST calendar day (UTC+9). |
| `site` | `battlelingo`, `malmun`, `playon`, `playon3d`, `younggo`, `drive_tikitaka`. |
| `sessions` | Distinct anonymous session tokens with ≥1 event. |
| `visits` | `visit` events (first page view of a session). |
| `game_starts` | `game_start` events (entered a game/escape/battle/3D activity). |
| `game_completes` | `game_complete` events (reached a result screen). |
| `start_rate_pct` | 100 × sessions with ≥1 game_start ÷ sessions. |
| `completion_rate_pct` | 100 × game_completes ÷ game_starts. |
| `login_clicks` / `install_clicks` | Clicks on log-in / app-install buttons (intent, not conversion). |
| `leaves` | `leave` events (page hidden or left). |
| `is_partial_day` | `true` for the snapshot day (2026-12-28, to 07:42 KST). |
| `daily_full_qa_items_20261227` | Items checked by the daily full-QA robot (2026-12-27). |
| `mc_audit_items_20261224` / `mc_audit_banks_20261224` | Multiple-choice items / banks in the 2026-12-24 answer-position audit. |

Full definitions, provenance, verification and limitations: **`dataset_dictionary.md`**.

---

## Appendix B — Research questions this pilot dataset can support (ideas)

1. **Engagement funnel in game-based language learning:** how do start rate and completion rate differ across six game-learning products (battle arena vs. solo game site vs. academy platform vs. 3D worlds)?
2. **Launch-week dynamics:** day-by-day retention of sessions and activity across the first days after a product's public launch (2026-12-21 → 2026-12-28).
3. **Does a tutorial or "one-tap start" change completion?** Platform updates landed during this window (first-question hero button, interactive tutorials); a difference-in-differences style comparison around the change dates is possible with the daily rows.
4. **Mobile vs. desktop behaviour** — requires device breakdown, which is *not* in v1 (see dictionary §8); we can discuss a future aggregate v2 that includes device × day counts.
5. **Content scale as a case study:** the question-bank inventory (4,661 daily-QA items; 12,284 multiple-choice items in 110 banks) can serve as an example of automated item QA in small educational game platforms.
6. **Classroom / academy adoption:** PlayOn Academy's class-battle data as a case of a hagwon (private academy) adopting game-based drills.

If your question needs a variable not in v1, write to us — we can consider adding an aggregate column in the next snapshot if it can be produced without individual data.

---

*Prepared 2026-12-28 (KST) · Version 1.0 · This is a proposal document for researchers; it is not a contract or legal advice.*
