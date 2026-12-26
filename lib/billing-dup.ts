import type { AdminInvoice } from "@/lib/admin-store";

function invoiceTime(item: AdminInvoice): number {
  if (item.createdAt) {
    const value = new Date(item.createdAt).getTime();
    if (Number.isFinite(value)) return value;
  }
  const parsed = Date.parse(`${item.date}, 2026`);
  return Number.isFinite(parsed) ? parsed : 0;
}

function invoiceAmount(item: AdminInvoice): string {
  if (typeof item.amountCents === "number") return String(item.amountCents);
  return item.amount;
}

export function isPossibleDuplicate(item: AdminInvoice, all: AdminInvoice[]): boolean {
  if (item.status !== "Paid") return false;
  if ((item.amountRefundedCents ?? 0) > 0) return false;
  const time = invoiceTime(item);
  const amount = invoiceAmount(item);
  const customerKey = (item.customerId || item.email || item.customer).toLowerCase();
  return all.some((other) => {
    if (other.id === item.id) return false;
    if (other.status !== "Paid") return false;
    if ((other.amountRefundedCents ?? 0) > 0) return false;
    const otherKey = (other.customerId || other.email || other.customer).toLowerCase();
    if (otherKey !== customerKey) return false;
    if (invoiceAmount(other) !== amount) return false;
    return Math.abs(invoiceTime(other) - time) <= 3 * 86_400_000;
  });
}

export function possibleDuplicateIds(all: AdminInvoice[]): Set<string> {
  return new Set(all.filter((item) => isPossibleDuplicate(item, all)).map((item) => item.id));
}
