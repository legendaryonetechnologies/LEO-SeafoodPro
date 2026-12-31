import { describe, expect, it } from 'vitest';
import {
  computeAccountTotals,
  computeBatchYield,
  computeGradingVariance,
  convertToKg,
  getAvailableGradingWeightKg,
  getAvailablePackWeightKg,
} from '@/domain/calculations';
import { hasPermission } from '@/domain/permissions';
import { createSeedState } from '@/data/seedData';
import { LocalStorageRepository } from '@/services/storageRepository';

describe('LEO SeafoodPro domain calculations', () => {
  it('converts units to kg accurately', () => {
    expect(convertToKg(500, 'kg')).toBe(500);
    expect(convertToKg(2500, 'g')).toBe(2.5);
    expect(convertToKg(1.25, 'MT')).toBe(1250);
    expect(convertToKg(10, 'crates')).toBe(200);
  });

  it('reconciles grading variance', () => {
    expect(computeGradingVariance(1200, 1150, 50)).toBe(0);
    expect(computeGradingVariance(500, 480, 30)).toBe(-10);
  });

  it('computes processing batch yield and loss', () => {
    const res = computeBatchYield(900, 720);
    expect(res.recordedLossKg).toBe(180);
    expect(res.recordedYieldPct).toBe(80);
  });

  it('blocks allocation of quarantined grading lots', () => {
    const seed = createSeedState();
    const quarantined = seed.lotGradings.find((g) => g.holdStatus);
    expect(quarantined).toBeDefined();
    expect(getAvailableGradingWeightKg(quarantined!, seed.processingBatches)).toBe(0);
  });

  it('computes remaining released pack weight accurately', () => {
    const seed = createSeedState();
    const pack = seed.qualityPacks.find((p) => p.id === 'qpk-001')!;
    // 720 kg total - 500 kg (ord-001) - 100 kg (ord-004) = 120 kg remaining
    expect(getAvailablePackWeightKg(pack, seed.buyerOrders)).toBe(120);
  });

  it('computes account invoice totals with discount, tax, and dues', () => {
    const totals = computeAccountTotals(
      [
        {
          id: 'l1',
          description: 'Shrimp',
          qty: 100,
          unit: 'kg',
          rateInr: 500,
          discountPct: 10,
          lineTotalInr: 45000,
        },
      ],
      5,
      1000,
      20000
    );
    expect(totals.subtotalInr).toBe(45000);
    expect(totals.discountTotalInr).toBe(5000);
    expect(totals.taxAmountInr).toBe(2250);
    expect(totals.grandTotalInr).toBe(48250);
    expect(totals.dueAmountInr).toBe(28250);
  });

  it('enforces demo role permissions matrix', () => {
    expect(hasPermission('super_admin', 'settings', 'configure')).toBe(true);
    expect(hasPermission('intake_clerk', 'receiving', 'create')).toBe(true);
    expect(hasPermission('intake_clerk', 'quality', 'approve')).toBe(false);
    expect(hasPermission('employee', 'accounts', 'view')).toBe(false);
    expect(hasPermission('quality_reviewer', 'quality', 'approve')).toBe(true);
  });

  it('validates backup JSON and rejects corrupted references', () => {
    const repo = new LocalStorageRepository();
    const seed = createSeedState();
    const good = repo.validateBackup(JSON.stringify(seed));
    expect(good.ok).toBe(true);

    const bad = JSON.parse(JSON.stringify(seed));
    bad.lotGradings[0].receivingLotId = 'NON_EXISTENT_LOT';
    const fail = repo.validateBackup(JSON.stringify(bad));
    expect(fail.ok).toBe(false);
  });
});
