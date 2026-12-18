export type ResourceType =
  | 'youtube'
  | 'playlist'
  | 'pdf'
  | 'book'
  | 'practical'
  | 'slides'
  | 'jars'
  | 'board'
  | 'voice'
  | 'video'
  | 'photo'
  | 'revision'
  | 'exam_night'
  | 'orientation'
  | 'qa'
  | 'announcement'
  | 'link';

export interface CompanionLink {
  label: string;
  url: string;
  type: ResourceType;
  meta?: string;
}

export interface PlaylistVideo {
  index: number;
  video_id: string;
  title: string;
  duration: string;
  duration_seconds?: number;
  url: string;
  short_url?: string;
}

export interface ResourceItem {
  id: string;
  title: string;
  context_note: string;
  primary_url: string;
  type: ResourceType;
  track: string;
  module: string;
  section: string;
  date: string;
  source_channel: string;
  source_id: number;
  source_url: string;
  duration?: string;
  file_size?: string;
  author?: string;
  tags: string[];
  cohort?: string;
  is_high_yield?: boolean;
  youtube_id?: string;
  playlist_id?: string;
  playlist_videos?: PlaylistVideo[];
  related_links: CompanionLink[];
  duplicate_ids?: number[];
}

export interface CurriculumSection {
  id: string;
  title: string;
  description?: string;
  items: ResourceItem[];
}

export interface CurriculumModule {
  id: string;
  title: string;
  short_title?: string;
  description: string;
  track_id: string;
  icon?: string;
  sections: CurriculumSection[];
  item_count: number;
}

export interface CurriculumTrack {
  id: string;
  title: string;
  short_title: string;
  description: string;
  icon: string;
  modules: CurriculumModule[];
  item_count: number;
}

export interface CatalogStats {
  total_curated_items: number;
  total_youtube_videos: number;
  total_playlists: number;
  total_playlist_entries: number;
  total_documents: number;
  total_voice_notes: number;
  total_boards: number;
  total_practical_items: number;
  total_revisions: number;
  date_span_gp: string;
  date_span_sy: string;
}

export interface SourceLink {
  platform: 'youtube' | 'telegram' | 'book' | 'audio';
  label: string;
  handle: string;
  cta: string;
  url: string;
  description: string;
}

export interface CatalogData {
  generated_at: string;
  title: string;
  subtitle: string;
  instructor: string;
  stats: CatalogStats;
  sources: SourceLink[];
  tracks: CurriculumTrack[];
}
