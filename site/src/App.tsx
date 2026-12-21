import React, { useEffect, useMemo, useState } from 'react';
import {
  Activity,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  BookOpen,
  Calendar,
  Check,
  ChevronRight,
  Compass,
  ExternalLink,
  FileText,
  Flame,
  Headphones,
  Home,
  LayoutGrid,
  Link2,
  List,
  ListVideo,
  Microscope,
  Moon,
  Play,
  Search,
  Send,
  Sparkles,
  Stethoscope,
  Sun,
} from 'lucide-react';
import catalogRaw from './data/catalog.json';
import type { CatalogData, ResourceItem, SourceLink } from './types';
import {
  FILTER_GROUPS,
  formatShortDate,
  loadTheme,
  saveTheme,
  useIsMobile,
} from './utils';
import { ResourceList } from './components/ResourceList';
import { CommandSearch } from './components/CommandSearch';
import { SectionAccordion } from './components/SectionAccordion';

const catalog = catalogRaw as CatalogData;

type PageMode =
  | { kind: 'home' }
  | { kind: 'modules' }
  | { kind: 'track'; trackId: string }
  | { kind: 'module'; trackId: string; moduleId: string };

function parseHash(hashStr: string): PageMode {
  const clean = hashStr.replace(/^#\/?/, '').trim();
  if (!clean || clean === 'home') return { kind: 'home' };
  if (clean === 'modules' || clean === 'courses') return { kind: 'modules' };
  const parts = clean.split('/');
  if (parts[0] === 'track' && parts[1]) {
    if (catalog.tracks.some((t) => t.id === parts[1])) {
      return { kind: 'track', trackId: parts[1] };
    }
  }
  if (parts[0] === 'module' && parts[1] && parts[2]) {
    const tr = catalog.tracks.find((t) => t.id === parts[1]);
    if (tr && tr.modules.some((m) => m.id === parts[2])) {
      return { kind: 'module', trackId: parts[1], moduleId: parts[2] };
    }
  }
  return { kind: 'home' };
}

function toHash(p: PageMode): string {
  switch (p.kind) {
    case 'home':
      return '#home';
    case 'modules':
      return '#modules';
    case 'track':
      return `#track/${p.trackId}`;
    case 'module':
      return `#module/${p.trackId}/${p.moduleId}`;
  }
}

function renderTrackIcon(icon: string, size = 18) {
  switch (icon) {
    case 'compass':
      return <Compass size={size} />;
    case 'activity':
      return <Activity size={size} />;
    case 'stethoscope':
      return <Stethoscope size={size} />;
    case 'microscope':
      return <Microscope size={size} />;
    case 'flame':
      return <Flame size={size} />;
    case 'book':
      return <BookOpen size={size} />;
    case 'calendar':
      return <Calendar size={size} />;
    default:
      return <FileText size={size} />;
  }
}

function renderSourceIcon(platform: SourceLink['platform']) {
  switch (platform) {
    case 'youtube':
      return <Play size={18} fill="currentColor" />;
    case 'book':
      return <BookOpen size={18} />;
    case 'audio':
      return <Headphones size={18} />;
    default:
      return <Send size={17} />;
  }
}

function shortSourceLabel(s: SourceLink): string {
  switch (s.platform) {
    case 'youtube':
      return s.label;
    case 'book':
      return 'Pathology Books';
    case 'audio':
      return 'Audio Revisions';
    default:
      if (/systemic/i.test(s.label)) return 'Systemic 198';
      return 'Main Channel';
  }
}

function trackCtaLabel(trackId: string, modCount: number): string {
  switch (trackId) {
    case 'orientation':
      return 'Open Playlists & Guides';
    case 'general-pathology':
      return `Open ${modCount} Chapters`;
    case 'systemic-pathology':
      return `Open ${modCount} Systems`;
    case 'practical':
      return 'View Slides & Jars';
    case 'revisions':
      return 'Open Revisions';
    case 'books-files':
      return 'Browse Books & PDFs';
    default:
      return 'Browse Resources';
  }
}

const QUICK_TOPICS: { label: string; trackId: string; moduleId: string }[] = [
  { label: 'Respiratory', trackId: 'systemic-pathology', moduleId: 'respiratory' },
  { label: 'GIT', trackId: 'systemic-pathology', moduleId: 'git' },
  { label: 'Liver & Pancreas', trackId: 'systemic-pathology', moduleId: 'hepatobiliary' },
  { label: 'Kidney & GU', trackId: 'systemic-pathology', moduleId: 'renal-gu' },
  { label: 'Female & Breast', trackId: 'systemic-pathology', moduleId: 'female-breast' },
  { label: 'Skin & Bone', trackId: 'systemic-pathology', moduleId: 'skin-msk' },
  { label: 'Lymphoid & CNS', trackId: 'systemic-pathology', moduleId: 'mcq-chapters' },
  { label: 'Inflammation', trackId: 'general-pathology', moduleId: 'inflammation-repair' },
  { label: 'Neoplasia', trackId: 'general-pathology', moduleId: 'growth-neoplasia' },
  { label: 'Blood Flow', trackId: 'general-pathology', moduleId: 'blood-flow' },
  { label: 'TB & Infections', trackId: 'general-pathology', moduleId: 'infections-nutrition' },
  { label: 'CVS (Mod 210)', trackId: 'general-pathology', moduleId: 'cell-injury-cvs' },
];

export default function App() {
  const isMobile = useIsMobile(768);
  const [page, setPage] = useState<PageMode>(() =>
    typeof window !== 'undefined' ? parseHash(window.location.hash) : { kind: 'home' }
  );
  const [theme, setTheme] = useState<'light' | 'dark'>(loadTheme);
  const [filterGroup, setFilterGroup] = useState<string>('all');
  const [viewMode, setViewMode] = useState<'table' | 'cards'>('table');
  const [localSearch, setLocalSearch] = useState('');
  const [searchOpen, setSearchOpen] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);
  const [showBackToTop, setShowBackToTop] = useState(false);

  useEffect(() => {
    const onScroll = () => {
      setShowBackToTop(window.scrollY > 450);
    };
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  const handleCopyLink = () => {
    const url = typeof window !== 'undefined' ? window.location.href : '';
    if (!url) return;
    const markCopied = () => {
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 1800);
    };
    if (navigator.clipboard?.writeText) {
      navigator.clipboard.writeText(url).then(markCopied).catch(() => {
        try {
          const ta = document.createElement('textarea');
          ta.value = url;
          document.body.appendChild(ta);
          ta.select();
          document.execCommand('copy');
          document.body.removeChild(ta);
          markCopied();
        } catch {
          // ignore
        }
      });
    } else {
      try {
        const ta = document.createElement('textarea');
        ta.value = url;
        document.body.appendChild(ta);
        ta.select();
        document.execCommand('copy');
        document.body.removeChild(ta);
        markCopied();
      } catch {
        // ignore
      }
    }
  };



  useEffect(() => {
    const root = document.documentElement;
    root.classList.add('theme-switching');
    root.setAttribute('data-theme', theme);
    saveTheme(theme);
    const raf = requestAnimationFrame(() => {
      requestAnimationFrame(() => root.classList.remove('theme-switching'));
    });
    return () => cancelAnimationFrame(raf);
  }, [theme]);

  useEffect(() => {
    const onHash = () => {
      setPage(parseHash(window.location.hash));
      setFilterGroup('all');
      setLocalSearch('');
      window.scrollTo({ top: 0, behavior: 'auto' });
    };
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setSearchOpen(true);
      } else if (
        e.key === '/' &&
        document.activeElement?.tagName !== 'INPUT' &&
        document.activeElement?.tagName !== 'TEXTAREA' &&
        document.activeElement?.tagName !== 'SELECT'
      ) {
        e.preventDefault();
        setSearchOpen(true);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const allItems = useMemo<ResourceItem[]>(() => {
    const out: ResourceItem[] = [];
    for (const tr of catalog.tracks) {
      for (const mod of tr.modules) {
        for (const sec of mod.sections) {
          out.push(...sec.items);
        }
      }
    }
    return out;
  }, []);

  const navigate = (next: PageMode) => {
    setPage(next);
    setFilterGroup('all');
    setLocalSearch('');
    const nextHash = toHash(next);
    if (typeof window !== 'undefined' && window.location.hash !== nextHash) {
      window.location.hash = nextHash;
    }
    window.scrollTo({ top: 0, behavior: 'auto' });
  };

  const activeTrack =
    page.kind === 'track' || page.kind === 'module'
      ? catalog.tracks.find((t) => t.id === page.trackId)
      : undefined;

  const activeModule =
    page.kind === 'module' && activeTrack
      ? activeTrack.modules.find((m) => m.id === page.moduleId)
      : undefined;

  const filterItem = (it: ResourceItem): boolean => {
    if (filterGroup !== 'all') {
      const grp = FILTER_GROUPS.find((g) => g.id === filterGroup);
      if (grp?.types && !grp.types.includes(it.type)) return false;
    }
    const q = localSearch.trim().toLowerCase().replace(/^#/, '');
    if (q) {
      const hay = `${it.title} ${it.context_note} ${it.section} ${it.tags.join(' ')} ${it.source_id} ${it.file_size ?? ''}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  };

  const effectiveViewMode: 'table' | 'cards' = isMobile ? 'cards' : viewMode;

  const handleBack = () => {
    if (page.kind === 'module') navigate({ kind: 'track', trackId: page.trackId });
    else if (page.kind === 'track') navigate({ kind: 'modules' });
    else navigate({ kind: 'home' });
  };

  const isPlaylistsActive =
    page.kind === 'module' && page.trackId === 'orientation' && page.moduleId === 'playlists';
  const isPracticalActive =
    (page.kind === 'track' || page.kind === 'module') && page.trackId === 'practical';
  const isRevisionsActive =
    (page.kind === 'track' || page.kind === 'module') && page.trackId === 'revisions';
  const isBooksActive =
    (page.kind === 'track' || page.kind === 'module') && page.trackId === 'books-files';
  const isModulesActive = page.kind === 'modules';
  const isBottomModulesActive =
    page.kind === 'modules' ||
    ((page.kind === 'track' || page.kind === 'module') &&
      !isPlaylistsActive &&
      !isPracticalActive);

  const mobileHeaderTitle =
    page.kind === 'modules'
      ? 'All Modules'
      : page.kind === 'module' && activeModule
        ? activeModule.short_title || activeModule.title
        : page.kind === 'track' && activeTrack
          ? activeTrack.short_title || activeTrack.title
          : 'KA Pathology Index';

  return (
    <div>
      {/* Clean Top Bar — No Side Panel, No Hamburger, No Progress Tracker */}
      <header className="topbar">
        <div className="topbar-inner">
          {page.kind !== 'home' && (
            <button
              type="button"
              className="icon-btn back-btn-always"
              onClick={handleBack}
              aria-label="Go back"
            >
              <ArrowLeft size={18} />
            </button>
          )}

          <button type="button" className="brand" onClick={() => navigate({ kind: 'home' })}>
            <span className="brand-mark" aria-hidden="true">
              <Microscope size={18} />
            </span>
            <span className="brand-text">
              <span className="brand-title">
                {isMobile && page.kind !== 'home' ? mobileHeaderTitle : 'KA Pathology Index'}
              </span>
              <span className="brand-sub">Dr. Eman Khaled</span>
            </span>
          </button>

          <nav className="top-nav" aria-label="Primary">
            <button
              type="button"
              className={`nav-pill ${page.kind === 'home' ? 'active' : ''}`}
              onClick={() => navigate({ kind: 'home' })}
            >
              <Home size={15} /> Home
            </button>
            <button
              type="button"
              className={`nav-pill ${isModulesActive ? 'active' : ''}`}
              onClick={() => navigate({ kind: 'modules' })}
            >
              <BookOpen size={15} /> Modules
            </button>
            <button
              type="button"
              className={`nav-pill ${isPlaylistsActive ? 'active' : ''}`}
              onClick={() =>
                navigate({ kind: 'module', trackId: 'orientation', moduleId: 'playlists' })
              }
            >
              <ListVideo size={15} /> Playlists
            </button>
            <button
              type="button"
              className={`nav-pill ${isPracticalActive ? 'active' : ''}`}
              onClick={() => navigate({ kind: 'track', trackId: 'practical' })}
            >
              <Microscope size={15} /> Practical
            </button>
            <button
              type="button"
              className={`nav-pill ${isRevisionsActive ? 'active' : ''}`}
              onClick={() => navigate({ kind: 'track', trackId: 'revisions' })}
            >
              <Flame size={15} /> Revisions
            </button>
            <button
              type="button"
              className={`nav-pill ${isBooksActive ? 'active' : ''}`}
              onClick={() => navigate({ kind: 'track', trackId: 'books-files' })}
            >
              <FileText size={15} /> Books
            </button>
          </nav>

          <div className="topbar-spacer" />

          <button
            type="button"
            className="search-trigger"
            onClick={() => setSearchOpen(true)}
            aria-label="Open command search"
          >
            <Search size={15} />
            <span>Search index...</span>
            <span className="search-kbd">Ctrl K</span>
          </button>

          <button
            type="button"
            className="icon-btn mobile-search-btn"
            onClick={() => setSearchOpen(true)}
            aria-label="Search module and lecture index"
          >
            <Search size={17} />
          </button>

          <button
            type="button"
            className="icon-btn"
            onClick={() => setTheme((t) => (t === 'light' ? 'dark' : 'light'))}
            aria-label={`Switch to ${theme === 'light' ? 'dark' : 'light'} mode`}
            title={`Switch to ${theme === 'light' ? 'dark' : 'light'} mode`}
          >
            {theme === 'light' ? <Moon size={17} /> : <Sun size={17} />}
          </button>
        </div>

        {/* Sticky Top Mobile Navigation Pill Bar (replaces fixed bottom bar) */}
        <nav className="mobile-top-tabs" aria-label="Mobile navigation">
          <button
            type="button"
            className={`mobile-top-tab ${page.kind === 'home' && !searchOpen ? 'active' : ''}`}
            onClick={() => navigate({ kind: 'home' })}
          >
            <Home size={13} />
            <span>Home</span>
          </button>
          <button
            type="button"
            className={`mobile-top-tab ${isBottomModulesActive && !searchOpen ? 'active' : ''}`}
            onClick={() => navigate({ kind: 'modules' })}
          >
            <BookOpen size={13} />
            <span>Modules</span>
          </button>
          <button
            type="button"
            className={`mobile-top-tab ${isPlaylistsActive && !searchOpen ? 'active' : ''}`}
            onClick={() =>
              navigate({ kind: 'module', trackId: 'orientation', moduleId: 'playlists' })
            }
          >
            <ListVideo size={13} />
            <span>Playlists</span>
          </button>
          <button
            type="button"
            className={`mobile-top-tab ${isPracticalActive && !searchOpen ? 'active' : ''}`}
            onClick={() => navigate({ kind: 'track', trackId: 'practical' })}
          >
            <Microscope size={13} />
            <span>Practical</span>
          </button>
          <button
            type="button"
            className={`mobile-top-tab ${searchOpen ? 'active' : ''}`}
            onClick={() => setSearchOpen(true)}
          >
            <Search size={13} />
            <span>Search</span>
          </button>
        </nav>
      </header>

      {/* Single-Column Centered Content Shell (No Side Panel!) */}
      <main className="main-container">
        {page.kind === 'home' && (
          <>
            <section className="hero">
              <div className="hero-eyebrow">
                <Sparkles size={13} />
                Kasr Al-Ainy · 2nd &amp; 3rd Year · Symphony of Pink &amp; Purple
              </div>
              <h1 className="hero-title">{catalog.title}</h1>
              <p className="hero-lead">{catalog.subtitle}</p>

              <button
                type="button"
                className="hero-search-bar"
                onClick={() => setSearchOpen(true)}
                aria-label="Search lectures, playlists, PDFs, or topics"
              >
                <Search size={17} color="var(--accent)" />
                <span>Search lectures, PDFs, topics…</span>
              </button>

              {/* Official Sources — Clear Branded Action Buttons */}
              <div className="sources-heading">Official Lecture Sources</div>
              <div className="source-buttons-grid">
                {catalog.sources.map((s) => (
                  <a
                    key={s.url}
                    href={s.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className={`source-btn source-${s.platform}`}
                  >
                    <span className="source-btn-icon" aria-hidden="true">
                      {renderSourceIcon(s.platform)}
                    </span>
                    <span className="source-btn-body">
                      <span className="source-btn-title">
                        <span className="source-title-full">{s.label}</span>
                        <span className="source-title-short">{shortSourceLabel(s)}</span>
                      </span>
                      <span className="source-btn-cta">
                        <span className="source-cta-full">{s.cta}</span>
                        {s.platform === 'youtube' && (
                          <span className="source-cta-short">Watch</span>
                        )}{' '}
                        <ExternalLink size={12} />
                      </span>
                    </span>
                  </a>
                ))}
              </div>

              <div className="stats-strip">
                <div className="stat-card">
                  <div className="stat-value">{catalog.stats.total_curated_items}</div>
                  <div className="stat-label">
                    <span className="hide-mobile">Module Links</span>
                    <span className="show-mobile">Links</span>
                  </div>
                </div>
                <div className="stat-card">
                  <div className="stat-value">{catalog.stats.total_youtube_videos}</div>
                  <div className="stat-label">
                    <span className="hide-mobile">YouTube Lectures</span>
                    <span className="show-mobile">Videos</span>
                  </div>
                </div>
                <div className="stat-card">
                  <div className="stat-value">{catalog.stats.total_playlists}</div>
                  <div className="stat-label">
                    <span className="hide-mobile">Playlists ({catalog.stats.total_playlist_entries} vids)</span>
                    <span className="show-mobile">Playlists</span>
                  </div>
                </div>
                <div className="stat-card">
                  <div className="stat-value">{catalog.stats.total_documents}</div>
                  <div className="stat-label">
                    <span className="hide-mobile">Books &amp; PDFs</span>
                    <span className="show-mobile">PDFs</span>
                  </div>
                </div>
                <div className="stat-card">
                  <div className="stat-value">{catalog.stats.total_practical_items}</div>
                  <div className="stat-label">Practical Items</div>
                </div>
                <div className="stat-card">
                  <div className="stat-value">{catalog.stats.total_revisions}</div>
                  <div className="stat-label">Revisions</div>
                </div>
                <div className="stat-card">
                  <div className="stat-value">{catalog.stats.total_boards}</div>
                  <div className="stat-label">Whiteboards</div>
                </div>
                <div className="stat-card">
                  <div className="stat-value">{catalog.stats.total_voice_notes}</div>
                  <div className="stat-label">Voice Notes</div>
                </div>
              </div>
            </section>

            {/* Compact Track CTA Grid */}
            <div className="section-header">
              <div>
                <h2 className="section-title">Browse by Track</h2>
                <p className="section-sub">Pick a section to jump straight to its lectures, files, and links.</p>
              </div>
            </div>

            <div className="home-tracks-grid">
              {catalog.tracks.map((tr) => (
                <button
                  key={tr.id}
                  type="button"
                  className="track-card"
                  onClick={() => navigate({ kind: 'track', trackId: tr.id })}
                >
                  <div className="track-card-top">
                    <span className="track-icon-box">{renderTrackIcon(tr.icon)}</span>
                    <span className="track-count-badge">
                      {tr.item_count}
                      <span className="hide-mobile"> links</span>
                    </span>
                  </div>
                  <div className="track-card-copy">
                    <h3 className="track-card-title">{tr.short_title}</h3>
                    <p className="track-card-desc">{tr.description}</p>
                  </div>
                  <span className="track-count-badge track-count-mobile-only">{tr.item_count}</span>
                  <ChevronRight size={15} className="track-row-chevron" aria-hidden="true" />
                  <span className="track-cta-pill">
                    {trackCtaLabel(tr.id, tr.modules.length)} <ArrowRight size={13} />
                  </span>
                </button>
              ))}
            </div>

            {/* Compact Quick-Jump Buttons (No giant list!) */}
            <div className="section-header" style={{ marginTop: 6 }}>
              <div>
                <h2 className="section-title">Quick-Jump Topics</h2>
                <p className="section-sub">Direct buttons to every major exam chapter and organ system.</p>
              </div>
            </div>

            <div className="quick-jump-grid">
              {QUICK_TOPICS.map((qt) => (
                <button
                  key={`${qt.trackId}-${qt.moduleId}`}
                  type="button"
                  className="quick-jump-btn"
                  onClick={() =>
                    navigate({ kind: 'module', trackId: qt.trackId, moduleId: qt.moduleId })
                  }
                >
                  <span>{qt.label}</span>
                  <ArrowRight size={14} />
                </button>
              ))}
            </div>

            <div className="section-cta-center">
              <button
                type="button"
                className="big-cta-btn"
                onClick={() => navigate({ kind: 'modules' })}
              >
                <BookOpen size={16} /> View All Modules &amp; Lectures <ArrowRight size={16} />
              </button>
            </div>

            {/* Compact Latest Additions (Top 6 only) */}
            <div className="section-header" style={{ marginTop: 18 }}>
              <div>
                <h2 className="section-title">Latest Lecture Additions</h2>
                <p className="section-sub">Most recently published lectures, revisions, and PDFs.</p>
              </div>
            </div>
            <ResourceList
              items={[...allItems]
                .filter((i) => i.date)
                .sort((a, b) => b.date.localeCompare(a.date))
                .slice(0, 3)}
              viewMode={effectiveViewMode}
            />

            <div className="section-cta-center" style={{ marginTop: 16 }}>
              <button
                type="button"
                className="big-cta-btn secondary"
                onClick={() => setSearchOpen(true)}
              >
                <Search size={16} /> Search All {allItems.length} Module Resources
              </button>
            </div>
          </>
        )}

        {/* Dedicated Full Modules & Lectures Page (replaces side panel!) */}
        {page.kind === 'modules' && (
          <>
            <div className="module-banner modules-page-banner">
              <div className="module-breadcrumb">
                <button type="button" onClick={() => navigate({ kind: 'home' })}>
                  Home
                </button>
                <span>/</span>
                <span>Modules</span>
              </div>
              <h1 className="module-title">All Modules &amp; Lectures</h1>
              <p className="module-desc">
                Choose any module section or tap a topic button below to open all paired lectures, playlists, books, whiteboards, and Telegram posts.
              </p>
            </div>

            <div className="courses-page-grid">
              {catalog.tracks.map((tr) => (
                <section key={tr.id} className="courses-track-card">
                  <div className="courses-track-head">
                    <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }}>
                      <span className="track-icon-box">{renderTrackIcon(tr.icon)}</span>
                      <div style={{ minWidth: 0 }}>
                        <h2 className="courses-track-title">
                          <span className="hide-mobile">{tr.title}</span>
                          <span className="show-mobile">{tr.short_title}</span>
                        </h2>
                        <p className="courses-track-sub">{tr.description}</p>
                      </div>
                    </div>
                    <button
                      type="button"
                      className="action-btn"
                      onClick={() => navigate({ kind: 'track', trackId: tr.id })}
                    >
                      <span className="hide-mobile">Open </span>All ({tr.item_count}) <ArrowRight size={13} />
                    </button>
                  </div>
                  <div className="courses-module-btns">
                    {tr.modules.map((mod) => (
                      <button
                        key={mod.id}
                        type="button"
                        className="module-btn"
                        onClick={() =>
                          navigate({ kind: 'module', trackId: tr.id, moduleId: mod.id })
                        }
                      >
                        <span className="module-btn-label">{mod.short_title || mod.title}</span>
                        <span className="module-btn-count">{mod.item_count}</span>
                      </button>
                    ))}
                  </div>
                </section>
              ))}
            </div>
          </>
        )}

        {page.kind === 'track' && activeTrack && (
          <>
            <div className="module-banner">
              <div className="module-banner-top">
                <div className="module-breadcrumb">
                  <button type="button" onClick={() => navigate({ kind: 'home' })}>
                    Home
                  </button>
                  <span>/</span>
                  <button type="button" onClick={() => navigate({ kind: 'modules' })}>
                    Modules
                  </button>
                  <span>/</span>
                  <span>{activeTrack.short_title}</span>
                </div>
                <button
                  type="button"
                  className={`copy-link-btn ${copiedLink ? 'copied' : ''}`}
                  onClick={handleCopyLink}
                  aria-label="Copy link to this track"
                >
                  {copiedLink ? <Check size={13} /> : <Link2 size={13} />}
                  <span>{copiedLink ? 'Copied' : 'Copy link'}</span>
                </button>
              </div>
              <h1 className="module-title">{activeTrack.title}</h1>
              <p className="module-desc">{activeTrack.description}</p>
            </div>

            {activeTrack.modules.length > 1 && (
              <div className="courses-module-btns track-submod-pills" style={{ marginBottom: 14 }}>
                <button
                  type="button"
                  className="module-btn module-btn-all-mobile active"
                  onClick={() => navigate({ kind: 'track', trackId: activeTrack.id })}
                >
                  <span className="module-btn-label">All</span>
                  <span className="module-btn-count">{activeTrack.item_count}</span>
                </button>
                {activeTrack.modules.map((mod) => (
                  <button
                    key={mod.id}
                    type="button"
                    className="module-btn"
                    onClick={() =>
                      navigate({
                        kind: 'module',
                        trackId: activeTrack.id,
                        moduleId: mod.id,
                      })
                    }
                  >
                    <span className="module-btn-label">{mod.short_title || mod.title}</span>
                    <span className="module-btn-count">{mod.item_count}</span>
                  </button>
                ))}
              </div>
            )}

            <div className="toolbar">
              {(() => {
                const trackAllItems = activeTrack.modules.flatMap((m) =>
                  m.sections.flatMap((s) => s.items)
                );
                const availGroups = FILTER_GROUPS.filter(
                  (g) =>
                    g.id === 'all' ||
                    trackAllItems.some((it) => g.types?.includes(it.type))
                );
                if (availGroups.length <= 2) return null;
                return (
                  <div className="chip-row">
                    {availGroups.map((g) => (
                      <button
                        key={g.id}
                        type="button"
                        className={`filter-chip ${filterGroup === g.id ? 'active' : ''}`}
                        onClick={() => setFilterGroup(g.id)}
                      >
                        {g.label}
                      </button>
                    ))}
                  </div>
                );
              })()}
              <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
                <div className="inline-search" style={{ minWidth: 180 }}>
                  <Search size={14} />
                  <input
                    value={localSearch}
                    onChange={(e) => setLocalSearch(e.target.value)}
                    placeholder="Filter lectures & files..."
                  />
                </div>
                {!isMobile && (
                  <div className="view-toggle" role="group" aria-label="View mode">
                    <button
                      type="button"
                      className={viewMode === 'table' ? 'active' : ''}
                      onClick={() => setViewMode('table')}
                    >
                      <List size={14} /> Table
                    </button>
                    <button
                      type="button"
                      className={viewMode === 'cards' ? 'active' : ''}
                      onClick={() => setViewMode('cards')}
                    >
                      <LayoutGrid size={14} /> Cards
                    </button>
                  </div>
                )}
              </div>
            </div>

            {(() => {
              const visibleSections = activeTrack.modules.flatMap((mod) =>
                mod.sections
                  .map((sec) => {
                    const filtered = sec.items.filter(filterItem);
                    if (filtered.length === 0) return null;
                    const modLabel = mod.short_title || mod.title;
                    const secLow = sec.title.toLowerCase();
                    const prefixNeeded =
                      activeTrack.modules.length > 1 &&
                      !secLow.includes(modLabel.toLowerCase()) &&
                      !secLow.includes(modLabel.split(' ')[0].toLowerCase());
                    const heading = prefixNeeded ? `${modLabel} — ${sec.title}` : sec.title;
                    return {
                      anchorId: `sec-${mod.id}-${sec.id}`,
                      key: `${mod.id}-${sec.id}`,
                      heading,
                      shortLabel: sec.title,
                      filtered,
                    };
                  })
                  .filter(Boolean) as {
                  anchorId: string;
                  key: string;
                  heading: string;
                  shortLabel: string;
                  filtered: ResourceItem[];
                }[]
              );
              const searching = localSearch.trim() !== '' || filterGroup !== 'all';
              return (
                <>
                  {visibleSections.map((vs) => (
                    <SectionAccordion
                      key={vs.key}
                      id={vs.anchorId}
                      title={vs.heading}
                      items={vs.filtered}
                      viewMode={effectiveViewMode}
                      defaultOpen={visibleSections.length === 1}
                      forceOpen={searching}
                    />
                  ))}
                </>
              );
            })()}
          </>
        )}

        {page.kind === 'module' && activeTrack && activeModule && (
          <>
            <div className="module-banner">
              <div className="module-banner-top">
                <div className="module-breadcrumb">
                  <button type="button" onClick={() => navigate({ kind: 'home' })}>
                    Home
                  </button>
                  <span>/</span>
                  <button type="button" onClick={() => navigate({ kind: 'modules' })}>
                    Modules
                  </button>
                  <span>/</span>
                  <button
                    type="button"
                    onClick={() => navigate({ kind: 'track', trackId: activeTrack.id })}
                  >
                    {activeTrack.short_title}
                  </button>
                  <span>/</span>
                  <span>{activeModule.short_title || activeModule.title}</span>
                </div>
                <button
                  type="button"
                  className={`copy-link-btn ${copiedLink ? 'copied' : ''}`}
                  onClick={handleCopyLink}
                  aria-label="Copy link to this module"
                >
                  {copiedLink ? <Check size={13} /> : <Link2 size={13} />}
                  <span>{copiedLink ? 'Copied' : 'Copy link'}</span>
                </button>
              </div>
              <h1 className="module-title">{activeModule.title}</h1>
              <p className="module-desc">{activeModule.description}</p>
            </div>

            {activeTrack.modules.length > 1 && (
              <div className="module-pill-strip" aria-label="Switch chapter">
                <button
                  type="button"
                  className="filter-chip"
                  onClick={() => navigate({ kind: 'track', trackId: activeTrack.id })}
                >
                  All {activeTrack.short_title}
                </button>
                {activeTrack.modules.map((m) => {
                  const lbl = m.short_title || m.title;
                  const hasCount = new RegExp(`\\b${m.item_count}\\b`).test(lbl);
                  return (
                    <button
                      key={m.id}
                      type="button"
                      className={`filter-chip ${m.id === activeModule.id ? 'active' : ''}`}
                      onClick={() =>
                        navigate({ kind: 'module', trackId: activeTrack.id, moduleId: m.id })
                      }
                    >
                      {hasCount ? lbl : `${lbl} (${m.item_count})`}
                    </button>
                  );
                })}
              </div>
            )}

            <div className="toolbar">
              {(() => {
                const modAllItems = activeModule.sections.flatMap((s) => s.items);
                const availGroups = FILTER_GROUPS.filter(
                  (g) =>
                    g.id === 'all' ||
                    modAllItems.some((it) => g.types?.includes(it.type))
                );
                if (availGroups.length <= 2) return null;
                return (
                  <div className="chip-row">
                    {availGroups.map((g) => (
                      <button
                        key={g.id}
                        type="button"
                        className={`filter-chip ${filterGroup === g.id ? 'active' : ''}`}
                        onClick={() => setFilterGroup(g.id)}
                      >
                        {g.label}
                      </button>
                    ))}
                  </div>
                );
              })()}
              <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
                <div className="inline-search" style={{ minWidth: 180 }}>
                  <Search size={14} />
                  <input
                    value={localSearch}
                    onChange={(e) => setLocalSearch(e.target.value)}
                    placeholder="Filter lectures & files..."
                  />
                </div>
                {!isMobile && (
                  <div className="view-toggle" role="group" aria-label="View mode">
                    <button
                      type="button"
                      className={viewMode === 'table' ? 'active' : ''}
                      onClick={() => setViewMode('table')}
                    >
                      <List size={14} /> Table
                    </button>
                    <button
                      type="button"
                      className={viewMode === 'cards' ? 'active' : ''}
                      onClick={() => setViewMode('cards')}
                    >
                      <LayoutGrid size={14} /> Cards
                    </button>
                  </div>
                )}
              </div>
            </div>

            {(() => {
              const visibleSections = activeModule.sections
                .map((sec) => {
                  const filtered = sec.items.filter(filterItem);
                  if (filtered.length === 0) return null;
                  return { anchorId: `sec-${sec.id}`, sec, filtered };
                })
                .filter(Boolean) as {
                anchorId: string;
                sec: (typeof activeModule.sections)[number];
                filtered: ResourceItem[];
              }[];
              const searching = localSearch.trim() !== '' || filterGroup !== 'all';
              return (
                <>
                  {visibleSections.map((vs) => (
                    <SectionAccordion
                      key={vs.sec.id}
                      id={vs.anchorId}
                      title={vs.sec.title}
                      items={vs.filtered}
                      viewMode={effectiveViewMode}
                      defaultOpen={visibleSections.length <= 2}
                      forceOpen={searching}
                    />
                  ))}
                </>
              );
            })()}
          </>
        )}

        <footer className="site-footer">
          <div>
            <strong>Kasr Al-Ainy Pathology Index</strong> — Educational guide for{' '}
            <strong>{catalog.instructor}</strong>. Updated from the Main Pathology Channel (
            {catalog.stats.date_span_gp}) &amp; Systemic 198 Group ({catalog.stats.date_span_sy}).
          </div>
          <div>
            Last synced: <span className="footer-date">{formatShortDate(catalog.generated_at)}</span> ·{' '}
            <a
              href="https://github.com/mohamedelsaadany-art/ka-pathology-index"
              target="_blank"
              rel="noopener noreferrer"
            >
              Source on GitHub ↗
            </a>
          </div>
        </footer>
      </main>

      {showBackToTop && !searchOpen && (
        <button
          type="button"
          className="back-to-top-btn"
          onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
          aria-label="Back to top"
          title="Back to top"
        >
          <ArrowUp size={18} />
        </button>
      )}

      <CommandSearch
        open={searchOpen}
        onClose={() => setSearchOpen(false)}
        items={allItems}
        onJumpToModule={(trackId, moduleId) =>
          navigate({ kind: 'module', trackId, moduleId })
        }
      />
    </div>
  );
}
