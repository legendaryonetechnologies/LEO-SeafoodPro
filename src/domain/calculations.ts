import type {
  AccountLineItem,
  BuyerOrder,
  LotGrading,
  ProcessingBatch,
  QualityPackRecord,
  WeightUnit,
} from '@/types/domain';

export function round2(n: number): number {
  return Math.round((n + Number.EPSILON) * 100) / 100;
}

export function convertToKg(qty: number, unit: WeightUnit): number {
  const safe = Number.isFinite(qty) ? qty : 0;
  switch (unit) {
    case 'kg':
      return round2(safe);
    case 'g':
      return round2(safe / 1000);
    case 'MT':
      return round2(safe * 1000);
    case 'crates':
      // Standard fictional plant reference: 1 crate = 20 kg
      return round2(safe * 20);
    default:
      return round2(safe);
  }
}

export function computeGradingVariance(
  totalReceivedKg: number,
  acceptedWeightKg: number,
  rejectedWeightKg: number
): number {
  return round2(totalReceivedKg - (acceptedWeightKg + rejectedWeightKg));
}

export function computeBatchYield(inputWeightKg: number, outputWeightKg: number): {
  recordedLossKg: number;
  recordedYieldPct: number;
} {
  const safeIn = Math.max(0, inputWeightKg);
  const safeOut = Math.max(0, outputWeightKg);
  const recordedLossKg = round2(Math.max(0, safeIn - safeOut));
  const recordedYieldPct = safeIn > 0 ? round2((safeOut / safeIn) * 100) : 0;
  return { recordedLossKg, recordedYieldPct };
}

export function getAllocatedWeightForGrading(
  gradingId: string,
  batches: ProcessingBatch[],
  excludeBatchId?: string
): number {
  return round2(
    batches
      .filter((b) => !b.archived && b.stage !== 'Reversed' && b.id !== excludeBatchId)
      .flatMap((b) => b.inputs)
      .filter((inp) => inp.lotGradingId === gradingId)
      .reduce((acc, inp) => acc + inp.allocatedWeightKg, 0)
  );
}

export function getAvailableGradingWeightKg(
  grading: LotGrading,
  batches: ProcessingBatch[],
  excludeBatchId?: string
): number {
  if (grading.archived || grading.holdStatus || grading.status === 'Quarantined') return 0;
  const allocated = getAllocatedWeightForGrading(grading.id, batches, excludeBatchId);
  return round2(Math.max(0, grading.acceptedWeightKg - allocated));
}

export function getDispatchedWeightForPack(
  packId: string,
  orders: BuyerOrder[],
  excludeOrderId?: string
): number {
  return round2(
    orders
      .filter((o) => !o.archived && o.status !== 'Cancelled' && o.id !== excludeOrderId)
      .flatMap((o) => o.lines)
      .filter((l) => l.qualityPackId === packId)
      .reduce((acc, l) => acc + l.weightKg, 0)
  );
}

export function getAvailablePackWeightKg(
  pack: QualityPackRecord,
  orders: BuyerOrder[],
  excludeOrderId?: string
): number {
  if (pack.archived || pack.releaseStatus !== 'Released') return 0;
  const used = getDispatchedWeightForPack(pack.id, orders, excludeOrderId);
  return round2(Math.max(0, pack.acceptedQtyKg - used));
}

export function computeAccountTotals(
  lines: AccountLineItem[],
  taxRatePct: number,
  extraChargesInr: number,
  paidAmountInr: number
): {
  subtotalInr: number;
  discountTotalInr: number;
  taxAmountInr: number;
  grandTotalInr: number;
  dueAmountInr: number;
} {
  let gross = 0;
  let discountTotalInr = 0;
  for (const line of lines) {
    const raw = round2(line.qty * line.rateInr);
    const disc = round2(raw * (Math.max(0, Math.min(100, line.discountPct)) / 100));
    gross += raw;
    discountTotalInr += disc;
  }
  const subtotalInr = round2(gross - discountTotalInr);
  const taxAmountInr = round2(subtotalInr * (Math.max(0, taxRatePct) / 100));
  const grandTotalInr = round2(subtotalInr + taxAmountInr + Math.max(0, extraChargesInr));
  const dueAmountInr = round2(Math.max(0, grandTotalInr - Math.max(0, paidAmountInr)));
  return { subtotalInr, discountTotalInr, taxAmountInr, grandTotalInr, dueAmountInr };
}

export function formatInr(amount: number): string {
  const safe = Number.isFinite(amount) ? amount : 0;
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 2,
    minimumFractionDigits: 0,
  }).format(safe);
}

export function formatWeight(kg: number): string {
  const safe = Number.isFinite(kg) ? kg : 0;
  return `${new Intl.NumberFormat('en-IN', { maximumFractionDigits: 2 }).format(safe)} kg`;
}

export function isDateOverdue(isoDate: string, todayIso?: string): boolean {
  if (!isoDate) return false;
  const ref = todayIso ? new Date(todayIso) : new Date();
  const refDay = new Date(ref.getFullYear(), ref.getMonth(), ref.getDate()).getTime();
  const target = new Date(isoDate);
  const targetDay = new Date(target.getFullYear(), target.getMonth(), target.getDate()).getTime();
  return targetDay < refDay;
}

export function generateId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 7).toUpperCase();
  return `${prefix}-${Date.now().toString(36).toUpperCase()}-${rand}`;
}
