/** Phase 6 checks: catalog editing, reorder levels, users, audit trail, and that assistants get none of it. */
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { adminCalls } from '@/test/adminFixtures';
import { axeViolations } from '@/test/axe';
import { renderApp } from '@/test/render';
import { assistantMe, server, signInAs } from '@/test/server';
import { stockViewerIsAssistant } from '@/test/stockFixtures';

/** The table form of a list; the phone cards repeat the same rows, which jsdom cannot hide. */
const table = (name: string) => screen.findByRole('table', { name });

describe('catalog editing', () => {
  it('adds a product and shows it in the list', async () => {
    const user = userEvent.setup();
    const { container } = renderApp('/catalog', { signedIn: true });
    await table('Products');
    expect(await axeViolations(container)).toEqual([]);
    await user.click(screen.getByRole('button', { name: 'Add product' }));
    const dialog = screen.getByRole('dialog', { name: 'Add product' });
    await user.type(within(dialog).getByLabelText('Name'), 'Feeder');
    await user.type(within(dialog).getByLabelText('Counted in'), 'pc');
    await user.type(within(dialog).getByLabelText('Default price (₱)'), '1,150.5');
    expect(await axeViolations(container)).toEqual([]);
    await user.click(within(dialog).getByRole('button', { name: 'Save product' }));

    expect(await screen.findByText('Feeder saved.')).toBeInTheDocument();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(await within(await table('Products')).findByRole('rowheader', { name: 'Feeder' })).toBeInTheDocument();
    expect(adminCalls.writes).toEqual([['POST', '/api/products', { name: 'Feeder', unit: 'pc', defaultPrice: 1150.5 }]]);
  });

  it('says a taken name is the likely conflict and keeps the form', async () => {
    const user = userEvent.setup();
    renderApp('/catalog?tab=branches', { signedIn: true });
    await user.click(await screen.findByRole('button', { name: 'Add branch' }));
    await user.type(screen.getByLabelText('Name'), 'Aklan Branch');
    await user.click(screen.getByRole('button', { name: 'Save branch' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('probably already taken');
    expect(screen.getByLabelText('Name')).toHaveValue('Aklan Branch');
  });

  it('does not pretend a price can be removed', async () => {
    const user = userEvent.setup();
    renderApp('/catalog', { signedIn: true });
    await user.click(within(await table('Products')).getByRole('button', { name: 'Edit Cage' }));
    await user.clear(screen.getByLabelText('Default price (₱)'));
    await user.click(screen.getByRole('button', { name: 'Save changes' }));
    expect(await screen.findByText('Enter a price')).toBeInTheDocument();
    expect(adminCalls.writes).toEqual([]);
  });

  it('creates a package with its contents and refuses a product listed twice', async () => {
    const user = userEvent.setup();
    renderApp('/catalog?tab=packages', { signedIn: true });
    await user.click(await screen.findByRole('button', { name: 'Add package' }));
    await user.type(screen.getByLabelText('Code (SKU)'), 'PKG-NEW');
    await user.type(screen.getByLabelText('Name'), 'Package New');
    await user.type(screen.getByLabelText('Price (₱)'), '500');
    await user.selectOptions(await screen.findByLabelText('Product 1'), '1');
    await user.type(screen.getByLabelText('Quantity 1'), '2');
    await user.click(screen.getByRole('button', { name: 'Add another product' }));
    await user.selectOptions(screen.getByLabelText('Product 2'), '1');
    await user.type(screen.getByLabelText('Quantity 2'), '3');
    await user.click(screen.getByRole('button', { name: 'Save package' }));
    expect(await screen.findByText('Already listed')).toBeInTheDocument();
    expect(adminCalls.writes).toEqual([]);

    await user.selectOptions(screen.getByLabelText('Product 2'), '2');
    await user.click(screen.getByRole('button', { name: 'Save package' }));
    expect(await screen.findByText('Package New saved.')).toBeInTheDocument();
    expect(adminCalls.writes[0]![2]).toEqual({
      sku: 'PKG-NEW',
      name: 'Package New',
      price: 500,
      items: [
        { productId: 1, quantity: 2 },
        { productId: 2, quantity: 3 },
      ],
    });
  });

  it('edits only name, price and active of a package; contents are read-only', async () => {
    const user = userEvent.setup();
    renderApp('/catalog?tab=packages', { signedIn: true });
    await user.click(await screen.findByRole('button', { name: 'Edit Package Small' }));
    const dialog = screen.getByRole('dialog', { name: 'Edit Package Small' });
    expect(within(dialog).getByText(/Contents are fixed/)).toBeInTheDocument();
    expect(within(dialog).queryByLabelText('Code (SKU)')).not.toBeInTheDocument();
    expect(within(dialog).queryByLabelText('Product 1')).not.toBeInTheDocument();
    await user.click(within(dialog).getByLabelText('Active'));
    await user.click(within(dialog).getByRole('button', { name: 'Save changes' }));
    await screen.findByText('Package Small saved.');
    expect(adminCalls.writes).toEqual([['PATCH', '/api/packages/1', { name: 'Package Small', price: 70000, active: false }]]);
  });

  it('gives an assistant no add or edit controls', async () => {
    server.use(...signInAs(assistantMe));
    renderApp('/catalog', { signedIn: true });
    await table('Products');
    expect(screen.queryByRole('button', { name: /Add|Edit/ })).not.toBeInTheDocument();
  });
});

describe('reorder levels', () => {
  it('sets a level from the stock overview and removes it again', async () => {
    const user = userEvent.setup();
    renderApp('/stock', { signedIn: true });
    const stock = await table('Stock by product and branch');
    await user.click(within(stock).getByRole('button', { name: 'Reorder level for Cage: not set. Change' }));
    await user.type(screen.getByLabelText('Reorder at (pc)'), '25');
    await user.click(screen.getByRole('button', { name: 'Save level' }));
    await user.click(await within(stock).findByRole('button', { name: 'Reorder level for Cage: 25. Change' }));
    await user.click(screen.getByRole('button', { name: 'Remove level' }));
    await within(stock).findByRole('button', { name: 'Reorder level for Cage: not set. Change' });
    expect(adminCalls.writes).toEqual([
      ['PUT', '/api/stock/reorder-levels/1', { level: 25 }],
      ['DELETE', '/api/stock/reorder-levels/1', undefined],
    ]);
  });

  it('shows an assistant the level as text only', async () => {
    server.use(...signInAs(assistantMe));
    stockViewerIsAssistant();
    renderApp('/stock', { signedIn: true });
    await table('Stock by product and branch');
    expect(screen.queryByRole('button', { name: /Reorder level/ })).not.toBeInTheDocument();
  });
});

describe('users', () => {
  it('adds a user and shows the server reason when a username is taken', async () => {
    const user = userEvent.setup();
    const { container } = renderApp('/users', { signedIn: true });
    await table('User accounts');
    expect(await axeViolations(container)).toEqual([]);
    await user.click(screen.getByRole('button', { name: 'Add user' }));
    await user.type(screen.getByLabelText('Display name'), 'Cara');
    await user.type(screen.getByLabelText('Username'), 'assistant');
    await user.type(screen.getByLabelText('Temporary password'), 'a-long-password');
    await user.click(screen.getByRole('button', { name: 'Save user' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Username already taken');

    await user.clear(screen.getByLabelText('Username'));
    await user.type(screen.getByLabelText('Username'), 'cara');
    await user.click(screen.getByRole('button', { name: 'Save user' }));
    expect(await screen.findByText(/Cara added.*choose their own/)).toBeInTheDocument();
    const list = await table('User accounts');
    expect(within(await within(list).findByRole('row', { name: /cara/ })).getByText('Must change password')).toBeInTheDocument();
  });

  it('never offers to deactivate or reset yourself and shows the last-owner rule', async () => {
    const user = userEvent.setup();
    renderApp('/users', { signedIn: true });
    const list = await table('User accounts');
    expect(within(list).queryByRole('button', { name: 'Reset password for Ana Owner' })).not.toBeInTheDocument();
    await user.click(within(list).getByRole('button', { name: 'Edit Ana Owner' }));
    const dialog = screen.getByRole('dialog', { name: 'Edit Ana Owner' });
    expect(within(dialog).queryByLabelText('Active')).not.toBeInTheDocument();
    await user.selectOptions(within(dialog).getByLabelText('Role'), 'ASSISTANT');
    await user.click(within(dialog).getByRole('button', { name: 'Save changes' }));
    expect(await within(dialog).findByRole('alert')).toHaveTextContent('The last active owner cannot be deactivated or demoted');
  });

  it('resets another password only once it is long enough', async () => {
    const user = userEvent.setup();
    renderApp('/users', { signedIn: true });
    await user.click(within(await table('User accounts')).getByRole('button', { name: 'Reset password for Ben Assistant' }));
    await user.type(screen.getByLabelText('Temporary password'), 'short');
    await user.click(screen.getByRole('button', { name: 'Reset password' }));
    expect(await screen.findByText('Use 10 to 72 characters')).toBeInTheDocument();
    expect(adminCalls.writes).toEqual([]);
    await user.type(screen.getByLabelText('Temporary password'), '-but-longer');
    await user.click(screen.getByRole('button', { name: 'Reset password' }));
    expect(await screen.findByText(/Ben Assistant is signed out/)).toBeInTheDocument();
    expect(adminCalls.writes).toEqual([['POST', '/api/users/2/password', { newPassword: 'short-but-longer' }]]);
  });
});

describe('audit trail', () => {
  it('lists changes and keeps the filters in the address', async () => {
    const user = userEvent.setup();
    const { container, router } = renderApp('/audit', { signedIn: true });
    const changes = await table('Changes, newest first');
    expect(within(changes).getByText('defaultPrice: 1700 -> 1800')).toBeInTheDocument();
    expect(within(changes).getByText('req-1')).toBeInTheDocument();
    expect(await axeViolations(container)).toEqual([]);
    await user.selectOptions(screen.getByLabelText('Record type'), 'USER');
    await waitFor(() => expect(router.state.location.search).toBe('?entityType=USER'));
    await waitFor(() => expect(adminCalls.audit.at(-1)?.get('entityType')).toBe('USER'));
  });

  it('opens one account history from the users list', async () => {
    const user = userEvent.setup();
    renderApp('/users', { signedIn: true });
    await user.click(within(await table('User accounts')).getByRole('link', { name: 'History of Ben Assistant' }));
    expect(await screen.findByText('Showing record #2 only.')).toBeInTheDocument();
    await waitFor(() => expect(adminCalls.audit.at(-1)?.get('entityId')).toBe('2'));
    // Wait for the rows too, so no request of this test is still on its way when the next one starts.
    expect(await screen.findByText('username: assistant; role: ASSISTANT', { selector: 'td span' })).toBeInTheDocument();
  });

  it('does not ask the server for a backwards period', async () => {
    renderApp('/audit?from=2026-12-05&to=2026-12-01', { signedIn: true });
    expect(await screen.findByRole('alert')).toHaveTextContent('start date');
    expect(adminCalls.audit).toEqual([]);
  });

  it('is forbidden to an assistant, as is the users page', async () => {
    server.use(...signInAs(assistantMe));
    for (const path of ['/audit', '/users']) {
      const view = renderApp(path, { signedIn: true });
      expect(await screen.findByText('You do not have access to this page')).toBeInTheDocument();
      view.unmount();
    }
    expect(adminCalls.audit).toEqual([]);
  });
});
