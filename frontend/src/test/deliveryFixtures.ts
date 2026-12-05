/**
 * An in-memory delivery API behind MSW that behaves like the real one where the UI depends on it: quotes price lines
 * from the package list, creation honours Idempotency-Key (same key and body: the original; nothing new), state
 * changes follow the lifecycle, and refunds lower the money held. Reset before every test (see setup.ts).
 */
import { http, HttpResponse } from 'msw';
import type { Delivery, DeliveryStatus } from '@/api/types';
import { packages } from './stockFixtures';

let deliveries: Delivery[] = [];
let nextId = 50;

/** Requests the tests inspect: create bodies with their keys, and quote bodies. */
export const deliveryCalls = {
  creates: [] as { key: string | null; body: Record<string, unknown> }[],
  quotes: [] as Record<string, unknown>[],
};

/** Switches the mock to answer the next creates with a 409 shortfall (stock taken by someone else). */
export const deliveryMock = { failCreatesWith: null as null | { status: number; code: string; detail: string }, shortfall: false };

const keys = new Map<string, { body: string; id: number }>();

function line(packageId: number, quantity: number, unitPrice?: number) {
  const pkg = packages.find((p) => p.id === packageId)!;
  const price = unitPrice ?? Number(pkg.price);
  // Fixture arithmetic stands in for the server's; the UI never computes these.
  return { packageId, packageName: pkg.name, quantity, unitPrice: price, lineTotal: price * quantity };
}

function make(id: number, status: DeliveryStatus, extra: Partial<Delivery> = {}): Delivery {
  const lines = [line(1, 1)];
  return {
    id,
    code: `DLV-2026-${String(id).padStart(4, '0')}`,
    status,
    customerName: `Customer ${id}`,
    driverName: 'Mario Cruz',
    destination: 'Tanauan',
    fromBranchId: 1,
    startedAt: '2026-12-01T01:00:00Z',
    paymentMethod: 'CASH',
    lines,
    total: lines[0]!.lineTotal,
    createdAt: '2026-12-01T01:00:00Z',
    createdBy: 1,
    ...extra,
  };
}

export function resetDeliveryStore() {
  deliveries = [
    make(4, 'ACTIVE', { customerName: 'Santos Farm' }),
    make(3, 'DONE', { customerName: 'Reyes Poultry', completedAt: '2026-12-01T08:00:00Z' }),
    make(2, 'CANCELLED', { customerName: 'Garcia Backyard', cancelReason: 'Customer changed mind', retainedPayment: 70000 }),
  ];
  nextId = 50;
  keys.clear();
  deliveryCalls.creates.length = 0;
  deliveryCalls.quotes.length = 0;
  deliveryMock.failCreatesWith = null;
  deliveryMock.shortfall = false;
}

function find(params: { id?: string | readonly string[] }) {
  return deliveries.find((d) => d.id === Number(params.id));
}

const notFound = () => HttpResponse.json({ code: 'NOT_FOUND', status: 404, title: 'Not Found', detail: 'Delivery not found' }, { status: 404 });
const conflict = (detail: string) => HttpResponse.json({ code: 'CONFLICT', status: 409, title: 'Conflict', detail }, { status: 409 });

