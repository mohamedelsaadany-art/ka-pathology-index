import { flushSync } from 'react-dom';

/**
 * Runs a page change. When `source` (the tile or topic that was tapped) is
 * given it grows into the next page's header; otherwise the content settles in.
 * Browsers without view transitions, and people who prefer reduced motion, get
 * the change immediately.
 */
export function morph(update: () => void, source?: HTMLElement | null): void {
  if (
    typeof document.startViewTransition !== 'function' ||
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  ) {
    update();
    return;
  }

  let head: HTMLElement | null = null;
  if (source) source.style.viewTransitionName = 'page-head';

  const transition = document.startViewTransition(() => {
    flushSync(update);
    if (!source) return;
    source.style.viewTransitionName = '';
    head = document.querySelector<HTMLElement>('.page-head');
    if (head) head.style.viewTransitionName = 'page-head';
  });
  const release = () => {
    if (head) head.style.viewTransitionName = '';
  };
  // A newer navigation can skip this one; that is expected.
  transition.ready.catch(() => {});
  transition.finished.then(release, release);
}
