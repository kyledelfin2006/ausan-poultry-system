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

  it('fill the form with the chosen account', async () => {
    server.use(demoOn);
    renderApp('/login');
    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: 'Use assistant' }));
    expect(screen.getByLabelText('Username')).toHaveValue('assistant');
    expect(screen.getByLabelText('Password')).toHaveValue('demo-assistant-pass');
  });
});

describe('reset data to default', () => {
  it('is absent outside demo mode', async () => {
    renderApp('/settings', { signedIn: true });
    await screen.findByRole('heading', { name: 'Settings', level: 1 });
    expect(screen.queryByRole('heading', { name: 'Demo data' })).not.toBeInTheDocument();
  });

  it('is not offered to an assistant', async () => {
    server.use(demoOn, ...signInAs(assistantMe));
    renderApp('/settings', { signedIn: true });
    expect(await screen.findByText('Only the owner can reset the demo data.')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Reset data to default' })).not.toBeInTheDocument();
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

  it('keeps the old /account address working', async () => {
    const { router } = renderApp('/account', { signedIn: true });
    await screen.findByRole('heading', { name: 'Settings', level: 1 });
    expect(router.state.location.pathname).toBe('/settings');
  });
});
