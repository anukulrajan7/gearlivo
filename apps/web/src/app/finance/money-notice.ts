import { useLocation, useNavigate } from '@tanstack/react-router';
import { useEffect, useState } from 'react';

declare module '@tanstack/react-router' {
  interface HistoryState {
    /** Copy key of a decision made on the charge page. It travels in history, not the URL, so a shared link never claims a decision (RF-S08). */
    moneyNotice?: string;
  }
}

/** The notice this page was opened with. It is taken out of history once read, so a reload or Back does not say it again. */
export function useMoneyNotice(): string | undefined {
  const current = useLocation({ select: (location) => location.state.moneyNotice });
  const navigate = useNavigate();
  // Only the notice present at mount is this page's own: while the next page loads, this one already sees that page's history state.
  const [arrived] = useState(current);
  useEffect(() => {
    if (arrived === undefined) return;
    void navigate({
      to: '.',
      search: true,
      hash: true,
      replace: true,
      resetScroll: false,
      state: ({ moneyNotice: _read, ...rest }) => rest,
    });
  }, [arrived, navigate]);
  return arrived;
}
