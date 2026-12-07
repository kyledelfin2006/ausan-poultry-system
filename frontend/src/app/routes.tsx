/**
 * Every route in ui-design.md §6. Sign-in, the frame and the dashboard (where everyone lands) ship in the first
 * download; every other screen is fetched when first opened, so a phone does not download the owner's screens to
 * record a purchase.
 */
import type { ComponentType } from 'react';
import { Navigate, Outlet, type RouteObject } from 'react-router';
import { RequireAuth, RequireCapability } from '@/auth/guards';
import { AppShell } from '@/components/layout/AppShell';
import { Skeleton } from '@/components/ui/States';
import { ChangePasswordPage } from '@/features/auth/ChangePasswordPage';
import { LoginPage } from '@/features/auth/LoginPage';
import { DashboardPage } from '@/features/dashboard/DashboardPage';
import { NotFoundPage } from '@/features/placeholder/NotFoundPage';
import { RouteError } from './RouteError';

/** A route whose component is loaded on first visit; the router stays on the old page until it arrives. */
function screen<K extends string>(path: string, load: () => Promise<Record<K, ComponentType>>, name: K): RouteObject {
  return { path, lazy: async () => ({ Component: (await load())[name] }) };
}

export const routes: RouteObject[] = [
  { path: '/login', element: <LoginPage />, errorElement: <RouteError /> },
  {
    element: <RequireAuth />,
    errorElement: <RouteError />,
    // Shown only when the first address opened is a screen that is still downloading.
    hydrateFallbackElement: <Skeleton className="mx-auto max-w-md p-6" />,
    children: [
      { path: '/change-password', element: <ChangePasswordPage /> },
      // The printable slip sits outside the app frame so it prints without navigation.
      screen('/deliveries/:id/slip', () => import('@/features/deliveries/DeliverySlipPage'), 'DeliverySlipPage'),
      {
        element: <AppShell />,
        children: [
          { index: true, element: <DashboardPage /> },
          screen('deliveries', () => import('@/features/deliveries/DeliveriesPage'), 'DeliveriesPage'),
          screen('deliveries/new', () => import('@/features/deliveries/NewDeliveryPage'), 'NewDeliveryPage'),
          screen('deliveries/:id', () => import('@/features/deliveries/DeliveryDetailPage'), 'DeliveryDetailPage'),
          screen('stock', () => import('@/features/stock/StockOverviewPage'), 'StockOverviewPage'),
          screen('stock/record', () => import('@/features/stock/RecordMovementPage'), 'RecordMovementPage'),
          screen('stock/history', () => import('@/features/stock/StockHistoryPage'), 'StockHistoryPage'),
          screen('finance', () => import('@/features/finance/FinancePage'), 'FinancePage'),
          screen('finance/expense', () => import('@/features/finance/RecordExpensePage'), 'RecordExpensePage'),
          screen('reports', () => import('@/features/reports/ReportsPage'), 'ReportsPage'),
          screen('catalog', () => import('@/features/catalog/CatalogPage'), 'CatalogPage'),
          {
            element: (
              <RequireCapability capability="MANAGE_USERS">
                <Outlet />
              </RequireCapability>
            ),
            children: [screen('users', () => import('@/features/users/UsersPage'), 'UsersPage')],
          },
          {
            element: (
              <RequireCapability capability="VIEW_AUDIT_LOG">
                <Outlet />
              </RequireCapability>
            ),
            children: [screen('audit', () => import('@/features/audit/AuditPage'), 'AuditPage')],
          },
          screen('settings', () => import('@/features/settings/SettingsPage'), 'SettingsPage'),
          // Old address of the same page.
          { path: 'account', element: <Navigate to="/settings" replace /> },
          { path: '*', element: <NotFoundPage /> },
        ],
      },
    ],
  },
];
