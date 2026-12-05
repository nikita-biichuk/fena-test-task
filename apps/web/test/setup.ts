import '@testing-library/jest-dom/vitest';
import { cleanup, configure } from '@testing-library/react';
import { afterEach, vi } from 'vitest';
import { toast } from '@/shared/ui/sonner';

// A lazy route's first visit transforms its chunk on demand, which can outlast the 1 s default.
configure({ asyncUtilTimeout: 5000 });

// jsdom has no ResizeObserver, which Radix popovers and menus measure with.
class ResizeObserverStub {
  observe() {}
  unobserve() {}
  disconnect() {}
}

// jsdom has no matchMedia, which the toaster reads for the system color scheme.
const lightScheme = () => ({
  matches: false,
  addEventListener: () => {},
  removeEventListener: () => {},
  addListener: () => {},
  removeListener: () => {},
});

// `vi.unstubAllGlobals()` drops both, so every test starts from this function.
function stubBrowserGlobals() {
  vi.stubGlobal('ResizeObserver', ResizeObserverStub);
  vi.stubGlobal('matchMedia', lightScheme);
}
stubBrowserGlobals();

// jsdom has none of the pointer capture and scroll calls Radix Select makes when it opens.
Element.prototype.hasPointerCapture = () => false;
Element.prototype.setPointerCapture = () => {};
Element.prototype.releasePointerCapture = () => {};
Element.prototype.scrollIntoView = () => {};

afterEach(async () => {
  cleanup();
  // Sonner replays the toasts still active to a new toaster, so a toast of this test (or of a
  // request still in flight when it ended) would show up in the next one.
  await new Promise((resolve) => setTimeout(resolve, 10));
  toast.dismiss();
  localStorage.clear();
  vi.unstubAllGlobals();
  stubBrowserGlobals();
});
