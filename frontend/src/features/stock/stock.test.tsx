/**
 * Phase 2 promises through the real routes and API client, with the stock API mocked by an in-memory ledger:
 * a purchase updates the balance, assistants see no cost figures and no opening or adjustment types, usage is sent
 * negative, and server refusals are shown.
 */
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { describe, expect, it } from 'vitest';
import { addDays, manilaToday } from '@/lib/dates';
import { axeViolations } from '@/test/axe';
import { renderApp } from '@/test/render';
import { assistantMe, server, signInAs } from '@/test/server';
import { recorded, stockViewerIsAssistant } from '@/test/stockFixtures';

/** The desktop table (phone cards are a second copy that jsdom also renders). */
function table(name: RegExp | string) {
  return screen.getByRole('table', { name });
}

function rowOf(name: string) {
  return within(table(/Stock by product|Products low/)).getByRole('row', { name: new RegExp(`^${name}`) });
}

async function asAssistant() {
  server.use(...signInAs(assistantMe));
  stockViewerIsAssistant();
}

describe('stock overview', () => {
  it('shows quantities per branch, totals, the low flag and owner-only average cost', async () => {
    renderApp('/stock', { signedIn: true });
    await screen.findByRole('table', { name: 'Stock by product and branch' });
    const chicken = rowOf('Chicken');
    expect(within(chicken).getByText('300')).toBeInTheDocument();
    expect(within(chicken).getByText('576')).toBeInTheDocument();
    expect(within(chicken).getAllByText(/avg ₱180\.00/)).toHaveLength(2);
    expect(within(rowOf('Water jug')).getByText('Low')).toBeInTheDocument();
    expect(screen.getByText('1 product is low on stock.')).toBeInTheDocument();
    // Inactive products are not stocked here.
    expect(screen.queryByText(/Old feeder/)).not.toBeInTheDocument();
  });

  it('filters to low stock from the banner and keeps it in the address', async () => {
    const { router } = renderApp('/stock', { signedIn: true });
    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: 'Show only these' }));
    await screen.findByRole('table', { name: 'Products low on stock' });
    expect(router.state.location.search).toBe('?low=1');
    expect(screen.getByRole('checkbox', { name: 'Low stock only' })).toBeChecked();
    expect(within(table('Products low on stock')).getAllByRole('row')).toHaveLength(2);
  });

  it('reports a failed branch list instead of dropping the branch columns, and retries', async () => {
    let failures = 1;
    server.use(
      http.get('*/api/branches', () =>
        failures-- > 0 ? HttpResponse.json({ code: 'INTERNAL_ERROR', status: 500, title: 'Error', detail: 'x' }, { status: 500 }) : HttpResponse.json([{ id: 1, name: 'Aklan Branch', active: true }, { id: 2, name: 'Antique Branch', active: true }]),
      ),
    );
    renderApp('/stock', { signedIn: true });
    const user = userEvent.setup();
    // The query client retries a 5xx once; let the second attempt fail too, then retry by hand.
    failures = 2;
    await user.click(await screen.findByRole('button', { name: 'Try again' }, { timeout: 5000 }));
    expect(await screen.findByRole('columnheader', { name: 'Antique Branch' })).toBeInTheDocument();
  });

  it('never shows a cost to an assistant', async () => {
    await asAssistant();
    renderApp('/stock', { signedIn: true });
    await screen.findByRole('table', { name: 'Stock by product and branch' });
    expect(screen.queryByText(/avg/)).not.toBeInTheDocument();
    expect(screen.queryByText(/₱/)).not.toBeInTheDocument();
  });

  it('has no axe violations', async () => {
    const { container } = renderApp('/stock', { signedIn: true });
    await screen.findByRole('table', { name: 'Stock by product and branch' });
    expect(await axeViolations(container)).toEqual([]);
  });
});

