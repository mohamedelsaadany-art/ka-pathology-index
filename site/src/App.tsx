import { Fragment, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  ArrowUpRight,
  BookOpen,
  Calendar,
  Check,
  Compass,
  FileText,
  Flame,
  Headphones,
  LayoutGrid,
  Link2,
  List,
  ListVideo,
  Microscope,
  Moon,
  Play,
  Search,
  Send,
  Stethoscope,
  Sun,
} from 'lucide-react';
import { catalog, channelPlaylists } from './data';
import type { ResourceItem, SourceLink } from './types';
import {
  FILTER_GROUPS,
  formatShortDate,
  loadTheme,
  saveTheme,
  useIsMobile,
} from './utils';
import { morph, wave } from './morph';
import { Glider } from './components/Glider';
import { PhoneHome } from './components/PhoneHome';
import { PlaylistsPage } from './components/PlaylistsPage';
import { ResourceList } from './components/ResourceList';
import { CommandSearch, type SearchAnchor } from './components/CommandSearch';
import { SectionAccordion } from './components/SectionAccordion';
import { Staff } from './components/Staff';
import { TissueField } from './components/TissueField';

type PageMode =
  | { kind: 'home' }
  | { kind: 'modules' }
  | { kind: 'playlists' }
  | { kind: 'track'; trackId: string }
  | { kind: 'module'; trackId: string; moduleId: string };

/** Left-to-right place of a page in the menus, so content travels the way the highlight does. */
function pagePlace(p: PageMode): number {
  if (p.kind === 'home') return 0;
  if (p.kind === 'modules') return 1;
  if (p.kind === 'playlists') return 3;
  const track = catalog.tracks.find((t) => t.id === p.trackId);
  const chapter =
    p.kind === 'module' ? 1 + (track?.modules.findIndex((m) => m.id === p.moduleId) ?? 0) : 0;
  const tab = { practical: 4, revisions: 5, 'books-files': 6 }[p.trackId] ?? 2;
  return tab + chapter / 100;
}

/** How a page was left: restored when the student comes back to it. */
type PageView = { scroll: number; filterGroup: string; localSearch: string };

