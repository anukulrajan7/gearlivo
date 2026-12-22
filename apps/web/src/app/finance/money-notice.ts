import { useLocation } from '@tanstack/react-router';

declare module '@tanstack/react-router' {
  interface HistoryState {
    /** Copy key of a decision made on the charge page. It travels in history, not the URL, so a shared link never claims a decision (RF-S08). */
    moneyNotice?: string;
  }
}

export function useMoneyNotice(): string | undefined {
  return useLocation({ select: (location) => location.state.moneyNotice });
}
