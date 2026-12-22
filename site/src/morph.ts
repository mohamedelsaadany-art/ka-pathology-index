import { flushSync } from 'react-dom';

interface MorphOptions {
  /** The tile or topic that was tapped: it grows into the next page's banner. */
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

const BANNER = '.page-head, .ph-hero, .hero';
const banner = () => document.querySelector<HTMLElement>(BANNER);
/** The banner's colour is painted by its ::before, so it can change size on its own. */
const colourOf = (el: HTMLElement) =>
  getComputedStyle(el, el.matches(BANNER) ? '::before' : null).backgroundColor;

/** Changes page. The coloured banner under the tabs stays one shape throughout. */
export function morph(update: () => void, options: MorphOptions = {}): void {
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) update();
  else if (options.source && canAnimate()) openFrom(options.source, update);
  else reshape(update, options);
}

/**
 * Tabs, chapters and back. Moves the real page rather than pictures of it: the
 * banner takes over the old one's height and colour and eases into its own, and
 * everything below rides on its lower edge, so nothing overlaps or jumps.
 */
function reshape(update: () => void, { direction = 1, sameTrack = false }: MorphOptions): void {
  const barBottom = document.querySelector('.topbar')?.getBoundingClientRect().bottom ?? 0;
  const old = banner();
  const oldHeight = old ? old.getBoundingClientRect().bottom - barBottom : 0;
  const oldColour = old ? colourOf(old) : '';

  flushSync(update);

  const head = banner();
  if (!head || typeof head.animate !== 'function') return;
  const box = head.getBoundingClientRect();
  const attached = oldHeight > 24 && Math.abs(box.top - barBottom) < 2;
  const shift = attached ? oldHeight - box.height : 0;
  const glide = { duration: 400, easing: 'cubic-bezier(0.3, 0.9, 0.25, 1)' };
  const side = direction * 22;

  if (attached) {
    head.animate(
      [
        { backgroundColor: oldColour, transform: `scaleY(${Math.max(1, oldHeight / box.height)})` },
        { backgroundColor: colourOf(head), transform: 'none' },
      ],
      { ...glide, pseudoElement: '::before' }
    );
    if (shift < 0) {
      head.animate([{ clipPath: `inset(0 0 ${-shift}px 0)` }, { clipPath: 'inset(0)' }], glide);
    }
  }
  for (const el of head.children) {
    el.animate([{ opacity: 0, translate: `${side}px 0` }, { opacity: 1, translate: '0 0' }], {
      duration: 320,
      easing: 'cubic-bezier(0.2, 0.8, 0.2, 1)',
    });
  }
  for (let el = head.nextElementSibling; el; el = el.nextElementSibling) {
    const stays = sameTrack && el.matches('.module-strip');
    el.animate(
      stays
        ? [{ translate: `0 ${shift}px` }, { translate: '0 0' }]
        : [
            { opacity: 0, translate: `${side}px ${shift}px` },
            { opacity: 1, offset: 0.6 },
            { translate: '0 0' },
          ],
      glide
    );
  }
}

/** The tapped tile's shape and colour grow into the next page's banner. */
function openFrom(source: HTMLElement, update: () => void): void {
  const root = document.documentElement;
  let head: HTMLElement | null = null;
  source.style.viewTransitionName = 'page-head';
  root.style.setProperty('--morph-from', colourOf(source));

  const transition = document.startViewTransition(() => {
    flushSync(update);
    source.style.viewTransitionName = '';
    head = banner();
    if (!head) return;
    head.style.viewTransitionName = 'page-head';
    root.style.setProperty('--morph-to', colourOf(head));
    // The growing tile is the banner's colour until it lands; two layers would show an edge.
    root.dataset.morph = 'open';
  });
  passTapsOn(transition, () => {
    if (head) head.style.viewTransitionName = '';
    if (root.dataset.morph === 'open') delete root.dataset.morph;
  });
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
        duration: 480,
        easing: 'linear',
        fill: 'both',
        pseudoElement: '::view-transition-new(root)',
      });
    },
    () => {}
  );
}
