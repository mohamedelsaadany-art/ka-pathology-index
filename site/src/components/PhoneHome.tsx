import React from 'react';
import {
  Activity,
  ArrowRight,
  BookOpen,
  Compass,
  Flame,
  Headphones,
  ListVideo,
  Microscope,
  Search,
  Stethoscope,
} from 'lucide-react';
import type { CurriculumTrack } from '../types';
import { Staff } from './Staff';
import { TissueField } from './TissueField';

interface PhoneHomeProps {
  tracks: CurriculumTrack[];
  topics: { label: string; trackId: string; moduleId: string }[];
  playlistCount: number;
  onPlaylists: (source: HTMLElement) => void;
  onSearch: () => void;
  onOpen: (trackId: string, moduleId: string | null, source: HTMLElement) => void;
}

const CORE = [
  { trackId: 'general-pathology', title: 'General', year: '2nd year', Icon: Activity },
  { trackId: 'systemic-pathology', title: 'Systemic', year: '3rd year', Icon: Stethoscope },
];

const SHELVES: {
  label: string;
  trackId: string;
  moduleId: string | null;
  Icon: typeof Activity;
}[] = [
  { label: 'Practical', trackId: 'practical', moduleId: null, Icon: Microscope },
  { label: 'Revisions', trackId: 'revisions', moduleId: null, Icon: Flame },
  { label: 'Books & Q&A', trackId: 'books-files', moduleId: null, Icon: BookOpen },
  { label: 'Voice notes', trackId: 'community-extras', moduleId: null, Icon: Headphones },
  { label: 'Start here', trackId: 'orientation', moduleId: null, Icon: Compass },
];

/** The top of Home on phones: everything a student needs within the first screen. */
export const PhoneHome: React.FC<PhoneHomeProps> = ({
  tracks,
  topics,
  playlistCount,
  onPlaylists,
  onSearch,
  onOpen,
}) => {
  const countFor = (trackId: string, moduleId: string | null) => {
    const track = tracks.find((t) => t.id === trackId);
    return moduleId
      ? track?.modules.find((m) => m.id === moduleId)?.item_count
      : track?.item_count;
  };

  return (
    <>
      <section className="ph-hero">
        <TissueField />
        <Staff />
        <h1>
          Dr. Eman Khaled
          <br />
          Pathology Index
        </h1>
        <p>Symphony of Pink and Purple</p>
        <button type="button" className="ph-search" onClick={onSearch}>
          <Search size={19} />
          Search lectures, PDFs, topics
        </button>
      </section>

      <div className="wrap">
        <div className="ph-core">
          {CORE.map(({ trackId, title, year, Icon }) => (
            <button
              key={trackId}
              type="button"
              className={`ph-tile ph-${trackId}`}
              onClick={(e) => onOpen(trackId, null, e.currentTarget)}
            >
              <Icon className="ph-tile-art" size={92} strokeWidth={1.4} aria-hidden="true" />
              <span className="ph-tile-year">{year}</span>
              <span className="ph-tile-title">
                {title}
                <br />
                Pathology
              </span>
              <span className="ph-tile-foot">
                {countFor(trackId, null)} lectures &amp; files <ArrowRight size={16} />
              </span>
            </button>
          ))}
        </div>

        <div className="ph-shelves">
          <button
            type="button"
            className="ph-shelf"
            onClick={(e) => onPlaylists(e.currentTarget)}
          >
            <ListVideo size={22} aria-hidden="true" />
            <span className="ph-shelf-label">Playlists</span>
            <span className="ph-shelf-count">{playlistCount}</span>
          </button>
          {SHELVES.map(({ label, trackId, moduleId, Icon }, i) => (
            <button
              key={label}
              type="button"
              className={`ph-shelf ${i % 2 ? '' : 'part-pink'}`}
              onClick={(e) => onOpen(trackId, moduleId, e.currentTarget)}
            >
              <Icon size={22} aria-hidden="true" />
              <span className="ph-shelf-label">{label}</span>
              <span className="ph-shelf-count">{countFor(trackId, moduleId)}</span>
            </button>
          ))}
        </div>

        <section className="block">
          <h2 className="block-title">Go to a topic</h2>
          <div className="ph-topics">
            {topics.map((t) => (
              <button
                key={t.moduleId}
                type="button"
                className={t.trackId === 'systemic-pathology' ? 'part-pink' : ''}
                onClick={(e) => onOpen(t.trackId, t.moduleId, e.currentTarget)}
              >
                {t.label}
              </button>
            ))}
          </div>
        </section>
      </div>
    </>
  );
};
