#!/usr/bin/env python3
"""
Build the structured, verified Pathology Course Catalog and Archive from:
  - data/raw/generalpatheman.json
  - data/raw/systmic198.json
  - data/raw/referenced_telegram.json
  - data/raw/enriched_links.json

Outputs:
  - site/src/data/catalog.json
  - site/src/data/archive.json
"""

from __future__ import annotations

import html as html_mod
import json
import os
import re
from collections import defaultdict
from datetime import datetime, timezone
from pathlib import Path
from typing import Any
from urllib.parse import parse_qs, urlparse

ROOT = Path(__file__).resolve().parent.parent
RAW_DIR = ROOT / "data" / "raw"
OUT_DIR = ROOT / "site" / "src" / "data"
OUT_DIR.mkdir(parents=True, exist_ok=True)

YT_ID_RE = re.compile(r"^[A-Za-z0-9_-]{11}$")
YT_PL_RE = re.compile(r"^[A-Za-z0-9_-]{12,}$")
TG_POST_RE = re.compile(r"https?://(?:t\.me|telegram\.me)/(?:s/)?([A-Za-z0-9_]+)/(\d+)", re.IGNORECASE)

# Known fake auto-linked tokens from Telegram (e.g., "2.is", "Q2.name")
BAD_DOMAINS = {"2.is", "4.is", "5.name", "q2.name", "q2.red", "q3.black"}


def clean_url(url: str) -> str:
    u = html_mod.unescape(url or "").strip()
    u = u.rstrip("»).,;:")
    return u


def is_valid_real_url(url: str) -> bool:
    u = clean_url(url)
    if not u.startswith(("http://", "https://")):
        return False
    if "…" in u or "»" in u:
        return False
    try:
        p = urlparse(u)
        host = p.netloc.lower()
        if not host or host in BAD_DOMAINS:
            return False
        if re.match(r"^(?:q?\d+)\.[a-z]{2,5}$", host):
            return False
        return True
    except Exception:
        return False


def extract_yt_vid(url: str) -> str | None:
    u = clean_url(url)
    try:
        p = urlparse(u)
    except Exception:
        return None
    host = p.netloc.lower().replace("www.", "").replace("m.", "")
    if host == "youtu.be":
        vid = p.path.strip("/").split("/")[0]
        return vid if YT_ID_RE.match(vid) else None
    if host in ("youtube.com", "music.youtube.com", "youtube-nocookie.com"):
        qs = parse_qs(p.query)
        if "v" in qs and YT_ID_RE.match(qs["v"][0]):
            return qs["v"][0]
        parts = [x for x in p.path.split("/") if x]
        if len(parts) >= 2 and parts[0] in ("live", "shorts", "embed", "v") and YT_ID_RE.match(parts[1]):
            return parts[1]
    return None


def extract_yt_pl(url: str) -> str | None:
    u = clean_url(url)
    try:
        p = urlparse(u)
    except Exception:
        return None
    host = p.netloc.lower().replace("www.", "").replace("m.", "")
    if host in ("youtube.com", "music.youtube.com", "youtu.be", "youtube-nocookie.com"):
        qs = parse_qs(p.query)
        if "list" in qs:
            pl = qs["list"][0].strip()
            if YT_PL_RE.match(pl) and not pl.startswith(("RD", "WL", "LL")):
                return pl
    return None


EMANBOOK_TITLES: dict[str, tuple[str, str]] = {
    "46": ("Dr. Eman's Systemic Pathology Book — Part 1 (2027)", "Official 2027 edition of Systemic Pathology textbook, Part 1."),
    "47": ("Dr. Eman's Systemic Pathology Book — Part 2 (2027)", "Official 2027 edition of Systemic Pathology textbook, Part 2."),
    "48": ("Dr. Eman's Systemic Pathology Book — Part 3 (2027)", "Official 2027 edition of Systemic Pathology textbook, Part 3."),
    "43": ("Systemic Pathology Q&A — Respiratory System", "Dedicated Q&A PDF for Respiratory Pathology from Dr. Eman's books channel."),
    "30": ("Dr. Eman's Systemic Pathology Book (2025/26)", "Main Systemic Pathology textbook link from Dr. Eman's books channel."),
    "34": ("Dr. Eman's Systemic Pathology Book (2025/26)", "Systemic Pathology textbook post from Dr. Eman's books channel."),
    "42": ("Dr. Eman's Systemic Pathology Book & Files (2025/26)", "Systemic Pathology book files from Dr. Eman's books channel."),
}

DOC_TITLE_OVERRIDES: dict[str, str] = {
    "img 20261218 060338 913.jpg": "Sites of Lesions in Intestine — Summary Sheet",
    "practical book updated with revision and cases,eman khaled,3rd ka.pdf": "3rd Year Practical Pathology Book (Updated with Revision & Cases)",
    "symphony pink purple general pathology book part 1 ipr .pdf": "Symphony of Pink & Purple — General Pathology Book Part 1 (Print)",
    "symphony of pink & purple general pathology book part 1.pdf": "Symphony of Pink & Purple — General Pathology Book Part 1",
    "symphony of pink & purple general pathology 2.pdf": "Symphony of Pink & Purple — General Pathology Book Part 2",
    "systemic book part 1 colored.pdf": "Systemic Pathology Book — Part 1 (Colored)",
    "ststemic book part 2.colored.pdf": "Systemic Pathology Book — Part 2 (Colored)",
    "general pathology, eman khaled.pdf": "General Pathology Textbook — Dr. Eman Khaled",
    "practical general pathology, 2nd ka, eman khaled1 1 compressed 1.pdf": "2nd Year Practical General Pathology Book (Compressed)",
    "practical general pathology, 2nd ka, eman khaled(1)(1).pdf": "2nd Year Practical General Pathology Book (Full Edition)",
    "practical general pathology, 2nd ka, eman khaled(1).pdf": "2nd Year Practical General Pathology Book",
    "all main lectures whiteboards, dr. eman khaled.pdf": "All Main Lecture Whiteboards (Compiled PDF)",
    "patho 310 mcq py v3.0.pdf": "Pathology 310 Past-Year MCQs — Version 3.0",
    "patho 310 mcq py v2.0.pdf": "Pathology 310 Past-Year MCQs — Version 2.0",
    "pathology 208 mcq by abolmagd.pdf": "Module 208 Pathology MCQs (by Abolmagd)",
    "important for mcq dr.eman.pdf": "Important MCQ Points — Dr. Eman Khaled (Compiled)",
    "points for mcq.pdf": "High-Yield Points for MCQs",
    "pathology revision notes final.pdf": "General Pathology Final Revision Notes (MCQ Points)",
    "microscopic slides,2nd ka, eman khaled.pdf": "2nd Year Microscopic Slides Atlas — Dr. Eman Khaled",
    "resp and git histopathology practical.pdf": "Respiratory & GIT Histopathology Practical Notes",
    "visual aid diagramatic pathology sereies,git.pdf": "Visual Aid Diagrammatic Pathology — GIT Series",
}


def human_channel_name(channel: str) -> str:
    return "Main Pathology Channel" if channel == "generalpatheman" else "Systemic 198 Group"


def clean_doc_title(name: str, caption: str = "") -> str:
    if not name:
        return "Module Document"
    raw_low = re.sub(r"\s+", " ", name.strip().lower().replace("_", " "))
    if raw_low in DOC_TITLE_OVERRIDES:
        return DOC_TITLE_OVERRIDES[raw_low]
    # Generic camera filename like IMG_1234.jpg -> prefer caption!
    if re.match(r"^(?:img|photo|dsc|202\d{5})[\s_-]*\d+", raw_low) and caption:
        return caption[:80].strip()
    t = name.strip()
    t = re.sub(r"\.(?:pdf|pptx|ppt|docx|doc|jpg|jpeg|png)$", "", t, flags=re.IGNORECASE)
    t = re.sub(r"(\s*\(\d+\))+$", "", t)
    t = re.sub(r"[_,]+", " ", t)
    t = re.sub(r"\s+", " ", t).strip()
    return t or "Module Document"


PHONE_LATIN_RE = re.compile(r"(?:\+?20[\s-]?)?01[0125](?:[\s-]?\d){8}\b")
AR_DIGIT_MAP = str.maketrans("٠١٢٣٤٥٦٧٨٩", "0123456789")


def sanitize_pii(text: str) -> str:
    if not text:
        return ""
    s = PHONE_LATIN_RE.sub("[phone removed]", text)
    norm = s.translate(AR_DIGIT_MAP)
    if PHONE_LATIN_RE.search(norm):
        s = re.sub(r"(?:\+?٢٠[\s-]?)?٠١[٠١٢٥](?:[\s-]?[٠-٩]){8}", "[phone removed]", s)
    return s


def safe_author(msg: dict[str, Any]) -> str:
    """Never expose student names in the public catalog."""
    if msg.get("channel") == "generalpatheman" or msg.get("is_dr_eman"):
        return "Dr. Eman Khaled"
    return ""


def is_personal_only_post(txt: str) -> bool:
    """Filter purely personal/family/phone posts out of the public study index."""
    if PHONE_LATIN_RE.search(txt.translate(AR_DIGIT_MAP)):
        return True
    low = txt.lower()
    edu_cues = (
        "lecture", "lec ", "revision", "exam", "mcq", "practical", "jar", "slide", "microscop",
        "book", "pdf", "board", "notes", "question", "define", "enumerate", "discuss",
        "inflammation", "repair", "neoplasia", "tuberculosis", "tb", "bilharz", "blood flow",
        "cvs", "respiratory", "git", "liver", "kidney", "renal", "female", "breast", "bone",
        "skin", "lymphoid", "endocrine", "cns", "module", "208", "210", "310",
        "مراجعه", "مراجعة", "امتحان", "العملي", "النظري", "محاضرة", "محاضرات", "الكتاب",
        "فايل", "سلايد", "جار", "بورد", "جدول", "الموديول", "طريقة المذاكرة", "طريقه المذاكرة",
        "ازاي نراجع", "ازاي نذاكر", "المذاكرة", "مواضيع", "اسئلة", "أسئلة", "اجابة", "إجابة",
    )
    if any(k in low for k in edu_cues):
        return False
    return True


