import catalogRaw from './catalog.json';
import channelRaw from './playlists.json';
import type { CatalogData, ResourceItem } from '../types';

export type PlaylistKind = 'general' | 'systemic' | 'practical' | 'revision' | 'other';

export interface ChannelPlaylist {
  kind: PlaylistKind;
  recent: boolean;
  item: ResourceItem;
}

interface ChannelData {
  synced_at: string;
  playlists: {
    id: string;
    title: string;
    kind: string;
    recent: boolean;
    videos: { id: string; title: string; seconds: number }[];
  }[];
}

const channel = channelRaw as ChannelData;
const source = catalogRaw as CatalogData;

function clock(total: number): string {
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = String(total % 60).padStart(2, '0');
  return h ? `${h}:${String(m).padStart(2, '0')}:${s}` : `${m}:${s}`;
}

function hours(total: number): string {
  const h = Math.floor(total / 3600);
  const m = Math.round((total % 3600) / 60);
  return h ? `${h}h ${m}m` : `${m}m`;
}

/** Every playlist on the YouTube channel, newest first. */
export const channelPlaylists: ChannelPlaylist[] = channel.playlists.map((p) => ({
  kind: p.kind as PlaylistKind,
  recent: p.recent,
  item: {
    id: `pl-${p.id}`,
    title: p.title,
    context_note: '',
    primary_url: `https://www.youtube.com/playlist?list=${p.id}`,
    type: 'playlist',
    track: 'playlists',
    module: 'playlists',
    section: 'YouTube playlists',
    date: '',
    source_channel: 'youtube',
    source_id: 0,
    source_url: `https://www.youtube.com/playlist?list=${p.id}`,
    duration: hours(p.videos.reduce((sum, v) => sum + v.seconds, 0)),
    tags: [],
    playlist_id: p.id,
    playlist_videos: p.videos.map((v, i) => ({
      index: i + 1,
      video_id: v.id,
      title: v.title,
      duration: v.seconds ? clock(v.seconds) : '',
      url: `https://www.youtube.com/watch?v=${v.id}&list=${p.id}`,
    })),
    related_links: [],
  },
}));

/**
 * The catalog, minus the playlists that were gathered from Telegram posts:
 * the Playlists tab now shows the whole channel instead.
 */
const tracks = source.tracks.map((track) => {
  const modules = track.modules.filter((m) => m.id !== 'playlists');
  return modules.length === track.modules.length
    ? track
    : { ...track, modules, item_count: modules.reduce((sum, m) => sum + m.item_count, 0) };
});

const videoIds = new Set(channel.playlists.flatMap((p) => p.videos.map((v) => v.id)));
for (const track of tracks)
  for (const mod of track.modules)
    for (const sec of mod.sections)
      for (const it of sec.items) if (it.youtube_id) videoIds.add(it.youtube_id);

export const catalog: CatalogData = {
  ...source,
  tracks,
  stats: {
    ...source.stats,
    total_playlists: channelPlaylists.length,
    total_youtube_videos: videoIds.size,
    total_curated_items:
      tracks.reduce((sum, t) => sum + t.item_count, 0) + channelPlaylists.length,
  },
};
