import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ExternalLink, Search, X } from 'lucide-react';
import type { ResourceItem } from '../types';
import { TYPE_LABELS, badgeClass, hasArabic, sourceNameForChannel } from '../utils';

interface CommandSearchProps {
  open: boolean;
  onClose: () => void;
  items: ResourceItem[];
  onJumpToModule: (trackId: string, moduleId: string) => void;
}

export const CommandSearch: React.FC<CommandSearchProps> = ({
  open,
  onClose,
  items,
  onJumpToModule,
}) => {
  const [query, setQuery] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (open) {
      setTimeout(() => inputRef.current?.focus(), 20);
    } else {
      setQuery('');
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
      const pinned = items.filter((it) => priorityIds.has(it.id));
      const books = items
        .filter((it) => !priorityIds.has(it.id) && it.type === 'book' && it.is_high_yield)
        .slice(0, 3);
      const fallback = items
        .filter(
          (it) =>
            !priorityIds.has(it.id) &&
            !books.includes(it) &&
            (it.type === 'playlist' || it.type === 'exam_night')
        )
        .slice(0, Math.max(0, 10 - pinned.length - books.length));
      return {
        curated: [...pinned, ...books, ...fallback].slice(0, 10),
        playlistVids: [] as {
          parent: ResourceItem;
          title: string;
          url: string;
          duration: string;
          index: number;
        }[],
      };
    }

    const curated = items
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

    const playlistVids: {
      parent: ResourceItem;
      title: string;
      url: string;
      duration: string;
      index: number;
    }[] = [];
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

    return { curated, playlistVids };
  }, [query, items]);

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
            placeholder="Search lectures, playlists, PDFs, Arabic, or #ID…"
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
                    <div className="search-hit-sub" dir={hasArabic(it.context_note) ? 'auto' : 'ltr'}>
                      <span className={badgeClass(it.type)} style={{ marginRight: 6 }}>
                        {TYPE_LABELS[it.type]}
                      </span>
                      <span className="mono">{sourceNameForChannel(it.source_channel)} #{it.source_id}</span> · {it.section}
                      {it.duration ? ` · ${it.duration}` : ''}
                      {it.file_size ? ` · ${it.file_size}` : ''}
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
