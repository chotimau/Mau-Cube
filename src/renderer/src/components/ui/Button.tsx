import type { MouseEventHandler, ReactNode } from 'react';

import { Icon, type IconName } from '../icons/Icon';

export type ButtonVariant = 'primary' | 'secondary' | 'ghost';

interface ButtonProps {
  children: ReactNode;
  variant?: ButtonVariant;
  /** When set, the button is rendered as a link to this href (for example `#/puzzles`). */
  href?: string;
  onClick?: MouseEventHandler<HTMLButtonElement>;
  icon?: IconName;
  type?: 'button' | 'submit';
  disabled?: boolean;
}

/** Shared button style. Renders an anchor when `href` is given, otherwise a button. */
export function Button({
  children,
  variant = 'secondary',
  href,
  onClick,
  icon,
  type = 'button',
  disabled = false,
}: ButtonProps) {
  const className = `btn btn--${variant}`;

  if (href) {
    return (
      <a className={className} href={href}>
        {icon && <Icon name={icon} size={16} />}
        <span>{children}</span>
      </a>
    );
  }

  return (
    <button className={className} type={type} onClick={onClick} disabled={disabled}>
      {icon && <Icon name={icon} size={16} />}
      <span>{children}</span>
    </button>
  );
}