AR_GREETING_RE = re.compile(
    r"^(?:[\s\U0001F300-\U0001FAFF\u2600-\u27BF]+|"
    r"و?\s*عليكم\s+السلام(?:\s+و?\s*رحم[ةه]\s+الله(?:\s+و?\s*بركاته)?)?|"
    r"(?:ال)?سلام\s+عليكم(?:\s+و?\s*رحم[ةه]\s+الله(?:\s+و?\s*بركاته)?)?|"
    r"و?\s*رحم[ةه]\s+الله(?:\s+و?\s*بركاته)?|"
    r"و?\s*بركاته|"
    r"ازيكم|عاملين\s+ايه|يا\s*رب\s+تكون[وا]*\s+بخير|"
    r"مساء\s+الخير|صباح\s+الخير|"
    r"[,،.!:\-–—]+)+",
    re.IGNORECASE,
)

YT_BOILERPLATE_RE = re.compile(
    r"Enjoy the videos and music you love,?\s*upload original content,?\s*and share it all with friends,?\s*family,?\s*and the world on YouTube\.?",
    re.IGNORECASE,
)

TITLE_FIXES: dict[str, str] = {
    "exam night play list": "Exam Night Playlist",
    "quick recordings": "Exam Night Quick Recordings",
    "general pathology 2026": "General Pathology 2026",
    "systemic pathology 198 ka": "Systemic Pathology 198 KA",
    "general pathology crash course 2026": "General Pathology Crash Course 2026",
    "practical general pathology 2025": "Practical General Pathology 2025",
    "aneurysm": "Aneurysm",
    "atherosclerosis": "Atherosclerosis",
    "how to use microscope for histopathology exam": "How to Use the Microscope for Histopathology Exam",
    "208 eom revision": "208 EOM Revision",
    "lung infections part 1": "Lung Infections — Part 1",
    "lung infections part 2": "Lung Infections — Part 2",
    "obstructive pulmonary diseases": "Obstructive Pulmonary Diseases",
    "exam night mcq revision, bone, joint, endocrine, lymphoid, cns": "Exam Night MCQ Revision — Bone, Joint, Endocrine, Lymphoid & CNS",
    "exam night mcq revision, female, breast, skin and soft tissue": "Exam Night MCQ Revision — Female, Breast, Skin & Soft Tissue",
    "microscopic slides mind maps": "Microscopic Slides Mind Maps",
    "microscopic slides 208 eman khaled": "Microscopic Slides 208 — Dr. Eman Khaled",
    "last updated practical general and cvs eman khaled 11 2 compressed": "Practical General & CVS Book — Updated (Compressed)",
    "last updated practical general and cvs eman khaled": "Practical General & CVS Book — Updated (Full)",
    "git microscope revision": "GIT Microscope Revision",
    "git quick exam night revision": "GIT Quick Exam Night Revision",
    "respiratory microscope revision": "Respiratory Microscope Revision",
    "respiratory quick night exam revision to the point": "Respiratory Quick Exam Night Revision",
}


def normalize_title_case(title: str) -> str:
    t = re.sub(r"\s+", " ", (title or "").strip())
    low = t.lower()
    if low in TITLE_FIXES:
        return TITLE_FIXES[low]
    # Clean common stray typos in lowercase titles
    if t and t[0].islower() and not re.search(r"[\u0600-\u06FF]", t):
        t = t[0].upper() + t[1:]
    t = re.sub(r"\bPlay List\b", "Playlist", t)
    t = re.sub(r"\bmcq\b", "MCQ", t, flags=re.IGNORECASE)
    t = re.sub(r"\bcns\b", "CNS", t, flags=re.IGNORECASE)
    t = re.sub(r"\bgit\b", "GIT", t, flags=re.IGNORECASE)
    t = re.sub(r"\bcvs\b", "CVS", t, flags=re.IGNORECASE)
    return t


def strip_arabic_greeting(text: str) -> str:
    s = (text or "").strip()
    s = YT_BOILERPLATE_RE.sub("", s).strip()
    for _ in range(6):
        ns = AR_GREETING_RE.sub("", s).strip()
        if ns == s:
            break
        s = ns
    return s


NEIGHBOR_TOPICS: list[tuple[str, str]] = [
    (r"\b(respiratory|resp|lung|pleura|pulmonary|atelectasis)\b|رسب|صدر|رئة", "Respiratory"),
    (r"\b(git|intestin\w*|stomach|colon|esophag\w*|ulcer|crohn|colitis)\b|جهاز\s*هضمي|معد[ةه]", "GIT"),
    (r"\b(liver|hepat\w*|pancrea\w*|biliar\w*|cirrhosis|gall\s*bladder)\b|كبد", "Liver & Hepatobiliary"),
    (r"\b(urinary|bladder|male|prostat\w*|testi\w*)\b|مثان[ةه]", "Urinary & Male"),
    (r"\b(kidney|renal|glomerul\w*|nephr\w*)\b|كل[ىي]", "Kidney & Renal"),
    (r"\b(breast|mammary|carcinoma\s+of\s+breast)\b|ثدي", "Breast Pathology"),
    (r"\b(female|uter\w*|ovar\w*|cervi\w*|endometr\w*|placenta)\b|فيمل|الفيميل|رحم|مبيض", "Female Pathology"),
    (r"\b(skin|soft\s*tissue|melanoma|sarcoma)\b|جلد", "Skin & Soft Tissue"),
    (r"\b(bone|joint\w*|msk|oste\w*|arthrit\w*)\b|عظم|مفاصل", "Bone & Joints"),
    (r"\b(lymph\w*|endocrin\w*|cns|thyroid|pituitary|adrenal|brain)\b|غدد|مخ", "Lymphoid, Endocrine & CNS"),
    (r"\b(neoplas\w*|tumor\w*|tumour\w*|cancer|carcinoma)\b|اورام|أورام", "Neoplasia"),
    (r"\b(inflamm\w*|repair|healing|granuloma|abscess)\b|التهاب", "Inflammation & Repair"),
    (r"\b(cvs|heart|cardiac|athero\w*|aneurysm|myocard\w*)\b|قلب", "CVS"),
    (r"\b(slide\w*|jar\w*|microscop\w*|practical|histo\w*)\b|عملي|سلايد|جار", "Practical"),
    (r"\b(exam\s*night|quick\s*record\w*|revision|crash\s*course)\b|مراجع[ةه]|امتحان", "Exam Night Revision"),
]


def infer_neighbor_topic(by_id: dict[int, dict[str, Any]], msg: dict[str, Any], media_kind: str) -> str:
    mid = msg.get("id")
    mdate = (msg.get("date") or "")[:10]
    ch_tag = "GP" if msg.get("channel") == "generalpatheman" else "SY"
    fallback = f"Dr. Eman {media_kind} ({ch_tag} #{mid})"
    if not isinstance(mid, int) or not mdate:
        return fallback
    blob_parts: list[str] = []
    for delta in (-1, 1, -2, 2, -3, 3):
        nb = by_id.get(mid + delta)
        if not nb or (nb.get("date") or "")[:10] != mdate:
            continue
        if nb.get("media_type") == "service":
            continue
        raw = (nb.get("text") or "").strip()
        if not raw or "pinned «" in raw:
            continue
        blob_parts.append(raw)
    combined = " ".join(blob_parts).lower()
    if combined:
        for pat, label in NEIGHBOR_TOPICS:
            if re.search(pat, combined, re.IGNORECASE):
                return f"{label} — {media_kind} (#{mid})"
    return fallback


def compact_snippet(text: str, limit: int = 240) -> str:
    if not text:
        return ""
    text = sanitize_pii(text)
    lines = [ln.strip() for ln in text.splitlines() if ln.strip() and not re.match(r"^https?://\S+$", ln.strip())]
    s = " ".join(lines)
    s = re.sub(r"\s+", " ", s).strip()
    s = strip_arabic_greeting(s)
    if len(s) > limit:
        s = s[: limit - 1].rstrip() + "…"
    return s


def is_chatter(msg: dict[str, Any]) -> bool:
    if msg.get("channel") == "generalpatheman":
        return False
    if msg.get("is_dr_eman"):
        return False
    if msg.get("document") or msg.get("links") or msg.get("media_type") in ("video", "voice", "photo", "poll"):
        return False
    txt = (msg.get("text") or "").strip()
    if not txt:
        return True
    # Short thank-you / greeting / emoji-only chatter in @systmic198
    clean_alpha = re.sub(r"[^\w\u0600-\u06FF]+", " ", txt).strip()
    if len(clean_alpha) <= 18:
        return True
    chatter_words = (
        "شكرا", "شكراً", "جزاك", "جزاكم", "ربنا", "امين", "آمين", "تسلم", "تسلمي",
        "الحمدلله", "الحمد لله", "صباح", "مساء", "سلام عليكم", "وعليكم", "تمام",
        "حاضر", "شكرا لحضرتك", "thank", "thanks", "ok", "okay", "done", "amen",
        "ya rab", "يارب", "ماشي", "اوك", "طيب", "انا كمان", "فعلا", "صح", "لأ",
        "مبروك", "الف مبروك", "كل سنه", "وانت طيب", "بالتوفيق", "فرحت",
    )
    low = clean_alpha.lower()
    if len(clean_alpha) <= 45 and any(w in low for w in chatter_words) and "?" not in txt and "؟" not in txt:
        return True
    return False


