import React, { useState } from 'react';
import {
  ArrowUpRight,
  BookOpen,
  ChevronDown,
  FileText,
  Flame,
  Headphones,
  Info,
  ListVideo,
  Microscope,
  Play,
  Presentation,
  Send,
} from 'lucide-react';
import type { ResourceItem, ResourceType } from '../types';
import {
  TYPE_LABELS,
  actionLabelForUrl,
  formatShortDate,
  hasArabic,
  shortActionLabelForUrl,
  sourceNameForChannel,
  toneForType,
} from '../utils';

interface ResourceListProps {
  items: ResourceItem[];
  viewMode: 'list' | 'cards';
}

function typeIcon(type: ResourceType, size: number) {
  switch (type) {
    case 'youtube':
    case 'video':
      return <Play size={size} fill="currentColor" />;
    case 'playlist':
      return <ListVideo size={size} />;
    case 'pdf':
    case 'qa':
      return <FileText size={size} />;
    case 'book':
      return <BookOpen size={size} />;
    case 'practical':
    case 'slides':
    case 'jars':
      return <Microscope size={size} />;
    case 'board':
    case 'photo':
      return <Presentation size={size} />;
    case 'voice':
      return <Headphones size={size} />;
    case 'revision':
    case 'exam_night':
      return <Flame size={size} />;
    case 'orientation':
    case 'announcement':
      return <Info size={size} />;
    default:
      return <Send size={size} />;
  }
}

export const TypeTile: React.FC<{ type: ResourceType; size?: number }> = ({ type, size = 17 }) => (
  <span className={`type-tile tone-${toneForType(type)}`} aria-hidden="true">
    {typeIcon(type, size)}
  </span>
);

const PlaylistDrawer: React.FC<{ item: ResourceItem }> = ({ item }) => {
  const [expanded, setExpanded] = useState(false);
  const vids = item.playlist_videos || [];
  if (vids.length === 0) return null;
  const noun = vids.length === 1 ? '1 lecture' : `${vids.length} lectures`;

  return (
    <div className="playlist">
      <button
        type="button"
        className="playlist-toggle"
        onClick={() => setExpanded((v) => !v)}
        aria-expanded={expanded}
      >
        {expanded ? `Hide ${noun}` : `Show ${noun}`}
        <ChevronDown size={14} className="chevron" />
      </button>
      {expanded && (
        <div className="playlist-drawer">
          {vids.map((v) => (
            <a
              key={`${item.id}:${v.video_id}`}
              href={v.url}
              target="_blank"
              rel="noopener noreferrer"
              className="playlist-row"
            >
              <span className="playlist-idx">{v.index}</span>
              <span className="playlist-vid-title" dir={hasArabic(v.title) ? 'auto' : 'ltr'}>
                {v.title}
              </span>
              {v.duration && <span className="playlist-vid-dur">{v.duration}</span>}
            </a>
          ))}
        </div>
      )}
    </div>
  );
};

const ContextNote: React.FC<{ text: string }> = ({ text }) => {
  const [expanded, setExpanded] = useState(false);
  const long = text.length > 215;
  const shown = long && !expanded ? text.slice(0, 205).trimEnd() + '…' : text;
  return (
    <div className="res-context">
      {shown
        .split('\n')
        .map((ln) => ln.trim())
        .filter(Boolean)
        .map((ln, idx) => (
          <span key={idx} className="res-context-line" dir={hasArabic(ln) ? 'auto' : 'ltr'}>
            {ln}
          </span>
        ))}
      {long && (
        <button type="button" className="text-btn" onClick={() => setExpanded((v) => !v)}>
          {expanded ? 'Show less' : 'Read more'}
        </button>
      )}
    </div>
  );
};

const isRedundantCohort = (cohort: string, date: string): boolean =>
  /^\d{4}$/.test(cohort.trim()) && date.startsWith(cohort.trim());

const shortCompanionLabel = (label: string): string =>
  label
    .replace(/^Main Pathology Channel\s*/i, 'Main ')
    .replace(/^Systemic Pathology Group\s*/i, 'Systemic 198 ')
    .replace(/^Systemic 198 Group\s*/i, 'Systemic 198 ');

const Resource: React.FC<{ item: ResourceItem }> = ({ item }) => (
  <article className="res">
    <TypeTile type={item.type} />
    <div className="res-body">
      <h4 className="res-title" dir={hasArabic(item.title) ? 'auto' : 'ltr'}>
        <a href={item.primary_url} target="_blank" rel="noopener noreferrer">
          {item.title}
        </a>
        {item.is_high_yield && <span className="key-badge">Key</span>}
      </h4>
      <div className="res-meta">
        <span className={`res-type tone-${toneForType(item.type)}`}>{TYPE_LABELS[item.type]}</span>
        {item.duration && <span>{item.duration}</span>}
        {item.file_size && <span>{item.file_size}</span>}
        {item.date && <span>{formatShortDate(item.date)}</span>}
        {item.cohort && !isRedundantCohort(item.cohort, item.date) && (
          <span className="res-cohort">{item.cohort}</span>
        )}
        <a href={item.source_url} target="_blank" rel="noopener noreferrer">
          {sourceNameForChannel(item.source_channel)} #{item.source_id}
        </a>
      </div>
      {item.context_note && <ContextNote text={item.context_note} />}
      <PlaylistDrawer item={item} />
      {item.related_links.length > 0 && (
        <div className="companion-row">
          <span className="companion-label">Also in</span>
          {item.related_links.map((lk, idx) => (
            <a
              key={idx}
              href={lk.url}
              target="_blank"
              rel="noopener noreferrer"
              className="companion-link"
            >
              {shortCompanionLabel(lk.label)}
              {lk.meta ? ` · ${lk.meta}` : ''}
            </a>
          ))}
        </div>
      )}
    </div>
    <a
      href={item.primary_url}
      target="_blank"
      rel="noopener noreferrer"
      className="btn btn-soft res-action"
      aria-label={`${actionLabelForUrl(item.primary_url, item.type)}: ${item.title}`}
    >
      {shortActionLabelForUrl(item.primary_url, item.type)}
      <ArrowUpRight size={14} />
    </a>
  </article>
);

export const ResourceList: React.FC<ResourceListProps> = ({ items, viewMode }) => (
  <div className={viewMode === 'cards' ? 'res-grid' : 'res-list'}>
    {items.map((item) => (
      <Resource key={item.id} item={item} />
    ))}
  </div>
);
