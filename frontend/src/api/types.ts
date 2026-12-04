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
