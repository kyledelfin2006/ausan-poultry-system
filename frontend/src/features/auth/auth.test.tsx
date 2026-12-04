/**
 * Sign-in, forced password change, session end and role-shaped navigation, through the real routes and client
 * with the API mocked at the network layer.
 */
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { describe, expect, it } from 'vitest';
import { assistantMe, ownerMe, server, signInAs } from '@/test/server';
import { renderApp } from '@/test/render';
import { axeViolations } from '@/test/axe';

async function signIn(user = userEvent.setup()) {
  await user.type(await screen.findByLabelText('Username'), 'owner');
  await user.type(screen.getByLabelText('Password'), 'correct horse');
  await user.click(screen.getByRole('button', { name: 'Sign in' }));
  return user;
}

function sidebar() {
  // The phone bottom bar is "Main menu"; jsdom applies no media queries, so both are present.
  return screen.getByRole('navigation', { name: 'Main' });
}

describe('sign in', () => {
  it('sends a signed-out visitor to sign in and back to the page they asked for', async () => {
    const { router } = renderApp('/stock');
    await screen.findByRole('heading', { name: 'Sign in' });
    expect(router.state.location.search).toBe('?next=%2Fstock');
    await signIn();
    await screen.findByRole('heading', { name: 'Stock', level: 1 });
    expect(router.state.location.pathname).toBe('/stock');
  });

  it('shows one generic message for wrong credentials and keeps the form', async () => {
    server.use(
      http.post('*/api/auth/login', () =>
        HttpResponse.json({ code: 'UNAUTHENTICATED', status: 401, title: 'Unauthorized', detail: 'Bad credentials' }, { status: 401 }),
      ),
    );
    renderApp('/login');
    await signIn();
    expect(await screen.findByRole('alert')).toHaveTextContent('Wrong username or password.');
    expect(screen.getByLabelText('Password')).toHaveFocus();
  });

  it('pauses the form for Retry-After seconds on 429', async () => {
    server.use(
      http.post('*/api/auth/login', () =>
        HttpResponse.json(
          { code: 'TOO_MANY_REQUESTS', status: 429, title: 'Too Many Requests', detail: 'Too many attempts' },
          { status: 429, headers: { 'Retry-After': '30' } },
        ),
      ),
    );
    renderApp('/login');
    await signIn();
    const button = await screen.findByRole('button', { name: 'Try again in 30 s' });
    expect(button).toBeDisabled();
  });

  it('validates empty fields before calling the server', async () => {
    renderApp('/login');
    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: 'Sign in' }));
    expect(await screen.findByText('Enter your username')).toBeInTheDocument();
    expect(screen.getByLabelText('Username')).toHaveAttribute('aria-invalid', 'true');
  });

  it('has no axe violations', async () => {
    const { container } = renderApp('/login');
    await screen.findByRole('heading', { name: 'Sign in' });
    expect(await axeViolations(container)).toEqual([]);
  });
});

describe('navigation by capability', () => {
  it('shows the owner the Admin pages', async () => {
    renderApp('/', { signedIn: true });
    await screen.findByRole('heading', { name: 'Dashboard', level: 1 });
    expect(within(sidebar()).getByRole('link', { name: 'Users' })).toBeInTheDocument();
    expect(within(sidebar()).getByRole('link', { name: 'Audit trail' })).toBeInTheDocument();
    expect(within(sidebar()).getByRole('link', { name: 'Dashboard' })).toHaveAttribute('aria-current', 'page');
  });

  it('hides Admin from an assistant and refuses its pages without signing out', async () => {
    server.use(...signInAs(assistantMe));
    renderApp('/users', { signedIn: true });
    expect(await screen.findByRole('heading', { name: 'You do not have access to this page' })).toBeInTheDocument();
    expect(within(sidebar()).queryByRole('link', { name: 'Users' })).not.toBeInTheDocument();
    expect(within(sidebar()).queryByRole('link', { name: 'Audit trail' })).not.toBeInTheDocument();
  });

  it('has no axe violations in the app frame', async () => {
    const { container } = renderApp('/settings', { signedIn: true });
    await screen.findByRole('heading', { name: 'Settings', level: 1 });
    expect(await axeViolations(container)).toEqual([]);
  });
});

describe('session end', () => {
  it('signs out on any 401 and says why', async () => {
    server.use(http.get('*/api/auth/me', () => new HttpResponse(null, { status: 401 })));
    renderApp('/stock', { signedIn: true });
    expect(await screen.findByText('Your session ended. Sign in again.')).toBeInTheDocument();
    expect(sessionStorage.length).toBe(0);
  });

  it('signs out from Settings and ends the session on the server', async () => {
    let loggedOut = false;
    server.use(http.post('*/api/auth/logout', () => ((loggedOut = true), new HttpResponse(null, { status: 204 }))));
    renderApp('/settings', { signedIn: true });
    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: 'Sign out on every device' }));
    expect(await screen.findByText('You have signed out.')).toBeInTheDocument();
    expect(loggedOut).toBe(true);
  });
});

describe('forced password change', () => {
  it('blocks every page until the password is changed, then asks to sign in again', async () => {
    server.use(...signInAs({ ...ownerMe, mustChangePassword: true }));
    let sent: unknown;
    server.use(
      http.post('*/api/auth/password', async ({ request }) => {
        sent = await request.json();
        return new HttpResponse(null, { status: 204 });
      }),
    );
    const { router } = renderApp('/stock', { signedIn: true });
    await screen.findByRole('heading', { name: 'Change password' });
    expect(router.state.location.pathname).toBe('/change-password');
    expect(screen.queryByRole('navigation')).not.toBeInTheDocument();

    const user = userEvent.setup();
    await user.type(screen.getByLabelText('Current password'), 'temporary-pass');
    await user.type(screen.getByLabelText('New password'), 'a-better-password');
    await user.type(screen.getByLabelText('Repeat new password'), 'a-better-password');
    await user.click(screen.getByRole('button', { name: 'Change password' }));

    expect(await screen.findByText('Password changed. Sign in with your new password.')).toBeInTheDocument();
    expect(sent).toEqual({ currentPassword: 'temporary-pass', newPassword: 'a-better-password' });
    expect(router.state.location.search).toBe('');
  });

  it('shows a wrong current password from the server', async () => {
    server.use(
      http.post('*/api/auth/password', () =>
        HttpResponse.json({ code: 'RULE_VIOLATION', status: 422, title: 'Unprocessable Content', detail: 'Current password is wrong' }, { status: 422 }),
      ),
    );
    renderApp('/change-password', { signedIn: true });
    const user = userEvent.setup();
    await user.type(await screen.findByLabelText('Current password'), 'nope-nope-nope');
    await user.type(screen.getByLabelText('New password'), 'a-better-password');
    await user.type(screen.getByLabelText('Repeat new password'), 'a-better-password');
    await user.click(screen.getByRole('button', { name: 'Change password' }));
    await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent('Current password is wrong'));
  });
});
