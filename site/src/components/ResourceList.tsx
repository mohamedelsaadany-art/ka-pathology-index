import React, { useState } from 'react';
import {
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
  shortActionLabelForUrl,
  sourceNameForChannel,
} from '../utils';

interface ResourceListProps {
  items: ResourceItem[];
  viewMode: 'table' | 'cards';
}

const PlaylistDrawer: React.FC<{ item: ResourceItem }> = ({ item }) => {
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
        {expanded
          ? vids.length === 1
            ? 'Hide lecture in this playlist'
            : `Hide ${vids.length} lectures in this playlist`
          : vids.length === 1
            ? 'Show lecture in this playlist'
            : `Show all ${vids.length} lectures in this playlist`}
      </button>
      {expanded && (
        <div className="playlist-drawer">
          {vids.map((v) => (
            <a
              key={`${item.id}:${v.video_id}`}
              href={v.url}
              target="_blank"
              rel="noopener noreferrer"
              className="playlist-row playlist-row-link"
            >
              <span className="playlist-idx">{v.index}</span>
              <span
                className="playlist-vid-title"
                dir={hasArabic(v.title) ? 'auto' : 'ltr'}
              >
                {v.title}
              </span>
              {v.duration && <span className="playlist-vid-dur">{v.duration}</span>}
              <ExternalLink size={13} color="var(--text-muted)" style={{ flexShrink: 0 }} />
            </a>
          ))}
        </div>
      )}
    </div>
  );
};

const renderBidiLines = (text: string) =>
  text
    .split('\n')
    .map((ln) => ln.trim())
    .filter(Boolean)
    .map((ln, idx) => (
      <span
        key={idx}
        className="res-context-line"
        dir={hasArabic(ln) ? 'auto' : 'ltr'}
      >
        {ln}
      </span>
    ));

const ContextNote: React.FC<{ text: string }> = ({ text }) => {
  const [expanded, setExpanded] = useState(false);
  const long = text.length > 215;
  const shown = long && !expanded ? text.slice(0, 205).trimEnd() + '…' : text;
  return (
    <div>
      <p className="res-context">{renderBidiLines(shown)}</p>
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

const isRedundantCohort = (cohort: string, date: string): boolean => {
  if (!cohort) return true;
  if (/^\d{4}$/.test(cohort.trim()) && date.startsWith(cohort.trim())) return true;
  return false;
};

const shortCompanionLabel = (label: string): string => {
  return label
    .replace(/^Main Pathology Channel\s*/i, 'Main ')
    .replace(/^Systemic Pathology Group\s*/i, 'Sys 198 ')
    .replace(/^Systemic 198 Group\s*/i, 'Sys 198 ');
};

export const ResourceList: React.FC<ResourceListProps> = ({ items, viewMode }) => {
  if (items.length === 0) {
    return (
      <div className="empty-state">
        No resources match this filter. Try switching to <strong>All</strong> or clearing the search box.
      </div>
    );
  }

  if (viewMode === 'cards') {
    return (
      <div className="cards-grid">
        {items.map((item) => {
          const yt = isYouTubeUrl(item.primary_url);
          return (
            <article key={item.id} className="res-card">
              <div className="res-card-body">
                <h4 className="res-title" dir={hasArabic(item.title) ? 'auto' : 'ltr'}>
                  <a href={item.primary_url} target="_blank" rel="noopener noreferrer">
                    {item.title}
                  </a>
                </h4>
                <div className="res-card-head">
                  <div className="res-card-badges">
                    <span className={badgeClass(item.type)}>{TYPE_LABELS[item.type]}</span>
                    {item.is_high_yield && (
                      <span className="badge badge-revision">
                        <Sparkles size={10} /> Key
                      </span>
                    )}
                    {item.duration && <span className="tag-pill mono">{item.duration}</span>}
                    {item.file_size && <span className="tag-pill mono">{item.file_size}</span>}
                  </div>
                </div>
                {item.context_note && <ContextNote text={item.context_note} />}
                <PlaylistDrawer item={item} />
                <div className="res-card-meta-line">
                  <a
                    href={item.source_url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="meta-id"
                  >
                    {sourceNameForChannel(item.source_channel)} #{item.source_id}
                  </a>
                  {item.date && <span className="meta-chip">{formatShortDate(item.date)}</span>}
                  {item.cohort && !isRedundantCohort(item.cohort, item.date) && (
                    <span className="meta-chip">{item.cohort}</span>
                  )}
                </div>
              </div>
              <div className="res-card-foot">
                <a
                  href={item.primary_url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className={`action-btn ${yt ? 'yt' : ''}`}
                >
                  <span className="cta-label-full">
                    {actionLabelForUrl(item.primary_url, item.type)}
                  </span>
                  <span className="cta-label-short">
                    {shortActionLabelForUrl(item.primary_url, item.type)}
                  </span>
                  <ExternalLink size={12} />
                </a>
              </div>
              {item.related_links.length > 0 && (
                <div className="companion-row companion-row-compact">
                  {item.related_links.map((lk, idx) => (
                    <a
                      key={idx}
                      href={lk.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="companion-link"
                    >
                      {shortCompanionLabel(lk.label)}
                      {lk.meta ? ` (${lk.meta})` : ''}
                      <ExternalLink size={10} />
                    </a>
                  ))}
                </div>
              )}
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
            <th>Resource &amp; What&rsquo;s Inside</th>
            <th className="col-type">Format</th>
            <th className="col-meta">Details &amp; Source</th>
            <th className="col-action">Open</th>
          </tr>
        </thead>
        <tbody>
          {items.map((item) => {
            const yt = isYouTubeUrl(item.primary_url);
            return (
              <tr key={item.id}>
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
                    <p className="res-context">{renderBidiLines(item.context_note)}</p>
                  )}
                  <PlaylistDrawer item={item} />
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
                  {item.cohort && !isRedundantCohort(item.cohort, item.date) && (
                    <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)', marginTop: 5 }}>
                      {item.cohort}
                    </div>
                  )}
                </td>
                <td className="col-meta">
                  <div className="meta-stack">
                    {item.duration && <span>{item.duration}</span>}
                    {item.file_size && <span>{item.file_size}</span>}
                    {item.playlist_videos && item.playlist_videos.length > 0 && (
                      <span>{item.playlist_videos.length} lectures</span>
                    )}
                    <a
                      href={item.source_url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="meta-id"
                    >
                      {sourceNameForChannel(item.source_channel)} #{item.source_id}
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