describe('record movement', () => {
  it('records a purchase and the overview shows the new balance', async () => {
    const { router } = renderApp('/stock/record?type=PURCHASE', { signedIn: true });
    const user = userEvent.setup();
    await user.selectOptions(await screen.findByLabelText('Product'), 'Cage (pc)');
    await user.selectOptions(screen.getByLabelText('Branch'), 'Aklan Branch');
    await user.type(screen.getByLabelText('Quantity (pc)'), '5');
    expect(await screen.findByText(/pc now/)).toHaveTextContent('At Aklan Branch: 20 pc now → 25 after saving.');
    await user.type(screen.getByLabelText('Price per unit (₱)'), '1520.5');
    await user.selectOptions(screen.getByLabelText('Paid by'), 'GCash');
    await user.click(screen.getByRole('button', { name: 'Save purchase' }));

    expect(await screen.findByText('Saved.')).toBeInTheDocument();
    expect(recorded.at(-1)).toEqual({ type: 'PURCHASE', productId: 1, branchId: 1, quantityDelta: 5, occurredOn: manilaToday(), unitCost: 1520.5, paymentMethod: 'GCASH' });

    await user.click(screen.getByRole('link', { name: 'Back to stock' }));
    await screen.findByRole('table', { name: 'Stock by product and branch' });
    expect(router.state.location.pathname).toBe('/stock');
    expect(within(rowOf('Cage')).getByText('25')).toBeInTheDocument();
  });

  it('sends usage negative and asks for a reason', async () => {
    renderApp('/stock/record', { signedIn: true });
    const user = userEvent.setup();
    await user.click(await screen.findByRole('radio', { name: /Usage/ }));
    await user.selectOptions(screen.getByLabelText('Product'), 'Chicken (head)');
    await user.selectOptions(screen.getByLabelText('Branch'), 'Antique Branch');
    await user.type(screen.getByLabelText('Quantity (head)'), '3');
    await user.click(screen.getByRole('button', { name: 'Save usage' }));
    expect(await screen.findByText('Say what it was used for')).toBeInTheDocument();
    expect(recorded).toHaveLength(0);

    await user.type(screen.getByLabelText('Reason'), 'Sick birds');
    await user.click(screen.getByRole('button', { name: 'Save usage' }));
    await screen.findByText('Saved.');
    expect(recorded.at(-1)).toMatchObject({ type: 'USAGE', quantityDelta: -3, reason: 'Sick birds' });
  });

  it('warns before using more than the branch holds, and shows the server refusal', async () => {
    renderApp('/stock/record?type=USAGE', { signedIn: true });
    const user = userEvent.setup();
    await user.selectOptions(await screen.findByLabelText('Product'), 'Water jug (pc)');
    await user.selectOptions(screen.getByLabelText('Branch'), 'Aklan Branch');
    await user.type(screen.getByLabelText('Quantity (pc)'), '9');
    expect(await screen.findByText(/Only 4 pc in stock at Aklan Branch/)).toBeInTheDocument();
    await user.type(screen.getByLabelText('Reason'), 'Cracked');
    await user.click(screen.getByRole('button', { name: 'Save usage' }));
    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent('Insufficient stock: 4 available');
  });

  it('shows the balance as unknown while it loads or if it fails, never as zero', async () => {
    let release!: () => void;
    const gate = new Promise<void>((resolve) => (release = resolve));
    let fail = false;
    server.use(
      http.get('*/api/stock/balances', async () => {
        if (fail) return HttpResponse.json({ code: 'INTERNAL_ERROR', status: 500, title: 'Error', detail: 'x' }, { status: 500 });
        await gate;
        return HttpResponse.json([{ productId: 6, branchId: 1, quantity: 4 }]);
      }),
    );
    renderApp('/stock/record?type=USAGE', { signedIn: true });
    const user = userEvent.setup();
    await user.selectOptions(await screen.findByLabelText('Product'), 'Water jug (pc)');
    await user.selectOptions(screen.getByLabelText('Branch'), 'Aklan Branch');
    await user.type(screen.getByLabelText('Quantity (pc)'), '2');
    expect(await screen.findByText('Checking the balance at Aklan Branch…')).toBeInTheDocument();
    expect(screen.queryByText(/0 pc now/)).not.toBeInTheDocument();
    release();
    expect(await screen.findByText(/pc now/)).toHaveTextContent('At Aklan Branch: 4 pc now → 2 after saving.');

    fail = true;
    await user.selectOptions(screen.getByLabelText('Branch'), 'Antique Branch');
    expect(await screen.findByText(/could not be loaded/, undefined, { timeout: 5000 })).toBeInTheDocument();
    expect(screen.queryByText(/pc now/)).not.toBeInTheDocument();
  });

  it('puts server field errors next to their fields', async () => {
    server.use(
      http.post('*/api/stock/movements', () =>
        HttpResponse.json({ code: 'VALIDATION_FAILED', status: 400, title: 'Bad Request', detail: 'reason size must be between 0 and 255' }, { status: 400 }),
      ),
    );
    renderApp('/stock/record?type=DONATION', { signedIn: true });
    const user = userEvent.setup();
    await user.selectOptions(await screen.findByLabelText('Product'), 'Cage (pc)');
    await user.selectOptions(screen.getByLabelText('Branch'), 'Aklan Branch');
    await user.type(screen.getByLabelText('Quantity (pc)'), '1');
    await user.click(screen.getByRole('button', { name: 'Save donation' }));
    expect(await screen.findByText('size must be between 0 and 255')).toBeInTheDocument();
    expect(screen.getByLabelText('Note (optional)')).toHaveAttribute('aria-invalid', 'true');
  });

  it('offers an assistant only purchase, donation and usage, dated up to 7 days back', async () => {
    await asAssistant();
    renderApp('/stock/record', { signedIn: true });
    const radios = await screen.findAllByRole('radio');
    expect(radios.map((r) => (r as HTMLInputElement).value)).toEqual(['PURCHASE', 'DONATION', 'USAGE']);
    const user = userEvent.setup();
    await user.click(radios[0]!);
    expect(screen.getByLabelText('Date')).toHaveAttribute('min', addDays(manilaToday(), -7));
    expect(screen.getByLabelText('Date')).toHaveAttribute('max', manilaToday());
  });

  it('lets the owner record an adjustment either way', async () => {
    renderApp('/stock/record?type=ADJUSTMENT', { signedIn: true });
    const user = userEvent.setup();
    await user.click(await screen.findByRole('radio', { name: /Remove from stock/ }));
    await user.selectOptions(screen.getByLabelText('Product'), 'Cage (pc)');
    await user.selectOptions(screen.getByLabelText('Branch'), 'Antique Branch');
    await user.type(screen.getByLabelText('Quantity (pc)'), '2');
    await user.type(screen.getByLabelText('Reason'), 'Count found 16');
    await user.click(screen.getByRole('button', { name: 'Save adjustment' }));
    await screen.findByText('Saved.');
    expect(recorded.at(-1)).toMatchObject({ type: 'ADJUSTMENT', quantityDelta: -2, reason: 'Count found 16' });
  });

  it('has no axe violations with a type chosen', async () => {
    const { container } = renderApp('/stock/record?type=PURCHASE', { signedIn: true });
    await screen.findByLabelText('Product');
    expect(await axeViolations(container)).toEqual([]);
  });
});

