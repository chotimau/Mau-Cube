import { useCallback, useEffect, useRef, useState } from 'react';

import type { CubeState } from '../../../../engine';
import { solveCubeAsync, type SolveResult } from '../../../../solver';

export interface CubeSolver {
  solving: boolean;
  solution: SolveResult | null;
  notice: string | null;
  /** Calculates a solution for the given cube state. A newer request wins. */
  solve: (cube: CubeState) => Promise<void>;
  /** Cancels a running solve and shows the cancelled notice. */
  cancel: () => void;
  /** Drops any current solution or notice. Pass a notice to replace it. */
  clear: (notice?: string | null) => void;
  /** Drops everything without a notice. */
  reset: () => void;
}

/**
 * Shared automatic-solving state for solving sessions. It calls the Phase 4
 * Kociemba solver only; no second solver exists.
 */
export function useCubeSolver(): CubeSolver {
  const [solving, setSolving] = useState(false);
  const [solution, setSolution] = useState<SolveResult | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const tokenRef = useRef(0);
  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    return () => {
      abortRef.current?.abort();
    };
  }, []);

  const reset = useCallback((): void => {
    tokenRef.current += 1;
    abortRef.current?.abort();
    abortRef.current = null;
    setSolving(false);
    setSolution(null);
    setNotice(null);
  }, []);

  const clear = useCallback((nextNotice: string | null = null): void => {
    tokenRef.current += 1;
    abortRef.current?.abort();
    abortRef.current = null;
    setSolving(false);
    setSolution(null);
    setNotice(nextNotice);
  }, []);

  const cancel = useCallback((): void => {
    clear('Solving was cancelled.');
  }, [clear]);

  const solve = useCallback(async (cube: CubeState): Promise<void> => {
    const token = tokenRef.current + 1;
    tokenRef.current = token;
    const controller = new AbortController();
    abortRef.current = controller;
    setSolving(true);
    setSolution(null);
    setNotice(null);
    const result = await solveCubeAsync(cube, { signal: controller.signal });
    if (tokenRef.current !== token) {
      return;
    }
    abortRef.current = null;
    setSolving(false);
    if (result.found) {
      setSolution(result);
    } else if (result.error.code === 'CANCELLED') {
      setNotice('Solving was cancelled.');
    } else {
      setNotice(result.error.message);
    }
  }, []);

  return { solving, solution, notice, solve, cancel, clear, reset };
}
