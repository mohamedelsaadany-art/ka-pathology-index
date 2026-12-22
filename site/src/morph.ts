import { flushSync } from 'react-dom';

/**
 * Runs a page change so that `source` (the card or button that was tapped)
 * morphs into the next page's header. Browsers without view transitions, and
 * people who prefer reduced motion, get the change immediately.
 */
export function morph(update: () => void, source?: HTMLElement | null): void {
  if (
    typeof document.startViewTransition !== 'function' ||
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  ) {
    update();
    return;
  }

  // Only one element may carry the name, so the tapped card takes it from the current header.
  const head = document.querySelector<HTMLElement>('.page-head');
  if (source) {
    if (head) head.style.viewTransitionName = 'none';
    source.style.viewTransitionName = 'page-head';
  }
  const release = () => {
    if (head) head.style.viewTransitionName = '';
    if (source) source.style.viewTransitionName = '';
  };

  const transition = document.startViewTransition(() => {
    flushSync(update);
    release();
  });
  // A newer navigation can skip this one; that is expected.
  transition.ready.catch(() => {});
  transition.finished.catch(() => {});
}
