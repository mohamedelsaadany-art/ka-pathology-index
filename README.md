# Kasr Al-Ainy Pathology Index — Dr. Eman Khaled

> **One clean, mobile-first link for every lecture, playlist, revision, practical slide, jar, book, whiteboard, and voice note** from [`@generalpatheman`](https://t.me/generalpatheman) and [`@systmic198`](https://t.me/systmic198).

### [Open the Interactive Course Index Website →](https://mohamedelsaadany-art.github.io/ka-pathology-index/)

## At a Glance

| Resource | Count |
| :--- | ---: |
| Curated Course Links | **750** |
| YouTube Lectures (titled + durations) | **223** |
| YouTube Playlists Expanded | **16** (195 lectures) |
| Books, Q&A Sheets & PDFs | **234** |
| Practical Slides, Jars & Drills | **93** |
| Revisions & Exam Night Videos | **77** |
| Board Photos | **95** |
| Voice Notes & Audio Records | **242** |

## Browse by Track (Markdown)

- **[Orientation, Study Method & Playlists](docs/orientation.md)** — 109 items · _Start here: course introductions, how to study pathology, how to use the microscope, and all 16 official YouTube playlists._
- **[General Pathology (2nd Year · 208 & 210)](docs/general-pathology.md)** — 70 items · _Complete 2nd-year curriculum: Inflammation, Repair, Disorders of Growth, Neoplasia, Blood Flow, Infections, TB, Bilharziasis & Module 210 CVS._
- **[Systemic Pathology (3rd Year · Module 310)](docs/systemic-pathology.md)** — 57 items · _Organ-system pathology lectures organized by system with paired whiteboards, notes, and cohort tags (2025/26 & 2027)._
- **[Practical Pathology (Slides, Jars & Atlases)](docs/practical.md)** — 93 items · _Histopathology microscope slides, gross pathology jars, data show sessions, case drills, and practical orientation._
- **[Revisions, Crash Courses & Exam Night](docs/revisions.md)** — 77 items · _Rapid reviews, full organ-system revisions, crash courses, MCQ marathons, and latest Dec 2026 exam-night sessions._
- **[Books, Notes, Whiteboards & Q&A Banks](docs/books-files.md)** — 110 items · _Downloadable Telegram PDFs: core books, practical books, whiteboard compilations, atlases, Q&A guides, MCQ banks, and past exams._
- **[Voice Notes, Notices, Zoom Recordings & Extras](docs/community-extras.md)** — 234 items · _Dr. Eman's voice explanations, course schedules, polls, live session links, and master Telegram index posts._

## Official Sources

- **[@generalpatheman](https://t.me/generalpatheman)** (`@generalpatheman`) — Main public channel: 2nd & 3rd KA General & Systemic Pathology lectures, books, boards, practicals & revisions.
- **[@systmic198](https://t.me/systmic198)** (`@systmic198`) — Systemic Pathology KA 198 group: orientation videos, live Zoom revisions & course files.
- **[YouTube Channel](https://youtube.com/@basicpathologydr.emankhali3617)** (`SYMPHONY OF PINK AND PURPLE`) — Dr. Eman Khaled's official YouTube channel containing all playlists and lecture recordings.
- **[@emanbook](https://t.me/emanbook)** (`@emanbook`) — Sister channel hosting Dr. Eman's Systemic Pathology books & Q&A PDFs.
- **[@pathrecord](https://t.me/pathrecord)** (`@pathrecord`) — Sister channel hosting Exam Night revision audio recordings.

## Privacy & Content Notes

- **Educational resources only:** No student chat archives, Q&A threads, student names, or personal phone numbers are published in this site or repository. Raw scrape files (`data/`) are kept strictly local and gitignored.
- All lectures, notes, books, and explanations belong to **Dr. Eman Khaled** (*Symphony of Pink and Purple*).
- Every attached PDF/document includes its exact filename, file size, and a direct link to the Telegram post where students can download it.

## Updating the Index When New Lectures Are Posted

```bash
# Requires Python 3.11+ with aiohttp, beautifulsoup4, lxml
python scripts/sync.py

# Build & publish updates to GitHub Pages (gh-pages branch)
python scripts/deploy_pages.py
```

An optional GitHub Actions workflow template is included in `docs/github-pages-workflow.yml`.

Last synced: `2026-12-18` · Repo: [https://github.com/mohamedelsaadany-art/ka-pathology-index](https://github.com/mohamedelsaadany-art/ka-pathology-index)
