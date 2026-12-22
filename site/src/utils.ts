import { useEffect, useState } from 'react';
import type { ResourceType } from './types';

export function useIsMobile(breakpoint = 768): boolean {
  const [isMobile, setIsMobile] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    return window.matchMedia(`(max-width: ${breakpoint}px)`).matches;
  });

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const mq = window.matchMedia(`(max-width: ${breakpoint}px)`);
    const update = () => setIsMobile(mq.matches);
    update();
    if (mq.addEventListener) {
      mq.addEventListener('change', update);
      return () => mq.removeEventListener('change', update);
    }
    mq.addListener(update);
    return () => mq.removeListener(update);
  }, [breakpoint]);

  return isMobile;
}

export const TYPE_LABELS: Record<ResourceType, string> = {
  youtube: 'YouTube Video',
  playlist: 'YouTube Playlist',
  pdf: 'PDF File',
  book: 'Book / Notes',
  practical: 'Practical',
  slides: 'Slides',
  jars: 'Jars (Gross)',
  board: 'Whiteboard',
  voice: 'Voice Note',
  video: 'Telegram Video',
  photo: 'Photo',
  revision: 'Revision',
  exam_night: 'Exam Night',
  orientation: 'Orientation',
  qa: 'Q&A Sheet',
  announcement: 'Guide / Notice',
  link: 'Resource Link',
};

export const FILTER_GROUPS: { id: string; label: string; types?: ResourceType[] }[] = [
  { id: 'all', label: 'All' },
  { id: 'videos', label: 'Videos', types: ['youtube', 'video', 'revision', 'exam_night'] },
  { id: 'playlists', label: 'Playlists', types: ['playlist'] },
  { id: 'books', label: 'Books & PDFs', types: ['pdf', 'book'] },
  { id: 'practical', label: 'Practical', types: ['practical', 'slides', 'jars'] },
  { id: 'boards', label: 'Whiteboards', types: ['board', 'photo'] },
  { id: 'voice', label: 'Voice Notes', types: ['voice'] },
  { id: 'info', label: 'Guides', types: ['orientation', 'announcement', 'link'] },
];

export function formatShortDate(iso: string): string {
  if (!iso) return '';
  const d = iso.slice(0, 10);
  if (d.length < 10) return iso;
  try {
    const dt = new Date(d + 'T00:00:00Z');
    return dt.toLocaleDateString('en-US', {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
      timeZone: 'UTC',
    });
  } catch {
    return d;
  }
}

export function hasArabic(text: string): boolean {
  return /[\u0600-\u06FF]/.test(text);
}

export function isYouTubeUrl(url: string): boolean {
  return /youtu\.be\/|youtube\.com\//i.test(url);
}

export function sourceNameForChannel(channel: string): string {
  if (channel === 'youtube') return 'YouTube channel';
  return channel === 'generalpatheman' ? 'Main Channel' : 'Systemic 198 Group';
}

export function actionLabelForUrl(url: string, type: ResourceType): string {
  if (type === 'playlist') return 'Open YouTube Playlist';
  if (isYouTubeUrl(url)) return 'Watch on YouTube';
  if (type === 'book' || type === 'pdf') return 'Get PDF in Telegram';
  if (type === 'voice') return 'Listen in Telegram';
  if (type === 'board' || type === 'photo') return 'View Whiteboard';
  if (/t\.me\//i.test(url)) return 'Open in Telegram';
  return 'Open Resource';
}

export function shortActionLabelForUrl(url: string, type: ResourceType): string {
  if (type === 'playlist') return 'Playlist';
  if (isYouTubeUrl(url)) return 'Watch';
  if (type === 'book' || type === 'pdf') return 'Get PDF';
  if (type === 'voice') return 'Listen';
  if (type === 'board' || type === 'photo') return 'View';
  if (/t\.me\//i.test(url)) return 'Telegram';
  return 'Open';
}

/** Colour family for a resource type; pairs with the .tone-* classes. */
export function toneForType(type: ResourceType): string {
  switch (type) {
    case 'youtube':
      return 'video';
    case 'playlist':
      return 'playlist';
    case 'pdf':
    case 'book':
      return 'doc';
    case 'practical':
    case 'slides':
    case 'jars':
      return 'practical';
    case 'board':
    case 'photo':
      return 'board';
    case 'voice':
      return 'voice';
    case 'revision':
    case 'exam_night':
      return 'revision';
    default:
      return 'telegram';
  }
}

export function loadTheme(): 'light' | 'dark' {
  try {
    const saved = localStorage.getItem('ka_path_theme_v1');
    if (saved === 'dark' || saved === 'light') return saved;
  } catch {
    // ignore
  }
  return 'light';
}

export function saveTheme(theme: 'light' | 'dark'): void {
  try {
    localStorage.setItem('ka_path_theme_v1', theme);
  } catch {
    // ignore
  }
}
