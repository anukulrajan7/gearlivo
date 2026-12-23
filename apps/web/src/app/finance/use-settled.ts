import { useEffect, useState } from 'react';

const typingPauseMs = 250;

/** The value once it stops changing for a moment, so typing a name sends one read and not one per letter. */
export function useSettled(value: string): string {
  const [settled, setSettled] = useState(value);
  useEffect(() => {
    const timer = setTimeout(() => {
      setSettled(value);
    }, typingPauseMs);
    return () => {
      clearTimeout(timer);
    };
  }, [value]);
  return settled;
}
