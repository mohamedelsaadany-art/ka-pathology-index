import React, { useState } from 'react';
import { ChevronDown } from 'lucide-react';
import type { ResourceItem } from '../types';
import { ResourceList } from './ResourceList';

interface SectionAccordionProps {
  id: string;
  title: string;
  items: ResourceItem[];
  viewMode: 'table' | 'cards';
  defaultOpen: boolean;
  forceOpen: boolean;
}

const FIRST_PAGE = 6;
const NEXT_PAGE = 10;

export const SectionAccordion: React.FC<SectionAccordionProps> = ({
  id,
  title,
  items,
  viewMode,
  defaultOpen,
  forceOpen,
}) => {
  const [open, setOpen] = useState(defaultOpen);
  const [limit, setLimit] = useState(FIRST_PAGE);
  const isOpen = open || forceOpen;
  const shown = items.slice(0, limit);
  const left = items.length - shown.length;

  return (
    <section id={id} className={`acc-section ${isOpen ? 'open' : ''}`}>
      <button
        type="button"
        className="acc-head"
        aria-expanded={isOpen}
        onClick={() => setOpen((v) => !v)}
      >
        <span className="acc-title">{title}</span>
        <span className="acc-meta">
          <span className="track-count-badge">{items.length}</span>
          <ChevronDown size={18} className="acc-chevron" />
        </span>
      </button>
      {isOpen && (
        <div className="acc-body">
          <ResourceList items={shown} viewMode={viewMode} />
          {left > 0 && (
            <button
              type="button"
              className="acc-more"
              onClick={() => setLimit((l) => l + NEXT_PAGE)}
            >
              Show {Math.min(NEXT_PAGE, left)} more ({left} left)
            </button>
          )}
        </div>
      )}
    </section>
  );
};
