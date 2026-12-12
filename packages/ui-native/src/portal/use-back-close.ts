import { useEffect, useRef } from 'react';
import { BackHandler } from 'react-native';

// Build rule 4 (spike problem 9): Back must close the top layer first, not the whole Modal or screen.
// BackHandler calls the most recently added listener first, so the layer opened last closes first.
export function useBackClose(open: boolean, onClose: () => void): void {
  const latest = useRef(onClose);
  latest.current = onClose;
  useEffect(() => {
    if (!open) return undefined;
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      latest.current();
      return true;
    });
    return () => {
      subscription.remove();
    };
  }, [open]);
}
