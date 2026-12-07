/** Phase 5 checks: role-shaped reports, server totals, URL filters, range guard, CSV auth and accessibility. */
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { clock } from '@/lib/clock';
import { axeViolations } from '@/test/axe';
import { reportCalls, reportSeriesHandler, reportViewerIsAssistant } from '@/test/reportFixtures';
import { assistantMe, server, signInAs } from '@/test/server';
import { renderApp } from '@/test/render';

describe('reports', () => {
  beforeEach(() => {
    server.use(reportSeriesHandler);
    // The addresses below are fixed dates; "This month" and the default period must not drift with the real calendar.
    vi.spyOn(clock, 'now').mockReturnValue(Date.parse('2026-12-07T04:00:00Z'));
  });

  it('shows the server headline amounts and keeps the view and grouping in the address', async () => {
    const { container, router } = renderApp('/reports?from=2026-12-01&to=2026-12-07', { signedIn: true });
    const summary = await screen.findByRole('region', { name: 'Period summary' });
    expect(await within(summary).findByText(/39,000\.00/)).toBeInTheDocument();
    expect(within(summary).getAllByText(/^₱70,000\.00$/)).toHaveLength(2);
    expect(within(summary).getByText(/^₱52,000\.00$/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'This month' })).toHaveAttribute('aria-pressed', 'true');
    expect(await screen.findByRole('table', { name: 'Sales and collections by day' })).toBeInTheDocument();
    expect(reportCalls.series.at(-1)?.get('granularity')).toBe('DAY');
    expect(reportCalls.inventoryValue).toBe(0);
    expect(await axeViolations(container)).toEqual([]);

    const user = userEvent.setup();
    await user.click(screen.getByRole('button', { name: 'By month' }));
    await waitFor(() => expect(router.state.location.search).toContain('granularity=MONTH'));
    await user.click(screen.getByRole('tab', { name: 'Profit' }));
    await waitFor(() => expect(router.state.location.search).toContain('view=profit'));
    const profit = await screen.findByRole('region', { name: 'How profit is worked out' });
    expect(await within(profit).findByText(/45,000\.00/)).toBeInTheDocument();
    await waitFor(() => expect(reportCalls.profitSeries.at(-1)?.get('granularity')).toBe('MONTH'));
    expect(await axeViolations(container)).toEqual([]);
  });

  it('compares the branches product by product on the stock view', async () => {
    const { container } = renderApp('/reports?view=stock', { signedIn: true });
    const table = await screen.findByRole('table', { name: 'Stock value by product and branch' });
    expect(await within(table).findByRole('columnheader', { name: 'Aklan Branch' })).toBeInTheDocument();
    expect(within(table).getByRole('columnheader', { name: 'Antique Branch' })).toBeInTheDocument();
    // Feed is stocked at one branch only, so the other says so instead of showing a made-up zero.
    expect(within(table).getByRole('row', { name: /Feed/ })).toHaveTextContent('None');
    expect(screen.getByText(/45,000\.00/)).toBeInTheDocument();
    expect(await axeViolations(container)).toEqual([]);
  });

  it('groups a long period by month unless days are asked for', async () => {
    renderApp('/reports?from=2026-01-01&to=2026-12-07', { signedIn: true });
    expect(await screen.findByRole('heading', { name: 'Sales and collections by month' })).toBeInTheDocument();
    await waitFor(() => expect(reportCalls.series.at(-1)?.get('granularity')).toBe('MONTH'));
  });

  it('shows only sales and collections to an assistant', async () => {
    server.use(...signInAs(assistantMe));
    reportViewerIsAssistant();
    const { container } = renderApp('/reports?from=2026-12-01&to=2026-12-07&view=profit', { signedIn: true });
    expect(await screen.findByRole('table', { name: 'Sales and collections by day' })).toBeInTheDocument();
    expect(screen.queryByText('Cash movement')).not.toBeInTheDocument();
    expect(screen.queryByRole('tab')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /profit|stock value/i })).not.toBeInTheDocument();
    expect(reportCalls.profit).toHaveLength(0);
    expect(reportCalls.profitSeries).toHaveLength(0);
    expect(reportCalls.inventoryValue).toBe(0);
    expect(await axeViolations(container)).toEqual([]);
  });

  it('does not call reports when the selected period is longer than 366 days', async () => {
    renderApp('/reports?from=2025-12-06&to=2026-12-07', { signedIn: true });
    expect(await screen.findByRole('alert')).toHaveTextContent('Choose a period of 366 days or fewer.');
    expect(reportCalls.summary).toHaveLength(0);
    expect(reportCalls.series).toHaveLength(0);
  });

  it('downloads each CSV with its server filename and the bearer header', async () => {
    const names: string[] = [];
    const previousCreateObjectUrl = URL.createObjectURL;
    const previousRevokeObjectUrl = URL.revokeObjectURL;
    Object.defineProperty(URL, 'createObjectURL', { configurable: true, value: () => 'blob:report' });
    Object.defineProperty(URL, 'revokeObjectURL', { configurable: true, value: vi.fn() });
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) {
      names.push(this.download);
    });
    try {
      renderApp('/reports?from=2026-12-01&to=2026-12-07', { signedIn: true });
      const user = userEvent.setup();
      const buttons = [
        ['Sales and cash', 'Download summary CSV', 'report-summary.csv'],
        ['Sales and cash', 'Download daily CSV', 'report-series.csv'],
        ['Profit', 'Download profit CSV', 'report-profit.csv'],
        ['Profit', 'Download profit by day CSV', 'report-profit-series.csv'],
        ['Stock value', 'Download stock value CSV', 'report-inventory-value.csv'],
      ] as const;
      for (const [tab, label, expectedName] of buttons) {
        await user.click(await screen.findByRole('tab', { name: tab }));
        await user.click(await screen.findByRole('button', { name: label }));
        await waitFor(() => expect(names.at(-1)).toBe(expectedName));
      }
      expect(reportCalls.downloads.map((item) => item.authorization)).toEqual(Array(5).fill('Bearer test-token'));
      expect(reportCalls.downloads.map((item) => item.path)).toEqual(['summary', 'series', 'profit', 'profit-series', 'inventory-value']);
    } finally {
      click.mockRestore();
      if (previousCreateObjectUrl) Object.defineProperty(URL, 'createObjectURL', { configurable: true, value: previousCreateObjectUrl });
      else Reflect.deleteProperty(URL, 'createObjectURL');
      if (previousRevokeObjectUrl) Object.defineProperty(URL, 'revokeObjectURL', { configurable: true, value: previousRevokeObjectUrl });
      else Reflect.deleteProperty(URL, 'revokeObjectURL');
    }
  });

  it('uses the authenticated CSV endpoint and observes Retry-After without retrying', async () => {
    let attempts = 0;
    server.use(http.get('*/api/reports/summary.csv', () => {
      attempts += 1;
      return HttpResponse.json(
        { code: 'TOO_MANY_REQUESTS', status: 429, title: 'Too Many Requests', detail: 'Three exports are already running' },
        { status: 429, headers: { 'Retry-After': '9' } },
      );
    }));
    renderApp('/reports?from=2026-12-01&to=2026-12-07', { signedIn: true });
    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: 'Download summary CSV' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Three exports are already running');
    expect(screen.getByRole('button', { name: 'Try again in 9s' })).toBeDisabled();
    expect(attempts).toBe(1);
  });
});
