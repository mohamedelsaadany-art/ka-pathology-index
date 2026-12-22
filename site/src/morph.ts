import { flushSync } from 'react-dom';

/**
 * Runs a page change. When `source` (the tile or topic that was tapped) is
 * given, its shape and colour grow into the next page's header.
 * Browsers without view transitions, and people who prefer reduced motion, get
 * the change immediately.
 */
export function morph(update: () => void, source?: HTMLElement | null): void {
  if (
    !source ||
    typeof document.startViewTransition !== 'function' ||
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  ) {
    update();
    return;
  }

  let head: HTMLElement | null = null;
  source.style.viewTransitionName = 'page-head';
  document.documentElement.style.setProperty(
    '--morph-colour',
    getComputedStyle(source).backgroundColor
  );

  const transition = document.startViewTransition(() => {
    flushSync(update);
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
