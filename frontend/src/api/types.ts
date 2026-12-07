/** Friendly names for generated schema types, plus the one response the spec leaves untyped. */
import type { components } from './schema';

type Schemas = components['schemas'];

export type Me = Schemas['MeView'];
export type Capability = NonNullable<Me['capabilities']>[number];
export type Role = NonNullable<Me['role']>;

/** `POST /api/auth/login` body; the OpenAPI spec types it only as `object` (see integration-guide.md §2). */
export interface LoginResponse {
  token: string;
  expiresAt: string;
  role: Role;
  displayName: string;
}

/** A demo login; the server always sends every field, though the spec marks none as required. */
export type DemoAccount = Required<Schemas['DemoAccountView']>;
/** Demo mode status with defaults filled in. */
export interface DemoStatus {
  enabled: boolean;
  accounts: DemoAccount[];
}

export type Product = Schemas['ProductView'];
export type Branch = Schemas['BranchView'];
export type SalesPackage = Schemas['PackageView'];
export type ProductStock = Schemas['ProductStockView'];
export type BranchStock = Schemas['BranchStockView'];
export type Balance = Schemas['BalanceView'];
export type Movement = Schemas['MovementView'];
export type MovementType = NonNullable<Movement['type']>;
export type RecordMovement = Schemas['RecordMovement'];
export type PaymentMethod = NonNullable<RecordMovement['paymentMethod']>;
export type MovementPage = Schemas['PagedModelMovementView'];

export type Dashboard = Schemas['Dashboard'];
export type Figures = Schemas['Figures'];
export type Series = Schemas['Series'];
export type SeriesPoint = Schemas['SeriesPoint'];
/** The period summary returned by `/api/reports/summary`. */
export type ReportSummary = Schemas['Summary'];
/** The owner-only profit summary returned by `/api/reports/profit`. */
export type ProfitReport = Schemas['Profit'];
/** The owner-only profit trend returned by `/api/reports/profit-series`. */
export type ProfitSeries = Schemas['ProfitSeries'];
/** A per-period profit series point. */
export type ProfitPoint = Schemas['ProfitPoint'];
/** Current weighted-average inventory value, grouped by branch. */
export type InventoryValue = Schemas['InventoryValue'];
/** One product's current quantity, average cost and value at a branch. */
export type InventoryLine = Schemas['InventoryLine'];
/** A report trend can be grouped by Manila business day or calendar month. */
export type ReportGranularity = 'DAY' | 'MONTH';
export type FinanceEntry = Schemas['EntryView'];
export type FinanceEntryType = NonNullable<FinanceEntry['type']>;
export type FinancePage = Schemas['PagedModelEntryView'];
export type RecordExpense = Schemas['RecordExpense'];

export type Delivery = Schemas['DeliveryView'];
export type DeliveryLine = Schemas['DeliveryLine'];
export type DeliveryStatus = NonNullable<Delivery['status']>;
export type DeliveryPage = Schemas['PagedModelDeliveryView'];
export type StatusCounts = Schemas['StatusCounts'];
export type DeliveryReceipt = Schemas['DeliveryReceipt'];
export type DeliveryQuote = Schemas['DeliveryQuote'];
export type CreateDelivery = Schemas['CreateBody'];

export type User = Schemas['UserView'];
export type AuditEntry = Schemas['AuditView'];
export type AuditPage = Schemas['PagedModelAuditView'];
