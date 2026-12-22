import React, { useLayoutEffect, useRef } from 'react';

type Box = { left: number; top: number; width: number; height: number };
const lastBox: Record<string, Box> = {};

/**
 * Highlight behind the active item of a menu. Rendered inside whichever item is
 * active; when that changes, it glides and resizes from the previous item.
 */
export const Glider: React.FC<{ menu: string }> = ({ menu }) => {
  const ref = useRef<HTMLSpanElement>(null);

  useLayoutEffect(() => {
    const el = ref.current;
    const item = el?.parentElement;
    if (!el || !item || !item.offsetWidth) return;
    const to: Box = {
      left: item.offsetLeft,
      top: item.offsetTop,
      width: item.offsetWidth,
      height: item.offsetHeight,
    };
    const from = lastBox[menu];
    lastBox[menu] = to;
    if (!from || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    el.animate(
      [
        {
          transform: `translate(${from.left - to.left}px, ${from.top - to.top}px)`,
          width: `${from.width}px`,
          height: `${from.height}px`,
        },
        { transform: 'none', width: `${to.width}px`, height: `${to.height}px` },
      ],
      { duration: 380, easing: 'cubic-bezier(0.3, 1.25, 0.4, 1)' }
    );
  }, [menu]);

  return <span ref={ref} className="glider" aria-hidden="true" />;
};
