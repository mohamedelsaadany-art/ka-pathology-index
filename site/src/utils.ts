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
  youtube: 'YouTube',
  playlist: 'Playlist',
  pdf: 'PDF / File',
  book: 'Book / Notes',
  practical: 'Practical',
  slides: 'Slides',
  jars: 'Jars (Gross)',
  board: 'Board',
  voice: 'Voice Note',
  video: 'TG Video',
  photo: 'Photo',
  revision: 'Revision',
  exam_night: 'Exam Night',
  orientation: 'Orientation',
  qa: 'Q&A',
  announcement: 'Notice',
  link: 'Link',
};

export const FILTER_GROUPS: { id: string; label: string; types?: ResourceType[] }[] = [
  { id: 'all', label: 'All' },
  { id: 'videos', label: 'Videos', types: ['youtube', 'video', 'revision', 'exam_night'] },
  { id: 'playlists', label: 'Playlists', types: ['playlist'] },
  { id: 'books', label: 'Books & PDFs', types: ['pdf', 'book'] },
  { id: 'practical', label: 'Practical', types: ['practical', 'slides', 'jars'] },
  { id: 'boards', label: 'Boards & Photos', types: ['board', 'photo'] },
  { id: 'voice', label: 'Voice Notes', types: ['voice'] },
  { id: 'qa', label: 'Q&A & Info', types: ['qa', 'orientation', 'announcement', 'link'] },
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

export function actionLabelForUrl(url: string, type: ResourceType): string {
  if (type === 'playlist') return 'Open Playlist';
  if (isYouTubeUrl(url)) return 'Watch Video';
  if (type === 'book' || type === 'pdf') return 'Open File';
  if (type === 'voice') return 'Listen on TG';
  if (type === 'board' || type === 'photo') return 'View Board';
  if (/t\.me\//i.test(url)) return 'Open on TG';
  return 'Open Link';
}

export function badgeClass(type: ResourceType): string {
  switch (type) {
    case 'youtube':
      return 'badge badge-youtube';
    case 'playlist':
      return 'badge badge-playlist';
    case 'pdf':
    case 'book':
      return 'badge badge-pdf';
    case 'practical':
    case 'slides':
    case 'jars':
      return 'badge badge-practical';
    case 'board':
    case 'photo':
      return 'badge badge-board';
    case 'voice':
      return 'badge badge-voice';
    case 'revision':
    case 'exam_night':
      return 'badge badge-revision';
    default:
      return 'badge badge-telegram';
  }
}

export function loadProgress(): Set<string> {
  try {
    const raw = localStorage.getItem('ka_path_studied_v1');
    if (!raw) return new Set();
    const arr = JSON.parse(raw);
    return Array.isArray(arr) ? new Set(arr) : new Set();
  } catch {
    return new Set();
  }
}

export function saveProgress(set: Set<string>): void {
  try {
    localStorage.setItem('ka_path_studied_v1', JSON.stringify(Array.from(set)));
  } catch {
    // ignore storage errors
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