# ---------------------------------------------------------------------------
# Curriculum Taxonomy (100% grounded in Dr. Eman Khaled's real channels)
# ---------------------------------------------------------------------------
TRACK_DEFS = [
    {
        "id": "orientation",
        "title": "Orientation, Study Method & Playlists",
        "short_title": "Orientation & Playlists",
        "description": "Start here: module introductions, how to study pathology, how to use the microscope, and all 16 official YouTube playlists.",
        "icon": "compass",
        "modules": [
            ("module-orientation", "Module Orientation & Study Guides", "Orientation", "310 Systemic 2027 orientation videos, study roadmaps, microscope guide, and case-solving tips."),
            ("playlists", "Official YouTube Playlists (All 16)", "All 16 Playlists", "Complete ordered playlists from SYMPHONY OF PINK AND PURPLE — expand any playlist to jump to an exact lecture."),
        ],
    },
    {
        "id": "general-pathology",
        "title": "General Pathology (2nd Year · 208 & 210)",
        "short_title": "General Pathology",
        "description": "Complete 2nd-year curriculum: Inflammation, Repair, Disorders of Growth, Neoplasia, Blood Flow, Infections, TB, Bilharziasis & Module 210 CVS.",
        "icon": "activity",
        "modules": [
            ("inflammation-repair", "Inflammation & Repair", "Inflammation & Repair", "2026 & 2025 lectures on acute/chronic inflammation, mediators, healing, repair, and bone fractures."),
            ("growth-neoplasia", "Disorders of Growth & Neoplasia", "Growth & Neoplasia", "Cell growth disorders and the complete 9-lecture 2026 Neoplasia series, diagrams, and Google Drive backups."),
            ("blood-flow", "Disorders of Blood Flow (Hemodynamics)", "Blood Flow", "Hyperemia, congestion, edema, thrombosis, embolism, ischemia, infarction, and gangrene."),
            ("infections-nutrition", "Infections, TB, Bilharziasis & Techniques", "Infections & TB", "Introduction to infection, tuberculosis, bilharziasis, viral/fungal, syphilis, leprosy, filariasis, nutrition, and lab techniques."),
            ("cell-injury-cvs", "Cell Injury & Module 210 CVS", "Cell Injury & CVS", "Cell injury, accumulation, blood vessels, atherosclerosis, aneurysm, RHD, endocarditis, valvular diseases, and MI."),
        ],
    },
    {
        "id": "systemic-pathology",
        "title": "Systemic Pathology (3rd Year · Module 310)",
        "short_title": "Systemic Pathology",
        "description": "Organ-system pathology lectures organized by system with paired whiteboards, notes, and cohort tags (2025/26 & 2027).",
        "icon": "stethoscope",
        "modules": [
            ("respiratory", "Respiratory System", "Respiratory", "Lung infections, obstructive & restrictive diseases, lung cancer, pleura, atelectasis, and URT."),
            ("git", "Gastrointestinal Tract (GIT)", "GIT", "Oral cavity, esophagus, stomach, intestinal infections/IO, Hirschsprung, IBD, colon cancer, and appendicitis."),
            ("hepatobiliary", "Liver, Gallbladder & Pancreas", "Liver & Pancreas", "Viral hepatitis, cirrhosis, liver cell failure, portal hypertension, liver tumors, gallbladder, pancreas, and peritoneum."),
            ("renal-gu", "Renal, Urinary Bladder & Male Genital", "Kidney & GU", "Glomerulonephritis, nephritic & nephrotic syndromes, tubulointerstitial diseases, renal tumors/failure, UB, and male genital."),
            ("female-breast", "Female Genital Tract & Breast", "Female & Breast", "Cervix, endometrium, myometrium, ovary, pregnancy disorders, vulva/vagina, and breast pathology."),
            ("skin-msk", "Skin, Soft Tissue, Bone & Joints", "Skin & MSK", "Cutaneous pathology, soft tissue tumors, bone lesions, and joint diseases with paired whiteboards."),
            ("mcq-chapters", "Lymphoid, Endocrine & CNS (MCQ Chapters)", "Lymphoid / Endo / CNS", "The three MCQ chapters plus updated CNS tumors classification."),
        ],
    },
    {
        "id": "practical",
        "title": "Practical Pathology (Slides, Jars & Atlases)",
        "short_title": "Practical",
        "description": "Histopathology microscope slides, gross pathology jars, data show sessions, case drills, and practical orientation.",
        "icon": "microscope",
        "modules": [
            ("systemic-practical", "Systemic Practical — Slides & Jars (3rd Year)", "Systemic Slides & Jars", "Organ-system histopathology slides, microscope revisions, and jar sessions for Module 310."),
            ("general-practical", "General & CVS Practical (2nd Year)", "General & CVS", "2026 & 2025 general pathology & CVS microscope slides, jars, data show, and final practical revisions."),
            ("practical-cases", "Practical Case Drills & Specimen Photos", "Case Drills", "Interactive jar/slide quiz questions and annotated model answers."),
        ],
    },
    {
        "id": "revisions",
        "title": "Revisions, Crash Courses & Exam Night",
        "short_title": "Revisions & Exam Night",
        "description": "Rapid reviews, full organ-system revisions, crash courses, MCQ marathons, and latest Dec 2026 exam-night sessions.",
        "icon": "flame",
        "modules": [
            ("exam-night", "Exam Night Quick Revisions & MCQ Lives", "Exam Night", "High-yield night-before videos, quick recordings, and live Dec 2026 MCQ revision sessions."),
            ("systemic-revisions", "Systemic Full Revisions & Crash Courses", "Systemic Revisions", "2027 Respiratory revisions (P1 & P2 + boards), Full Revisions per system, and Crash Courses."),
            ("general-revisions", "General & Module 210 Revisions & Crash Courses", "General Revisions", "MCQ revision marathons, neoplasia/blood flow rapid reviews, Module 210 revisions, and daily written revision packs."),
        ],
    },
    {
        "id": "books-files",
        "title": "Books, Notes, Whiteboards & Q&A Banks",
        "short_title": "Books & Q&A Files",
        "description": "Downloadable Telegram PDFs: core books, practical books, whiteboard compilations, atlases, Q&A guides, MCQ banks, and past exams.",
        "icon": "book",
        "modules": [
            ("textbooks", "Core Textbooks & Practical Books", "Textbooks", "General Pathology, Systemic Parts 1–3, and Practical Books (2nd & 3rd Year)."),
            ("whiteboards-atlases", "Whiteboards, Diagrams & Atlases", "Boards & Atlases", "All Main Lectures WhiteBoards PDF, Neoplasia diagrams, Nephropathology & Demonstrative atlases, and lecture boards."),
            ("qa-exams", "Q&A Guides, Case Keywords, MCQs & Exams", "Q&A & Past Exams", "Chapter Q&A PDFs, Patho 310 MCQ PY V2/V3 + Drive answers, Final Exam PDFs, and Abolmagd MCQ."),
        ],
    },
    {
        "id": "community-extras",
        "title": "Voice Notes, Notices, Zoom Recordings & Extras",
        "short_title": "Voices & Notices",
        "description": "Dr. Eman's voice explanations, module schedules, polls, live session links, and master Telegram index posts.",
        "icon": "calendar",
        "modules": [
            ("master-indexes", "Master Telegram Index Posts", "Master Indexes", "Pinned overview posts from @generalpatheman (GP #2085, #1515, #868, #623, #263)."),
            ("voice-notes", "Voice Explanations & Guidance Notes", "Voice Notes", "Dr. Eman's lecture/revision voice notes and audio recordings from both channels."),
            ("schedules-notices", "Schedules, Polls, Zoom & External Links", "Schedules & Links", "Study plans, exam schedules, channel polls, Discord/Forms, Zoom recordings, and community notices."),
        ],
    },
]

# Build lookup from module_id -> track_id
MOD_TO_TRACK = {}
for tr in TRACK_DEFS:
    for mid, *_ in tr["modules"]:
        MOD_TO_TRACK[mid] = tr["id"]


