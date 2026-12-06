/**
 * Phase 3 through the real routes and API client, with the delivery API mocked by an in-memory store that honours
 * Idempotency-Key: the total comes from the server, a retry can never sell twice, a stock conflict saves nothing,
 * and each state offers only its allowed actions for each role.
 */
import { screen, waitFor, within } from '@testing-library/react';
import userEvent, { type UserEvent } from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { axeViolations } from '@/test/axe';
import { deliveryCalls, deliveryMock } from '@/test/deliveryFixtures';
import { renderApp } from '@/test/render';
import { assistantMe, server, signInAs } from '@/test/server';
import { stockViewerIsAssistant } from '@/test/stockFixtures';

async function fillNewDelivery(user: UserEvent, { quantity = '2' } = {}) {
  await user.selectOptions(await screen.findByLabelText('Goods leave from'), 'Aklan Branch');
  await user.type(screen.getByLabelText('How many Package Small'), quantity);
  await user.type(screen.getByLabelText('Customer'), 'Villanueva Agri');
  await user.type(screen.getByLabelText('Destination'), 'Malvar');
  await user.type(screen.getByLabelText('Driver'), 'Ben Ramos');
  await user.selectOptions(screen.getByLabelText('Paid by'), 'GCash');
}

function asAssistant() {
  server.use(...signInAs(assistantMe));
  stockViewerIsAssistant();
}

describe('new delivery', () => {
  it('shows the server-priced total, saves with an Idempotency-Key and opens the new delivery', async () => {
    const { router } = renderApp('/deliveries/new', { signedIn: true });
    const user = userEvent.setup();
    await fillNewDelivery(user);

    const review = screen.getByRole('complementary', { name: '5. Review' });
    expect(await within(review).findByRole('row', { name: /Total to collect ₱140,000\.00/ })).toBeInTheDocument();
    expect(deliveryCalls.quotes.at(-1)).toEqual({ fromBranchId: 1, lines: [{ packageId: 1, quantity: 2 }] });

    await user.click(screen.getByRole('button', { name: /Create delivery/ }));
    expect(await screen.findByText(/Delivery created/)).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/deliveries/50');
    const sent = deliveryCalls.creates.at(-1)!;
    expect(sent.key).toMatch(/^[0-9a-f-]{36}$/);
    expect(sent.body).toMatchObject({ fromBranchId: 1, customerName: 'Villanueva Agri', destination: 'Malvar', driverName: 'Ben Ramos', paymentMethod: 'GCASH', lines: [{ packageId: 1, quantity: 2 }] });
    expect(sent.body.startedAt).toMatch(/Z$/);
  });

  it('reuses the key when the same submission is retried, and makes a new one after a change', async () => {
    renderApp('/deliveries/new', { signedIn: true });
    const user = userEvent.setup();
    await fillNewDelivery(user);
    await screen.findByRole('row', { name: /Total to collect ₱140,000\.00/ });
    deliveryMock.failCreatesWith = { status: 500, code: 'INTERNAL_ERROR', detail: 'boom' };
    const save = screen.getByRole('button', { name: /Create delivery/ });
    await user.click(save);
    expect(await screen.findByText(/Something went wrong on the server/)).toBeInTheDocument();
    await user.click(save);
    await waitFor(() => expect(deliveryCalls.creates).toHaveLength(2));
    expect(deliveryCalls.creates[1]!.key).toBe(deliveryCalls.creates[0]!.key);

    await user.type(screen.getByLabelText('Customer'), ' Inc');
    await user.click(save);
    await waitFor(() => expect(deliveryCalls.creates).toHaveLength(3));
    expect(deliveryCalls.creates[2]!.key).not.toBe(deliveryCalls.creates[0]!.key);
  });

  it('says nothing was saved on a stock conflict and checks the stock again', async () => {
    renderApp('/deliveries/new', { signedIn: true });
    const user = userEvent.setup();
    await fillNewDelivery(user);
    await screen.findByRole('row', { name: /Total to collect ₱140,000\.00/ });
    const quotesBefore = deliveryCalls.quotes.length;
    deliveryMock.failCreatesWith = { status: 409, code: 'CONFLICT', detail: 'Insufficient stock of Chicken: 40 available' };
    await user.click(screen.getByRole('button', { name: /Create delivery/ }));
    expect(await screen.findByText(/Nothing was saved\. Insufficient stock of Chicken: 40 available/)).toBeInTheDocument();
    await waitFor(() => expect(deliveryCalls.quotes.length).toBeGreaterThan(quotesBefore));
  });

  it('warns about a shortfall before saving and sends a changed price', async () => {
    deliveryMock.shortfall = true;
    renderApp('/deliveries/new', { signedIn: true });
    const user = userEvent.setup();
    await fillNewDelivery(user, { quantity: '1' });
    await user.click(screen.getByRole('checkbox', { name: 'Change the price for this delivery' }));
    await user.type(screen.getByLabelText('Price of one Package Small (₱)'), '65000.50');
    expect(await screen.findByText('Not enough stock at Aklan Branch.')).toBeInTheDocument();
    expect(screen.getByText(/14 head of Chicken missing/)).toBeInTheDocument();
    await waitFor(() => expect(deliveryCalls.quotes.at(-1)).toEqual({ fromBranchId: 1, lines: [{ packageId: 1, quantity: 1, unitPrice: 65000.5 }] }));
  });

  it('asks for at least one package and the trip details before calling the server', async () => {
    renderApp('/deliveries/new', { signedIn: true });
    const user = userEvent.setup();
    await user.selectOptions(await screen.findByLabelText('Goods leave from'), 'Aklan Branch');
    await user.click(screen.getByRole('button', { name: /Create delivery/ }));
    expect(await screen.findByText('Enter the customer')).toBeInTheDocument();
    expect(screen.getByText('Choose how the customer paid', { selector: 'p' })).toBeInTheDocument();
    expect(deliveryCalls.creates).toHaveLength(0);
  });

  it('has no axe violations with a priced review', async () => {
    const { container } = renderApp('/deliveries/new', { signedIn: true });
    const user = userEvent.setup();
    await fillNewDelivery(user);
    await screen.findByRole('row', { name: /Total to collect ₱140,000\.00/ });
    expect(await axeViolations(container)).toEqual([]);
  });
});