function parseHash(hashStr: string): PageMode {
  const clean = hashStr.replace(/^#\/?/, '').trim();
  if (!clean || clean === 'home') return { kind: 'home' };
  if (clean === 'modules' || clean === 'courses') return { kind: 'modules' };
  // The second address is where playlists used to live; shared links still use it.
  if (clean === 'playlists' || clean === 'module/orientation/playlists') return { kind: 'playlists' };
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
    case 'playlists':
      return '#playlists';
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

/** The two year-long curricula get large cards on Home; the rest are compact. */
const CORE_TRACKS = ['general-pathology', 'systemic-pathology'];

/** Pink and purple alternate through the curriculum; these tracks take the pink part. */
const PINK_TRACKS = ['systemic-pathology', 'practical', 'books-files'];
const partFor = (trackId?: string) =>
  trackId && PINK_TRACKS.includes(trackId) ? 'part-pink' : '';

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
  const [viewMode, setViewMode] = useState<'list' | 'cards'>('list');
  const [localSearch, setLocalSearch] = useState('');
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchAnchor, setSearchAnchor] = useState<SearchAnchor>(null);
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

  /** Opens search over the clicked in-page box, or under the top bar when none is given. */
  const openSearch = (box?: HTMLElement) => {
    const rect = box?.getBoundingClientRect();
    setSearchAnchor(
      rect ? { top: rect.top + window.scrollY, left: rect.left, width: rect.width } : null
    );
    setSearchOpen(true);
  };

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

  // Layout effect: the new colours must be in place when the wave takes its picture.
  useLayoutEffect(() => {
    const root = document.documentElement;
    root.classList.add('theme-switching');
    root.setAttribute('data-theme', theme);
    saveTheme(theme);
    document
      .querySelector('meta[name="theme-color"]')
      ?.setAttribute('content', theme === 'dark' ? '#140D1E' : '#FFFFFF');
    const raf = requestAnimationFrame(() => {
      requestAnimationFrame(() => root.classList.remove('theme-switching'));
    });
    return () => cancelAnimationFrame(raf);
  }, [theme]);

  const pageRef = useRef(page);
  pageRef.current = page;

  const mainRef = useRef<HTMLElement>(null);
  const shownPage = useRef(page);

  // How each visited page was left, by its place in this tab's history.
  const visits = useRef<PageView[]>([]);
  const depth = useRef<number>(window.history.state?.depth ?? 0);
  const viewRef = useRef({ filterGroup, localSearch });
  viewRef.current = { filterGroup, localSearch };
  const pendingScroll = useRef(0);

  const rememberView = () => {
    visits.current[depth.current] = { ...viewRef.current, scroll: window.scrollY };
  };

  const showPage = (next: PageMode, source?: HTMLElement | null, view?: PageView) => {
    const prev = pageRef.current;
    const sameTrack = 'trackId' in prev && 'trackId' in next && prev.trackId === next.trackId;
    pendingScroll.current = view?.scroll ?? 0;
    pageRef.current = next;
    morph(
      () => {
        setPage(next);
        setFilterGroup(view?.filterGroup ?? 'all');
        setLocalSearch(view?.localSearch ?? '');
      },
      { source, sameTrack, direction: pagePlace(next) < pagePlace(prev) ? -1 : 1 }
    );
  };

  // Before paint, so a page never flashes at the wrong position.
  useLayoutEffect(() => {
    window.scrollTo({ top: pendingScroll.current, behavior: 'instant' });
  }, [page]);

  // Browsers without view transitions still get a soft arrival.
  useLayoutEffect(() => {
    const prev = shownPage.current;
    shownPage.current = page;
    if (toHash(prev) === toHash(page) || 'startViewTransition' in document) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const sameTrack = 'trackId' in prev && 'trackId' in page && prev.trackId === page.trackId;
    const target = sameTrack
      ? mainRef.current?.querySelector('.page-body')
      : mainRef.current;
    target?.animate(
      [
        { opacity: 0, transform: 'translateY(14px)' },
        { opacity: 1, transform: 'none' },
      ],
      { duration: 340, easing: 'cubic-bezier(0.22, 1, 0.36, 1)' }
    );
  }, [page]);

  const lastStrip = useRef<HTMLElement | null>(null);
  // Keep the current chapter in view inside the sideways chapter strip.
  useLayoutEffect(() => {
    const active = document.querySelector<HTMLElement>('.module-strip .chip.active');
    const strip = active?.parentElement;
    if (active && strip) {
      strip.scrollTo({
        left: active.offsetLeft - (strip.clientWidth - active.offsetWidth) / 2,
        // Same strip: travel with the highlight. A strip that just appeared starts in place.
        behavior: lastStrip.current === strip ? 'smooth' : 'instant',
      });
    }
    lastStrip.current = strip ?? null;
  }, [page]);

  useEffect(() => {
    window.history.scrollRestoration = 'manual';
    window.history.replaceState({ depth: depth.current }, '');
    // Fires for back, forward, and links typed into the address bar.
    const onPop = (e: PopStateEvent) => {
      rememberView();
      const known: number | undefined = e.state?.depth;
      depth.current = known ?? depth.current + 1;
      if (known === undefined) window.history.replaceState({ depth: depth.current }, '');
      const next = parseHash(window.location.hash);
      if (toHash(next) !== toHash(pageRef.current)) {
        showPage(next, null, known === undefined ? undefined : visits.current[known]);
      }
    };
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setSearchAnchor(null);
        setSearchOpen(true);
      } else if (
        e.key === '/' &&
        document.activeElement?.tagName !== 'INPUT' &&
        document.activeElement?.tagName !== 'TEXTAREA' &&
        document.activeElement?.tagName !== 'SELECT'
      ) {
        e.preventDefault();
        setSearchAnchor(null);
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
    return [...channelPlaylists.map((p) => p.item), ...out];
  }, []);

  /** `source` is the tapped card or topic, which grows into the new page's header. */
  const navigate = (next: PageMode, source?: HTMLElement | null) => {
    const nextHash = toHash(next);
    if (nextHash === toHash(page)) {
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }
    rememberView();
    depth.current += 1;
    visits.current.length = depth.current;
    window.history.pushState({ depth: depth.current }, '', nextHash);
    showPage(next, source);
  };

  /** Returns to where the student came from; a page opened from a shared link goes up a level. */
  const goBack = () => {
    if (depth.current > 0) window.history.back();
    else if (page.kind === 'module') navigate({ kind: 'track', trackId: page.trackId });
    else navigate({ kind: 'modules' });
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

  const effectiveViewMode: 'list' | 'cards' = isMobile ? 'list' : viewMode;

  const isPlaylistsActive = page.kind === 'playlists';
  const isPracticalActive =
    (page.kind === 'track' || page.kind === 'module') && page.trackId === 'practical';
  const isRevisionsActive =
    (page.kind === 'track' || page.kind === 'module') && page.trackId === 'revisions';
  const isBooksActive =
    (page.kind === 'track' || page.kind === 'module') && page.trackId === 'books-files';
  const isPhoneModulesActive =
    page.kind === 'modules' ||
    ((page.kind === 'track' || page.kind === 'module') &&
      !isPracticalActive &&
      !isRevisionsActive);
  const isModulesActive = isPhoneModulesActive && !isBooksActive;

  const latestItems = useMemo(
    () =>
      allItems
        .filter((i) => i.date)
        .sort((a, b) => b.date.localeCompare(a.date))
        .slice(0, 4),
    [allItems]
  );

  // Track and module pages share one layout; only the sections they list differ.
  const pageSections = !activeTrack
    ? []
    : (activeModule ? [activeModule] : activeTrack.modules).flatMap((mod) =>
        mod.sections.map((sec) => ({
          key: `${mod.id}-${sec.id}`,
          anchorId: activeModule ? `sec-${sec.id}` : `sec-${mod.id}-${sec.id}`,
          group: activeModule ? '' : mod.short_title || mod.title,
          heading: sec.title,
          items: sec.items,
        }))
      );
  const visibleSections = pageSections
    .map((s) => ({ ...s, items: s.items.filter(filterItem) }))
    .filter((s) => s.items.length > 0);
  const visibleGroups = [...new Set(visibleSections.map((v) => v.group))];
  const availGroups = FILTER_GROUPS.filter(
    (g) => g.id === 'all' || pageSections.some((s) => s.items.some((it) => g.types?.includes(it.type)))
  );
  const filtering = localSearch.trim() !== '' || filterGroup !== 'all';

  const stats: [number, string][] = [
    [catalog.stats.total_curated_items, 'Links'],
    [catalog.stats.total_youtube_videos, 'Videos'],
    [catalog.stats.total_playlists, 'Playlists'],
    [catalog.stats.total_documents, 'Books & PDFs'],
    [catalog.stats.total_practical_items, 'Practical'],
    [catalog.stats.total_revisions, 'Revisions'],
    [catalog.stats.total_boards, 'Whiteboards'],
    [catalog.stats.total_voice_notes, 'Voice notes'],
  ];

  const navItems: { label: string; active: boolean; to: PageMode }[] = [
    { label: 'Home', active: page.kind === 'home', to: { kind: 'home' } },
    { label: 'Modules', active: isModulesActive, to: { kind: 'modules' } },
    {
      label: 'Playlists',
      active: isPlaylistsActive,
      to: { kind: 'playlists' },
    },
    { label: 'Practical', active: isPracticalActive, to: { kind: 'track', trackId: 'practical' } },
    { label: 'Revisions', active: isRevisionsActive, to: { kind: 'track', trackId: 'revisions' } },
    { label: 'Books', active: isBooksActive, to: { kind: 'track', trackId: 'books-files' } },
  ];

  const mobileTabs = [
    { label: 'Home', active: page.kind === 'home', to: navItems[0].to },
    { label: 'Modules', active: isPhoneModulesActive, to: navItems[1].to },
    { label: 'Playlists', active: isPlaylistsActive, to: navItems[2].to },
    { label: 'Practical', active: isPracticalActive, to: navItems[3].to },
    { label: 'Revisions', active: isRevisionsActive, to: navItems[4].to },
  ];

  return (
    <div>
      <header className="topbar">
        <div className="topbar-inner">
          <button type="button" className="brand" onClick={() => navigate({ kind: 'home' })}>
            <span className="brand-mark" aria-hidden="true">
              <Microscope size={18} />
            </span>
            <span className="brand-title">
              Dr. Eman Khaled
              <span className="brand-sub">Pathology Index</span>
            </span>
          </button>

          <nav className="top-nav" aria-label="Primary">
            {navItems.map((n) => (
              <button
                key={n.label}
                type="button"
                className={`nav-link ${n.active ? 'active' : ''}`}
                aria-current={n.active ? 'page' : undefined}
                onClick={() => navigate(n.to)}
              >
                {n.active && <Glider menu="nav" />}
                {n.label}
              </button>
            ))}
          </nav>

          <button
            type="button"
            className="search-trigger"
            onClick={() => (searchOpen ? setSearchOpen(false) : openSearch())}
            aria-label="Open command search"
          >
            <Search size={16} />
            <span>Search</span>
            <kbd>Ctrl K</kbd>
          </button>

          <button
            type="button"
            className="icon-btn"
            onClick={(e) =>
              wave(() => setTheme((t) => (t === 'light' ? 'dark' : 'light')), e.currentTarget)
            }
            aria-label={`Switch to ${theme === 'light' ? 'dark' : 'light'} mode`}
            title={`Switch to ${theme === 'light' ? 'dark' : 'light'} mode`}
          >
            {theme === 'light' ? (
              <Moon key="moon" size={18} className="theme-icon" />
            ) : (
              <Sun key="sun" size={18} className="theme-icon" />
            )}
          </button>
        </div>

        <nav className="mobile-tabs" aria-label="Mobile navigation">
          {mobileTabs.map((t) => (
            <button
              key={t.label}
              type="button"
              className={`mobile-tab ${t.active ? 'active' : ''}`}
              aria-current={t.active ? 'page' : undefined}
              onClick={() => navigate(t.to)}
            >
              {t.active && <Glider menu="tabs" />}
              {t.label}
            </button>
          ))}
        </nav>
      </header>

      <main ref={mainRef}>
        {page.kind === 'home' && isMobile && (
          <PhoneHome
            tracks={catalog.tracks}
            topics={QUICK_TOPICS}
            playlistCount={channelPlaylists.length}
            onPlaylists={(source) => navigate({ kind: 'playlists' }, source)}
            onSearch={() => openSearch()}
            onOpen={(trackId, moduleId, source) =>
              navigate(
                moduleId ? { kind: 'module', trackId, moduleId } : { kind: 'track', trackId },
                source
              )
            }
          />
        )}
        {page.kind === 'home' && !isMobile && (
          <section className="hero">
            <Staff />
            <div className="wrap hero-inner">
              <div className="hero-copy">
                <h1 className="hero-title">{catalog.title}</h1>
                <p className="hero-theme">
                  Symphony of <span className="ink-pink">Pink</span> and{' '}
                  <span className="ink-purple">Purple</span>
                </p>
                <p className="hero-lead">{catalog.subtitle}</p>
                <button
                  type="button"
                  className="hero-search"
                  onClick={(e) => openSearch(e.currentTarget)}
                  aria-label="Search lectures, playlists, PDFs, or topics"
                >
                  <Search size={19} />
                  <span>Search lectures, PDFs, topics…</span>
                  <kbd>/</kbd>
                </button>
                <div className="hero-actions">
                  <a
                    className="btn btn-primary"
                    href={catalog.sources[0].url}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    <Play size={15} fill="currentColor" /> Watch on YouTube
                  </a>
                  <button
                    type="button"
                    className="btn btn-outline"
                    onClick={() => navigate({ kind: 'modules' })}
                  >
                    All modules <ArrowRight size={15} />
                  </button>
                </div>
              </div>
              <TissueField />
            </div>
          </section>
        )}

        <div className={`wrap ${partFor(activeTrack?.id)}`}>
          {page.kind === 'home' && (
            <>
              {!isMobile && (
                <dl className="stats">
                  {stats.map(([value, label]) => (
                    <div key={label}>
                      <dt>{label}</dt>
                      <dd>{value}</dd>
                    </div>
                  ))}
                </dl>
              )}

              <section className="block block-sources">
                <h2 className="block-title">Official sources</h2>
                <div className="source-grid">
                  {catalog.sources.map((s) => (
                    <a
                      key={s.url}
                      href={s.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className={`source source-${s.platform}`}
                    >
                      <span className="source-icon" aria-hidden="true">
                        {renderSourceIcon(s.platform)}
                      </span>
                      <span className="source-copy">
                        <span className="source-title">
                          {isMobile ? shortSourceLabel(s) : s.label}
                        </span>
                        <span className="source-cta">{s.cta}</span>
                      </span>
                      <ArrowUpRight size={16} className="source-arrow" />
                    </a>
                  ))}
                </div>
              </section>

              {!isMobile && (
                <section className="block">
                  <h2 className="block-title">Browse by track</h2>
                  <div className="core-grid">
                    {catalog.tracks
                      .filter((tr) => CORE_TRACKS.includes(tr.id))
                      .map((tr) => (
                        <div key={tr.id} className={`core-card core-${tr.id}`}>
                          <button
                            type="button"
                            className="core-head"
                            onClick={(e) =>
                              navigate({ kind: 'track', trackId: tr.id }, e.currentTarget.parentElement)
                            }
                          >
                            <span className="core-title">
                              {tr.short_title}
                              <span className="core-count">
                                {tr.item_count} <ArrowRight size={20} />
                              </span>
                            </span>
                            <span className="core-desc">{tr.description}</span>
                          </button>
                          <div className="core-topics">
                            {QUICK_TOPICS.filter((qt) => qt.trackId === tr.id).map((qt) => (
                              <button
                                key={qt.moduleId}
                                type="button"
                                onClick={(e) =>
                                  navigate(
                                    { kind: 'module', trackId: qt.trackId, moduleId: qt.moduleId },
                                    e.currentTarget
                                  )
                                }
                              >
                                {qt.label}
                              </button>
                            ))}
                          </div>
                        </div>
                      ))}
                  </div>
                  <div className="track-grid">
                    <button
                      type="button"
                      className="track-card"
                      onClick={(e) => navigate({ kind: 'playlists' }, e.currentTarget)}
                    >
                      <span className="track-icon">
                        <ListVideo size={20} />
                      </span>
                      <span className="track-title">Playlists</span>
                      <span className="track-desc">
                        Every playlist on Dr. Eman&rsquo;s YouTube channel, with all its lectures.
                      </span>
                      <span className="count">{channelPlaylists.length}</span>
                    </button>
                    {catalog.tracks
                      .filter((tr) => !CORE_TRACKS.includes(tr.id))
                      .map((tr) => (
                        <button
                          key={tr.id}
                          type="button"
                          className={`track-card ${partFor(tr.id)}`}
                          onClick={(e) => navigate({ kind: 'track', trackId: tr.id }, e.currentTarget)}
                        >
                          <span className="track-icon">{renderTrackIcon(tr.icon, 20)}</span>
                          <span className="track-title">{tr.short_title}</span>
                          <span className="track-desc">{tr.description}</span>
                          <span className="count">{tr.item_count}</span>
                        </button>
                      ))}
                  </div>
                </section>
              )}

              <section className="block">
                <div className="block-head">
                  <h2 className="block-title">Latest additions</h2>
                  <button type="button" className="text-btn" onClick={() => openSearch()}>
                    Search all {allItems.length}
                  </button>
                </div>
                <div className="panel">
                  <ResourceList items={isMobile ? latestItems.slice(0, 3) : latestItems} viewMode="list" />
                </div>
              </section>
            </>
          )}

          {page.kind === 'playlists' && (
            <PlaylistsPage
              kind={filterGroup}
              onKind={setFilterGroup}
              query={localSearch}
              onQuery={setLocalSearch}
              viewMode={effectiveViewMode}
              channelUrl={catalog.sources[0].url}
            />
          )}

          {page.kind === 'modules' && (
            <>
              <div className="page-head">
                <h1 className="page-title">All modules</h1>
                <p className="page-desc">
                  Pick a topic to open its lectures, playlists, books, whiteboards and Telegram posts.
                </p>
              </div>
              <div className="directory">
                {catalog.tracks.map((tr) => (
                  <section key={tr.id} className={`directory-row ${partFor(tr.id)}`}>
                    <button
                      type="button"
                      className="directory-head"
                      onClick={(e) => navigate({ kind: 'track', trackId: tr.id }, e.currentTarget)}
                    >
                      <span className="track-icon">{renderTrackIcon(tr.icon, 20)}</span>
                      <span className="directory-copy">
                        <span className="directory-title">
                          {tr.short_title}
                          <span className="directory-all">
                            All {tr.item_count} <ArrowRight size={15} />
                          </span>
                        </span>
                        <span className="directory-desc">{tr.description}</span>
                      </span>
                    </button>
                    <div className="chip-row">
                      {tr.modules.length > 1 && tr.modules.map((mod) => (
                        <button
                          key={mod.id}
                          type="button"
                          className="chip"
                          onClick={(e) =>
                            navigate(
                              { kind: 'module', trackId: tr.id, moduleId: mod.id },
                              e.currentTarget
                            )
                          }
                        >
                          {mod.short_title || mod.title}
                          <span className="chip-count">{mod.item_count}</span>
                        </button>
                      ))}
                    </div>
                  </section>
                ))}
              </div>
            </>
          )}

          {activeTrack && (page.kind === 'track' || activeModule) && (
            <>
              <div className="page-head">
                <div className="page-head-top">
                  <nav className="breadcrumb" aria-label="Breadcrumb">
                    <button
                      type="button"
                      className="crumb-back"
                      onClick={goBack}
                      aria-label="Go back"
                    >
                      <ArrowLeft size={17} />
                    </button>
                    <button type="button" onClick={() => navigate({ kind: 'modules' })}>
                      Modules
                    </button>
                    {activeModule && (
                      <>
                        <span aria-hidden="true">/</span>
                        <button
                          type="button"
                          onClick={() => navigate({ kind: 'track', trackId: activeTrack.id })}
                        >
                          {activeTrack.short_title}
                        </button>
                      </>
                    )}
                  </nav>
                  <button
                    type="button"
                    className={`text-btn copy-link ${copiedLink ? 'copied' : ''}`}
                    onClick={handleCopyLink}
                    aria-label={copiedLink ? 'Link copied' : 'Copy link to this page'}
                  >
                    {copiedLink ? <Check size={15} /> : <Link2 size={15} />}
                    <span>{copiedLink ? 'Copied' : 'Copy link'}</span>
                  </button>
                </div>
                <h1 className="page-title">{(activeModule ?? activeTrack).title}</h1>
                <p className="page-desc">{(activeModule ?? activeTrack).description}</p>
              </div>

              {activeTrack.modules.length > 1 && (
                <nav className="chip-row module-strip" aria-label="Switch chapter">
                  <button
                    type="button"
                    className={`chip ${activeModule ? '' : 'active'}`}
                    onClick={() => navigate({ kind: 'track', trackId: activeTrack.id })}
                  >
                    {!activeModule && <Glider menu="modules" />}
                    All<span className="chip-count">{activeTrack.item_count}</span>
                  </button>
                  {activeTrack.modules.map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      className={`chip ${m.id === activeModule?.id ? 'active' : ''}`}
                      onClick={() =>
                        navigate({ kind: 'module', trackId: activeTrack.id, moduleId: m.id })
                      }
                    >
                      {m.id === activeModule?.id && <Glider menu="modules" />}
                      {m.short_title || m.title}
                      <span className="chip-count">{m.item_count}</span>
                    </button>
                  ))}
                </nav>
              )}

              <div className="toolbar">
                <label className="inline-search">
                  <Search size={16} />
                  <input
                    value={localSearch}
                    onChange={(e) => setLocalSearch(e.target.value)}
                    placeholder="Filter this page…"
                    aria-label="Filter lectures and files on this page"
                  />
                </label>
                {isMobile && availGroups.length > 2 && (
                  <select
                    className={`format-select ${filterGroup === 'all' ? '' : 'active'}`}
                    value={filterGroup}
                    onChange={(e) => setFilterGroup(e.target.value)}
                    aria-label="Filter by format"
                  >
                    {availGroups.map((g) => (
                      <option key={g.id} value={g.id}>
                        {g.id === 'all' ? 'All types' : g.label}
                      </option>
                    ))}
                  </select>
                )}
                {!isMobile && availGroups.length > 2 && (
                  <div className="filter-tabs" role="group" aria-label="Filter by format">
                    {availGroups.map((g) => (
                      <button
                        key={g.id}
                        type="button"
                        className={filterGroup === g.id ? 'active' : ''}
                        aria-pressed={filterGroup === g.id}
                        onClick={() => setFilterGroup(g.id)}
                      >
                        {filterGroup === g.id && <Glider menu={`filter-${page.kind}`} />}
                        {g.label}
                      </button>
                    ))}
                  </div>
                )}
                {!isMobile && (
                  <div className="view-toggle" role="group" aria-label="View mode">
                    <button
                      type="button"
                      className={viewMode === 'list' ? 'active' : ''}
                      aria-pressed={viewMode === 'list'}
                      aria-label="List view"
                      title="List view"
                      onClick={() => setViewMode('list')}
                    >
                      {viewMode === 'list' && <Glider menu="view" />}
                      <List size={17} />
                    </button>
                    <button
                      type="button"
                      className={viewMode === 'cards' ? 'active' : ''}
                      aria-pressed={viewMode === 'cards'}
                      aria-label="Card view"
                      title="Card view"
                      onClick={() => setViewMode('cards')}
                    >
                      {viewMode === 'cards' && <Glider menu="view" />}
                      <LayoutGrid size={17} />
                    </button>
                  </div>
                )}
              </div>

              <div className="page-body">
                {visibleGroups.map((group) => (
                  <Fragment key={group}>
                    {group && visibleGroups.length > 1 && <h2 className="group-title">{group}</h2>}
                    <div className="acc-group">
                      {visibleSections
                        .filter((vs) => vs.group === group)
                        .map((vs) => (
                          <SectionAccordion
                            key={`${toHash(page)}-${vs.key}`}
                            memoryKey={`${toHash(page)}-${vs.key}`}
                            id={vs.anchorId}
                            title={vs.heading}
                            items={vs.items}
                            viewMode={effectiveViewMode}
                            defaultOpen={
                              activeModule
                                ? vs.key === visibleSections[0].key || pageSections.length <= 2
                                : pageSections.length === 1
                            }
                            forceOpen={filtering}
                            plain={pageSections.length === 1}
                          />
                        ))}
                    </div>
                  </Fragment>
                ))}
              </div>
              {visibleSections.length === 0 && (
                <div className="empty-state">
                  <p>Nothing on this page matches that filter.</p>
                  <button
                    type="button"
                    className="btn btn-soft"
                    onClick={() => {
                      setLocalSearch('');
                      setFilterGroup('all');
                    }}
                  >
                    Clear filters
                  </button>
                </div>
              )}
            </>
          )}

          <footer className="site-footer">
            <p>
              Lectures, notes and books belong to <strong>Dr. Eman Khaled, MD</strong>.
            </p>
            <p>Updated {formatShortDate(catalog.generated_at)}</p>
          </footer>
        </div>
      </main>

      {showBackToTop && !searchOpen && (
        <button
          type="button"
          className="back-to-top"
          onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
          aria-label="Back to top"
          title="Back to top"
        >
          <ArrowUp size={18} />
        </button>
      )}

      <CommandSearch
        anchor={isMobile ? null : searchAnchor}
        open={searchOpen}
        onClose={() => setSearchOpen(false)}
        items={allItems}
        onJumpToModule={(trackId, moduleId) =>
          navigate(
            trackId === 'playlists' ? { kind: 'playlists' } : { kind: 'module', trackId, moduleId }
          )
        }
      />
    </div>
  );
}
