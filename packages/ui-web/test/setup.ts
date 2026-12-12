import '@testing-library/jest-dom/vitest';
import { cleanup } from '@testing-library/react';
import { afterEach } from 'vitest';

const noop = (): undefined => undefined;

class ResizeObserverStub {
  observe = noop;
  unobserve = noop;
  disconnect = noop;
}

globalThis.ResizeObserver = ResizeObserverStub;
document.elementFromPoint = (): Element | null => null;
window.HTMLElement.prototype.scrollIntoView = noop;
window.HTMLElement.prototype.hasPointerCapture = (): boolean => false;
window.HTMLElement.prototype.setPointerCapture = noop;
window.HTMLElement.prototype.releasePointerCapture = noop;
window.matchMedia = (query: string): MediaQueryList =>
  ({
    matches: false,
    media: query,
    onchange: null,
    addEventListener: noop,
    removeEventListener: noop,
    dispatchEvent: () => false,
  }) as unknown as MediaQueryList;

afterEach(() => {
  cleanup();
  document.documentElement.classList.remove('dark');
});
