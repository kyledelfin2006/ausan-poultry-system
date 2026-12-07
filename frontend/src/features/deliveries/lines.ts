/**
 * What is typed for the packages of a new delivery, and the request lines it makes. A draft existing means the package
 * is chosen, so an empty quantity is a problem to fix, never a package silently left out.
 */
import { toMoneyInput } from '@/lib/money';
import type { QuoteLine } from './queries';

/** A chosen package's quantity and optional price for this delivery, as typed. */
export interface LineDraft {
  quantity: string;
  overridePrice: boolean;
  price: string;
}

/** What is wrong with one chosen package, per field. */
export interface LineProblems {
  quantity?: string;
  price?: string;
}

/** The valid lines, for the quote and the request, and the problems of the others by package id. */
export function toLines(drafts: Record<number, LineDraft>): { lines: QuoteLine[]; problems: Record<number, LineProblems> } {
  const lines: QuoteLine[] = [];
  const problems: Record<number, LineProblems> = {};
  for (const [id, draft] of Object.entries(drafts)) {
    const problem: LineProblems = {};
    const quantity = draft.quantity.trim();
    if (!/^\d+$/.test(quantity) || Number(quantity) <= 0) problem.quantity = 'Enter a whole number, 1 or more';

    const price = draft.overridePrice ? toMoneyInput(draft.price) : null;
    if (draft.overridePrice && (price === null || Number(price) <= 0)) problem.price = 'Enter a price above ₱0 with at most 2 decimals';

    if (problem.quantity || problem.price) {
      problems[Number(id)] = problem;
      continue;
    }
    const line = { packageId: Number(id), quantity: Number(quantity) };
    // No unitPrice means the server charges the package's own price.
    lines.push(price === null ? line : { ...line, unitPrice: Number(price) });
  }
  return { lines, problems };
}
