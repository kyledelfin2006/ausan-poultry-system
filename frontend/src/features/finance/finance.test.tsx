/** Phase 4 checks: ledger filters and links, expense write, and screen accessibility. */
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { describe, expect, it } from 'vitest';
import { manilaToday } from '@/lib/dates';
import { axeViolations } from '@/test/axe';
import { financeCalls, financeViewerIsAssistant } from '@/test/financeFixtures';
import { assistantMe, server, signInAs } from '@/test/server';
import { renderApp } from '@/test/render';
import { stockViewerIsAssistant } from '@/test/stockFixtures';

function asAssistant() {
  server.use(...signInAs(assistantMe));
  financeViewerIsAssistant();
  stockViewerIsAssistant();
}

describe('finance ledger', () => {
  it('keeps date and type filters in the address and links delivery and reversal entries', async () => {
    const { container, router } = renderApp('/finance?from=2026-12-01&to=2026-12-06', { signedIn: true });
    const table = await screen.findByRole('table', { name: 'Finance entries, newest first' });
    expect(financeCalls.queries.at(-1)?.get('from')).toBe('2026-12-01');
    expect(financeCalls.queries.at(-1)?.get('to')).toBe('2026-12-06');
    expect(within(table).getByRole('link', { name: 'Santos Farm' })).toHaveAttribute('href', '/deliveries/4');
    expect(within(table).getByRole('link', { name: 'Delivery details for reversed entry #201' })).toHaveAttribute('href', '/deliveries/2');
    expect(within(table).getByText('In')).toBeInTheDocument();
    expect(within(table).getAllByText('Out').length).toBeGreaterThan(0);
    expect(await axeViolations(container)).toEqual([]);

    await userEvent.setup().selectOptions(screen.getByLabelText('Entry type'), 'SALE_REVERSAL');
    expect(screen.getByLabelText('Entry type')).toHaveValue('SALE_REVERSAL');
    expect(router.state.location.search).toContain('type=SALE_REVERSAL');
    await waitFor(() => expect(financeCalls.queries.at(-1)?.get('type')).toBe('SALE_REVERSAL'));
  });

  it('offers only permitted entry types and rows to an assistant', async () => {
    asAssistant();
    renderApp('/finance', { signedIn: true });
    const table = await screen.findByRole('table', { name: 'Finance entries, newest first' });
    expect(within(table).queryByText('Cost of goods')).not.toBeInTheDocument();
    expect(within(table).queryByText('Stock purchase')).not.toBeInTheDocument();
    expect(within(table).queryByText('Expense')).not.toBeInTheDocument();
    expect(screen.queryByRole('option', { name: 'Cost of goods' })).not.toBeInTheDocument();
    expect(screen.queryByRole('option', { name: 'Expense' })).not.toBeInTheDocument();
  });

  it('does not request a ledger period longer than 366 days', async () => {
    renderApp('/finance?from=2025-12-01&to=2026-12-06', { signedIn: true });
    expect(await screen.findByRole('alert')).toHaveTextContent('Choose a period of 366 days or fewer.');
    expect(financeCalls.queries).toHaveLength(0);
  });

  it('blocks a fourth CSV export for Retry-After without automatic retry', async () => {
    let attempts = 0;
    server.use(
      http.get('*/api/finance/entries.csv', () => {
        attempts += 1;
        return HttpResponse.json(
          { code: 'TOO_MANY_REQUESTS', status: 429, title: 'Too Many Requests', detail: 'Three exports are already running' },
          { status: 429, headers: { 'Retry-After': '9' } },
        );
      }),
    );
    renderApp('/finance', { signedIn: true });
    const user = userEvent.setup();
    await screen.findByRole('table', { name: 'Finance entries, newest first' });
    await user.click(screen.getByRole('button', { name: 'Download CSV' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Three exports are already running');
    expect(screen.getByRole('button', { name: 'Try again in 9s' })).toBeDisabled();
    expect(attempts).toBe(1);
  });
});

describe('record expense', () => {
  it('lets an assistant record a payment and shows a success panel', async () => {
    asAssistant();
    const { container } = renderApp('/finance/expense', { signedIn: true });
    const user = userEvent.setup();
    await screen.findByRole('heading', { name: 'Record expense' });
    await user.type(screen.getByLabelText('Amount (₱)'), '1250.50');
    await user.selectOptions(screen.getByLabelText('Paid by'), 'GCASH');
    await user.type(screen.getByLabelText('Description'), 'Truck fuel');
    expect(await axeViolations(container)).toEqual([]);
    await user.click(screen.getByRole('button', { name: 'Save expense' }));

    expect(await screen.findByText('Expense recorded.')).toBeInTheDocument();
    expect(financeCalls.expenses).toEqual([{ amount: 1250.5, method: 'GCASH', occurredOn: manilaToday(), description: 'Truck fuel' }]);
  });

  it('validates positive money, method and description before sending', async () => {
    renderApp('/finance/expense', { signedIn: true });
    const user = userEvent.setup();
    await screen.findByRole('heading', { name: 'Record expense' });
    await user.click(screen.getByRole('button', { name: 'Save expense' }));
    expect(await screen.findByText('Enter an amount above ₱0 with at most 2 decimals')).toBeInTheDocument();
    expect(screen.getByText('Choose how it was paid')).toBeInTheDocument();
    expect(screen.getByText('Describe the expense')).toBeInTheDocument();
    expect(financeCalls.expenses).toHaveLength(0);
  });
});
