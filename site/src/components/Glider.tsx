import React, { useLayoutEffect, useRef } from 'react';

type Box = { left: number; top: number; width: number; height: number };
const lastBox: Record<string, Box> = {};

/**
 * Highlight behind the active item of a menu. Rendered inside whichever item is
 * active; when that changes, it stretches across to the new item like a drop of
 * liquid, then lets go of the old one.
 */
export const Glider: React.FC<{ menu: string }> = ({ menu }) => {
  const ref = useRef<HTMLSpanElement>(null);
  const started = useRef(false);

  useLayoutEffect(() => {
    const el = ref.current;
    const item = el?.parentElement;
    // React's development mode runs effects twice; a second start would cancel the glide.
    if (!el || !item || !item.offsetWidth || started.current) return;
    started.current = true;
    const to: Box = {
      left: item.offsetLeft,
      top: item.offsetTop,
      width: item.offsetWidth,
      height: item.offsetHeight,
    };
    const from = lastBox[menu];
    lastBox[menu] = to;
    if (!from || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const at = (box: Box, squeeze = 0) => ({
      transform: `translate(${box.left - to.left}px, ${box.top - to.top + squeeze / 2}px)`,
      width: `${box.width}px`,
      height: `${box.height - squeeze}px`,
    });
    const left = Math.min(from.left, to.left);
    const stretched: Box = {
      ...to,
      left,
      width: Math.max(from.left + from.width, to.left + to.width) - left,
    };
    el.animate(
      from.top === to.top
        ? [
            { ...at(from), easing: 'cubic-bezier(0.45, 0, 0.35, 1)' },
            { ...at(stretched, Math.min(10, to.height * 0.26)), offset: 0.42, easing: 'cubic-bezier(0.2, 0.9, 0.25, 1)' },
            at(to),
          ]
        : [at(from), at(to)],
      { duration: 480, easing: 'cubic-bezier(0.22, 1, 0.36, 1)' }
    );
  }, [menu]);

  return <span ref={ref} className="glider" aria-hidden="true" />;
};
