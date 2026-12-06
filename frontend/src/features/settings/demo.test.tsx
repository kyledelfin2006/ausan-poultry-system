/**
 * Demo mode in the UI: demo logins on the sign-in page, and the owner-only "Reset data to default" in Settings that
 * asks for a typed confirmation and signs everyone out afterwards.
 */
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { describe, expect, it } from 'vitest';
import { assistantMe, demoOn, server, signInAs } from '@/test/server';
import { renderApp } from '@/test/render';
import { axeViolations } from '@/test/axe';

describe('demo accounts on sign in', () => {
  it('are hidden when the server is not in demo mode', async () => {
    renderApp('/login');
    await screen.findByRole('heading', { name: 'Sign in' });
    // Give the status request time to settle before asserting absence.
    await waitFor(() => expect(screen.queryByRole('heading', { name: 'Demo accounts' })).not.toBeInTheDocument());
  });

  it('signs in as the chosen role in one click, with its public credentials', async () => {
    let sent: unknown;
    server.use(
      demoOn,
      http.post('*/api/auth/login', async ({ request }) => {
        sent = await request.json();
        return HttpResponse.json({ token: 'test-token', expiresAt: '2099-01-01T00:00:00Z', role: 'ASSISTANT', displayName: 'Demo Assistant' });
      }),
    );
    const { router } = renderApp('/login');
    const user = userEvent.setup();
    const row = await screen.findByRole('button', { name: /Sign in as Assistant/ });
    // The note about public sample data is read with each row.
    expect(row).toHaveAccessibleName('Sign in as Assistant');
    expect(row).toHaveAccessibleDescription(/Records purchases, deliveries and expenses.*assistant · demo-assistant-pass.*Sample data with public passwords/);
    await user.click(row);
    await waitFor(() => expect(router.state.location.pathname).toBe('/'));
    expect(sent).toEqual({ username: 'assistant', password: 'demo-assistant-pass' });
    // Signed in: the sign-in page is gone.
    expect(screen.queryByLabelText('Username')).not.toBeInTheDocument();
  });
});

describe('demo data actions', () => {
  it('is absent outside demo mode', async () => {
    renderApp('/settings', { signedIn: true });
    await screen.findByRole('heading', { name: 'Settings', level: 1 });
    expect(screen.queryByRole('heading', { name: 'Demo data' })).not.toBeInTheDocument();
  });

  it('is not offered to an assistant', async () => {
    server.use(demoOn, ...signInAs(assistantMe));
    renderApp('/settings', { signedIn: true });
    expect(await screen.findByText('Only the owner can reset or clear the demo data.')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Reset data to default' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Clear all data' })).not.toBeInTheDocument();
  });

  it('needs the typed word, resets on the server and signs out', async () => {
    let resets = 0;
    server.use(
      demoOn,
      http.post('*/api/demo/reset', () => {
        resets += 1;
        return HttpResponse.json({ enabled: true, accounts: [] });
      }),
    );
    const { container } = renderApp('/settings', { signedIn: true });
    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: 'Reset data to default' }));

    const dialog = screen.getByRole('alertdialog', { name: 'Reset all data to the demo defaults?' });
    const confirm = within(dialog).getByRole('button', { name: 'Reset all data' });
    expect(confirm).toBeDisabled();
    expect(await axeViolations(container)).toEqual([]);

    await user.type(within(dialog).getByLabelText('Type RESET to confirm'), 'reset');
    await user.click(confirm);

    expect(await screen.findByText('The demo data was reset to its defaults. Sign in again.')).toBeInTheDocument();
    expect(resets).toBe(1);
    expect(sessionStorage.length).toBe(0);
  });

  it('keeps the dialog open and explains a conflict', async () => {
    server.use(
      demoOn,
      http.post('*/api/demo/reset', () =>
        HttpResponse.json({ code: 'CONFLICT', status: 409, title: 'Conflict', detail: 'A demo reset is already running' }, { status: 409 }),
      ),
    );
    renderApp('/settings', { signedIn: true });
    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: 'Reset data to default' }));
    const dialog = screen.getByRole('alertdialog');
    await user.type(within(dialog).getByLabelText('Type RESET to confirm'), 'RESET');
    await user.click(within(dialog).getByRole('button', { name: 'Reset all data' }));
    expect(await within(dialog).findByRole('alert')).toHaveTextContent('A demo reset is already running');
  });

  it('clears all data after the word CLEAR, keeps the reset word from working, and signs out', async () => {
    let clears = 0;
    server.use(
      demoOn,
      http.post('*/api/demo/clear', () => {
        clears += 1;
        return HttpResponse.json({ enabled: true, accounts: [] });
      }),
    );
    const { container } = renderApp('/settings', { signedIn: true });
    const user = userEvent.setup();
    const open = await screen.findByRole('button', { name: 'Clear all data' });
    // The card says what the button does; screen readers hear it as the button's description.
    expect(open).toHaveAccessibleDescription('Removes every delivery, stock movement and payment, so quantities and amounts are 0. Accounts and catalog stay.');
    await user.click(open);

    const dialog = screen.getByRole('alertdialog', { name: 'Clear all data and start from zero?' });
    expect(dialog).toHaveTextContent('Keeps: The two demo accounts');
    expect(dialog).toHaveTextContent('Removes: All deliveries, stock, payments and expenses');
    const confirm = within(dialog).getByRole('button', { name: 'Clear everything' });
    await user.type(within(dialog).getByLabelText('Type CLEAR to confirm'), 'RESET');
    expect(confirm).toBeDisabled();
    expect(await axeViolations(container)).toEqual([]);
    await user.clear(within(dialog).getByLabelText('Type CLEAR to confirm'));
    await user.type(within(dialog).getByLabelText('Type CLEAR to confirm'), 'clear');
    await user.click(confirm);

    expect(await screen.findByText(/All data was cleared: every quantity and amount is now 0/)).toBeInTheDocument();
    expect(clears).toBe(1);
    expect(sessionStorage.length).toBe(0);
  });

  it('keeps the old /account address working', async () => {
    const { router } = renderApp('/account', { signedIn: true });
    await screen.findByRole('heading', { name: 'Settings', level: 1 });
    expect(router.state.location.pathname).toBe('/settings');
  });
});
