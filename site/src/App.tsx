import React, { useEffect, useMemo, useState } from 'react';
import {
  Activity,
  ArrowLeft,
  BookOpen,
  Calendar,
  ChevronRight,
  Compass,
  ExternalLink,
  FileText,
  Flame,
  Home,
  LayoutGrid,
  List,
  ListVideo,
  Menu,
  Microscope,
  Moon,
  Search,
  Sparkles,
  Stethoscope,
  Sun,
  X,
} from 'lucide-react';
import catalogRaw from './data/catalog.json';
import type { CatalogData, ResourceItem } from './types';
import {
  FILTER_GROUPS,
  formatShortDate,
  loadProgress,
  loadTheme,
  saveProgress,
  saveTheme,
  useIsMobile,
} from './utils';
import { ResourceList } from './components/ResourceList';
import { CommandSearch } from './components/CommandSearch';

const catalog = catalogRaw as CatalogData;

type PageMode =
  | { kind: 'home' }
  | { kind: 'track'; trackId: string }
  | { kind: 'module'; trackId: string; moduleId: string };

function parseHash(hashStr: string): PageMode {
  const clean = hashStr.replace(/^#\/?/, '').trim();
  if (!clean || clean === 'home') return { kind: 'home' };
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

export default function App() {
  const isMobile = useIsMobile(768);
  const [page, setPage] = useState<PageMode>(() =>
    typeof window !== 'undefined' ? parseHash(window.location.hash) : { kind: 'home' }
  );
  const [theme, setTheme] = useState<'light' | 'dark'>(loadTheme);
  const [studied, setStudied] = useState<Set<string>>(loadProgress);
  const [filterGroup, setFilterGroup] = useState<string>('all');
  const [viewMode, setViewMode] = useState<'table' | 'cards'>('table');
  const [localSearch, setLocalSearch] = useState('');
  const [searchOpen, setSearchOpen] = useState(false);
  const [sidebarOpen, setSidebarOpen] = useState(false);

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
    saveTheme(theme);
  }, [theme]);

  useEffect(() => {
    const onHash = () => {
      setPage(parseHash(window.location.hash));
      setFilterGroup('all');
      setLocalSearch('');
      setSidebarOpen(false);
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

  const studiedCount = useMemo(
    () => allItems.filter((it) => studied.has(it.id)).length,
    [allItems, studied]
  );

  const toggleStudied = (id: string) => {
    setStudied((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      saveProgress(next);
      return next;
    });
  };

  const navigate = (next: PageMode) => {
    setPage(next);
    setFilterGroup('all');
    setLocalSearch('');
    setSidebarOpen(false);
    const nextHash = toHash(next);
    if (typeof window !== 'undefined' && window.location.hash !== nextHash) {
      window.location.hash = nextHash;
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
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

  const countStudiedInItems = (items: ResourceItem[]) =>
    items.filter((it) => studied.has(it.id)).length;

  const trackStudiedCount = (trackId: string) => {
    const tr = catalog.tracks.find((t) => t.id === trackId);
    if (!tr) return 0;
    let c = 0;
    for (const m of tr.modules) {
      for (const s of m.sections) {
        c += countStudiedInItems(s.items);
      }
    }
    return c;
  };

  const moduleItems = (trackId: string, moduleId: string): ResourceItem[] => {
    const tr = catalog.tracks.find((t) => t.id === trackId);
    const mod = tr?.modules.find((m) => m.id === moduleId);
    if (!mod) return [];
    return mod.sections.flatMap((s) => s.items);
  };

  const pct = (done: number, total: number) =>
    total > 0 ? Math.round((done / total) * 100) : 0;

  const effectiveViewMode: 'table' | 'cards' = isMobile ? 'cards' : viewMode;

  const handleMobileBack = () => {
    if (page.kind === 'module') navigate({ kind: 'track', trackId: page.trackId });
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

  return (
    <div>
      {/* Sticky Header */}
      <header className="topbar">
        <div className="topbar-inner">
          {isMobile && page.kind !== 'home' ? (
            <button
              type="button"
              className="icon-btn mobile-back-btn"
              onClick={handleMobileBack}
              aria-label="Go back"
            >
              <ArrowLeft size={18} />
            </button>
          ) : (
            <button
              type="button"
              className="icon-btn mobile-menu-btn"
              onClick={() => setSidebarOpen((v) => !v)}
              aria-label="Toggle curriculum menu"
            >
              {sidebarOpen ? <X size={18} /> : <Menu size={18} />}
            </button>
          )}

          <button type="button" className="brand" onClick={() => navigate({ kind: 'home' })}>
            <span className="brand-mark" aria-hidden="true">
              <Microscope size={18} />
            </span>
            <span className="brand-text">
              <span className="brand-title">KA Pathology Index</span>
              <span className="brand-sub">Dr. Eman Khaled</span>
            </span>
          </button>

          <nav className="top-nav" aria-label="Primary">
            <button
              type="button"
              className={`nav-pill ${page.kind === 'home' ? 'active' : ''}`}
              onClick={() => navigate({ kind: 'home' })}
            >
              <Home size={15} /> Overview
            </button>
            <button
              type="button"
              className={`nav-pill ${isPlaylistsActive ? 'active' : ''}`}
              onClick={() =>
                navigate({ kind: 'module', trackId: 'orientation', moduleId: 'playlists' })
              }
            >
              <ListVideo size={15} /> Playlists ({catalog.stats.total_playlists})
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
              <BookOpen size={15} /> Books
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
            aria-label="Search course index"
          >
            <Search size={17} />
          </button>

          <span className="mobile-progress-chip" title="Studied progress (saved on this device)">
            {studiedCount}/{allItems.length}
          </span>

          <span className="progress-pill" title="Marked as studied (saved locally in browser)">
            {studiedCount}/{allItems.length} · {pct(studiedCount, allItems.length)}%
          </span>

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
      </header>

      <div className="app-shell">
        {sidebarOpen && (
          <div
            className="drawer-backdrop"
            onClick={() => setSidebarOpen(false)}
            aria-hidden="true"
          />
        )}

        {/* Curriculum Sidebar */}
        <aside className={`sidebar ${sidebarOpen ? 'open' : ''}`} aria-label="Curriculum directory">
          <div className="sidebar-group">
            <div className="sidebar-group-title">Quick Access</div>
            <button
              type="button"
              className={`sidebar-item ${page.kind === 'home' ? 'active' : ''}`}
              onClick={() => navigate({ kind: 'home' })}
            >
              <span className="sidebar-item-label">
                <Home size={15} /> Course Overview
              </span>
              <span className="sidebar-item-count">{allItems.length}</span>
            </button>
            <button
              type="button"
              className={`sidebar-item ${isPlaylistsActive ? 'active' : ''}`}
              onClick={() =>
                navigate({ kind: 'module', trackId: 'orientation', moduleId: 'playlists' })
              }
            >
              <span className="sidebar-item-label">
                <ListVideo size={15} /> All 16 Playlists
              </span>
              <span className="sidebar-item-count">{catalog.stats.total_playlists}</span>
            </button>
          </div>

          <div className="sidebar-group">
            <div className="sidebar-group-title">Tracks &amp; Modules</div>
            {catalog.tracks.map((tr) => {
              const isTrActive = page.kind === 'track' && page.trackId === tr.id;
              return (
                <div key={tr.id} style={{ marginBottom: 6 }}>
                  <button
                    type="button"
                    className={`sidebar-item ${isTrActive ? 'active' : ''}`}
                    onClick={() => navigate({ kind: 'track', trackId: tr.id })}
                    style={{ fontWeight: 600 }}
                  >
                    <span className="sidebar-item-label">
                      {renderTrackIcon(tr.icon, 14)}
                      {tr.short_title}
                    </span>
                    <span className="sidebar-item-count">{tr.item_count}</span>
                  </button>
                  {tr.modules.length > 1 && (
                    <div style={{ paddingLeft: 18 }}>
                      {tr.modules.map((mod) => {
                        const isModActive =
                          page.kind === 'module' &&
                          page.trackId === tr.id &&
                          page.moduleId === mod.id;
                        return (
                          <button
                            key={mod.id}
                            type="button"
                            className={`sidebar-item ${isModActive ? 'active' : ''}`}
                            onClick={() =>
                              navigate({ kind: 'module', trackId: tr.id, moduleId: mod.id })
                            }
                            style={{ fontSize: '0.8rem', padding: '5px 8px' }}
                          >
                            <span className="sidebar-item-label">
                              {mod.short_title || mod.title}
                            </span>
                            <span className="sidebar-item-count">{mod.item_count}</span>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          <div className="sidebar-links">
            <div className="sidebar-group-title">Official Channels</div>
            {catalog.sources.map((src) => (
              <a
                key={src.url}
                href={src.url}
                target="_blank"
                rel="noopener noreferrer"
                className="sidebar-ext-link"
              >
                <span>{src.label}</span>
                <ExternalLink size={12} />
              </a>
            ))}
          </div>
        </aside>

        {/* Main Content */}
        <main className="content">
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
                  aria-label="Search lectures, PDFs, Arabic notes, or post ID"
                >
                  <Search size={17} color="var(--accent)" />
                  <span>Search lectures, playlists, PDFs, #ID…</span>
                </button>

                <div className="hero-channels">
                  {catalog.sources.map((s, idx) => (
                    <a
                      key={s.url}
                      href={s.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className={`channel-chip ${idx === 0 ? 'primary' : ''}`}
                      title={s.description}
                    >
                      {s.label} <ExternalLink size={12} />
                    </a>
                  ))}
                </div>

                <div className="stats-strip">
                  <div className="stat-card">
                    <div className="stat-value">{catalog.stats.total_curated_items}</div>
                    <div className="stat-label">Curated Links</div>
                  </div>
                  <div className="stat-card">
                    <div className="stat-value">{catalog.stats.total_youtube_videos}</div>
                    <div className="stat-label">YouTube Lectures</div>
                  </div>
                  <div className="stat-card">
                    <div className="stat-value">{catalog.stats.total_playlists}</div>
                    <div className="stat-label">Playlists ({catalog.stats.total_playlist_entries} vids)</div>
                  </div>
                  <div className="stat-card">
                    <div className="stat-value">{catalog.stats.total_documents}</div>
                    <div className="stat-label">Books &amp; PDFs</div>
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
                    <div className="stat-label">Board Photos</div>
                  </div>
                  <div className="stat-card">
                    <div className="stat-value">{catalog.stats.total_voice_notes}</div>
                    <div className="stat-label">Voice Notes</div>
                  </div>
                </div>
              </section>

              {/* Curriculum Directory Grid */}
              <div className="section-header">
                <div>
                  <h2 className="section-title">Start Here — Course Directory</h2>
                  <p className="section-sub">
                    Every lecture, playlist, PDF, board photo, and voice note organized by track and organ system.
                  </p>
                </div>
                {!isMobile && (
                  <button
                    type="button"
                    className="action-btn"
                    onClick={() => setSearchOpen(true)}
                  >
                    <Search size={14} /> Search Everything
                  </button>
                )}
              </div>

              <div className="roadmap-grid">
                {catalog.tracks.map((tr) => {
                  const done = trackStudiedCount(tr.id);
                  const total = tr.item_count;
                  return (
                    <button
                      key={tr.id}
                      type="button"
                      className="track-card"
                      onClick={() => navigate({ kind: 'track', trackId: tr.id })}
                    >
                      <div className="track-card-top">
                        <span className="track-icon-box">{renderTrackIcon(tr.icon)}</span>
                        <span className="track-count-badge">{total} items</span>
                      </div>
                      <h3 className="track-card-title">{tr.title}</h3>
                      <p className="track-card-desc">{tr.description}</p>
                      <div className="progress-bar-wrap">
                        <div
                          className="progress-bar-fill"
                          style={{ width: `${pct(done, total)}%` }}
                        />
                      </div>
                      <div className="track-card-foot">
                        <span>
                          {tr.modules.length} module{tr.modules.length === 1 ? '' : 's'}
                        </span>
                        <span>
                          {done}/{total} studied
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>

              {/* Organ-System Quick Jump */}
              <div className="section-header" style={{ marginTop: 10 }}>
                <div>
                  <h2 className="section-title">All Organ Systems &amp; Topics at a Glance</h2>
                  <p className="section-sub">
                    Tap any topic to open its videos, boards, books, and Telegram posts.
                  </p>
                </div>
              </div>

              {isMobile ? (
                <div className="organs-mobile-list">
                  {catalog.tracks.map((tr) => (
                    <div key={tr.id} className="organ-group-card">
                      <div className="organ-group-head">{tr.short_title}</div>
                      {tr.modules.map((mod) => (
                        <button
                          key={mod.id}
                          type="button"
                          className="organ-row-btn"
                          onClick={() =>
                            navigate({ kind: 'module', trackId: tr.id, moduleId: mod.id })
                          }
                        >
                          <div style={{ minWidth: 0, flex: 1 }}>
                            <div className="organ-row-title">{mod.title}</div>
                            <div className="organ-row-desc">{mod.description}</div>
                          </div>
                          <div className="organ-row-right">
                            <span className="track-count-badge">{mod.item_count}</span>
                            <ChevronRight size={15} />
                          </div>
                        </button>
                      ))}
                    </div>
                  ))}
                </div>
              ) : (
                <div className="table-wrap" style={{ marginBottom: 30 }}>
                  <table className="resource-table">
                    <thead>
                      <tr>
                        <th style={{ width: '24%' }}>Track</th>
                        <th style={{ width: '30%' }}>Module / Topic</th>
                        <th>What&rsquo;s Inside</th>
                        <th style={{ width: 100, textAlign: 'right' }}>Items</th>
                      </tr>
                    </thead>
                    <tbody>
                      {catalog.tracks.flatMap((tr) =>
                        tr.modules.map((mod) => (
                          <tr key={`${tr.id}-${mod.id}`}>
                            <td style={{ color: 'var(--text-secondary)', fontSize: '0.84rem' }}>
                              {tr.short_title}
                            </td>
                            <td>
                              <button
                                type="button"
                                style={{
                                  background: 'none',
                                  border: 'none',
                                  padding: 0,
                                  color: 'var(--accent)',
                                  fontWeight: 600,
                                  cursor: 'pointer',
                                  textAlign: 'left',
                                  fontSize: '0.92rem',
                                }}
                                onClick={() =>
                                  navigate({ kind: 'module', trackId: tr.id, moduleId: mod.id })
                                }
                              >
                                {mod.title} →
                              </button>
                            </td>
                            <td style={{ color: 'var(--text-secondary)', fontSize: '0.84rem' }}>
                              {mod.description}
                            </td>
                            <td
                              className="mono"
                              style={{
                                textAlign: 'right',
                                fontSize: '0.8rem',
                                color: 'var(--text-muted)',
                              }}
                            >
                              {mod.item_count}
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              )}

              {/* Recent Highlights */}
              <div className="section-header">
                <div>
                  <h2 className="section-title">Latest Course Additions</h2>
                  <p className="section-sub">
                    Most recent lectures, revisions, and course files indexed from both channels.
                  </p>
                </div>
              </div>
              <ResourceList
                items={[...allItems]
                  .filter((i) => i.date)
                  .sort((a, b) => b.date.localeCompare(a.date))
                  .slice(0, 12)}
                viewMode={effectiveViewMode}
                studied={studied}
                onToggleStudied={toggleStudied}
              />
            </>
          )}

          {page.kind === 'track' && activeTrack && (
            <>
              <div className="module-banner">
                <div className="module-breadcrumb">
                  <button type="button" onClick={() => navigate({ kind: 'home' })}>
                    Home
                  </button>
                  <span>/</span>
                  <span>{activeTrack.short_title}</span>
                </div>
                <h1 className="module-title">{activeTrack.title}</h1>
                <p className="module-desc">{activeTrack.description}</p>
              </div>

              {activeTrack.modules.length > 1 && (
                <div className="roadmap-grid" style={{ marginBottom: 24 }}>
                  {activeTrack.modules.map((mod) => {
                    const mItems = moduleItems(activeTrack.id, mod.id);
                    const done = countStudiedInItems(mItems);
                    return (
                      <button
                        key={mod.id}
                        type="button"
                        className="track-card"
                        style={{ padding: '14px 16px' }}
                        onClick={() =>
                          navigate({
                            kind: 'module',
                            trackId: activeTrack.id,
                            moduleId: mod.id,
                          })
                        }
                      >
                        <div className="track-card-top" style={{ marginBottom: 6 }}>
                          <span
                            style={{
                              fontWeight: 700,
                              fontFamily: 'var(--font-serif)',
                              fontSize: '1.05rem',
                            }}
                          >
                            {mod.title}
                          </span>
                          <span className="track-count-badge">{mod.item_count}</span>
                        </div>
                        <p className="track-card-desc" style={{ marginBottom: 10 }}>
                          {mod.description}
                        </p>
                        <div className="progress-bar-wrap">
                          <div
                            className="progress-bar-fill"
                            style={{ width: `${pct(done, mod.item_count)}%` }}
                          />
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}

              <div className="toolbar">
                <div className="chip-row">
                  {FILTER_GROUPS.map((g) => (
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
                <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
                  <div className="inline-search" style={{ minWidth: 180 }}>
                    <Search size={14} />
                    <input
                      value={localSearch}
                      onChange={(e) => setLocalSearch(e.target.value)}
                      placeholder="Filter this track..."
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

              {activeTrack.modules.map((mod) =>
                mod.sections.map((sec) => {
                  const filtered = sec.items.filter(filterItem);
                  if (filtered.length === 0) return null;
                  return (
                    <section key={`${mod.id}-${sec.id}`} className="section-block">
                      <div className="section-block-head">
                        <h2 className="section-block-title">
                          {activeTrack.modules.length > 1
                            ? `${mod.short_title || mod.title} — `
                            : ''}
                          {sec.title}
                        </h2>
                        <span className="track-count-badge">{filtered.length}</span>
                      </div>
                      <ResourceList
                        items={filtered}
                        viewMode={effectiveViewMode}
                        studied={studied}
                        onToggleStudied={toggleStudied}
                      />
                    </section>
                  );
                })
              )}
            </>
          )}

          {page.kind === 'module' && activeTrack && activeModule && (
            <>
              <div className="module-banner">
                <div className="module-breadcrumb">
                  <button type="button" onClick={() => navigate({ kind: 'home' })}>
                    Home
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
                <h1 className="module-title">{activeModule.title}</h1>
                <p className="module-desc">{activeModule.description}</p>
              </div>

              {activeTrack.modules.length > 1 && (
                <div className="module-pill-strip" aria-label="Switch module">
                  <button
                    type="button"
                    className="filter-chip"
                    onClick={() => navigate({ kind: 'track', trackId: activeTrack.id })}
                  >
                    All {activeTrack.short_title}
                  </button>
                  {activeTrack.modules.map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      className={`filter-chip ${m.id === activeModule.id ? 'active' : ''}`}
                      onClick={() =>
                        navigate({ kind: 'module', trackId: activeTrack.id, moduleId: m.id })
                      }
                    >
                      {m.short_title || m.title} ({m.item_count})
                    </button>
                  ))}
                </div>
              )}

              <div className="toolbar">
                <div className="chip-row">
                  {FILTER_GROUPS.map((g) => (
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
                <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
                  <div className="inline-search" style={{ minWidth: 180 }}>
                    <Search size={14} />
                    <input
                      value={localSearch}
                      onChange={(e) => setLocalSearch(e.target.value)}
                      placeholder="Filter this module..."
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

              {activeModule.sections.map((sec) => {
                const filtered = sec.items.filter(filterItem);
                if (filtered.length === 0) return null;
                return (
                  <section key={sec.id} className="section-block">
                    <div className="section-block-head">
                      <h2 className="section-block-title">{sec.title}</h2>
                      <span className="track-count-badge">{filtered.length}</span>
                    </div>
                    <ResourceList
                      items={filtered}
                      viewMode={effectiveViewMode}
                      studied={studied}
                      onToggleStudied={toggleStudied}
                    />
                  </section>
                );
              })}
            </>
          )}

          <footer className="site-footer">
            <div>
              <strong>Kasr Al-Ainy Pathology Index</strong> — All educational content belongs to{' '}
              <strong>{catalog.instructor}</strong>. Curated from{' '}
              <a href="https://t.me/generalpatheman" target="_blank" rel="noopener noreferrer">
                @generalpatheman
              </a>{' '}
              ({catalog.stats.date_span_gp}) &amp;{' '}
              <a href="https://t.me/systmic198" target="_blank" rel="noopener noreferrer">
                @systmic198
              </a>{' '}
              ({catalog.stats.date_span_sy}).
            </div>
            <div>
              Last synced: <span className="mono">{formatShortDate(catalog.generated_at)}</span> ·{' '}
              <a
                href="https://github.com/mohamedelsaadany-art/ka-pathology-index"
                target="_blank"
                rel="noopener noreferrer"
              >
                GitHub Repo ↗
              </a>
            </div>
          </footer>
        </main>
      </div>

      {/* Fixed Mobile Bottom Tab Bar — Pure Course Shortcuts */}
      <nav className="bottom-nav" aria-label="Mobile navigation">
        <button
          type="button"
          className={`bottom-nav-btn ${page.kind === 'home' && !sidebarOpen && !searchOpen ? 'active' : ''}`}
          onClick={() => navigate({ kind: 'home' })}
        >
          <Home size={20} />
          <span>Home</span>
        </button>
        <button
          type="button"
          className={`bottom-nav-btn ${sidebarOpen ? 'active' : ''}`}
          onClick={() => setSidebarOpen((v) => !v)}
        >
          <BookOpen size={20} />
          <span>Courses</span>
        </button>
        <button
          type="button"
          className={`bottom-nav-btn ${isPlaylistsActive && !sidebarOpen && !searchOpen ? 'active' : ''}`}
          onClick={() =>
            navigate({ kind: 'module', trackId: 'orientation', moduleId: 'playlists' })
          }
        >
          <ListVideo size={20} />
          <span>Playlists</span>
        </button>
        <button
          type="button"
          className={`bottom-nav-btn ${isPracticalActive && !sidebarOpen && !searchOpen ? 'active' : ''}`}
          onClick={() => navigate({ kind: 'track', trackId: 'practical' })}
        >
          <Microscope size={20} />
          <span>Practical</span>
        </button>
        <button
          type="button"
          className={`bottom-nav-btn ${searchOpen ? 'active' : ''}`}
          onClick={() => {
            setSidebarOpen(false);
            setSearchOpen(true);
          }}
        >
          <Search size={20} />
          <span>Search</span>
        </button>
      </nav>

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
