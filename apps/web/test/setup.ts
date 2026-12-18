import '@testing-library/jest-dom/vitest';
import { cleanup, configure } from '@testing-library/react';
import { afterEach } from 'vitest';

// Under a parallel turbo run the first lazy route import can take more than the default one second.
configure({ asyncUtilTimeout: 5000 });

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
window.scrollTo = noop;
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
  document.title = '';
});