describe('stock history', () => {
  it('lists movements newest first with signed changes, the delivery link and the reason', async () => {
    renderApp('/stock/history?productId=2&branchId=1', { signedIn: true });
    const history = await screen.findByRole('table', { name: 'Movements of Chicken at Aklan Branch' });
    const rows = within(history).getAllByRole('row').slice(1);
    expect(rows.map((r) => within(r).getAllByRole('cell')[1]?.textContent)).toEqual(['−48', '−2', '+350', '+30']);
    expect(within(history).getByRole('link', { name: 'Delivery #41' })).toHaveAttribute('href', '/deliveries/41');
    expect(within(history).getByText('Two birds died in transit')).toBeInTheDocument();
    expect(within(history).getByText('₱180.00')).toBeInTheDocument();
  });

  it('gives an assistant no cost column, even for a purchase they recorded themselves', async () => {
    await asAssistant();
    renderApp('/stock/history?productId=2&branchId=1', { signedIn: true });
    const history = await screen.findByRole('table', { name: 'Movements of Chicken at Aklan Branch' });
    // The fixture returns ₱175 on the assistant's own purchase, as the API does; the UI must still leave it out.
    expect(within(history).getByRole('row', { name: /\+30/ })).toBeInTheDocument();
    expect(within(history).queryByRole('columnheader', { name: 'Unit cost' })).not.toBeInTheDocument();
    expect(screen.queryByText(/₱/)).not.toBeInTheDocument();
  });

  it("never shows the previous product's rows while another one loads", async () => {
    let release!: () => void;
    const gate = new Promise<void>((resolve) => (release = resolve));
    renderApp('/stock/history?productId=2&branchId=1', { signedIn: true });
    const user = userEvent.setup();
    await screen.findByRole('table', { name: /Movements of Chicken/ });
    // Hold back the next answer so the switch is caught mid-flight.
    server.use(http.get('*/api/stock/movements', async () => (await gate, HttpResponse.json({ content: [], page: { number: 0, size: 20, totalElements: 0, totalPages: 1 } }))));
    await user.selectOptions(screen.getByLabelText('Product'), 'Cage');
    await waitFor(() => expect(screen.queryByRole('table', { name: /Movements of/ })).not.toBeInTheDocument());
    expect(screen.queryByText('−48')).not.toBeInTheDocument();
    release();
    expect(await screen.findByText('No movements yet')).toBeInTheDocument();
  });

  it('switching product starts again and shows an empty state', async () => {
    const { router } = renderApp('/stock/history?productId=2&branchId=1', { signedIn: true });
    const user = userEvent.setup();
    await screen.findByRole('table', { name: /Movements of Chicken/ });
    await user.selectOptions(screen.getByLabelText('Product'), 'Water jug');
    expect(await screen.findByText('No movements yet')).toBeInTheDocument();
    await waitFor(() => expect(router.state.location.search).toBe('?productId=6&branchId=1'));
  });

  it('has no axe violations', async () => {
    const { container } = renderApp('/stock/history?productId=2&branchId=1', { signedIn: true });
    await screen.findByRole('table', { name: /Movements of Chicken/ });
    expect(await axeViolations(container)).toEqual([]);
  });
});

describe('catalog', () => {
  it('lists products, packages with contents and branches; arrow keys move between tabs', async () => {
    renderApp('/catalog', { signedIn: true });
    const user = userEvent.setup();
    const productsTab = await screen.findByRole('tab', { name: /Products/ });
    expect(productsTab).toHaveAttribute('aria-selected', 'true');
    expect(await screen.findByRole('table', { name: 'Products' })).toHaveTextContent('Inactive');

    productsTab.focus();
    await user.keyboard('{ArrowRight}');
    const packagesTab = screen.getByRole('tab', { name: /Packages/ });
    expect(packagesTab).toHaveFocus();
    expect(packagesTab).toHaveAttribute('aria-selected', 'true');
    const contents = screen.getByRole('table', { name: 'Contents of Package Small' });
    expect(within(contents).getByRole('row', { name: 'Chicken 24' })).toBeInTheDocument();
  });

  it('has no axe violations', async () => {
    const { container } = renderApp('/catalog', { signedIn: true });
    await screen.findByRole('table', { name: 'Products' });
    expect(await axeViolations(container)).toEqual([]);
  });
});
