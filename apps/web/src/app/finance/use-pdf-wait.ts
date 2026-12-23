import { useEffect, useState } from 'react';

// RF-047: the worker makes the file. The draft is read again a few times with a growing pause, then the person asks.
const pausesMs = [2_000, 4_000, 8_000, 15_000, 30_000];

export interface PdfWait {
  readonly state: 'idle' | 'waiting' | 'slow';
  start(): void;
}

export function usePdfWait(ready: boolean, reread: () => void): PdfWait {
  const [attempt, setAttempt] = useState<number | undefined>(undefined);
  const pause = attempt === undefined || ready ? undefined : pausesMs[attempt];
  useEffect(() => {
    if (pause === undefined) return undefined;
    const timer = setTimeout(() => {
      reread();
      setAttempt((value) => (value === undefined ? value : value + 1));
    }, pause);
    return () => {
      clearTimeout(timer);
    };
  }, [attempt, pause, reread]);
  let state: PdfWait['state'] = 'idle';
  if (attempt !== undefined && !ready) state = pause === undefined ? 'slow' : 'waiting';
  return { state, start: () => { setAttempt(0); } };
}
