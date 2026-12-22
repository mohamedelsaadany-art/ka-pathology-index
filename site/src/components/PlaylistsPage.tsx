import React from 'react';
import { ArrowUpRight, Search } from 'lucide-react';
import { channelPlaylists } from '../data';
import type { PlaylistKind } from '../data';
import { Glider } from './Glider';
import { SectionAccordion } from './SectionAccordion';

const KINDS: { id: PlaylistKind | 'all'; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'general', label: 'General' },
  { id: 'systemic', label: 'Systemic' },
  { id: 'practical', label: 'Practical' },
  { id: 'revision', label: 'Revisions' },
  { id: 'other', label: 'More' },
];

interface PlaylistsPageProps {
  kind: string;
  onKind: (kind: string) => void;
  query: string;
  onQuery: (query: string) => void;
  viewMode: 'list' | 'cards';
  channelUrl: string;
}

export const PlaylistsPage: React.FC<PlaylistsPageProps> = ({
  kind,
  onKind,
  query,
  onQuery,
  viewMode,
  channelUrl,
}) => {
  const q = query.trim().toLowerCase();
  const shown = channelPlaylists.filter(
    (p) =>
      (kind === 'all' || p.kind === kind) &&
      (!q ||
        p.item.title.toLowerCase().includes(q) ||
        p.item.playlist_videos?.some((v) => v.title.toLowerCase().includes(q)))
  );
  const recent = shown.filter((p) => p.recent).map((p) => p.item);
  const earlier = shown.filter((p) => !p.recent).map((p) => p.item);

  return (
    <>
      <div className="page-head">
        <div className="page-head-row">
          <h1 className="page-title">Playlists</h1>
          <a className="btn btn-soft" href={channelUrl} target="_blank" rel="noopener noreferrer">
            YouTube channel <ArrowUpRight size={15} />
          </a>
        </div>
        <p className="page-desc">
          Every playlist on Dr. Eman&rsquo;s YouTube channel, newest first. Open one to see its
          lectures.
        </p>
      </div>

      <div className="chip-row module-strip" role="group" aria-label="Playlists by subject">
        {KINDS.map((k) => (
          <button
            key={k.id}
            type="button"
            className={`chip ${kind === k.id ? 'active' : ''}`}
            aria-pressed={kind === k.id}
            onClick={(e) => {
              onKind(k.id);
              e.currentTarget.scrollIntoView({ behavior: 'smooth', block: 'nearest', inline: 'center' });
            }}
          >
            {kind === k.id && <Glider menu="playlist-kinds" />}
            {k.label}
            <span className="chip-count">
              {k.id === 'all'
                ? channelPlaylists.length
                : channelPlaylists.filter((p) => p.kind === k.id).length}
            </span>
          </button>
        ))}
      </div>

      <div className="toolbar">
        <label className="inline-search">
          <Search size={16} />
          <input
            value={query}
            onChange={(e) => onQuery(e.target.value)}
            placeholder="Find a playlist or lecture…"
            aria-label="Find a playlist or a lecture inside one"
          />
        </label>
      </div>

      <div className="page-body">
        {recent.length > 0 && (
          <div className="acc-group">
            <SectionAccordion
              key={`recent-${kind}`}
              memoryKey={`playlists-recent-${kind}`}
              id="recent-playlists"
              title="Newest playlists"
              items={recent}
              viewMode={viewMode}
              defaultOpen
              forceOpen
              plain
            />
          </div>
        )}
        {earlier.length > 0 && (
          <div className="acc-group">
            <SectionAccordion
              key={`earlier-${kind}`}
              memoryKey={`playlists-earlier-${kind}`}
              id="earlier-playlists"
              title="Earlier years"
              items={earlier}
              viewMode={viewMode}
              defaultOpen={recent.length === 0}
              forceOpen={q !== ''}
            />
          </div>
        )}
        {shown.length === 0 && (
          <div className="empty-state">
            <p>No playlist or lecture matches &ldquo;{query}&rdquo;.</p>
            <button
              type="button"
              className="btn btn-soft"
              onClick={() => {
                onQuery('');
                onKind('all');
              }}
            >
              Show all playlists
            </button>
          </div>
        )}
      </div>
    </>
  );
};
