import { flushSync } from 'react-dom';

interface MorphOptions {
  /** The tile or topic that was tapped: it grows into the next page's header. */
  source?: HTMLElement | null;
  /** Which way the content travels: 1 towards a later tab, -1 towards an earlier one. */
  direction?: 1 | -1;
  /** Moving between chapters of one track: the chapter strip stays where it is. */
  sameTrack?: boolean;
}

const HEAD = '.page-head, .ph-hero, .hero';

/**
 * Changes page with a morph. The header (or the tapped tile) reshapes and
 * recolours into the next page's header while the content travels sideways.
 * Returns false when the change was immediate: older browsers, reduced motion.
 */
export function morph(update: () => void, options: MorphOptions = {}): boolean {
  if (
    typeof document.startViewTransition !== 'function' ||
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  ) {
    update();
    return false;
  }

  const root = document.documentElement;
  const named: HTMLElement[] = [];
  const name = (el: HTMLElement | null, as: string) => {
    if (!el) return;
    el.style.viewTransitionName = as;
    named.push(el);
  };
  const release = () => {
    while (named.length) named.pop()!.style.viewTransitionName = '';
  };
  const colour = (el: HTMLElement) => getComputedStyle(el).backgroundColor;
  const strip = () => document.querySelector<HTMLElement>('.module-strip');

  // A header already scrolled out of sight has nothing to morph from.
  const oldHead = document.querySelector<HTMLElement>(HEAD);
  const from =
    options.source ?? (oldHead && oldHead.getBoundingClientRect().bottom > 110 ? oldHead : null);
  name(from, 'page-head');
  if (options.sameTrack) name(strip(), 'module-strip');
  root.style.setProperty('--morph-from', from ? colour(from) : 'transparent');
  root.dataset.morph = options.source ? 'open' : options.direction === -1 ? 'back' : 'forward';

  const transition = document.startViewTransition(() => {
    flushSync(update);
    release();
    const head = document.querySelector<HTMLElement>(HEAD);
    name(head, 'page-head');
    if (options.sameTrack) name(strip(), 'module-strip');
    if (head) root.style.setProperty('--morph-to', colour(head));
  });
  // A newer navigation can skip this one; that is expected.
  transition.ready.catch(() => {});
  // Mid-morph the browser hands every tap to the root element: finish at once and pass it on.
  const passOn = (e: MouseEvent) => {
    if (e.target !== root) return;
    transition.skipTransition();
    requestAnimationFrame(() => {
      const hit = document.elementFromPoint(e.clientX, e.clientY);
      hit?.closest<HTMLElement>('a, button')?.click();
    });
  };
  root.addEventListener('click', passOn);
  const done = () => {
    release();
    root.removeEventListener('click', passOn);
  };
  transition.finished.then(done, done);
  return true;
}
