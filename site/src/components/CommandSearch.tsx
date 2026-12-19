import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ExternalLink, Search, X } from 'lucide-react';
import type { ResourceItem, ResourceType } from '../types';
import { TYPE_LABELS, badgeClass, hasArabic, sourceNameForChannel } from '../utils';

interface CommandSearchProps {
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
      const prevBodyOverflow = document.body.style.overflow;
      const prevHtmlOverflow = document.documentElement.style.overflow;
      document.body.style.overflow = 'hidden';
      document.documentElement.style.overflow = 'hidden';
      setTimeout(() => inputRef.current?.focus(), 20);
      return () => {
        document.body.style.overflow = prevBodyOverflow;
        document.documentElement.style.overflow = prevHtmlOverflow;
      };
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
        curated: [...pinned, ...keyItems, ...fallback].slice(0, 12),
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
      for (const it of items) {
        if (it.playlist_videos && it.playlist_videos.length > 0) {
          for (const v of it.playlist_videos) {
            if (v.title.toLowerCase().includes(q)) {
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
    <div
      className="modal-backdrop"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Search module and lecture index"
    >
      <div className="modal-box" onClick={(e) => e.stopPropagation()}>
        <div className="modal-input-row">
          <Search size={18} color="var(--text-muted)" />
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
            style={{ width: 32, height: 32 }}
          >
            <X size={16} />
          </button>
        </div>
        <div className="modal-filter-row" role="tablist" aria-label="Filter search results">
          {SEARCH_FILTERS.map((f) => (
            <button
              key={f.id}
              type="button"
              role="tab"
              aria-selected={typeFilter === f.id}
              className={`filter-chip modal-filter-chip ${typeFilter === f.id ? 'active' : ''}`}
              onClick={() => setTypeFilter(f.id)}
            >
              {f.label}
            </button>
          ))}
        </div>
        <div className="modal-results">
          {totalHits === 0 ? (
            <div className="empty-state" style={{ border: 'none', padding: '28px 16px' }}>
              No matches found for &ldquo;{query}&rdquo;. Try a topic (e.g., Respiratory, GIT, CVS, Inflammation), file name, or post ID.
            </div>
          ) : null}

          {results.curated.length > 0 && (
            <>
              <div className="search-group-label">
                {query ? `Lecture & Module Results (${results.curated.length})` : 'Quick Access Lectures & Books'}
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
                  <div style={{ minWidth: 0, flex: 1 }}>
                    <div className="search-hit-title" dir={hasArabic(it.title) ? 'auto' : 'ltr'}>
                      {it.title}
                    </div>
                    <div className="search-hit-sub">
                      <span className={badgeClass(it.type)}>
                        {TYPE_LABELS[it.type]}
                      </span>
                      {it.duration ? (
                        <span className="search-meta-tok">{it.duration}</span>
                      ) : it.file_size ? (
                        <span className="search-meta-tok">{it.file_size}</span>
                      ) : null}
                      <span className="search-meta-tok search-meta-src">
                        {sourceNameForChannel(it.source_channel)}
                      </span>
                    </div>
                  </div>
                  <ExternalLink
                    size={14}
                    color="var(--text-muted)"
                    style={{ flexShrink: 0, marginTop: 4 }}
                  />
                </a>
              ))}
            </>
          )}

          {results.playlistVids.length > 0 && (
            <>
              <div className="search-group-label">
                Inside YouTube Playlists ({results.playlistVids.length})
              </div>
              {results.playlistVids.map((pv, i) => (
                <a
                  key={`${pv.parent.id}-${pv.index}-${i}`}
                  href={pv.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="search-hit"
                >
                  <div style={{ minWidth: 0, flex: 1 }}>
                    <div className="search-hit-title" dir={hasArabic(pv.title) ? 'auto' : 'ltr'}>
                      #{pv.index} · {pv.title}
                    </div>
                    <div className="search-hit-sub">
                      From playlist: {pv.parent.title}
                      {pv.duration ? ` · ${pv.duration}` : ''}
                    </div>
                  </div>
                  <ExternalLink
                    size={14}
                    color="var(--text-muted)"
                    style={{ flexShrink: 0, marginTop: 4 }}
                  />
                </a>
              ))}
            </>
          )}
        </div>
      </div>
    </div>
  );
};