describe('deliveries list', () => {
  it('shows status counts, filters by status tab and by customer in the address', async () => {
    const { router } = renderApp('/deliveries', { signedIn: true });
    const user = userEvent.setup();
    const done = await screen.findByRole('tab', { name: /Done/ });
    await waitFor(() => expect(done).toHaveTextContent('1'));
    expect(screen.getByRole('tab', { name: /All/ })).toHaveTextContent('3');

    await user.click(done);
    await waitFor(() => expect(router.state.location.search).toBe('?status=DONE'));
    const table = await screen.findByRole('table', { name: 'Deliveries, newest first' });
    await waitFor(() => expect(within(table).getAllByRole('row')).toHaveLength(2));
    expect(within(table).getByRole('link', { name: 'DLV-2026-0003' })).toHaveAttribute('href', '/deliveries/3');

    await user.type(screen.getByLabelText('Customer'), 'nobody');
    expect(await screen.findByText('Nothing matches these filters')).toBeInTheDocument();
    expect(router.state.location.search).toContain('customer=nobody');
    await user.click(screen.getByRole('button', { name: 'Clear filters' }));
    await waitFor(() => expect(router.state.location.search).toBe(''));
  });

  it('has no axe violations', async () => {
    const { container } = renderApp('/deliveries', { signedIn: true });
    await screen.findByRole('table', { name: 'Deliveries, newest first' });
    expect(await axeViolations(container)).toEqual([]);
  });
});

