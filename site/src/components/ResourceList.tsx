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

function videoIdOf(item: ResourceItem): string | undefined {
  return (
    item.youtube_id ||
    item.playlist_videos?.[0]?.video_id ||
    item.primary_url.match(/(?:youtu\.be\/|v=|live\/|shorts\/|embed\/)([\w-]{11})/)?.[1]
  );
}

/** Real video still for YouTube items; a coloured tile for files, posts and recordings. */
const Thumb: React.FC<{ item: ResourceItem }> = ({ item }) => {
  const [failed, setFailed] = useState(false);
  const videoId = videoIdOf(item);
  const count = item.playlist_videos?.length;
  const badge = count ? `${count} videos` : item.duration || item.file_size;
  const showImage = videoId && !failed;

  return (
    <span className={`thumb tone-${toneForType(item.type)}`} aria-hidden="true">
      {showImage ? (
        <img
          src={`https://i.ytimg.com/vi/${videoId}/mqdefault.jpg`}
          alt=""
          loading="lazy"
          decoding="async"
          referrerPolicy="no-referrer"
          onError={() => setFailed(true)}
        />
      ) : (
        typeIcon(item.type, 22)
      )}
      {badge && <span className="thumb-badge">{badge}</span>}
    </span>
  );
};

/** Catalog notes that only repeat what the row already shows. */
const FILLER =
  /^(Dr\. Eman Khaled lecture video|Audio recording shared by|Downloadable study file|Native Telegram video|Shared in (Main|Systemic)|Includes:)/i;
const UNAVAILABLE = /private or unavailable/i;

const Details: React.FC<{ item: ResourceItem; lines: string[] }> = ({ item, lines }) => (
  <div className="res-details">
    {item.playlist_videos && item.playlist_videos.length > 0 && (
      <div className="playlist">
        {item.playlist_videos.map((v) => (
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
    {lines.map((ln, i) => (
      <p key={i} className="res-note" dir={hasArabic(ln) ? 'auto' : 'ltr'}>
        {ln}
      </p>
    ))}
    <div className="res-links">
      {item.source_url !== item.primary_url && (
        <a href={item.source_url} target="_blank" rel="noopener noreferrer">
          {sourceNameForChannel(item.source_channel)} #{item.source_id}
        </a>
      )}
      {item.related_links.map((lk, i) => (
        <a key={i} href={lk.url} target="_blank" rel="noopener noreferrer">
          {lk.label
            .replace(/^Main Pathology Channel\s*/i, 'Main Channel ')
            .replace(/^Systemic (Pathology|198) Group\s*/i, 'Systemic 198 ')}
          {lk.meta ? ` · ${lk.meta}` : ''}
        </a>
      ))}
    </div>
  </div>
);

const Resource: React.FC<{ item: ResourceItem }> = ({ item }) => {
  const [open, setOpen] = useState(false);
  const allLines = item.context_note
    .split('\n')
    .map((ln) => ln.trim())
    .filter(Boolean);
  const warning = allLines.find((ln) => UNAVAILABLE.test(ln));
  const lines = allLines.filter((ln) => ln !== warning && !FILLER.test(ln));
  const hasDetails =
    lines.length > 0 ||
    item.related_links.length > 0 ||
    Boolean(item.playlist_videos?.length) ||
    item.source_url !== item.primary_url;

  return (
    <article className="res">
      <a href={item.primary_url} target="_blank" rel="noopener noreferrer" className="res-link">
        <Thumb item={item} />
        <span className="res-text">
          <span className="res-title" dir={hasArabic(item.title) ? 'auto' : 'ltr'}>
            {item.title}
          </span>
          <span className="res-meta">
            <span className={`res-type tone-${toneForType(item.type)}`}>
              {TYPE_LABELS[item.type]}
            </span>
            {item.playlist_videos?.length && item.duration ? <span>{item.duration}</span> : null}
            {item.date && <span>{formatShortDate(item.date)}</span>}
            {item.is_high_yield && item.type !== 'playlist' && <span className="key">Key</span>}
          </span>
          {warning && <span className="res-warning">May be private or unavailable on YouTube</span>}
        </span>
        <span className="btn btn-soft res-cta">
          {shortActionLabelForUrl(item.primary_url, item.type)}
          <ArrowUpRight size={14} />
        </span>
      </a>
      {hasDetails && (
        <button
          type="button"
          className="res-toggle"
          aria-expanded={open}
          aria-label={
            item.playlist_videos?.length
              ? `Lectures in ${item.title}`
              : `Notes and links for ${item.title}`
          }
          onClick={() => setOpen((v) => !v)}
        >
          <ChevronDown size={18} className="chevron" />
        </button>
      )}
      {open && <Details item={item} lines={lines} />}
    </article>
  );
};

export const ResourceList: React.FC<ResourceListProps> = ({ items, viewMode }) => (
  <div className={viewMode === 'cards' ? 'res-grid' : 'res-list'}>
    {items.map((item) => (
      <Resource key={item.id} item={item} />
    ))}
  </div>
);
