import React, { useState } from 'react';
import {
  Check,
  ChevronDown,
  ChevronRight,
  ExternalLink,
  ListVideo,
  Sparkles,
} from 'lucide-react';
import type { ResourceItem } from '../types';
import {
  TYPE_LABELS,
  actionLabelForUrl,
  badgeClass,
  formatShortDate,
  hasArabic,
  isYouTubeUrl,
} from '../utils';

interface ResourceListProps {
  items: ResourceItem[];
  viewMode: 'table' | 'cards';
  studied: Set<string>;
  onToggleStudied: (id: string) => void;
}

const PlaylistDrawer: React.FC<{
  item: ResourceItem;
  studied: Set<string>;
  onToggleStudied: (id: string) => void;
}> = ({ item, studied, onToggleStudied }) => {
  const [expanded, setExpanded] = useState(false);
  const vids = item.playlist_videos || [];
  if (vids.length === 0) return null;

  return (
    <div>
      <button
        type="button"
        className="playlist-toggle"
        onClick={() => setExpanded((v) => !v)}
        aria-expanded={expanded}
      >
        <ListVideo size={14} />
        {expanded ? <ChevronDown size={13} /> : <ChevronRight size={13} />}
        {expanded ? 'Hide' : 'Show'} {vids.length} lectures in playlist
      </button>
      {expanded && (
        <div className="playlist-drawer">
          {vids.map((v) => {
            const vidKey = `pl:${item.id}:${v.video_id}`;
            const isDone = studied.has(vidKey);
            return (
              <div key={vidKey} className="playlist-row">
                <button
                  type="button"
                  className={`check-btn ${isDone ? 'checked' : ''}`}
                  style={{ width: 18, height: 18, marginTop: 0 }}
                  onClick={() => onToggleStudied(vidKey)}
                  aria-label={`Mark lecture ${v.index} as studied`}
                >
                  <Check size={11} strokeWidth={3} />
                </button>
                <span className="playlist-idx">{v.index}</span>
                <a
                  href={v.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="playlist-vid-title"
                  dir={hasArabic(v.title) ? 'auto' : 'ltr'}
                >
                  {v.title}
                </a>
                {v.duration && <span className="playlist-vid-dur">{v.duration}</span>}
                <a
                  href={v.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  style={{ color: 'var(--text-muted)', display: 'inline-flex' }}
                  aria-label={`Open ${v.title}`}
                >
                  <ExternalLink size={13} />
                </a>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};

const ContextNote: React.FC<{ text: string }> = ({ text }) => {
  const [expanded, setExpanded] = useState(false);
  const long = text.length > 160;
  const shown = long && !expanded ? text.slice(0, 158).trimEnd() + '…' : text;
  return (
    <div>
      <p className="res-context" dir={hasArabic(text) ? 'auto' : 'ltr'}>
        {shown}
      </p>
      {long && (
        <button
          type="button"
          className="context-toggle-btn"
          onClick={() => setExpanded((v) => !v)}
        >
          {expanded ? 'Show less' : 'Read more'}
        </button>
      )}
    </div>
  );
};

export const ResourceList: React.FC<ResourceListProps> = ({
  items,
  viewMode,
  studied,
  onToggleStudied,
}) => {
  if (items.length === 0) {
    return (
      <div className="empty-state">
        No resources match the selected filter. Try switching to <strong>All</strong> or clearing the search box.
      </div>
    );
  }

  if (viewMode === 'cards') {
    return (
      <div className="cards-grid">
        {items.map((item) => {
          const isDone = studied.has(item.id);
          const yt = isYouTubeUrl(item.primary_url);
          return (
            <article key={item.id} className={`res-card ${isDone ? 'is-done' : ''}`}>
              <div className="res-card-head">
                <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap', minWidth: 0 }}>
                  <span className={badgeClass(item.type)}>{TYPE_LABELS[item.type]}</span>
                  {item.is_high_yield && (
                    <span className="badge badge-revision">
                      <Sparkles size={11} /> Key
                    </span>
                  )}
                  {item.duration && (
                    <span className="tag-pill mono">{item.duration}</span>
                  )}
                  {item.file_size && (
                    <span className="tag-pill mono">{item.file_size}</span>
                  )}
                </div>
                <button
                  type="button"
                  className={`check-btn ${isDone ? 'checked' : ''}`}
                  onClick={() => onToggleStudied(item.id)}
                  aria-label={`Mark ${item.title} as studied`}
                  title={isDone ? 'Studied' : 'Mark as studied'}
                >
                  <Check size={15} strokeWidth={3} />
                </button>
              </div>
              <h4 className="res-title" dir={hasArabic(item.title) ? 'auto' : 'ltr'}>
                <a href={item.primary_url} target="_blank" rel="noopener noreferrer">
                  {item.title}
                </a>
              </h4>
              {item.context_note && <ContextNote text={item.context_note} />}
              <PlaylistDrawer item={item} studied={studied} onToggleStudied={onToggleStudied} />
              {item.related_links.length > 0 && (
                <div className="companion-row">
                  {item.related_links.map((lk, idx) => (
                    <a
                      key={idx}
                      href={lk.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="companion-link"
                    >
                      {lk.label}
                      {lk.meta ? ` (${lk.meta})` : ''}
                      <ExternalLink size={11} />
                    </a>
                  ))}
                </div>
              )}
              <div className="res-card-meta-line">
                <a
                  href={item.source_url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="meta-id"
                >
                  @{item.source_channel === 'generalpatheman' ? 'GP' : 'SY'} #{item.source_id}
                </a>
                {item.date && <span>· {formatShortDate(item.date)}</span>}
                {item.cohort && <span>· {item.cohort}</span>}
              </div>
              <div className="res-card-foot" style={{ marginTop: 10 }}>
                <a
                  href={item.primary_url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className={`action-btn ${yt ? 'yt' : ''}`}
                >
                  {actionLabelForUrl(item.primary_url, item.type)}
                  <ExternalLink size={14} />
                </a>
              </div>
            </article>
          );
        })}
      </div>
    );
  }

  return (
    <div className="table-wrap">
      <table className="resource-table">
        <thead>
          <tr>
            <th className="col-check" aria-label="Done">✓</th>
            <th>Topic &amp; Context ("What's inside")</th>
            <th className="col-type">Type</th>
            <th className="col-meta">Details &amp; Source</th>
            <th className="col-action">Open</th>
          </tr>
        </thead>
        <tbody>
          {items.map((item) => {
            const isDone = studied.has(item.id);
            const yt = isYouTubeUrl(item.primary_url);
            return (
              <tr key={item.id} className={isDone ? 'is-done' : ''}>
                <td className="col-check">
                  <button
                    type="button"
                    className={`check-btn ${isDone ? 'checked' : ''}`}
                    onClick={() => onToggleStudied(item.id)}
                    aria-label={`Mark ${item.title} as studied`}
                    title={isDone ? 'Studied' : 'Mark as studied'}
                  >
                    <Check size={13} strokeWidth={3} />
                  </button>
                </td>
                <td>
                  <div className="res-title" dir={hasArabic(item.title) ? 'auto' : 'ltr'}>
                    <a href={item.primary_url} target="_blank" rel="noopener noreferrer">
                      {item.title}
                    </a>
                    {item.is_high_yield && (
                      <span
                        className="badge badge-revision"
                        style={{ marginLeft: 8, verticalAlign: 'middle' }}
                      >
                        <Sparkles size={10} /> Key
                      </span>
                    )}
                  </div>
                  {item.context_note && (
                    <p className="res-context" dir={hasArabic(item.context_note) ? 'auto' : 'ltr'}>
                      {item.context_note}
                    </p>
                  )}
                  <PlaylistDrawer
                    item={item}
                    studied={studied}
                    onToggleStudied={onToggleStudied}
                  />
                  {item.related_links.length > 0 && (
                    <div className="companion-row">
                      {item.related_links.map((lk, idx) => (
                        <a
                          key={idx}
                          href={lk.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="companion-link"
                        >
                          {lk.label}
                          {lk.meta ? ` · ${lk.meta}` : ''}
                          <ExternalLink size={11} />
                        </a>
                      ))}
                    </div>
                  )}
                  {item.tags.length > 0 && (
                    <div className="tag-row">
                      {item.tags.slice(0, 5).map((t) => (
                        <span key={t} className="tag-pill">
                          {t}
                        </span>
                      ))}
                    </div>
                  )}
                </td>
                <td className="col-type">
                  <span className={badgeClass(item.type)}>{TYPE_LABELS[item.type]}</span>
                  {item.cohort && (
                    <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)', marginTop: 5 }}>
                      {item.cohort}
                    </div>
                  )}
                </td>
                <td className="col-meta">
                  <div className="meta-stack">
                    {item.duration && <span>⏱ {item.duration}</span>}
                    {item.file_size && <span>📄 {item.file_size}</span>}
                    {item.playlist_videos && item.playlist_videos.length > 0 && (
                      <span>{item.playlist_videos.length} lectures</span>
                    )}
                    <a
                      href={item.source_url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="meta-id"
                    >
                      @{item.source_channel === 'generalpatheman' ? 'generalpatheman' : 'systmic198'} #{item.source_id}
                    </a>
                    {item.date && <span>{formatShortDate(item.date)}</span>}
                  </div>
                </td>
                <td className="col-action">
                  <a
                    href={item.primary_url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className={`action-btn ${yt ? 'yt' : ''}`}
                  >
                    {actionLabelForUrl(item.primary_url, item.type)}
                    <ExternalLink size={13} />
                  </a>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
};
