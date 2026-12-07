/**
 * Navigation by capability (ui-design.md §6). An item without `capability` is for every signed-in user; with one,
 * it is absent (not disabled) for users who lack it.
 */
import { ChartColumn, LayoutDashboard, Package, Receipt, ScrollText, Settings, ShoppingCart, Tags, Users, Wallet } from 'lucide-react';
import type { ComponentType } from 'react';
import { DeliverySprite } from '@/components/brand/Sprites';
import type { Capability } from '@/api/types';

export interface NavItem {
  to: string;
  label: string;
  icon: ComponentType<{ className?: string; 'aria-hidden'?: boolean }>;
  capability?: Capability;
}

/** Sidebar order. Users and Audit are the Admin group. */
export const mainNav: NavItem[] = [
  { to: '/', label: 'Dashboard', icon: LayoutDashboard },
  { to: '/deliveries', label: 'Deliveries', icon: DeliverySprite },
  { to: '/stock', label: 'Stock', icon: Package },
  { to: '/finance', label: 'Finance', icon: Wallet },
  { to: '/reports', label: 'Reports', icon: ChartColumn },
  { to: '/catalog', label: 'Catalog', icon: Tags },
];

export const adminNav: NavItem[] = [
  { to: '/users', label: 'Users', icon: Users, capability: 'MANAGE_USERS' },
  { to: '/audit', label: 'Audit trail', icon: ScrollText, capability: 'VIEW_AUDIT_LOG' },
];

export const accountNav: NavItem = { to: '/settings', label: 'Settings', icon: Settings };

/** The (+) quick actions: the daily jobs, reachable from anywhere (ui-design.md §1). */
export const quickActions: NavItem[] = [
  { to: '/deliveries/new', label: 'Create delivery', icon: DeliverySprite },
  { to: '/stock/record?type=PURCHASE', label: 'Record purchase', icon: ShoppingCart },
  { to: '/finance/expense', label: 'Record expense', icon: Receipt },
];

/** Phone bottom bar destinations either side of (+); the rest are under More. */
export const bottomNavLeft = mainNav.slice(0, 2);
export const bottomNavRight = mainNav.slice(2, 3);
export const moreNav = [...mainNav.slice(3), ...adminNav, accountNav];

/** Filters items by the user's capabilities. */
export function visible(items: NavItem[], can: (c: Capability) => boolean): NavItem[] {
  return items.filter((item) => !item.capability || can(item.capability));
}
