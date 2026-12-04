/** Renders the real route tree at a path, with a fresh cache and optionally a stored session. */
import { render } from '@testing-library/react';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { AppProviders } from '@/app/App';
import { createQueryClient } from '@/app/queryClient';
import { routes } from '@/app/routes';
import { tokenStore } from '@/auth/tokenStore';

export function renderApp(path: string, { signedIn = false }: { signedIn?: boolean } = {}) {
  if (signedIn) tokenStore.set({ token: 'test-token', expiresAt: '2099-01-01T00:00:00Z' });
  const router = createMemoryRouter(routes, { initialEntries: [path] });
  const view = render(
    <AppProviders queryClient={createQueryClient()}>
      <RouterProvider router={router} />
    </AppProviders>,
  );
  return { router, ...view };
}
