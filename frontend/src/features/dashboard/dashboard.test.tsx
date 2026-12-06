/** Dashboard checks: role-shaped cards, the chart readout by keyboard, the range switch, on-the-road time and accessibility. */
import { act, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { describe, expect, it } from 'vitest';
import { addDays, manilaToday } from '@/lib/dates';
import { axeViolations } from '@/test/axe';
import { financeViewerIsAssistant } from '@/test/financeFixtures';
import { renderApp } from '@/test/render';
import { assistantMe, server, signInAs } from '@/test/server';
import { stockViewerIsAssistant } from '@/test/stockFixtures';
import { formatElapsed, minutesOut } from './OnTheRoadList';

function asAssistant() {
  server.use(...signInAs(assistantMe));
  financeViewerIsAssistant();
  stockViewerIsAssistant();
}

/** The sentence is split across elements (amounts are their own spans), so match on the paragraph's text. */
function sentence() {
  return screen.findByText((_, element) => element?.tagName === 'P' && element.textContent === '₱70,000.00 sold today, ₱69,000.00 collected.');
}

describe('dashboard', () => {
  it('shows the sentence, charts and lists for the owner and passes an accessibility scan', async () => {
    const { container } = renderApp('/', { signedIn: true });
    expect(await sentence()).toBeInTheDocument();
    for (const name of ['Sales and collections', 'Needs attention', 'Collected today', 'Deliveries by status', 'Stock to reorder', 'Month to date', 'On the road now']) {
      expect(await screen.findByRole('heading', { name, level: 2 })).toBeInTheDocument();
    }
    expect(screen.getByText('Profit so far')).toBeInTheDocument();
    expect((await screen.findAllByRole('img', { name: /Water jug.*reorder level 10, at or below it/ })).length).toBeGreaterThan(0);
    expect(await screen.findByRole('img', { name: /3 deliveries: 1 done, 1 on the road, 1 cancelled, 0 returned/ })).toBeInTheDocument();
    const road = await screen.findByRole('link', { name: /DLV-2026-0004/ });
    expect(road).toHaveAttribute('href', '/deliveries/4');
    // The fixture delivery left on 1 December, so it is long past the three-hour mark.
    expect(within(road).getByText(/out a while/)).toBeInTheDocument();
    expect(await axeViolations(container)).toEqual([]);
  });

  it('omits month to date, profit and cash for an assistant but keeps the shared cards', async () => {
    asAssistant();
    renderApp('/', { signedIn: true });
    expect(await sentence()).toBeInTheDocument();
    await screen.findByRole('heading', { name: 'On the road now', level: 2 });
    expect(screen.queryByRole('heading', { name: 'Month to date' })).not.toBeInTheDocument();
    expect(screen.queryByText(/Profit so far|Cash movement|Stock purchases|Other expenses|Inventory value/)).not.toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Stock to reorder', level: 2 })).toBeInTheDocument();
  });

  it('reads a day with the arrow keys, clears with Escape, and still offers the exact table', async () => {
    renderApp('/', { signedIn: true });
    const chart = await screen.findByRole('group', { name: /Sales and collections per day/ });
    const status = within(chart).getByRole('status');
    act(() => chart.focus());
    expect(status).toHaveTextContent(/collected ₱140,000\.00/);
    const user = userEvent.setup();
    await user.keyboard('{ArrowLeft}');
    expect(status).toHaveTextContent(/sales ₱70,000\.00, collected ₱69,000\.00/);
    await user.keyboard('{Escape}');
    expect(status).toHaveTextContent('Sales and collections for the last 30 days');
    await user.click(screen.getByText('View daily figures'));
    expect(await screen.findByRole('table', { name: 'Sales and collections by day' })).toBeInTheDocument();
  });

  it('asks for seven days when the range is switched', async () => {
    const asked: string[] = [];
    server.use(
      http.get('*/api/reports/series', ({ request }) => {
        asked.push(new URL(request.url).searchParams.get('from') ?? '');
        return HttpResponse.json({ granularity: 'DAY', points: [] });
      }),
    );
    renderApp('/', { signedIn: true });
    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: '7 days' }));
    expect(screen.getByRole('button', { name: '7 days' })).toHaveAttribute('aria-pressed', 'true');
    await screen.findByText('No sales or collections yet');
    expect(asked).toContain(addDays(manilaToday(), -6));
    expect(asked).toContain(addDays(manilaToday(), -29));
  });

  it('says all clear when nothing needs attention', async () => {
    server.use(
      http.get('*/api/reports/dashboard', () => HttpResponse.json({ today: { netSales: 0, netCollected: 0 }, monthToDate: {}, lowStockProducts: 0, retainedOnCancelledDeliveries: 0 })),
      http.get('*/api/deliveries/summary', () => HttpResponse.json({ active: 0, done: 0, cancelled: 0, returned: 0, total: 0 })),
    );
    renderApp('/', { signedIn: true });
    expect(await screen.findByText('All clear. Nothing needs you right now.')).toBeInTheDocument();
    expect(screen.getByText('No sales or collections yet today.')).toBeInTheDocument();
  });
});

