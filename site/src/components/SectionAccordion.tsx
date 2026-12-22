import React, { useState } from 'react';
import { ChevronDown } from 'lucide-react';
import type { ResourceItem } from '../types';
import { ResourceList } from './ResourceList';

interface SectionAccordionProps {
  id: string;
  title: string;
  items: ResourceItem[];
  viewMode: 'list' | 'cards';
  defaultOpen: boolean;
  forceOpen: boolean;
  /** The only section on its page: the page title already names it. */
  plain?: boolean;
}

const FIRST_PAGE = 8;
const NEXT_PAGE = 12;

export const SectionAccordion: React.FC<SectionAccordionProps> = ({
  id,
  title,
  items,
  viewMode,
  defaultOpen,
  forceOpen,
  plain = false,
}) => {
  const [open, setOpen] = useState(defaultOpen);
  const [limit, setLimit] = useState(FIRST_PAGE);
  const isOpen = open || forceOpen || plain;
  const shown = items.slice(0, limit);
  const left = items.length - shown.length;

  return (
    <section id={id} className="acc-section">
      {!plain && (
        <button
          type="button"
          className="acc-head"
          aria-expanded={isOpen}
          onClick={() => setOpen((v) => !v)}
        >
          <span className="acc-title">{title}</span>
          <span className="count">{items.length}</span>
          <ChevronDown size={18} className="chevron" />
        </button>
      )}
      {isOpen && (
        <div className="acc-body">
          <ResourceList items={shown} viewMode={viewMode} />
          {left > 0 && (
            <button
              type="button"
              className="acc-more"
              onClick={() => setLimit((l) => l + NEXT_PAGE)}
            >
              Show {Math.min(NEXT_PAGE, left)} more
            </button>
          )}
        </div>
      )}
    </section>
  );
};
