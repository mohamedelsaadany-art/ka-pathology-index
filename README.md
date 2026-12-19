# Kasr Al-Ainy Pathology Index — Dr. Eman Khaled

> **One clean, mobile-first link for every lecture, playlist, revision, practical slide, jar, book, whiteboard, and voice note** from [`@generalpatheman`](https://t.me/generalpatheman) and [`@systmic198`](https://t.me/systmic198).

### [Open the Interactive Module & Lecture Index Website →](https://mohamedelsaadany-art.github.io/ka-pathology-index/)

## At a Glance

| Resource | Count |
| :--- | ---: |
| Curated Module & Lecture Links | **577** |
| YouTube Lectures (titled + durations) | **223** |
| YouTube Playlists Expanded | **16** (195 lectures) |
| Books, Q&A Sheets & PDFs | **234** |
| Practical Slides, Jars & Drills | **99** |
| Revisions & Exam Night Videos | **149** |
| Board Photos | **95** |
| Voice Notes & Audio Records | **242** |

## Browse by Track (Markdown)

- **[Orientation, Study Method & Playlists](docs/orientation.md)** — 30 items · _Start here: module introductions, how to study pathology, how to use the microscope, and all 16 official YouTube playlists._
- **[General Pathology (2nd Year · 208 & 210)](docs/general-pathology.md)** — 72 items · _Complete 2nd-year curriculum: Inflammation, Repair, Disorders of Growth, Neoplasia, Blood Flow, Infections, TB, Bilharziasis & Module 210 CVS._
- **[Systemic Pathology (3rd Year · Module 310)](docs/systemic-pathology.md)** — 62 items · _Organ-system pathology lectures organized by system with paired whiteboards, notes, and cohort tags (2025/26 & 2027)._
- **[Practical Pathology (Slides, Jars & Atlases)](docs/practical.md)** — 99 items · _Histopathology microscope slides, gross pathology jars, data show sessions, case drills, and practical orientation._
- **[Revisions, Crash Courses & Exam Night](docs/revisions.md)** — 149 items · _Rapid reviews, full organ-system revisions, crash courses, MCQ marathons, and latest Dec 2026 exam-night sessions._
- **[Books, Notes, Whiteboards & Q&A Banks](docs/books-files.md)** — 109 items · _Downloadable Telegram PDFs: core books, practical books, whiteboard compilations, atlases, Q&A guides, MCQ banks, and past exams._
- **[Voice Notes, Notices, Zoom Recordings & Extras](docs/community-extras.md)** — 56 items · _Dr. Eman's voice explanations, module schedules, polls, live session links, and master Telegram index posts._

## Official Sources

- **[YouTube: Symphony of Pink & Purple](https://youtube.com/@basicpathologydr.emankhali3617)** (`Dr. Eman Khaled's Official Channel`) — All 16 organized lecture playlists, crash courses, practicals, and exam-night revisions.
- **[Main Pathology Channel](https://t.me/generalpatheman)** (`2nd & 3rd Year · General & Systemic`) — Official channel for lecture links, boards, practicals, books, and announcements.
- **[Systemic Pathology Group](https://t.me/systmic198)** (`3rd Year · Kasr Al-Ainy 198`) — Orientation videos, live Zoom revisions, and 3rd-year module files.
- **[Dr. Eman's Pathology Books](https://t.me/emanbook)** (`Systemic Textbooks & Q&A PDFs`) — Download Dr. Eman's official Systemic Pathology Books (Parts 1–3) & Q&A PDFs.
- **[Exam Night Audio Revisions](https://t.me/pathrecord)** (`Quick Voice Revision Records`) — Audio revision recordings for fast listening before exams.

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

Last synced: `2026-12-19` · Repo: [https://github.com/mohamedelsaadany-art/ka-pathology-index](https://github.com/mohamedelsaadany-art/ka-pathology-index)
