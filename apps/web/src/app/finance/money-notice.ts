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
  const waiting = useLocation({ select: (location) => location.state.moneyNotice });
  const navigate = useNavigate();
  const [arrived] = useState(waiting);
  useEffect(() => {
    if (waiting === undefined) return;
    void navigate({
      to: '.',
      search: true,
      hash: true,
      replace: true,
      resetScroll: false,
      state: ({ moneyNotice: _read, ...rest }) => rest,
    });
  }, [waiting, navigate]);
  return arrived;
}
