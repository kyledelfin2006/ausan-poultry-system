/** Test setup: DOM matchers, a mock API server per test, and a clean session between tests. */
import '@testing-library/jest-dom/vitest';
import { cleanup } from '@testing-library/react';
import { afterAll, afterEach, beforeAll } from 'vitest';
import { server } from './server';
import { resetStockStore } from './stockFixtures';
import { resetDeliveryStore } from './deliveryFixtures';
import { resetFinanceStore } from './financeFixtures';
import { resetReportStore } from './reportFixtures';
import { resetAdminStore } from './adminFixtures';

beforeAll(() => server.listen({ onUnhandledFrame: 'error' }));
afterEach(() => {
  cleanup();
  server.resetHandlers();
  sessionStorage.clear();
  resetStockStore();
  resetDeliveryStore();
  resetFinanceStore();
  resetReportStore();
  resetAdminStore();
});
afterAll(() => server.close());

// jsdom lacks the modal dialog API; this is enough for open/close behaviour in tests.
if (typeof HTMLDialogElement !== 'undefined' && !HTMLDialogElement.prototype.showModal) {
  HTMLDialogElement.prototype.showModal = function showModal(this: HTMLDialogElement) {
    this.setAttribute('open', '');
  };
  HTMLDialogElement.prototype.close = function close(this: HTMLDialogElement) {
    this.removeAttribute('open');
    this.dispatchEvent(new Event('close'));
  };
}
