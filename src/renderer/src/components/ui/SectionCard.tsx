import type { ReactNode } from 'react';

import { Icon } from '../icons/Icon';

interface SectionCardProps {
  /** Hash href of the section, for example `#/design`. */
  to: string;
  title: string;
  meta: string;
  description: string;
  actionLabel: string;
  /** Decorative artwork shown in the card stage. */
  visual: ReactNode;
}

/**
 * The whole card is one link. It introduces a primary section on the home screen.
 */
export function SectionCard({
  to,
  title,
  meta,
  description,
  actionLabel,
  visual,
}: SectionCardProps) {
  return (
    <a className="section-card" href={to}>
      <span className="section-card__visual">{visual}</span>
      <span className="section-card__body">
        <span className="section-card__meta">{meta}</span>
        <h2 className="section-card__title">{title}</h2>
        <span className="section-card__description">{description}</span>
        <span className="section-card__action">
          <span>{actionLabel}</span>
          <Icon name="arrow-right" size={16} />
        </span>
      </span>
    </a>
  );
}