def classify_text_to_module(text: str, is_doc: bool = False, is_yt: bool = False, is_voice: bool = False) -> tuple[str, str, str]:
    """
    Returns (module_id, resource_type, section_title) based strictly on real title/text cues.
    Order matters: organ-specific systemic keywords override generic 'infection'/'revision'.
    """
    low = (text or "").lower()

    # 1. Specific exam night / quick revision cues
    if any(k in low for k in ("exam night", "quick exam", "night revision", "quick night", "exam night mcq", "pre final exam", "last pre final")):
        if "practical" in low:
            return ("general-practical" if any(x in low for x in ("general", "cvs")) else "systemic-practical"), "exam_night", "Exam Night Practical"
        return "exam-night", "exam_night", "Exam Night & Quick Revisions"

    # 2. Practical cues (non-document videos/links)
    is_practical_word = any(k in low for k in ("practical", "histopath", "microscop", "jar", "jars", "data show", "datashow", "slide", "slides", "histo"))
    if is_practical_word and not is_doc:
        if any(k in low for k in ("orientation", "how to use microscope")):
            return "module-orientation", "orientation", "Practical Orientation & Microscope Basics"
        if any(k in low for k in ("208", "210", "general", "second year", "2nd year", "cvs")):
            sec = "Jars (Gross)" if "jar" in low else ("Microscope Slides & Data Show" if any(x in low for x in ("microscop", "slide", "data show", "datashow", "histo")) else "General & CVS Practical Revisions")
            return "general-practical", ("jars" if "jar" in low else "slides" if any(x in low for x in ("microscop", "slide", "histo")) else "practical"), sec
        sec = "Systemic Practical Revisions & Crash Courses" if any(x in low for x in ("revision", "crash", "q&a")) else (
            "Respiratory Practical" if "resp" in low else
            "GIT & Liver Practical" if any(x in low for x in ("git", "liver")) else
            "Kidney & Genitourinary Practical" if any(x in low for x in ("kidney", "renal", "gu", "genitourinary")) else
            "Female & Breast Practical" if any(x in low for x in ("female", "breast")) else
            "Skin, Soft Tissue, Bone, Lymphoid, CNS & Endocrine" if any(x in low for x in ("skin", "soft", "bone", "lymph", "cns", "endo")) else
            "Systemic Practical Sessions"
        )
        rtype = "jars" if ("jar" in low and "histo" not in low and "microscop" not in low) else ("slides" if any(x in low for x in ("microscop", "histo", "slide")) else "practical")
        return "systemic-practical", rtype, sec

    # 3. Documents classification
    if is_doc:
        if "جدول" in text or "schedule" in low:
            return "schedules-notices", "pdf", "Schedule & Module PDFs"
        if "pneumonia" in low or "resp" in low and "q&a" not in low and "question" not in low and "practical" not in low and "histopath" not in low:
            return "respiratory", "pdf", "Respiratory Handouts & Notes"
        if "intestin" in low or "sites of lesions" in low:
            return "git", "pdf", "GIT Summary Diagrams & Notes"
        if any(k in low for k in ("q&a", "q & a", "mcq", "question", "exam", "final exam", "case keyword", "cases keyword", "important point", "revision notes final", "points for mcq", "important for mcq")):
            if any(k in low for k in ("general", "208", "repair", "inflammation", "growth", "neoplasia", "bilharz", "nutrition", "cvs", "vascular")):
                return "qa-exams", "pdf", "General & Module 210 Q&A, MCQs & Exams"
            return "qa-exams", "pdf", "Systemic Q&A, Past Papers & MCQs"
        if any(k in low for k in ("whiteboard", "board", "atlas", "diagram", "visual aid")):
            return "whiteboards-atlases", "board", "Compiled Whiteboards, Diagrams & Atlases"
        if any(k in low for k in ("practical book", "practical general", "resp and git histopath", "microscopic slides")):
            return "textbooks", "book", "Practical Books & Slide Guides"
        if any(k in low for k in ("symphony", "general pathology, eman", "systemic book", "ststemic book", "heart 1", "blood vessels", "tuberculosis", "repair.pdf", "introduction to infection", "cardiomyopathy", "updated cns")):
            if "updated cns" in low:
                return "mcq-chapters", "pdf", "CNS Tumor Classification Updates"
            if any(k in low for k in ("heart", "blood vessels", "cardiomyopathy")):
                return "cell-injury-cvs", "pdf", "CVS Notes & Chapters"
            if any(k in low for k in ("tuberculosis", "infection", "repair.pdf")):
                return "textbooks", "pdf", "Chapter Notes & Handouts"
            return "textbooks", "book", "Core Textbooks (General & Systemic)"
        if "day " in low and "revision" in low:
            return "general-revisions", "pdf", "Daily Written Revision PDFs"
        if "techniques" in low:
            return "infections-nutrition", "pdf", "Techniques in Pathology"
        if any(k in low for k in ("tb", "tuberculosis")):
            return "infections-nutrition", "pdf", "Tuberculosis Notes"
        if any(k in low for k in ("liver", "hepat", "cirrhosis", "pancreas")):
            return "hepatobiliary", "pdf", "Liver & Pancreas Notes"
        if any(k in low for k in ("kidney", "renal", "nephro")):
            return "renal-gu", "pdf", "Renal Notes"
        if any(k in low for k in ("female", "breast", "ovary", "uterus")):
            return "female-breast", "pdf", "Female & Breast Notes"
        if any(k in low for k in ("skin", "soft tissue", "bone", "joint")):
            return "skin-msk", "pdf", "Skin & MSK Notes"
        if any(k in low for k in ("lymph", "endocrin", "cns")):
            return "mcq-chapters", "pdf", "Lymphoid, Endocrine & CNS Notes"
        return "qa-exams", "pdf", "Additional Module Documents & Handouts"

    # 4. Orientation / case-solving
    if any(k in low for k in ("orientation", "study method", "how to solve a case", "how to use microscope")):
        return "module-orientation", "orientation", "Orientation & Study Skills"

    # 5. Full revisions & crash courses
    is_rev = any(k in low for k in ("revision", "crash course", "crash 1", "crash 2", "bubble", "final revision", "mcq solving", "cases revision"))
    if is_rev:
        if any(k in low for k in ("resp", "git", "liver", "kidney", "renal", "female", "breast", "skin", "soft tissue", "bone", "joint", "endocrine", "lymphoid", "cns", "systemic", "ub,", "male,")):
            return "systemic-revisions", "revision", (
                "Respiratory Revisions (2027 & Archive)" if "resp" in low else
                "GIT, Liver & Pancreas Revisions" if any(x in low for x in ("git", "liver", "pancreas")) else
                "Renal, Female & Breast Revisions" if any(x in low for x in ("kidney", "renal", "female", "breast")) else
                "Full Systemic & Multi-System Crash Courses"
            )
        if any(k in low for k in ("inflammation", "repair", "neoplasia", "blood flow", "gangrene", "ischemia", "infarction", "hyperemia", "congestion", "edema", "thrombosis", "general", "208", "210", "mcq", "bilharz", "cell injury", "cases revision")):
            return "general-revisions", "revision", (
                "General MCQ & Final Revisions" if any(x in low for x in ("mcq", "final revision", "208", "210", "cases revision")) else
                "Chapter Rapid Revisions & Crash Courses"
            )

    # 6. Check ORGAN-SPECIFIC Systemic Pathology BEFORE generic 'infection'/'tumor' words!
    if any(k in low for k in ("respiratory", "lung ", "lung,", "lung tumors", "lung infections", "obstructive pulmonary", "restrictive lung", "pleura", "bronch", "emphysema", "pneumocon", "urt", "nasophar", "laryng", "pneumonia")):
        return "respiratory", ("voice" if is_voice else "youtube" if is_yt else "link"), "Respiratory Pathology Lectures"
    if any(k in low for k in ("git ", "git,", "oral cavity", "tongue", "salivary", "esophagus", "stomach", "intestinal", "intestine", "hirschsprung", "megacolon", "colon ", "ibd", "appendic", "malabsorption")):
        return "git", ("voice" if is_voice else "youtube" if is_yt else "link"), "GIT Pathology Lectures"
    if any(k in low for k in ("liver", "hepat", "cirrhosis", "gall bladder", "gallbladder", "pancreas", "periton")):
        return "hepatobiliary", ("voice" if is_voice else "youtube" if is_yt else "link"), "Liver, Gallbladder & Pancreas"
    if any(k in low for k in ("kidney", "renal", "gn,", "gn ", "nephritic", "nephrotic", "tubulointerstitial", "urinary bladder", "ub ", "male genital", "prostat", "testis")):
        return "renal-gu", ("voice" if is_voice else "youtube" if is_yt else "link"), "Kidney, Urinary Bladder & Male Genital"
    if any(k in low for k in ("female", "cervix", "endometr", "ovary", "pregnancy", "placenta", "myometrium", "vulva", "vagina", "aub", "puerperal", "breast")):
        return "female-breast", ("voice" if is_voice else "youtube" if is_yt else "link"), "Breast Pathology" if "breast" in low else "Female Genital Tract"
    if any(k in low for k in ("skin", "soft tissue", "bone 1", "bone 2", "bone,", "bone ", "joints 1", "joints 2", "joint")) or low.strip() == "bone":
        if "fracture" not in low:
            return "skin-msk", ("voice" if is_voice else "youtube" if is_yt else "link"), (
                "Skin & Soft Tissue" if any(x in low for x in ("skin", "soft")) else "Bone & Joints"
            )
    if any(k in low for k in ("lymphoid", "endocrine", "cns", "thyroid", "adrenal", "pituitary", "brain", "leukemia", "lymphoma")):
        return "mcq-chapters", ("voice" if is_voice else "youtube" if is_yt else "link"), (
            "Lymphoid Pathology" if "lymph" in low else "Endocrine Pathology" if "endo" in low else "CNS Pathology"
        )

    # 7. Specific General Pathology chapters (TB/Bilharziasis BEFORE generic Inflammation!)
    if any(k in low for k in ("tuberculosis", " tb ", "tb ", "bilharz", "viral", "fungal", "actinomyc", "syphilis", "leprosy", "filariasis", "nutrition", "infection", "septicemia", "pyaemia", "toxemia", "techniques")):
        return "infections-nutrition", ("voice" if is_voice else "youtube" if is_yt else "link"), (
            "Tuberculosis (TB)" if ("tuberculosis" in low or "tb" in low.split()) else
            "Bilharziasis" if "bilharz" in low else
            "Techniques in Pathology" if "technique" in low else
            "Infections & Nutrition"
        )
    if any(k in low for k in ("inflammation", "repair", "wound healing", "fracture")):
        return "inflammation-repair", ("voice" if is_voice else "youtube" if is_yt else "link"), (
            "Inflammation (2026 & 2025)" if "inflammation" in low else "Healing & Repair"
        )
    if any(k in low for k in ("neoplasia", "disorders of growth", "tumor", "tumors", "carcinoma", "sarcoma", "teratoma", "epidemiology of cancer", "carcinogen", "spread of malignant")):
        return "growth-neoplasia", ("voice" if is_voice else "youtube" if is_yt else "link"), (
            "Disorders of Growth" if "growth" in low else "Neoplasia Lectures (2026, 2025 & Drive)"
        )
    if any(k in low for k in ("cell injury", "accumulation", "cvs", "cardio", "atherosclerosis", "aneurysm", "rhd", "rheumatic", "valvular", "ihd", "myocardial", "endocarditis", "blood vessels", "blood 1", "hypertension")):
        return "cell-injury-cvs", ("voice" if is_voice else "youtube" if is_yt else "link"), (
            "Cell Injury & Accumulation" if any(x in low for x in ("cell injury", "accumulation")) else "Module 210 — CVS Lectures"
        )
    if any(k in low for k in ("blood flow", "hyperemia", "congestion", "edema", "thrombosis", "embolism", "ischemia", "infarction", "gangrene", "circulatory")):
        return "blood-flow", ("voice" if is_voice else "youtube" if is_yt else "link"), "Disorders of Blood Flow"

    if is_voice:
        return "voice-notes", "voice", "Voice Notes & Audio Guidance"
    return "schedules-notices", "announcement", "Announcements & Extras"


def infer_cohort(text: str, date_iso: str) -> str:
    low = (text or "").lower()
    if "2027" in low or "310 systemic" in low:
        return "2027 (KA 198)"
    if "2026" in low or "25/26" in low or "25-26" in low or "2025/26" in low:
        return "2025/26"
    if "2025" in low or "24-25" in low or "24/25" in low:
        return "2024/25"
    if "2023/24" in low or "2023/2024" in low:
        return "2023/24"
    if "2022/23" in low or "2023" in low:
        return "2022/23"
    if "2020" in low:
        return "2020"
    if date_iso.startswith("2026-09") or date_iso.startswith("2026-10") or date_iso.startswith("2026-11") or date_iso.startswith("2026-12"):
        return "2026/27"
    if date_iso.startswith("2026"):
        return "2026"
    if date_iso.startswith("2025"):
        return "2025"
    return ""


