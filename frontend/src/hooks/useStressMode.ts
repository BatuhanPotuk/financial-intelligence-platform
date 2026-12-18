import { useCallback } from 'react';
import { useSearchParams } from 'react-router-dom';

export interface UseStressModeResult {
  isStressMode: boolean;
  hasStressParam: boolean;
  setStressMode: (mode: 'default' | 'worst') => void;
}

/**
 * Dev-only hook controlling the `break-ui` stress fixture switch (`?stress=worst`).
 * Tree-shaken to constant inactive state in production builds.
 */
export function useStressMode(): UseStressModeResult {
  const [searchParams, setSearchParams] = useSearchParams();

  const rawMode = import.meta.env.DEV ? searchParams.get('stress') : null;
  const hasStressParam = Boolean(import.meta.env.DEV && rawMode !== null);
  const isStressMode = Boolean(import.meta.env.DEV && rawMode === 'worst');

  const setStressMode = useCallback(
    (mode: 'default' | 'worst') => {
      if (!import.meta.env.DEV) {
        return;
      }
      setSearchParams(
        (prev) => {
          const next = new URLSearchParams(prev);
          next.set('stress', mode);
          return next;
        },
        { replace: true },
      );
    },
    [setSearchParams],
  );

  return { isStressMode, hasStressParam, setStressMode };
}
