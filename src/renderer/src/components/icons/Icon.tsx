import type { ReactElement } from 'react';

import type { RouteIconName } from '../../navigation/routes';

export type IconName = RouteIconName | 'lock' | 'arrow-right' | 'close' | 'info' | 'home';

interface IconProps {
  name: IconName;
  size?: number;
}

const PATHS: Record<IconName, ReactElement> = {
  home: (
    <>
      <path d="M3.5 10.5 12 3.5l8.5 7" />
      <path d="M5.5 9.5V20h4.75v-5.5h3.5V20h4.75V9.5" />
    </>
  ),
  design: (
    <>
      <rect x="3.5" y="3.5" width="7" height="7" rx="1.5" />
      <rect x="13.5" y="3.5" width="7" height="7" rx="1.5" />
      <rect x="3.5" y="13.5" width="7" height="7" rx="1.5" />
      <rect x="13.5" y="13.5" width="7" height="7" rx="1.5" />
    </>
  ),
  puzzles: (
    <>
      <rect x="3.5" y="3.5" width="17" height="17" rx="2.5" />
      <path d="M9.2 3.5v17M14.8 3.5v17M3.5 9.2h17M3.5 14.8h17" />
    </>
  ),
  scramble: (
    <>
      <path d="M4 6.5h3.2c1.4 0 2.6.6 3.5 1.8l2.6 3.4c.9 1.2 2.1 1.8 3.5 1.8H20" />
      <path d="M4 17.5h3.2c1.4 0 2.6-.6 3.5-1.8l.9-1.2" />
      <path d="m14.1 8.3.9-1.1c.9-1.2 2.1-1.8 3.5-1.8H20" />
      <path d="m17 3.5 3 2-3 2" />
      <path d="m17 15.5 3 2-3 2" />
    </>
  ),
  admin: (
    <>
      <rect x="4.5" y="10.5" width="15" height="10" rx="2" />
      <path d="M8 10.5V7.5a4 4 0 0 1 8 0v3" />
      <path d="M12 14.5v2.5" />
    </>
  ),
  lock: (
    <>
      <rect x="4.5" y="10.5" width="15" height="10" rx="2" />
      <path d="M8 10.5V7.5a4 4 0 0 1 8 0v3" />
    </>
  ),
  'arrow-right': (
    <>
      <path d="M4.5 12h15" />
      <path d="m13.5 6 6 6-6 6" />
    </>
  ),
  close: (
    <>
      <path d="m6 6 12 12" />
      <path d="M18 6 6 18" />
    </>
  ),
  info: (
    <>
      <circle cx="12" cy="12" r="8.5" />
      <path d="M12 11v5" />
      <path d="M12 8h.01" />
    </>
  ),
};

/** Small line icon set drawn inline. No icon library is needed. */
export function Icon({ name, size = 18 }: IconProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      {PATHS[name]}
    </svg>
  );
}
