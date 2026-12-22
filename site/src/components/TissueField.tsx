import React from 'react';
import small from '../assets/glands-720.webp';
import large from '../assets/glands-1240.webp';

/** The view down the microscope: colonic crypts in H&E. Drawn by art/draw-glands.cjs. */
export const TissueField: React.FC = () => (
  <span className="tissue" aria-hidden="true">
    <img
      src={small}
      srcSet={`${small} 720w, ${large} 1240w`}
      sizes="(max-width: 768px) 232px, 620px"
      width={620}
      height={620}
      alt=""
      decoding="async"
    />
  </span>
);
