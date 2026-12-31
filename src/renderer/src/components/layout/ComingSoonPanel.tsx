import type { ReactNode } from 'react';

interface ComingSoonPanelProps {
  badge: string;
  title: string;
  description: string;
  items: readonly string[];
  actions?: ReactNode;
}

/**
 * Intro panel for a section whose features belong to a later phase.
 * It explains what will come and offers only links to real, working pages.
 */
export function ComingSoonPanel({
  badge,
  title,
  description,
  items,
  actions,
}: ComingSoonPanelProps) {
  return (
    <section className="panel coming-soon" aria-labelledby="coming-soon-title">
      <span className="badge">{badge}</span>
      <h2 id="coming-soon-title" className="panel__title">
        {title}
      </h2>
      <p className="panel__text">{description}</p>
      <ul className="planned-list">
        {items.map((item) => (
          <li key={item}>{item}</li>
        ))}
      </ul>
      {actions && <div className="panel__actions">{actions}</div>}
    </section>
  );
}

interface ShowcaseProps {
  children: ReactNode;
  caption: string;
}

/** Framed decorative visual beside a section intro. */
export function Showcase({ children, caption }: ShowcaseProps) {
  return (
    <figure className="showcase">
      <div className="showcase__stage">{children}</div>
      <figcaption className="showcase__caption">{caption}</figcaption>
    </figure>
  );
}
