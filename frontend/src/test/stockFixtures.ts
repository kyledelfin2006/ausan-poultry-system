/**
 * An in-memory catalog and stock ledger behind MSW, so tests can record a movement and see the balance change the way
 * the real API does. Owner and assistant differ the way the API says: assistants get no average cost and no unit cost
 * except on purchases they recorded. Reset before every test (see setup.ts).
 */
import { http, HttpResponse } from 'msw';
import type { Branch, Movement, Product, ProductStock, SalesPackage } from '@/api/types';

export const products: Product[] = [
  { id: 1, name: 'Cage', unit: 'pc', defaultPrice: 1800, active: true },
  { id: 2, name: 'Chicken', unit: 'head', defaultPrice: 250, active: true },
  { id: 6, name: 'Water jug', unit: 'pc', defaultPrice: 300, active: true },
  { id: 7, name: 'Old feeder', unit: 'pc', defaultPrice: 100, active: false },
];

export const branches: Branch[] = [
  { id: 1, name: 'Aklan Branch', active: true },
  { id: 2, name: 'Antique Branch', active: true },
];

export const packages: SalesPackage[] = [
  {
    id: 1,
    sku: 'PKG-RTL-SML',
    name: 'Package Small',
    price: 70000,
    active: true,
    items: [
      { productId: 2, productName: 'Chicken', quantity: 24 },
      { productId: 1, productName: 'Cage', quantity: 2 },
    ],
  },
];

interface StockRow {
  productId: number;
  branchId: number;
  quantity: number;
  averageCost: number;
}

export const reorderLevels: Record<number, number> = { 6: 10 };
let stock: StockRow[] = [];
let movements: Movement[] = [];
let nextId = 100;

/** Every movement body posted during a test, oldest first. */
export const recorded: Record<string, unknown>[] = [];

/** Restores the starting stock: chickens and cages at both branches, 4 water jugs at Aklan Branch (low). */
export function resetStockStore() {
  stock = [
    { productId: 1, branchId: 1, quantity: 20, averageCost: 1500 },
    { productId: 1, branchId: 2, quantity: 18, averageCost: 1500 },
    { productId: 2, branchId: 1, quantity: 300, averageCost: 180 },
    { productId: 2, branchId: 2, quantity: 276, averageCost: 180 },
    { productId: 6, branchId: 1, quantity: 4, averageCost: 220 },
  ];
  movements = [
    { id: 3, productId: 2, branchId: 1, type: 'DELIVERY_OUT', quantityDelta: -48, occurredOn: '2026-11-28', createdAt: '2026-11-28T01:00:00Z', createdBy: 1, sourceType: 'DELIVERY', sourceId: 41 },
    { id: 2, productId: 2, branchId: 1, type: 'USAGE', quantityDelta: -2, reason: 'Two birds died in transit', occurredOn: '2026-11-25', createdAt: '2026-11-25T01:00:00Z', createdBy: 2 },
    { id: 1, productId: 2, branchId: 1, type: 'PURCHASE', quantityDelta: 350, unitCost: 180, occurredOn: '2026-11-20', createdAt: '2026-11-20T01:00:00Z', createdBy: 1 },
    // Recorded by the assistant: the API returns its unit cost even to the assistant.
    { id: 0, productId: 2, branchId: 1, type: 'PURCHASE', quantityDelta: 30, unitCost: 175, occurredOn: '2026-11-18', createdAt: '2026-11-18T01:00:00Z', createdBy: 2 },
  ];
  nextId = 100;
  viewerIsOwner = true;
  recorded.length = 0;
}


let viewerIsOwner = true;

/** Makes the stock API answer as it does for an assistant (pair with signInAs(assistantMe)). */
export function stockViewerIsAssistant() {
  viewerIsOwner = false;
}

function isOwner() {
  return viewerIsOwner;
}

function summary(owner: boolean): ProductStock[] {
  return products
    .filter((p) => p.active)
    .map((p) => {
      const level = reorderLevels[p.id!];
      const rows = branches.map((b) => {
        const row = stock.find((s) => s.productId === p.id && s.branchId === b.id);
        const quantity = row?.quantity ?? 0;
        return { branchId: b.id, quantity, low: level !== undefined && quantity <= level, ...(owner && row ? { averageCost: row.averageCost } : {}) };
      });
      return {
        productId: p.id,
        productName: p.name,
        unit: p.unit,
        reorderLevel: level,
        totalQuantity: rows.reduce((n, r) => n + r.quantity, 0),
        low: rows.some((r) => r.low),
        branches: rows,
      };
    });
}

export const stockHandlers = [
  http.get('*/api/products', () => HttpResponse.json(products)),
  http.get('*/api/branches', () => HttpResponse.json(branches)),
  http.get('*/api/packages', () => HttpResponse.json(packages)),
  http.get('*/api/stock/summary', ({ request }) => {
    const lowOnly = new URL(request.url).searchParams.get('lowOnly') === 'true';
    const all = summary(isOwner());
    return HttpResponse.json(lowOnly ? all.filter((p) => p.low) : all);
  }),
  http.get('*/api/stock/balances', ({ request }) => {
    const branchId = Number(new URL(request.url).searchParams.get('branchId'));
    return HttpResponse.json(
      stock
        .filter((s) => s.branchId === branchId)
        .map((s) => ({ productId: s.productId, branchId: s.branchId, quantity: s.quantity, productName: products.find((p) => p.id === s.productId)?.name })),
    );
  }),
  http.get('*/api/stock/movements', ({ request }) => {
    const q = new URL(request.url).searchParams;
    const page = Number(q.get('page') ?? 0);
    const size = Number(q.get('size') ?? 20);
    const owner = isOwner();
    const rows = movements
      .filter((m) => m.productId === Number(q.get('productId')) && m.branchId === Number(q.get('branchId')))
      .map((m) => (owner || (m.type === 'PURCHASE' && m.createdBy === 2) ? m : { ...m, unitCost: undefined }));
    return HttpResponse.json({
      content: rows.slice(page * size, page * size + size),
      page: { number: page, size, totalElements: rows.length, totalPages: Math.max(1, Math.ceil(rows.length / size)) },
    });
  }),
  http.post('*/api/stock/movements', async ({ request }) => {
    const body = (await request.json()) as Movement & Record<string, unknown>;
    recorded.push(body);
    let row = stock.find((s) => s.productId === body.productId && s.branchId === body.branchId);
    if (!row) {
      row = { productId: body.productId!, branchId: body.branchId!, quantity: 0, averageCost: 0 };
      stock.push(row);
    }
    if (row.quantity + (body.quantityDelta ?? 0) < 0) {
      return HttpResponse.json(
        { code: 'CONFLICT', status: 409, title: 'Conflict', detail: `Insufficient stock: ${row.quantity} available` },
        { status: 409 },
      );
    }
    row.quantity += body.quantityDelta ?? 0;
    const movement = { ...body, id: nextId++, createdAt: '2026-12-05T01:00:00Z', createdBy: isOwner() ? 1 : 2 };
    movements.unshift(movement);
    return HttpResponse.json(movement, { status: 201 });
  }),
];

// Start every test file from the same state (setup.ts also resets after each test).
resetStockStore();
