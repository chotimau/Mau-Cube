interface CubeMarkProps {
  size?: number;
}

/**
 * Mau Cube brand mark: a small isometric cube in three muted cube colours.
 * Decorative only; the brand link carries the accessible name.
 */
export function CubeMark({ size = 30 }: CubeMarkProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 34 36"
      fill="none"
      aria-hidden="true"
      focusable="false"
      style={{ flex: '0 0 auto' }}
    >
      <path d="M17 2 31 10.2 17 18.4 3 10.2 17 2Z" fill="var(--cube-yellow)" />
      <path d="M3 10.2 17 18.4V34L3 25.8V10.2Z" fill="var(--cube-blue)" />
      <path d="M31 10.2 17 18.4V34l14-8.2V10.2Z" fill="var(--cube-red)" />
      <path
        d="M17 2 31 10.2 17 18.4 3 10.2 17 2ZM3 10.2 17 18.4V34L3 25.8V10.2ZM31 10.2 17 18.4V34l14-8.2V10.2Z"
        stroke="var(--color-bg-sidebar)"
        strokeWidth="1.6"
        strokeLinejoin="round"
      />
    </svg>
  );
}