export const deliveryHandlers = [
  http.post('*/api/deliveries/quote', async ({ request }) => {
    const body = (await request.json()) as { fromBranchId: number; lines: { packageId: number; quantity: number; unitPrice?: number }[] };
    deliveryCalls.quotes.push(body);
    const lines = body.lines.map((l) => line(l.packageId, l.quantity, l.unitPrice));
    const chickens = body.lines.reduce((n, l) => n + 24 * l.quantity, 0);
    const available = deliveryMock.shortfall ? 10 : 1000;
    return HttpResponse.json({
      fromBranchId: body.fromBranchId,
      lines,
      total: lines.reduce((n, l) => n + l.lineTotal, 0),
      products: [{ productId: 2, productName: 'Chicken', unit: 'head', required: chickens, available, shortfall: Math.max(0, chickens - available) }],
      shortfall: chickens > available,
    });
  }),
  http.get('*/api/deliveries/summary', ({ request }) => {
    const q = new URL(request.url).searchParams;
    const rows = deliveries.filter((d) => !q.get('customer') || d.customerName!.toLowerCase().includes(q.get('customer')!.toLowerCase()));
    const count = (s: DeliveryStatus) => rows.filter((d) => d.status === s).length;
    return HttpResponse.json({ active: count('ACTIVE'), done: count('DONE'), cancelled: count('CANCELLED'), returned: count('RETURNED'), total: rows.length });
  }),
  http.get('*/api/deliveries', ({ request }) => {
    const q = new URL(request.url).searchParams;
    const rows = deliveries.filter(
      (d) =>
        (!q.get('status') || d.status === q.get('status')) &&
        (!q.get('customer') || d.customerName!.toLowerCase().includes(q.get('customer')!.toLowerCase())),
    );
    return HttpResponse.json({ content: rows, page: { number: 0, size: 20, totalElements: rows.length, totalPages: 1 } });
  }),
  http.get('*/api/deliveries/:id/receipt', ({ params }) => {
    const d = find(params);
    if (!d) return notFound();
    return HttpResponse.json({
      ...d,
      costOfGoods: 52000,
      grossProfit: Number(d.total) - 52000,
      marginPercent: 25.71,
      countedInProfit: d.status === 'ACTIVE' || d.status === 'DONE',
      products: [{ productId: 2, productName: 'Chicken', unit: 'head', quantity: 24, unitCost: 180, totalCost: 4320 }],
    });
  }),
  http.get('*/api/deliveries/:id', ({ params }) => {
    const d = find(params);
    return d ? HttpResponse.json(d) : notFound();
  }),
  http.post('*/api/deliveries', async ({ request }) => {
    const raw = await request.text();
    const body = JSON.parse(raw) as Record<string, unknown> & { lines: { packageId: number; quantity: number; unitPrice?: number }[] };
    const key = request.headers.get('Idempotency-Key');
    deliveryCalls.creates.push({ key, body });
    if (deliveryMock.failCreatesWith) {
      const f = deliveryMock.failCreatesWith;
      return HttpResponse.json({ code: f.code, status: f.status, title: 'Error', detail: f.detail }, { status: f.status });
    }
    if (key && keys.has(key)) {
      const seen = keys.get(key)!;
      if (seen.body !== raw) return HttpResponse.json({ code: 'RULE_VIOLATION', status: 422, title: 'Unprocessable', detail: 'Idempotency-Key reused with a different request' }, { status: 422 });
      return HttpResponse.json(deliveries.find((d) => d.id === seen.id), { status: 200 });
    }
    const lines = body.lines.map((l) => line(l.packageId, l.quantity, l.unitPrice));
    const d = make(nextId++, 'ACTIVE', {
      customerName: body.customerName as string,
      destination: body.destination as string,
      driverName: body.driverName as string,
      fromBranchId: body.fromBranchId as number,
      startedAt: body.startedAt as string,
      paymentMethod: body.paymentMethod as Delivery['paymentMethod'],
      lines,
      total: lines.reduce((n, l) => n + l.lineTotal, 0),
    });
    deliveries.unshift(d);
    if (key) keys.set(key, { body: raw, id: d.id! });
    return HttpResponse.json(d, { status: 201 });
  }),
  http.post('*/api/deliveries/:id/done', async ({ params, request }) => {
    const d = find(params);
    if (!d) return notFound();
    if (d.status !== 'ACTIVE') return conflict(`${d.code} is ${d.status}`);
    d.status = 'DONE';
    d.completedAt = ((await request.json()) as { completedAt: string }).completedAt;
    return HttpResponse.json(d);
  }),
  http.post('*/api/deliveries/:id/cancel', async ({ params, request }) => {
    const d = find(params);
    if (!d) return notFound();
    if (d.status !== 'ACTIVE') return conflict(`${d.code} is ${d.status}`);
    d.status = 'CANCELLED';
    d.cancelReason = ((await request.json()) as { reason: string }).reason;
    d.retainedPayment = d.total;
    return HttpResponse.json(d);
  }),
  http.post('*/api/deliveries/:id/return', async ({ params, request }) => {
    const d = find(params);
    if (!d) return notFound();
    if (d.status !== 'DONE') return conflict(`${d.code} is ${d.status}`);
    d.status = 'RETURNED';
    d.returnReason = ((await request.json()) as { reason: string }).reason;
    d.retainedPayment = d.total;
    return HttpResponse.json(d);
  }),
  http.post('*/api/deliveries/:id/refund', async ({ params, request }) => {
    const d = find(params);
    if (!d) return notFound();
    const { amount } = (await request.json()) as { amount: number };
    if (amount > Number(d.retainedPayment ?? 0))
      return HttpResponse.json({ code: 'RULE_VIOLATION', status: 422, title: 'Unprocessable', detail: 'Refund is more than what is held' }, { status: 422 });
    d.retainedPayment = Number(d.retainedPayment) - amount;
    return HttpResponse.json(d);
  }),
];

resetDeliveryStore();
