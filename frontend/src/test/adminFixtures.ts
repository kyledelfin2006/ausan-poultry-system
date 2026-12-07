/**
 * Administration writes behind MSW, on top of the catalog and stock fixtures, so a saved change shows up in the next
 * read the way it does with the real API. Every write is logged in `adminCalls`. Reset after every test (setup.ts).
 */
import { http, HttpResponse } from 'msw';
import type { AuditEntry, Branch, Product, SalesPackage, User } from '@/api/types';
import { branches, packages, products, reorderLevels } from './stockFixtures';

const start = structuredClone({ products, branches, packages, reorderLevels });

const startUsers: User[] = [
  { id: 1, username: 'owner', displayName: 'Ana Owner', role: 'OWNER', active: true, mustChangePassword: false },
  { id: 2, username: 'assistant', displayName: 'Ben Assistant', role: 'ASSISTANT', active: true, mustChangePassword: true },
];
let users: User[] = structuredClone(startUsers);

const audit: AuditEntry[] = [
  { id: 2, action: 'UPDATED', entityType: 'PRODUCT', entityId: 1, actorUserId: 1, actorUsername: 'owner', summary: 'defaultPrice: 1700 -> 1800', occurredAt: '2026-12-02T01:30:00Z', requestId: 'req-2' },
  { id: 1, action: 'CREATED', entityType: 'USER', entityId: 2, actorUserId: 1, actorUsername: 'owner', summary: 'username: assistant; role: ASSISTANT', occurredAt: '2026-12-01T01:00:00Z', requestId: 'req-1' },
];

/** Writes as `[method, path, body]`, oldest first, and the query of every audit read. */
export const adminCalls: { writes: [string, string, unknown][]; audit: URLSearchParams[] } = { writes: [], audit: [] };

export function resetAdminStore() {
  products.splice(0, products.length, ...structuredClone(start.products));
  branches.splice(0, branches.length, ...structuredClone(start.branches));
  packages.splice(0, packages.length, ...structuredClone(start.packages));
  for (const key of Object.keys(reorderLevels)) delete reorderLevels[Number(key)];
  Object.assign(reorderLevels, start.reorderLevels);
  users = structuredClone(startUsers);
  adminCalls.writes.length = 0;
  adminCalls.audit.length = 0;
}

async function log(request: Request): Promise<Record<string, unknown>> {
  const text = await request.text();
  const body = (text ? JSON.parse(text) : undefined) as Record<string, unknown>;
  adminCalls.writes.push([request.method, new URL(request.url).pathname, body]);
  return body;
}

/** A product, branch or package list with create and patch, refusing a taken name like the real API. */
function catalogWrites<T extends { id?: number; name?: string; active?: boolean }>(path: string, rows: T[]) {
  const taken = () => HttpResponse.json({ code: 'DATA_CONFLICT', status: 409, title: 'Conflict', detail: 'The change conflicts with existing data' }, { status: 409 });
  return [
    http.post(`*/api/${path}`, async ({ request }) => {
      const body = await log(request);
      if (rows.some((r) => r.name === body.name)) return taken();
      const row = { ...body, id: 100 + rows.length, active: true } as unknown as T;
      rows.push(row);
      return HttpResponse.json(row, { status: 201 });
    }),
    http.patch(`*/api/${path}/:id`, async ({ request, params }) => {
      const row = rows.find((r) => r.id === Number(params.id))!;
      Object.assign(row, await log(request));
      return HttpResponse.json(row);
    }),
  ];
}

export const adminHandlers = [
  ...catalogWrites<Product>('products', products),
  ...catalogWrites<Branch>('branches', branches),
  ...catalogWrites<SalesPackage>('packages', packages),
  http.put('*/api/stock/reorder-levels/:productId', async ({ request, params }) => {
    const body = await log(request);
    reorderLevels[Number(params.productId)] = body.level as number;
    return HttpResponse.json({ productId: Number(params.productId), level: body.level });
  }),
  http.delete('*/api/stock/reorder-levels/:productId', async ({ request, params }) => {
    await log(request);
    delete reorderLevels[Number(params.productId)];
    return new HttpResponse(null, { status: 204 });
  }),
  http.get('*/api/users', () => HttpResponse.json(users)),
  http.post('*/api/users', async ({ request }) => {
    const body = await log(request);
    if (users.some((u) => u.username === body.username)) {
      return HttpResponse.json({ code: 'CONFLICT', status: 409, title: 'Conflict', detail: 'Username already taken' }, { status: 409 });
    }
    const user = { id: 3, username: body.username, displayName: body.displayName, role: body.role, active: true, mustChangePassword: true } as User;
    users.push(user);
    return HttpResponse.json(user, { status: 201 });
  }),
  http.patch('*/api/users/:id', async ({ request, params }) => {
    const body = await log(request);
    const user = users.find((u) => u.id === Number(params.id))!;
    if (user.id === 1 && body.role === 'ASSISTANT') {
      return HttpResponse.json(
        { code: 'BUSINESS_RULE', status: 422, title: 'Unprocessable', detail: 'The last active owner cannot be deactivated or demoted' },
        { status: 422 },
      );
    }
    Object.assign(user, body);
    return HttpResponse.json(user);
  }),
  http.post('*/api/users/:id/password', async ({ request }) => {
    await log(request);
    return new HttpResponse(null, { status: 204 });
  }),
  http.get('*/api/audit', ({ request }) => {
    const q = new URL(request.url).searchParams;
    adminCalls.audit.push(q);
    const rows = audit.filter((e) => (!q.get('entityType') || e.entityType === q.get('entityType')) && (!q.get('entityId') || e.entityId === Number(q.get('entityId'))));
    return HttpResponse.json({ content: rows, page: { number: 0, size: 20, totalElements: rows.length, totalPages: rows.length ? 1 : 0 } });
  }),
];
