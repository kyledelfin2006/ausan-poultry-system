/** Every route in ui-design.md §6. Screens of later phases render PlannedPage until they are built. */
import { Navigate, type RouteObject } from 'react-router';
import { RequireAuth, RequireCapability } from '@/auth/guards';
import { AppShell } from '@/components/layout/AppShell';
import { ChangePasswordPage } from '@/features/auth/ChangePasswordPage';
import { LoginPage } from '@/features/auth/LoginPage';
import { NotFoundPage, PlannedPage } from '@/features/placeholder/PlannedPage';
import { SettingsPage } from '@/features/settings/SettingsPage';
import { RouteError } from './RouteError';

export const routes: RouteObject[] = [
  { path: '/login', element: <LoginPage />, errorElement: <RouteError /> },
  {
    element: <RequireAuth />,
    errorElement: <RouteError />,
    children: [
      { path: '/change-password', element: <ChangePasswordPage /> },
      {
        element: <AppShell />,
        children: [
          { index: true, element: <PlannedPage title="Dashboard" phase={4} summary="Today's sales and collections, deliveries on the road and low stock." /> },
          { path: 'deliveries', element: <PlannedPage title="Deliveries" phase={3} summary="Deliveries by status, with branch, customer and date filters." /> },
          { path: 'deliveries/new', element: <PlannedPage title="Create delivery" phase={3} summary="Pick a branch and packages, check stock, then save." /> },
          { path: 'deliveries/:id', element: <PlannedPage title="Delivery" phase={3} summary="The delivery's lines, timeline and actions." /> },
          { path: 'stock', element: <PlannedPage title="Stock" phase={2} summary="Quantities per branch with low-stock flags." /> },
          { path: 'stock/record', element: <PlannedPage title="Record stock movement" phase={2} summary="Record a purchase, donation or usage." /> },
          { path: 'stock/history', element: <PlannedPage title="Stock history" phase={2} summary="Every stock movement, newest first." /> },
          { path: 'finance', element: <PlannedPage title="Finance" phase={4} summary="The money ledger with date and type filters." /> },
          { path: 'finance/expense', element: <PlannedPage title="Record expense" phase={4} summary="Record money paid out." /> },
          { path: 'reports', element: <PlannedPage title="Reports" phase={5} summary="Sales, collections and profit for a period, with CSV downloads." /> },
          { path: 'catalog', element: <PlannedPage title="Catalog" phase={2} summary="Products, packages and branches." /> },
          {
            path: 'users',
            element: (
              <RequireCapability capability="MANAGE_USERS">
                <PlannedPage title="Users" phase={6} summary="Add users, reset passwords and deactivate accounts." />
              </RequireCapability>
            ),
          },
          {
            path: 'audit',
            element: (
              <RequireCapability capability="VIEW_AUDIT_LOG">
                <PlannedPage title="Audit trail" phase={6} summary="Every change to users, products, branches and packages." />
              </RequireCapability>
            ),
          },
          { path: 'settings', element: <SettingsPage /> },
          // Old address of the same page.
          { path: 'account', element: <Navigate to="/settings" replace /> },
          { path: '*', element: <NotFoundPage /> },
        ],
      },
    ],
  },
];
