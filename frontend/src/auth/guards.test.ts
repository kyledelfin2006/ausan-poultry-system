/** The post-sign-in destination is never another site. */
import { describe, expect, it } from 'vitest';
import { safeNext } from './guards';

describe('safeNext', () => {
  it('keeps in-app paths', () => {
    expect(safeNext('/stock?branchId=1')).toBe('/stock?branchId=1');
  });
  it('rejects other origins, protocol-relative links and the login page', () => {
    for (const bad of ['https://evil.example', '//evil.example', '/login?next=/x', null, '']) expect(safeNext(bad)).toBe('/');
  });
});
