import { flushSync } from 'react-dom';

interface MorphOptions {
  /** The tile or topic that was tapped: it grows into the next page's header. */
  source?: HTMLElement | null;
  /** Which way the content travels: 1 towards a later tab, -1 towards an earlier one. */
  direction?: 1 | -1;
  /** Moving between chapters of one track: the chapter strip stays where it is. */
  sameTrack?: boolean;
}

function canAnimate(): boolean {
  return (
    typeof document.startViewTransition === 'function' &&
    !window.matchMedia('(prefers-reduced-motion: reduce)').matches
  );
}

/** Mid-transition the browser hands every tap to the root element: finish at once and pass it on. */
function passTapsOn(transition: ViewTransition, after: () => void): void {
  const root = document.documentElement;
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
    root.removeEventListener('click', passOn);
    after();
  };
  // A newer transition can skip this one; that is expected.
  transition.ready.catch(() => {});
  transition.finished.then(done, done);
}

const HEAD = '.page-head, .ph-hero, .hero';

/**
 * Changes page with a morph. The header (or the tapped tile) reshapes and
 * recolours into the next page's header while the content travels sideways.
 * Returns false when the change was immediate: older browsers, reduced motion.
 */
export function morph(update: () => void, options: MorphOptions = {}): boolean {
  if (!canAnimate()) {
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
  passTapsOn(transition, release);
  return true;
}

const POINTS = 120;
const STEPS = 16;
const RIPPLES = 13;

/** Outline of a wave front `radius` px from (x, y), with ripples running along it. */
function waveFront(x: number, y: number, radius: number, height: number, phase: number): string {
  const points: string[] = [];
  for (let i = 0; i < POINTS; i++) {
    const a = (i / POINTS) * Math.PI * 2;
    const r = Math.max(
      0,
      radius + height * (Math.sin(a * RIPPLES + phase) + 0.45 * Math.sin(a * (RIPPLES - 4) - phase * 1.6))
    );
    points.push(`${(x + Math.cos(a) * r).toFixed(1)}px ${(y + Math.sin(a) * r).toFixed(1)}px`);
  }
  return `polygon(${points.join(',')})`;
}

/** Applies a new look to the whole page as a wave spreading out from `button`. */
export function wave(update: () => void, button: HTMLElement): void {
  if (!canAnimate()) {
    update();
    return;
  }
  const box = button.getBoundingClientRect();
  const x = box.left + box.width / 2;
  const y = box.top + box.height / 2;
  const reach =
    Math.hypot(Math.max(x, window.innerWidth - x), Math.max(y, window.innerHeight - y)) + 60;

  const root = document.documentElement;
  // The whole screen is one sheet of water, so the top bar must not be a separate layer.
  const bar = document.querySelector<HTMLElement>('.topbar');
  if (bar) bar.style.viewTransitionName = 'none';
  root.dataset.morph = 'wave';

  const transition = document.startViewTransition(() => flushSync(update));
  passTapsOn(transition, () => {
    if (bar) bar.style.viewTransitionName = '';
    if (root.dataset.morph === 'wave') delete root.dataset.morph;
  });
  transition.ready.then(
    () => {
      const frames = Array.from({ length: STEPS + 1 }, (_, i) => {
        const t = i / STEPS;
        const spread = t * t * (3 - 2 * t) * 0.65 + t * 0.35;
        // Starts as a round drop; the swell builds as the wave travels.
        const radius = reach * spread;
        return { clipPath: waveFront(x, y, radius, Math.min(20, radius * 0.055), t * 8) };
      });
      root.animate(frames, {
        duration: 900,
        easing: 'linear',
        fill: 'both',
        pseudoElement: '::view-transition-new(root)',
      });
    },
    () => {}
  );
}