def make_tags(title: str, note: str, rtype: str, cohort: str) -> list[str]:
    low = f"{title} {note}".lower()
    tags: list[str] = []
    if cohort:
        tags.append(cohort)
    keyword_tags = [
        ("208", "Module 208"),
        ("210", "Module 210"),
        ("310", "Module 310"),
        ("mcq", "MCQ"),
        ("written", "Written"),
        ("case", "Cases"),
        ("board", "Board"),
        ("jar", "Jars"),
        ("microscop", "Slides"),
        ("crash", "Crash Course"),
        ("revision", "Revision"),
        ("exam night", "Exam Night"),
        ("updated", "Updated"),
        ("atlas", "Atlas"),
    ]
    for k, label in keyword_tags:
        if k in low and label not in tags:
            tags.append(label)
    return tags[:6]


def main() -> None:
    os.environ.setdefault("PYTHONUTF8", "1")
    gp = json.loads((RAW_DIR / "generalpatheman.json").read_text(encoding="utf-8"))
    sy = json.loads((RAW_DIR / "systmic198.json").read_text(encoding="utf-8"))
    refs = json.loads((RAW_DIR / "referenced_telegram.json").read_text(encoding="utf-8"))
    enr = json.loads((RAW_DIR / "enriched_links.json").read_text(encoding="utf-8"))

    gp_by_id = {m["id"]: m for m in gp}
    sy_by_id = {m["id"]: m for m in sy}
    yt_videos = enr["youtube_videos"]
    yt_playlists = enr["youtube_playlists"]
    ext_links = enr["external_links"]

    # Map YouTube video IDs -> companion links & context extracted from master indexes
    yt_companions: dict[str, list[dict[str, str]]] = defaultdict(list)
    yt_context_hints: dict[str, list[str]] = defaultdict(list)

    def add_comp(vid: str, label: str, url: str, rtype: str, meta: str = "") -> None:
        u = clean_url(url)
        if not is_valid_real_url(u):
            return
        if any(c["url"] == u for c in yt_companions[vid]):
            return
        yt_companions[vid].append({"label": label, "url": u, "type": rtype, "meta": meta})

    # Stitch companion boards from GP #868, #1515, #2085
    for idx_id in (868, 1515, 2085):
        post = gp_by_id.get(idx_id)
        if not post:
            continue
        links = post.get("links") or []
        last_vid: str | None = None
        for lk in links:
            u = clean_url(lk.get("url", ""))
            lbl = (lk.get("label") or "").strip()
            vid = extract_yt_vid(u)
            if vid:
                last_vid = vid
                clean_lbl = re.sub(r"^[🩷💜💚🤎💛🔥📍💠◽️◾️○□●\s-]+", "", lbl).strip()
                if clean_lbl and len(clean_lbl) > 2:
                    yt_context_hints[vid].append(f"Index #{idx_id}: {clean_lbl}")
            elif last_vid and is_valid_real_url(u):
                lbl_low = lbl.lower()
                if any(k in lbl_low for k in ("board", "𝐁𝐨𝐚𝐫𝐝")):
                    tag_lbl = "Board (With Notes)" if "with notes" in lbl_low else "Board (No Notes)" if "without" in lbl_low else "Board Photo"
                    add_comp(last_vid, tag_lbl, u, "board")
                elif "pdf" in lbl_low or "note" in lbl_low:
                    add_comp(last_vid, "Companion PDF", u, "pdf")
                elif "record" in lbl_low:
                    add_comp(last_vid, "Lecture Record", u, "voice")

    # Explicit board pairings from GP #2085
    if "6WNGtapUlSw" in yt_videos:
        add_comp("6WNGtapUlSw", "Board Photo (#2069)", "https://t.me/generalpatheman/2069", "board")
    if "h3lFsLzU-zw" in yt_videos:
        add_comp("h3lFsLzU-zw", "Board Photo (#2079)", "https://t.me/generalpatheman/2079", "board")

    # Map video IDs & playlist IDs -> earliest/best source message
    vid_sources: dict[str, list[dict[str, Any]]] = defaultdict(list)
    pl_sources: dict[str, list[dict[str, Any]]] = defaultdict(list)
    for m in gp + sy:
        for lk in m.get("links") or []:
            u = clean_url(lk.get("url", ""))
            v = extract_yt_vid(u)
            if v:
                vid_sources[v].append(m)
            pl = extract_yt_pl(u)
            if pl:
                pl_sources[pl].append(m)

    # Track curated items & source key coverage
    items: list[dict[str, Any]] = []
    covered_keys: set[str] = set()
    used_yt_vids: set[str] = set()
    used_yt_pls: set[str] = set()

    def push_item(item: dict[str, Any]) -> None:
        item["title"] = normalize_title_case(item.get("title", ""))
        item["track"] = MOD_TO_TRACK[item["module"]]
        items.append(item)
        covered_keys.add(f"{item['source_channel']}/{item['source_id']}")
        for d in item.get("duplicate_ids") or []:
            covered_keys.add(f"{item['source_channel']}/{d}")

    # -----------------------------------------------------------------------
    # 1. Add ALL 16 YouTube Playlists (with complete video breakdowns!)
    # -----------------------------------------------------------------------
    for pl_id, pl in sorted(yt_playlists.items(), key=lambda kv: kv[1].get("title", "")):
        srcs = pl_sources.get(pl_id, [])
        src = max(srcs, key=lambda x: x["date"]) if srcs else {"channel": "generalpatheman", "id": 2085, "url": "https://t.me/generalpatheman/2085", "date": "2026-10-15"}
        title = re.sub(r"\s+", " ", (pl.get("title") or "").strip()) or f"Dr. Eman Khaled YouTube Playlist ({pl_id})"
        vids = pl.get("videos") or []
        total_secs = sum(v.get("duration_seconds", 0) for v in vids)
        hrs = total_secs // 3600
        mins = (total_secs % 3600) // 60
        dur_str = f"{hrs}h {mins}m total" if hrs else (f"{mins}m total" if mins else "")
        cohort = infer_cohort(title, src.get("date", ""))
        preview_titles = [re.sub(r"\s+", " ", (v.get("title") or "").strip()) for v in vids[:3] if (v.get("title") or "").strip()]
        if preview_titles:
            more = len(vids) - len(preview_titles)
            note = "Includes: " + ", ".join(preview_titles) + (f" (+{more} more)" if more > 0 else ".")
        else:
            note = f"{len(vids)} ordered lectures by Dr. Eman Khaled."
        push_item(
            {
                "id": f"pl-{pl_id}",
                "title": title,
                "context_note": note,
                "primary_url": pl["url"],
                "type": "playlist",
                "module": "playlists",
                "section": "All Official YouTube Playlists",
                "date": src.get("date", ""),
                "source_channel": src["channel"],
                "source_id": src["id"],
                "source_url": src["url"],
                "duration": dur_str,
                "author": pl.get("author_name", ""),
                "tags": make_tags(title, note, "playlist", cohort),
                "cohort": cohort,
                "is_high_yield": True,
                "playlist_id": pl_id,
                "playlist_videos": vids,
                "related_links": [
                    {"label": "Original Telegram Post", "url": src["url"], "type": "link"}
                ],
                "duplicate_ids": [s["id"] for s in srcs if s["channel"] == src["channel"] and s["id"] != src["id"]][:8],
            }
        )
        used_yt_pls.add(pl_id)

    # -----------------------------------------------------------------------
    # 2. Add ALL 184 YouTube Videos (deduplicated by video_id, rich context!)
    # -----------------------------------------------------------------------
    # Fallback titles for the 3 unavailable/private videos
    UNAVAIL_FALLBACK_TITLES = {
        "dvEUl8f5tAM": "Neoplasia — Other Tumors (Teratoma, Embryonic) [Unavailable on YouTube]",
        "FGsrXSh-aIo": "General Pathology June Revision Part 1 [Unavailable on YouTube]",
        "gmU14wKzAQ0": "General Pathology June Revision Part 2 [Unavailable on YouTube]",
    }

    for vid, v in sorted(yt_videos.items(), key=lambda kv: kv[1].get("title") or kv[0]):
        srcs = vid_sources.get(vid, [])
        # Prefer latest non-service post with context text, else latest post
        src_sorted = sorted(
            srcs,
            key=lambda x: (
                x.get("media_type") != "service",
                x.get("channel") == "generalpatheman",
                len(x.get("text", "")),
                x.get("date", ""),
            ),
            reverse=True,
        )
        src = src_sorted[0] if src_sorted else {"channel": "generalpatheman", "id": 0, "url": "https://t.me/generalpatheman", "date": ""}
        raw_title = re.sub(r"\s+", " ", (v.get("title") or "").strip())
        if not raw_title:
            # Try hint from master index
            if yt_context_hints.get(vid):
                raw_title = yt_context_hints[vid][0].split(": ", 1)[-1]
            else:
                raw_title = UNAVAIL_FALLBACK_TITLES.get(vid, f"Pathology Lecture Video ({vid})")

        # Determine classification using the video's OWN title first (prevents hint bleed!)
        if "pink panther" in raw_title.lower():
            mod_id, rtype, sec_title = "schedules-notices", "announcement", "Fun Breaks & Extras"
        else:
            mod_id, rtype, sec_title = classify_text_to_module(raw_title, is_doc=False, is_yt=True)
            if mod_id == "schedules-notices" and yt_context_hints.get(vid):
                hint_blob = " ".join(yt_context_hints[vid])
                mod_id, rtype, sec_title = classify_text_to_module(f"{raw_title} {hint_blob}", is_doc=False, is_yt=True)
        hint_blob = " ".join(yt_context_hints.get(vid, []))

        # Build helpful context_note
        note_parts = []
        if v.get("status") != "ok":
            note_parts.append("Note: This video currently appears private or unavailable on YouTube (linked from channel history).")
        if yt_context_hints.get(vid):
            # Take up to 2 unique hints
            seen_h = set()
            for h in yt_context_hints[vid]:
                clean_h = h.split(": ", 1)[-1].strip()
                clean_h = YT_BOILERPLATE_RE.sub("", clean_h).strip()
                clean_h = re.sub(r"^YouTube\s+", "", clean_h, flags=re.IGNORECASE).strip()
                if not clean_h or re.match(r"^https?://", clean_h, re.IGNORECASE):
                    continue
                if clean_h.lower() in (raw_title.lower(), normalize_title_case(raw_title).lower()):
                    continue
                if clean_h.lower() not in seen_h:
                    seen_h.add(clean_h.lower())
                    note_parts.append(f"Listed as: {clean_h}")
                if len(seen_h) >= 2:
                    break
        src_snip = YT_BOILERPLATE_RE.sub("", compact_snippet(src.get("text", ""), 180)).strip()
        src_snip = re.sub(r"^YouTube\s+", "", src_snip, flags=re.IGNORECASE).strip()
        if src_snip.lower() == raw_title.lower():
            src_snip = ""
        if src_snip and len(src_snip) > 6 and "310 Systemic" not in src_snip and "Pinned post for all" not in src_snip and "Systemic pathology play list" not in src_snip:
            note_parts.append(src_snip)
        elif not note_parts:
            note_parts.append("Dr. Eman Khaled lecture video on YouTube.")

        cohort = infer_cohort(f"{raw_title} {hint_blob}", v.get("upload_date") or src.get("date", ""))
        rel = list(yt_companions.get(vid, []))
        # Add alternate posting link if referenced in @systmic198
        for s in srcs:
            if s["channel"] != src["channel"] or (s["id"] != src["id"] and len(rel) < 4 and s.get("media_type") != "service"):
                if not any(c["url"] == s["url"] for c in rel) and len(rel) < 4:
                    rel.append({"label": f"{human_channel_name(s['channel'])} #{s['id']}", "url": s["url"], "type": "link"})

        push_item(
            {
                "id": f"yt-{vid}",
                "title": raw_title,
                "context_note": "\n".join(note_parts),
                "primary_url": v.get("url") or f"https://www.youtube.com/watch?v={vid}",
                "type": rtype,
                "module": mod_id,
                "section": sec_title,
                "date": (v.get("upload_date") or src.get("date") or "")[:10],
                "source_channel": src["channel"],
                "source_id": src["id"],
                "source_url": src["url"],
                "duration": v.get("duration", ""),
                "author": v.get("author_name", ""),
                "tags": make_tags(raw_title, " ".join(note_parts), rtype, cohort),
                "cohort": cohort,
                "is_high_yield": any(k in raw_title.lower() for k in ("full revision", "exam night", "quick", "crash course", "mcq")),
                "youtube_id": vid,
                "related_links": rel,
                "duplicate_ids": [s["id"] for s in srcs if s["channel"] == src["channel"] and s["id"] != src["id"]][:10],
            }
        )
        used_yt_vids.add(vid)

    # -----------------------------------------------------------------------
    # 2b. Promote playlist-only videos into their exact curriculum modules
    #     (e.g., CVS playlist, Cell Injury, Accumulation, Jars, Exam Night!)
    # -----------------------------------------------------------------------
    for pl_id, pl in sorted(yt_playlists.items(), key=lambda kv: kv[1].get("title", "")):
        pl_title = (pl.get("title") or "").strip() or pl_id
        pl_url = pl.get("url") or f"https://www.youtube.com/playlist?list={pl_id}"
        srcs = pl_sources.get(pl_id, [])
        src = (
            max(srcs, key=lambda x: x.get("date", ""))
            if srcs
            else {
                "channel": "generalpatheman",
                "id": 2085,
                "url": "https://t.me/generalpatheman/2085",
                "date": "2026-10-15",
            }
        )
        for pv in pl.get("videos") or []:
            vid = (pv.get("video_id") or "").strip()
            if not vid or vid in used_yt_vids:
                continue
            v_title = (pv.get("title") or "").strip()
            if not v_title:
                continue
            mod_id, rtype, sec_title = classify_text_to_module(
                f"{v_title} {pl_title}", is_doc=False, is_yt=True
            )
            note = f"Lecture #{pv.get('index', '')} from playlist \"{pl_title}\"."
            cohort = infer_cohort(f"{v_title} {pl_title}", src.get("date", ""))
            pl_short = pl_title if len(pl_title) <= 36 else pl_title[:35].rstrip() + "…"
            push_item(
                {
                    "id": f"yt-{vid}",
                    "title": v_title,
                    "context_note": note,
                    "primary_url": pv.get("url") or f"https://www.youtube.com/watch?v={vid}",
                    "type": rtype,
                    "module": mod_id,
                    "section": sec_title,
                    "date": (src.get("date") or "")[:10],
                    "source_channel": src["channel"],
                    "source_id": src["id"],
                    "source_url": src["url"],
                    "duration": pv.get("duration", ""),
                    "author": pl.get("author_name", ""),
                    "tags": make_tags(v_title, note, rtype, cohort),
                    "cohort": cohort,
                    "is_high_yield": any(
                        k in f"{v_title} {pl_title}".lower()
                        for k in ("full revision", "exam night", "quick", "crash course", "mcq")
                    ),
                    "youtube_id": vid,
                    "related_links": [
                        {"label": f"Playlist: {pl_short}", "url": pl_url, "type": "playlist"}
                    ],
                    "duplicate_ids": [],
                }
            )
            used_yt_vids.add(vid)

    # -----------------------------------------------------------------------
    # 3. Add ALL PDF / Document Posts (deduplicated across channels too!)
    # -----------------------------------------------------------------------
    doc_groups: dict[str, list[dict[str, Any]]] = defaultdict(list)
    for m in gp + sy:
        if m.get("document"):
            raw_dtitle = (m["document"].get("title") or "").strip()
            norm_key = re.sub(r"\s+", " ", raw_dtitle.lower().strip())
            # Keep audio recordings separate (don't collapse all "Audio" into one row!)
            if norm_key in ("audio", "", "voice", "record"):
                doc_groups[f"__id_{m['channel']}_{m['id']}"].append(m)
            else:
                doc_groups[norm_key].append(m)

    for norm_key, group in doc_groups.items():
        # Prefer @generalpatheman as canonical when identical filename exists in both, then latest date/id
        group_sorted = sorted(
            group,
            key=lambda x: (
                x.get("channel") == "generalpatheman",
                x.get("date", ""),
                x["id"],
            ),
            reverse=True,
        )
        m = group_sorted[0]
        ch = m["channel"]
        doc = m["document"]
        raw_dtitle = (doc.get("title") or "").strip()
        is_audio_doc = raw_dtitle.lower() in ("audio", "", "voice", "record")
        cap = compact_snippet(m.get("text", ""), 200)

        same_ch_dups = [x for x in group_sorted[1:] if x["channel"] == ch]
        other_ch_dups = [x for x in group_sorted[1:] if x["channel"] != ch]

        if is_audio_doc:
            by_id_map = gp_by_id if ch == "generalpatheman" else sy_by_id
            display_title = cap[:85] if cap else infer_neighbor_topic(by_id_map, m, "Audio Revision")
            mod_id, rtype, sec_title = classify_text_to_module(display_title + " " + cap, is_doc=False, is_voice=True)
            if mod_id == "schedules-notices":
                mod_id, rtype, sec_title = "voice-notes", "voice", "Lecture & Revision Audio Recordings"
            ctx = cap if cap else f"Audio recording shared by Dr. Eman Khaled in {human_channel_name(ch)}."
        else:
            display_title = clean_doc_title(raw_dtitle, cap)
            mod_id, rtype, sec_title = classify_text_to_module(f"{display_title} {raw_dtitle} {cap}", is_doc=True)
            ctx_parts = []
            if cap and cap.lower() != display_title.lower() and cap.lower() != raw_dtitle.lower():
                ctx_parts.append(cap)
            if same_ch_dups:
                others = ", ".join(f"#{x['id']}" for x in same_ch_dups[:4])
                ctx_parts.append(f"Also posted as {others} in {human_channel_name(ch)}.")
            if other_ch_dups:
                others2 = ", ".join(f"{human_channel_name(x['channel'])} #{x['id']}" for x in other_ch_dups[:4])
                ctx_parts.append(f"Also shared in {others2}.")
            if not ctx_parts:
                ctx_parts.append("Downloadable study file shared by Dr. Eman Khaled.")
            ctx = "\n".join(ctx_parts)

        # Include companion Google Drive answer folder + cross-channel reposts
        rel_links = []
        for lk in m.get("links") or []:
            u = clean_url(lk.get("url", ""))
            if is_valid_real_url(u) and not extract_yt_vid(u) and not extract_yt_pl(u):
                lbl = lk.get("label") or ("Answer Folder (Google Drive)" if "drive.google.com" in u else "Related Link")
                if len(lbl) > 45:
                    lbl = "Answers / Companion Link"
                rel_links.append({"label": lbl, "url": u, "type": "link"})
        for xd in other_ch_dups:
            rel_links.append({"label": f"Also in {human_channel_name(xd['channel'])} #{xd['id']}", "url": xd["url"], "type": "pdf"})

        cohort = infer_cohort(f"{display_title} {cap}", m.get("date", ""))
        push_item(
            {
                "id": f"doc-{ch}-{m['id']}",
                "title": display_title,
                "context_note": ctx,
                "primary_url": m["url"],
                "type": rtype,
                "module": mod_id,
                "section": sec_title,
                "date": (m.get("date") or "")[:10],
                "source_channel": ch,
                "source_id": m["id"],
                "source_url": m["url"],
                "file_size": doc.get("size", ""),
                "author": safe_author(m),
                "tags": make_tags(display_title, ctx, rtype, cohort),
                "cohort": cohort,
                "is_high_yield": any(k in display_title.lower() for k in ("practical book", "systemic book", "general pathology", "whiteboard", "exam night", "q&a", "mcq", "final exam")),
                "related_links": rel_links,
                "duplicate_ids": [x["id"] for x in same_ch_dups],
            }
        )

    # -----------------------------------------------------------------------
    # 4. Curated @generalpatheman highlights: master indexes, practical cases,
    #    key videos, Google Drive videos, voice notes with context, polls & schedules
    # -----------------------------------------------------------------------
    # Deduplicate non-YouTube external links across posts (e.g. pathrecord, emanbook, discord)
    seen_ext_urls: set[str] = set()
    # Explicitly add all Master Index posts first so they ALWAYS appear in master-indexes!
    MASTER_INDEX_IDS = {2085, 1515, 868, 623, 263, 104, 635, 632, 440}
    for idx_id in sorted(MASTER_INDEX_IDS, reverse=True):
        m = gp_by_id.get(idx_id)
        if not m:
            continue
        txt = (m.get("text") or "").strip()
        first_line = next((ln.strip() for ln in txt.splitlines() if ln.strip()), f"Master Index Post #{idx_id}")
        items.append(
            {
                "id": f"gp-idx-{m['id']}",
                "title": f"Master Index (#{m['id']}): {first_line[:75]}",
                "context_note": f"Official channel index post containing {len(m.get('links', []))} curated links. {compact_snippet(txt, 170)}",
                "primary_url": m["url"],
                "type": "orientation",
                "track": MOD_TO_TRACK["master-indexes"],
                "module": "master-indexes",
                "section": "Pinned Curriculum Maps",
                "date": (m.get("date") or "")[:10],
                "source_channel": "generalpatheman",
                "source_id": m["id"],
                "source_url": m["url"],
                "tags": ["Master Index", infer_cohort(txt, m.get("date", "")) or "Archive"],
                "cohort": infer_cohort(txt, m.get("date", "")),
                "is_high_yield": m["id"] in (2085, 1515, 868),
                "related_links": [],
            }
        )
        covered_keys.add(f"generalpatheman/{m['id']}")

    for m in gp:
        key = f"generalpatheman/{m['id']}"
        if key in covered_keys:
            continue
        mt = m.get("media_type", "text")
        txt = (m.get("text") or "").strip()
        if mt == "service":
            continue

        # A. Master index posts already added explicitly above
        if m["id"] in MASTER_INDEX_IDS:
            continue

        # B. Native Telegram Videos
        if mt == "video":
            cap = compact_snippet(txt, 200)
            if m["id"] == 1249:
                t = "Blood Flow Questions — Student Recording (From Q20)"
                cap = "Continuation recording covering Blood Flow questions from Q20 to the end."
            else:
                t = cap[:85] if cap else infer_neighbor_topic(gp_by_id, m, "Video Lecture")
            mod_id, _, sec_t = classify_text_to_module(f"{t} {cap}", is_doc=False)
            if mod_id == "schedules-notices":
                mod_id, sec_t = "module-orientation", "Telegram Video Lectures & Recordings"
            push_item(
                {
                    "id": f"gp-vid-{m['id']}",
                    "title": t,
                    "context_note": cap or "Native Telegram video post. Open on Telegram to watch.",
                    "primary_url": m["url"],
                    "type": "video",
                    "module": mod_id,
                    "section": sec_t,
                    "date": (m.get("date") or "")[:10],
                    "source_channel": "generalpatheman",
                    "source_id": m["id"],
                    "source_url": m["url"],
                    "duration": m.get("video_duration", ""),
                    "tags": make_tags(t, cap, "video", infer_cohort(cap, m.get("date", ""))),
                    "cohort": infer_cohort(cap, m.get("date", "")),
                    "related_links": [],
                }
            )
            continue

        # C. Google Drive / Google Forms / Discord links in text posts
        non_yt_links = []
        for lk in m.get("links") or []:
            u = clean_url(lk.get("url", ""))
            if not is_valid_real_url(u):
                continue
            if "drive.google.com" in u or "forms.gle" in u or "discord.gg" in u or "emanbook" in u or "pathrecord" in u:
                ext = ext_links.get(u, {})
                non_yt_links.append((u, ext.get("title") or lk.get("label") or u))
        if non_yt_links:
            u, lbl = non_yt_links[0]
            if u in seen_ext_urls:
                continue
            seen_ext_urls.add(u)
            clean_lbl = re.sub(r"\s*-\s*Google Drive$", "", lbl).strip()
            if "emanbook" in u:
                pid_match = re.search(r"emanbook/(\d+)", u)
                eb_id = pid_match.group(1) if pid_match else ""
                if eb_id in EMANBOOK_TITLES:
                    title, ctx_override = EMANBOOK_TITLES[eb_id]
                else:
                    title = f"Dr. Eman's Pathology Book & Notes (Post #{eb_id})" if eb_id else "Dr. Eman's Pathology Books Channel"
                    ctx_override = "Textbook or Q&A file hosted in Dr. Eman's Pathology Books Channel."
                mod_id, rtype, sec_t = "textbooks", "book", "Dr. Eman's Official Books Channel"
            elif "pathrecord" in u:
                title = "Exam Night Audio Revision Recordings"
                ctx_override = "Complete collection of Exam Night voice revision recordings hosted on Dr. Eman's Audio Revisions channel."
                mod_id, rtype, sec_t = "voice-notes", "voice", "Exam Night Audio Revisions"
            else:
                ctx_override = ""
                title = clean_lbl if clean_lbl and not clean_lbl.startswith("http") else compact_snippet(txt, 80) or "External Lecture Resource"
                mod_id, rtype, sec_t = classify_text_to_module(f"{title} {txt}", is_doc=False)
                if "drive.google.com" in u and mod_id == "schedules-notices":
                    mod_id, rtype, sec_t = "growth-neoplasia", "video", "Google Drive Lecture Backups"
                if "forms.gle" in u or "discord.gg" in u:
                    mod_id, rtype, sec_t = "module-orientation", "link", "Forms, Discord & Live Tools"
            push_item(
                {
                    "id": f"gp-ext-{m['id']}",
                    "title": title[:110],
                    "context_note": ctx_override or compact_snippet(txt, 210) or f"Shared in Main Pathology Channel (post #{m['id']}).",
                    "primary_url": u,
                    "type": rtype,
                    "module": mod_id,
                    "section": sec_t,
                    "date": (m.get("date") or "")[:10],
                    "source_channel": "generalpatheman",
                    "source_id": m["id"],
                    "source_url": m["url"],
                    "tags": make_tags(title, txt, rtype, infer_cohort(txt, m.get("date", ""))),
                    "cohort": infer_cohort(txt, m.get("date", "")),
                    "related_links": [
                        {"label": "Original Telegram Post", "url": m["url"], "type": "link"}
                    ],
                }
            )
            continue

        # D. Practical case quiz photos (with Q1/Q2/diagnosis text!)
        if mt == "photo" and txt and any(k in txt.lower() for k in ("q1", "diagnos", "lesion", "describe", "arrow", "true", "false")):
            first_q = compact_snippet(txt, 90)
            push_item(
                {
                    "id": f"gp-case-{m['id']}",
                    "title": f"Practical Case Drill #{m['id']}: {first_q[:70]}",
                    "context_note": compact_snippet(txt, 260),
                    "primary_url": m["url"],
                    "type": "practical",
                    "module": "practical-cases",
                    "section": "Photo Case Questions & Drills",
                    "date": (m.get("date") or "")[:10],
                    "source_channel": "generalpatheman",
                    "source_id": m["id"],
                    "source_url": m["url"],
                    "tags": ["Practical", "Cases", infer_cohort(txt, m.get("date", "")) or "2025"],
                    "cohort": infer_cohort(txt, m.get("date", "")),
                    "related_links": [],
                }
            )
            continue

        # E. Important Board / Diagram photos with captions
        if mt == "photo" and (txt or m["id"] in (2069, 2079, 2088)):
            cap = compact_snippet(txt, 190)
            # Skip non-educational thank-you photo post
            if m["id"] == 577 or "شكرا لكل رسايلكم" in cap:
                continue
            title = cap[:85] if cap else f"Lecture Board / Photo (GP #{m['id']})"
            if m["id"] == 2069:
                title = "Board Photo — Respiratory Revision Part 1 (2027)"
                cap = "Whiteboard accompanying Respiratory Revision P1 (Pulmonary Infections & Obstructive Lung Disease)."
            elif m["id"] == 2079:
                title = "Board Photo — Full Respiratory Revision Part 2 (2027)"
                cap = "Whiteboard accompanying Full Respiratory Revision (2027)."
            push_item(
                {
                    "id": f"gp-board-{m['id']}",
                    "title": title,
                    "context_note": cap,
                    "primary_url": m["url"],
                    "type": "board",
                    "module": "whiteboards-atlases",
                    "section": "Annotated Board Photos & Visual Notes",
                    "date": (m.get("date") or "")[:10],
                    "source_channel": "generalpatheman",
                    "source_id": m["id"],
                    "source_url": m["url"],
                    "tags": make_tags(title, cap, "board", infer_cohort(cap, m.get("date", ""))),
                    "cohort": infer_cohort(cap, m.get("date", "")),
                    "related_links": [],
                }
            )
            continue

        # F. Voice notes with meaningful text caption or grouped duration (keep top 60 voice notes + all captioned)
        if mt == "voice" and txt:
            cap = compact_snippet(txt, 200)
            push_item(
                {
                    "id": f"gp-voice-{m['id']}",
                    "title": f"Voice Note: {cap[:75]}",
                    "context_note": cap,
                    "primary_url": m["url"],
                    "type": "voice",
                    "module": "voice-notes",
                    "section": "Captioned Voice Explanations",
                    "date": (m.get("date") or "")[:10],
                    "source_channel": "generalpatheman",
                    "source_id": m["id"],
                    "source_url": m["url"],
                    "duration": m.get("voice_duration", ""),
                    "tags": make_tags(cap, "", "voice", infer_cohort(cap, m.get("date", ""))),
                    "cohort": infer_cohort(cap, m.get("date", "")),
                    "related_links": [],
                }
            )
            continue

        # G. Skip expired cohort polls & long text-only greetings/notices/MCQ trivia posts (keep pure study resources only!)
        continue

    # -----------------------------------------------------------------------
    # 5. @systmic198: ONLY elevate Dr. Eman Khaled's official educational
    #    orientation videos, recorded Zoom revisions & polls (NO student Q&A!)
    # -----------------------------------------------------------------------
    for m in sy:
        if not m.get("is_dr_eman"):
            continue
        txt = sanitize_pii((m.get("text") or "").strip())
        mt = m.get("media_type", "text")
        links = [
            {"url": clean_url(lk["url"]), "label": lk.get("label", "")}
            for lk in (m.get("links") or [])
            if is_valid_real_url(lk.get("url", ""))
        ]
        key = f"systmic198/{m['id']}"
        if key in covered_keys:
            continue

        if m["id"] in (1018, 1019, 1146):
            titles_map = {
                1018: "Systemic Pathology 2027 Orientation — Part 1 (Study Method + Practical)",
                1019: "Systemic Pathology 2027 Orientation — Part 2 (Pathology Theory)",
                1146: "Systemic Pathology 2027 — Practical Orientation Video",
            }
            push_item(
                {
                    "id": f"sy-ori-{m['id']}",
                    "title": titles_map[m["id"]],
                    "context_note": f"Official orientation video by Dr. Eman Khaled (post #{m['id']}). {strip_arabic_greeting(txt)}".strip(),
                    "primary_url": m["url"],
                    "type": "orientation",
                    "module": "module-orientation",
                    "section": "310 Systemic Pathology 2027 Orientation",
                    "date": (m.get("date") or "")[:10],
                    "source_channel": "systmic198",
                    "source_id": m["id"],
                    "source_url": m["url"],
                    "duration": m.get("video_duration", ""),
                    "author": "Dr. Eman Khaled",
                    "tags": ["2027 (KA 198)", "Orientation", "Module 310"],
                    "cohort": "2027 (KA 198)",
                    "is_high_yield": True,
                    "related_links": [],
                }
            )
        elif mt == "video":
            t = compact_snippet(txt, 85) if txt else infer_neighbor_topic(sy_by_id, m, "Video Lecture")
            mod_id, _, sec_t = classify_text_to_module(f"{t} {txt}", is_doc=False)
            if mod_id == "schedules-notices":
                mod_id, sec_t = "module-orientation", "Telegram Video Explanations"
            push_item(
                {
                    "id": f"sy-vid-{m['id']}",
                    "title": t,
                    "context_note": compact_snippet(txt, 220) or "Video explanation by Dr. Eman Khaled in the Systemic 198 group.",
                    "primary_url": m["url"],
                    "type": "video",
                    "module": mod_id,
                    "section": sec_t,
                    "date": (m.get("date") or "")[:10],
                    "source_channel": "systmic198",
                    "source_id": m["id"],
                    "source_url": m["url"],
                    "duration": m.get("video_duration", ""),
                    "author": "Dr. Eman Khaled",
                    "tags": make_tags(t, txt, "video", "2026/27"),
                    "cohort": "2026/27",
                    "related_links": [],
                }
            )
        elif any("zoom.us/rec/" in lk["url"] for lk in links):
            rec_url = next(lk["url"] for lk in links if "zoom.us/rec/" in lk["url"])
            z_note = compact_snippet(txt, 260) or "Recorded Zoom revision shared by Dr. Eman Khaled."
            push_item(
                {
                    "id": f"sy-zoom-{m['id']}",
                    "title": "Zoom Revision Recording — Systemic Exam Night",
                    "context_note": z_note,
                    "primary_url": rec_url,
                    "type": "exam_night",
                    "module": "exam-night",
                    "section": "Exam Night & Quick Revisions",
                    "date": (m.get("date") or "")[:10],
                    "source_channel": "systmic198",
                    "source_id": m["id"],
                    "source_url": m["url"],
                    "author": "Dr. Eman Khaled",
                    "tags": ["Zoom Recording", "Exam Night", "2026/27"],
                    "cohort": "2026/27",
                    "is_high_yield": True,
                    "related_links": [],
                }
            )
        # Skip old cohort polls — keep only official orientation videos, Zoom recordings & lecture videos
        elif mt == "poll":
            continue

    # -----------------------------------------------------------------------
    # 6. Assemble hierarchical Track -> Module -> Section tree
    # -----------------------------------------------------------------------
    tracks_out: list[dict[str, Any]] = []
    for td in TRACK_DEFS:
        modules_out: list[dict[str, Any]] = []
        track_total = 0
        for mid, mtitle, mshort, mdesc in td["modules"]:
            mod_items = [it for it in items if it["module"] == mid]
            sec_map: dict[str, list[dict[str, Any]]] = defaultdict(list)
            for it in mod_items:
                sec_map[it["section"]].append(it)

            sections_out = []
            for sec_title, sec_items in sorted(sec_map.items(), key=lambda kv: (-len(kv[1]), kv[0])):
                # Sort items chronologically/logically (high yield first, then title/date)
                sec_items.sort(
                    key=lambda x: (
                        not x.get("is_high_yield", False),
                        -(int(x["date"].replace("-", "")) if re.match(r"^\d{4}-\d{2}-\d{2}$", x.get("date", "")) else 0),
                        x.get("title", "").lower(),
                    )
                )
                sections_out.append(
                    {
                        "id": re.sub(r"[^a-z0-9]+", "-", sec_title.lower()).strip("-") or "general",
                        "title": sec_title,
                        "items": sec_items,
                    }
                )
            modules_out.append(
                {
                    "id": mid,
                    "title": mtitle,
                    "short_title": mshort,
                    "description": mdesc,
                    "track_id": td["id"],
                    "sections": sections_out,
                    "item_count": len(mod_items),
                }
            )
            track_total += len(mod_items)

        tracks_out.append(
            {
                "id": td["id"],
                "title": td["title"],
                "short_title": td["short_title"],
                "description": td["description"],
                "icon": td["icon"],
                "modules": modules_out,
                "item_count": track_total,
            }
        )

    # -----------------------------------------------------------------------
    # 7. Compute pure course stats (privacy-safe: NO student Q&A or raw archive)
    # -----------------------------------------------------------------------
    gp_dates = [m["date"][:10] for m in gp if m.get("date")]
    sy_dates = [m["date"][:10] for m in sy if m.get("date")]

    stats = {
        "total_curated_items": len(items),
        "total_youtube_videos": len(used_yt_vids),
        "total_playlists": len(used_yt_pls),
        "total_playlist_entries": sum(p.get("video_count", 0) for p in yt_playlists.values()),
        "total_documents": sum(1 for m in gp + sy if m.get("document")),
        "total_voice_notes": sum(1 for m in gp + sy if m.get("media_type") == "voice"),
        "total_boards": sum(1 for it in items if it["type"] == "board") + sum(len([c for c in it["related_links"] if c["type"] == "board"]) for it in items),
        "total_practical_items": sum(1 for it in items if it["track"] == "practical"),
        "total_revisions": sum(1 for it in items if it["track"] == "revisions"),
        "date_span_gp": f"{min(gp_dates)} → {max(gp_dates)}" if gp_dates else "",
        "date_span_sy": f"{min(sy_dates)} → {max(sy_dates)}" if sy_dates else "",
    }

    sources = [
        {
            "platform": "youtube",
            "label": "YouTube: Symphony of Pink & Purple",
            "handle": "Dr. Eman Khaled's Official Channel",
            "cta": "Watch Video Lectures",
            "url": "https://youtube.com/@basicpathologydr.emankhali3617",
            "description": "All 16 organized lecture playlists, crash courses, practicals, and exam-night revisions.",
        },
        {
            "platform": "telegram",
            "label": "Main Pathology Channel",
            "handle": "2nd & 3rd Year · General & Systemic",
            "cta": "Open Main Channel",
            "url": "https://t.me/generalpatheman",
            "description": "Official channel for lecture links, boards, practicals, books, and announcements.",
        },
        {
            "platform": "telegram",
            "label": "Systemic Pathology Group",
            "handle": "3rd Year · Kasr Al-Ainy 198",
            "cta": "Open 3rd-Year Group",
            "url": "https://t.me/systmic198",
            "description": "Orientation videos, live Zoom revisions, and 3rd-year module files.",
        },
        {
            "platform": "book",
            "label": "Dr. Eman's Pathology Books",
            "handle": "Systemic Textbooks & Q&A PDFs",
            "cta": "Open Books Channel",
            "url": "https://t.me/emanbook",
            "description": "Download Dr. Eman's official Systemic Pathology Books (Parts 1–3) & Q&A PDFs.",
        },
        {
            "platform": "audio",
            "label": "Exam Night Audio Revisions",
            "handle": "Quick Voice Revision Records",
            "cta": "Listen to Recordings",
            "url": "https://t.me/pathrecord",
            "description": "Audio revision recordings for fast listening before exams.",
        },
    ]

    catalog = {
        "generated_at": datetime.now(timezone.utc).isoformat(),
        "title": "Kasr Al-Ainy Pathology Index",
        "subtitle": "Every lecture, playlist, revision, practical slide, jar, book, and whiteboard by Dr. Eman Khaled — organized by module & topic.",
        "instructor": "Dr. Eman Khaled, MD (SYMPHONY OF PINK AND PURPLE)",
        "stats": stats,
        "sources": sources,
        "tracks": tracks_out,
    }

    raw_cat_json = json.dumps(catalog, ensure_ascii=False, separators=(",", ":"))
    raw_cat_json = sanitize_pii(raw_cat_json)
    (OUT_DIR / "catalog.json").write_text(raw_cat_json, encoding="utf-8")

    arc_file = OUT_DIR / "archive.json"
    if arc_file.exists():
        arc_file.unlink()

    print("=" * 64)
    print("CATALOG BUILD SUMMARY (PRIVACY-SAFE MODULE & LECTURE INDEX)")
    print("=" * 64)
    for k, val in stats.items():
        print(f"  {k:26s}: {val}")
    print("\nTrack breakdown:")
    for tr in tracks_out:
        print(f"  {tr['title']:46s}: {tr['item_count']:3d} items across {len(tr['modules'])} modules")
    cat_mb = (OUT_DIR / "catalog.json").stat().st_size / (1024 * 1024)
    print(f"\nBundle size: catalog.json={cat_mb:.2f} MB (archive.json removed)")
    print("=" * 64)


if __name__ == "__main__":
    main()
