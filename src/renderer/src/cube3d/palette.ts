import type { CubeColour } from '../../../engine';

/** Colours for the 3D cube, read from the approved Phase 2 CSS tokens. */
export interface CubePalette {
  colours: Record<CubeColour, string>;
  plastic: string;
  /** Fill for an unassigned preview sticker during Own Design. */
  empty: string;
}

const COLOUR_VARIABLES: Record<CubeColour, string> = {
  white: '--cube-white',
  yellow: '--cube-yellow',
  red: '--cube-red',
  orange: '--cube-orange',
  blue: '--cube-blue',
  green: '--cube-green',
};

/**
 * Reads cube sticker colours and the dark plastic colour from CSS variables.
 * tokens.css is the single source of truth; the 3D view does not define a
 * separate palette.
 */
export function readCubePalette(root: HTMLElement | null = null): CubePalette {
  const element = root ?? document.documentElement;
  const styles = getComputedStyle(element);
  const read = (variable: string): string => {
    const value = styles.getPropertyValue(variable).trim();
    if (value === '') {
      throw new Error(`Missing cube colour token: ${variable}`);
    }
    return value;
  };

  return {
    colours: {
      white: read(COLOUR_VARIABLES.white),
      yellow: read(COLOUR_VARIABLES.yellow),
      red: read(COLOUR_VARIABLES.red),
      orange: read(COLOUR_VARIABLES.orange),
      blue: read(COLOUR_VARIABLES.blue),
      green: read(COLOUR_VARIABLES.green),
    },
    plastic: read('--cube-plastic'),
    empty: read('--cube-empty'),
  };
}
