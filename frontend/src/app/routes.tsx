/** Every route in ui-design.md §6. Screens of later phases render PlannedPage until they are built. */
import { Navigate, type RouteObject } from 'react-router';
import { RequireAuth, RequireCapability } from '@/auth/guards';
import { AppShell } from '@/components/layout/AppShell';
import { ChangePasswordPage } from '@/features/auth/ChangePasswordPage';
import { LoginPage } from '@/features/auth/LoginPage';
import { NotFoundPage, PlannedPage } from '@/features/placeholder/PlannedPage';
import { SettingsPage } from '@/features/settings/SettingsPage';
import { CatalogPage } from '@/features/catalog/CatalogPage';
import { DeliveriesPage } from '@/features/deliveries/DeliveriesPage';
import { DeliveryDetailPage } from '@/features/deliveries/DeliveryDetailPage';
import { DeliverySlipPage } from '@/features/deliveries/DeliverySlipPage';
import { NewDeliveryPage } from '@/features/deliveries/NewDeliveryPage';
import { RecordMovementPage } from '@/features/stock/RecordMovementPage';
import { StockHistoryPage } from '@/features/stock/StockHistoryPage';
import { StockOverviewPage } from '@/features/stock/StockOverviewPage';
import { RouteError } from './RouteError';

export const routes: RouteObject[] = [
  { path: '/login', element: <LoginPage />, errorElement: <RouteError /> },
  {
    element: <RequireAuth />,
    errorElement: <RouteError />,
    children: [
      { path: '/change-password', element: <ChangePasswordPage /> },
      // The printable slip sits outside the app frame so it prints without navigation.
      { path: '/deliveries/:id/slip', element: <DeliverySlipPage /> },
      {
        element: <AppShell />,
        children: [
          { index: true, element: <PlannedPage title="Dashboard" phase={4} summary="Today's sales and collections, deliveries on the road and low stock." /> },
          { path: 'deliveries', element: <DeliveriesPage /> },
          { path: 'deliveries/new', element: <NewDeliveryPage /> },
          { path: 'deliveries/:id', element: <DeliveryDetailPage /> },
          { path: 'stock', element: <StockOverviewPage /> },
          { path: 'stock/record', element: <RecordMovementPage /> },
          { path: 'stock/history', element: <StockHistoryPage /> },
          { path: 'finance', element: <PlannedPage title="Finance" phase={4} summary="The money ledger with date and type filters." /> },
          { path: 'finance/expense', element: <PlannedPage title="Record expense" phase={4} summary="Record money paid out." /> },
          { path: 'reports', element: <PlannedPage title="Reports" phase={5} summary="Sales, collections and profit for a period, with CSV downloads." /> },
          { path: 'catalog', element: <CatalogPage /> },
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