describe('dashboard on a day with cancellations', () => {
  it('words negative net sales plainly and shows collections without a ring', async () => {
    server.use(
      http.get('*/api/reports/dashboard', () => HttpResponse.json({ today: { netSales: -70000, netCollected: 60000 }, monthToDate: {}, lowStockProducts: 0, retainedOnCancelledDeliveries: 0 })),
      http.get('*/api/reports/series', () => HttpResponse.json({ granularity: 'DAY', points: [{ from: '2026-12-05', to: '2026-12-05', netSales: 90000, netCollected: 80000 }, { from: '2026-12-06', to: '2026-12-06', netSales: -70000, netCollected: 60000 }] })),
    );
    renderApp('/', { signedIn: true });
    expect(await screen.findByText((_, el) => el?.tagName === 'P' && el.textContent === 'No new sales today. Cancellations and returns took back ₱70,000.00 of earlier sales, with ₱60,000.00 collected.')).toBeInTheDocument();
    expect(await screen.findByText(/Net sales are not above zero/)).toBeInTheDocument();
    expect(screen.queryByText(/Net sales are -/)).not.toBeInTheDocument();
    const chart = await screen.findByRole('group', { name: /Sales and collections per day/ });
    act(() => chart.focus());
    expect(within(chart).getByRole('status')).toHaveTextContent(/sales -₱70,000\.00, collected ₱60,000\.00/);
  });
});

describe('dashboard on a day of refunds only', () => {
  it('says money was refunded instead of printing negative figures', async () => {
    server.use(
      http.get('*/api/reports/dashboard', () => HttpResponse.json({ today: { netSales: -160000, netCollected: -100000 }, monthToDate: {}, lowStockProducts: 0, retainedOnCancelledDeliveries: 0 })),
    );
    renderApp('/', { signedIn: true });
    expect(await screen.findByText((_, el) => el?.tagName === 'P' && el.textContent === 'No new sales today. Cancellations and returns took back ₱160,000.00 of earlier sales, and ₱100,000.00 was refunded.')).toBeInTheDocument();
    expect(screen.queryByText(/-₱/)).not.toBeInTheDocument();
    expect(await screen.findByText(/refunded today/)).toBeInTheDocument();
  });
});

describe('time out', () => {
  it('formats minutes, hours and days in words', () => {
    expect(formatElapsed(25)).toBe('25 min');
    expect(formatElapsed(140)).toBe('2 h 20 min');
    expect(formatElapsed(24 * 60)).toBe('1 day');
    expect(formatElapsed(3 * 24 * 60 + 30)).toBe('3 days');
  });

  it('counts whole minutes from a start to a fixed now and never goes negative', () => {
    const now = Date.parse('2026-12-06T04:00:00Z');
    expect(minutesOut('2026-12-06T01:30:30Z', now)).toBe(149);
    expect(minutesOut('2026-12-06T05:00:00Z', now)).toBe(0);
    expect(minutesOut(undefined, now)).toBe(0);
  });
});
