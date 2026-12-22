import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowUpRight, Search, X } from 'lucide-react';
import type { ResourceItem, ResourceType } from '../types';
import { TYPE_LABELS, hasArabic, sourceNameForChannel } from '../utils';
import { TypeTile } from './ResourceList';

/** Where the panel opens: over an in-page search box, or (null) under the top bar. */
export type SearchAnchor = { top: number; left: number; width: number } | null;

interface CommandSearchProps {
  anchor: SearchAnchor;
  open: boolean;
  onClose: () => void;
  items: ResourceItem[];
  onJumpToModule: (trackId: string, moduleId: string) => void;
}

const SEARCH_FILTERS: { id: string; label: string; types?: ResourceType[] }[] = [
  { id: 'all', label: 'All' },
  { id: 'videos', label: 'Videos', types: ['youtube', 'video'] },
  { id: 'playlists', label: 'Playlists', types: ['playlist'] },
  { id: 'books', label: 'Books & PDFs', types: ['pdf', 'book'] },
  { id: 'practical', label: 'Practical', types: ['practical', 'slides', 'jars'] },
  { id: 'revisions', label: 'Revisions', types: ['revision', 'exam_night', 'voice'] },
];

export const CommandSearch: React.FC<CommandSearchProps> = ({
  anchor,
  open,
  onClose,
  items,
  onJumpToModule,
}) => {
  const [query, setQuery] = useState('');
  const [typeFilter, setTypeFilter] = useState<string>('all');
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (open) {
      const t = setTimeout(() => inputRef.current?.focus({ preventScroll: true }), 20);
      return () => clearTimeout(t);
    } else {
      setQuery('');
      setTypeFilter('all');
    }
  }, [open]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && open) onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  const results = useMemo(() => {
    const q = query.trim().toLowerCase().replace(/^#/, '');
    const activeFilter = SEARCH_FILTERS.find((f) => f.id === typeFilter);
    const matchesType = (it: ResourceItem) =>
      !activeFilter?.types || activeFilter.types.includes(it.type);
    const filteredPool = items.filter(matchesType);

    if (!q) {
      // Curated high-value Quick Access picks when Search opens (playlists, 2027 orientation, core books, key revisions)
      const priorityIds = new Set([
        'sy-ori-1018',
        'sy-ori-1019',
        'sy-ori-1146',
        'pl-PLH62HPCOeeQ4',
        'pl-PLHM_2KJJH34Ex1xAM67U8YPAT8SubLmHx',
        'pl-PLYi-8JQPg6Ns',
        'pl-PLU9EI4oLDHG4',
        'pl-PLHM_2KJJH34Hk2YOUVQ5Nmkg5eMafpUKH',
      ]);
      const pinned = filteredPool.filter((it) => priorityIds.has(it.id));
      const keyItems = filteredPool
        .filter((it) => !priorityIds.has(it.id) && it.is_high_yield)
        .slice(0, Math.max(0, 12 - pinned.length));
      const fallback = filteredPool
        .filter((it) => !priorityIds.has(it.id) && !keyItems.includes(it))
        .slice(0, Math.max(0, 12 - pinned.length - keyItems.length));
      return {
        curated: [...pinned, ...keyItems, ...fallback].slice(0, 5),
        playlistVids: [] as {
          parent: ResourceItem;
          title: string;
          url: string;
          duration: string;
          index: number;
        }[],
      };
    }

    const curated = filteredPool
      .filter((it) => {
        const hay = [
          it.title,
          it.context_note,
          it.module,
          it.section,
          it.track,
          it.source_channel,
          String(it.source_id),
          it.tags.join(' '),
          it.file_size || '',
          it.cohort || '',
        ]
          .join(' ')
          .toLowerCase();
        return hay.includes(q);
      })
      .slice(0, 25);

    const includePlVids = typeFilter === 'all' || typeFilter === 'videos' || typeFilter === 'playlists';
    const playlistVids: {
      parent: ResourceItem;
      title: string;
      url: string;
      duration: string;
      index: number;
    }[] = [];
    if (includePlVids) {
      // One lecture is often in several playlists: list it once, from the newest.
      const listed = new Set<string>();
      for (const it of items) {
        if (it.playlist_videos && it.playlist_videos.length > 0) {
          for (const v of it.playlist_videos) {
            if (v.title.toLowerCase().includes(q) && !listed.has(v.video_id)) {
              listed.add(v.video_id);
              playlistVids.push({
                parent: it,
                title: v.title,
                url: v.url,
                duration: v.duration,
                index: v.index,
              });
              if (playlistVids.length >= 16) break;
            }
          }
        }
        if (playlistVids.length >= 16) break;
      }
    }

    return { curated, playlistVids };
  }, [query, typeFilter, items]);

  if (!open) return null;

  const totalHits = results.curated.length + results.playlistVids.length;

  return (
    <>
      <div className="search-dismiss" onClick={onClose} />
      <div
        className={`search-panel ${anchor ? 'in-place' : ''}`}
        style={anchor ?? undefined}
        role="dialog"
        aria-label="Search module and lecture index"
      >
        <div className="search-input-row">
          <Search size={19} />
          <input
            ref={inputRef}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search lectures, PDFs, topics…"
            aria-label="Search query"
          />
          <button
            className="icon-btn"
            onClick={onClose}
            aria-label="Close search"
          >
            <X size={16} />
          </button>
        </div>
        {query.trim() && (
          <div className="search-filter-row" role="tablist" aria-label="Filter search results">
            {SEARCH_FILTERS.map((f) => (
              <button
                key={f.id}
                type="button"
                role="tab"
                aria-selected={typeFilter === f.id}
                className={`chip ${typeFilter === f.id ? 'active' : ''}`}
                onClick={() => setTypeFilter(f.id)}
              >
                {f.label}
              </button>
            ))}
          </div>
        )}
        <div className="search-results">
          {totalHits === 0 ? (
            <div className="empty-state">
              No matches found for &ldquo;{query}&rdquo;. Try a topic (e.g., Respiratory, GIT, CVS, Inflammation), file name, or post ID.
            </div>
          ) : null}

          {results.curated.length > 0 && (
            <>
              <div className="search-group-label">
                {query ? `Lectures and files (${results.curated.length})` : 'Popular'}
              </div>
              {results.curated.map((it) => (
                <a
                  key={it.id}
                  href={it.primary_url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="search-hit"
                  onClick={(e) => {
                    if (e.shiftKey) {
                      e.preventDefault();
                      onJumpToModule(it.track, it.module);
                      onClose();
                    }
                  }}
                >
                  <TypeTile type={it.type} size={15} />
                  <div className="search-hit-body">
                    <div className="search-hit-title" dir={hasArabic(it.title) ? 'auto' : 'ltr'}>
                      {it.title}
                    </div>
                    <div className="search-hit-sub">
                      <span>{TYPE_LABELS[it.type]}</span>
                      {it.duration ? (
                        <span>{it.duration}</span>
                      ) : it.file_size ? (
                        <span>{it.file_size}</span>
                      ) : null}
                      <span>
                        {sourceNameForChannel(it.source_channel)}
                      </span>
                    </div>
                  </div>
                  <ArrowUpRight size={16} className="search-hit-arrow" />
                </a>
              ))}
            </>
          )}

          {results.playlistVids.length > 0 && (
            <>
              <div className="search-group-label">
                Inside playlists ({results.playlistVids.length})
              </div>
              {results.playlistVids.map((pv, i) => (
                <a
                  key={`${pv.parent.id}-${pv.index}-${i}`}
                  href={pv.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="search-hit"
                >
                  <TypeTile type="youtube" size={15} />
                  <div className="search-hit-body">
                    <div className="search-hit-title" dir={hasArabic(pv.title) ? 'auto' : 'ltr'}>
                      #{pv.index} · {pv.title}
                    </div>
                    <div className="search-hit-sub">
                      <span>From playlist: {pv.parent.title}</span>
                      {pv.duration && <span>{pv.duration}</span>}
                    </div>
                  </div>
                  <ArrowUpRight size={16} className="search-hit-arrow" />
                </a>
              ))}
            </>
          )}
        </div>
      </div>
    </>
  );
};