describe('delivery detail', () => {
  it('lets the owner cancel with a reason, then shows the money held and refunds part of it', async () => {
    renderApp('/deliveries/4', { signedIn: true });
    const user = userEvent.setup();
    await screen.findByRole('heading', { name: 'Delivery DLV-2026-0004', level: 1 });
    expect(screen.getByText('Cost and profit')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Cancel delivery' }));
    const dialog = screen.getByRole('alertdialog', { name: 'Cancel DLV-2026-0004?' });
    expect(dialog).toHaveTextContent('Stock goes back. The payment stays held until you refund it.');
    const confirm = within(dialog).getByRole('button', { name: 'Cancel delivery' });
    expect(confirm).toBeDisabled();
    await user.type(within(dialog).getByLabelText('Reason'), 'Road closed');
    await user.click(confirm);

    expect(await screen.findByText(/Delivery cancelled/)).toBeInTheDocument();
    expect(await screen.findByText('₱70,000.00 is still held.')).toBeInTheDocument();
    expect(screen.getByText('Reason: Road closed')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Mark done' })).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Refund money' }));
    const refund = screen.getByRole('alertdialog', { name: 'Refund money for DLV-2026-0004' });
    await user.type(within(refund).getByLabelText('Amount (₱)'), '80000');
    expect(within(refund).getByText('At most ₱70,000.00')).toBeInTheDocument();
    expect(within(refund).getByRole('button', { name: 'Record refund' })).toBeDisabled();
    await user.clear(within(refund).getByLabelText('Amount (₱)'));
    await user.type(within(refund).getByLabelText('Amount (₱)'), '20000');
    await user.click(within(refund).getByRole('button', { name: 'Record refund' }));
    expect(await screen.findByText('Refund of ₱20,000.00 recorded.')).toBeInTheDocument();
    expect(await screen.findByText('₱50,000.00 is still held.')).toBeInTheDocument();
  });

  it('gives an assistant only Mark done and no cost section', async () => {
    asAssistant();
    renderApp('/deliveries/4', { signedIn: true });
    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: 'Mark done' }));
    const dialog = screen.getByRole('alertdialog', { name: 'Mark DLV-2026-0004 done?' });
    expect(screen.queryByRole('button', { name: 'Cancel delivery' })).not.toBeInTheDocument();
    expect(screen.queryByText('Cost and profit')).not.toBeInTheDocument();
    await user.click(within(dialog).getByRole('button', { name: 'Mark done' }));
    expect(await screen.findByText('Marked done.')).toBeInTheDocument();
    expect(screen.getByText('Arrived (done)')).toBeInTheDocument();
    // Done: an assistant may not return it.
    expect(screen.queryByRole('button', { name: 'Record return' })).not.toBeInTheDocument();
  });

  it('lets the owner record a return of a done delivery', async () => {
    renderApp('/deliveries/3', { signedIn: true });
    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: 'Record return' }));
    const dialog = screen.getByRole('alertdialog');
    await user.type(within(dialog).getByLabelText('Reason'), 'Birds arrived weak');
    await user.click(within(dialog).getByRole('button', { name: 'Record return' }));
    expect(await screen.findByText(/Return recorded/)).toBeInTheDocument();
    expect(screen.getByText('Reason: Birds arrived weak')).toBeInTheDocument();
  });

  it('has no axe violations', async () => {
    const { container } = renderApp('/deliveries/2', { signedIn: true });
    await screen.findByRole('heading', { name: 'Delivery DLV-2026-0002', level: 1 });
    await screen.findByText('Gross profit');
    expect(await axeViolations(container)).toEqual([]);
  });
});

describe('customer slip', () => {
  it('shows what was sold and the price paid, never cost, and marks a cancelled delivery', async () => {
    renderApp('/deliveries/2/slip', { signedIn: true });
    expect(await screen.findByRole('heading', { name: 'Delivery slip' })).toBeInTheDocument();
    expect(screen.getByText('CANCELLED: this delivery did not take place.')).toBeInTheDocument();
    expect(screen.getByRole('table', { name: 'Packages delivered' })).toHaveTextContent('Package Small');
    expect(screen.queryByText(/cost|profit/i)).not.toBeInTheDocument();
    expect(screen.queryByRole('navigation')).not.toBeInTheDocument();
  });
});
