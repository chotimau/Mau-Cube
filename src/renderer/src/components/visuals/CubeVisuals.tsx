/**
 * Decorative cube artwork for cards and section pages.
 * These are flat sticker grids only. They are not the cube engine and hold no
 * cube state. The real 3D cube arrives in Phase 3.
 */

export type CubeColour = 'white' | 'yellow' | 'red' | 'orange' | 'blue' | 'green' | 'empty';

interface StickerGridProps {
  colours: readonly CubeColour[];
  size?: 'sm' | 'md';
}

export function StickerGrid({ colours, size = 'md' }: StickerGridProps) {
  return (
    <div className={`sticker-grid sticker-grid--${size}`} aria-hidden="true">
      {colours.map((colour, index) => (
        <span key={index} className={`sticker sticker--${colour}`} />
      ))}
    </div>
  );
}

interface NetFace {
  name: string;
  colours: readonly CubeColour[];
}

const NET_FACES: readonly NetFace[] = [
  {
    name: 'up',
    colours: ['blue', 'white', 'red', 'yellow', 'white', 'green', 'orange', 'white', 'blue'],
  },
  {
    name: 'left',
    colours: ['white', 'green', 'orange', 'red', 'orange', 'yellow', 'orange', 'blue', 'white'],
  },
  {
    name: 'front',
    colours: ['empty', 'blue', 'green', 'green', 'green', 'white', 'yellow', 'green', 'red'],
  },
  {
    name: 'right',
    colours: ['yellow', 'red', 'blue', 'green', 'red', 'white', 'red', 'orange', 'yellow'],
  },
  {
    name: 'back',
    colours: ['white', 'orange', 'blue', 'green', 'blue', 'red', 'blue', 'yellow', 'white'],
  },
  {
    name: 'down',
    colours: ['blue', 'green', 'yellow', 'orange', 'yellow', 'empty', 'yellow', 'red', 'white'],
  },
];

interface CubeNetProps {
  large?: boolean;
}

/** Unfolded six-face cube net, as used by the Own Design input method. */
export function CubeNet({ large = false }: CubeNetProps) {
  return (
    <div className={`cube-net${large ? ' cube-net--large' : ''}`} aria-hidden="true">
      {NET_FACES.map((face) => (
        <div key={face.name} className={`cube-net__face cube-net__face--${face.name}`}>
          <StickerGrid colours={face.colours} size="sm" />
        </div>
      ))}
    </div>
  );
}

const PUZZLE_FACE: readonly CubeColour[] = [
  'green',
  'white',
  'red',
  'yellow',
  'blue',
  'orange',
  'red',
  'green',
  'white',
];

const SCRAMBLE_FACE: readonly CubeColour[] = [
  'orange',
  'green',
  'blue',
  'white',
  'red',
  'yellow',
  'blue',
  'orange',
  'green',
];

interface CubeFaceArtProps {
  variant: 'puzzle' | 'scramble';
  size?: 'md' | 'lg';
}

/** One scrambled face with a small badge: grid for Puzzles, shuffle for Scramble. */
export function CubeFaceArt({ variant, size = 'md' }: CubeFaceArtProps) {
  return (
    <div className={`face-art face-art--${size}`}>
      <StickerGrid colours={variant === 'puzzle' ? PUZZLE_FACE : SCRAMBLE_FACE} />
      <span className={`face-art__badge face-art__badge--${variant}`} aria-hidden="true">
        {variant === 'puzzle' ? (
          <svg width="15" height="15" viewBox="0 0 24 24" fill="none">
            <rect x="4" y="4" width="7" height="7" rx="1.6" fill="currentColor" opacity="0.95" />
            <rect x="13" y="4" width="7" height="7" rx="1.6" fill="currentColor" opacity="0.55" />
            <rect x="4" y="13" width="7" height="7" rx="1.6" fill="currentColor" opacity="0.55" />
            <rect x="13" y="13" width="7" height="7" rx="1.6" fill="currentColor" opacity="0.95" />
          </svg>
        ) : (
          <svg
            width="15"
            height="15"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <path d="M4 6.5h3.2c1.4 0 2.6.6 3.5 1.8l2.6 3.4c.9 1.2 2.1 1.8 3.5 1.8H20" />
            <path d="M4 17.5h3.2c1.4 0 2.6-.6 3.5-1.8l.9-1.2" />
            <path d="m14.1 8.3.9-1.1c.9-1.2 2.1-1.8 3.5-1.8H20" />
            <path d="m17 3.5 3 2-3 2" />
            <path d="m17 15.5 3 2-3 2" />
          </svg>
        )}
      </span>
    </div>
  );
}
