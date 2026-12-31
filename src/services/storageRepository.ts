import type { AppStateSnapshot } from '@/types/domain';
import { createSeedState, SCHEMA_VERSION } from '@/data/seedData';

const STORAGE_KEY = 'leo-seafoodpro:state:v1';
const SESSION_KEY = 'leo-seafoodpro:session:v1';

export interface SessionPrefs {
  activeRole: string;
  activeBranchId: string; // 'ALL' or branch.id
  sidebarCollapsed: boolean;
}

/**
 * Abstraction interface so a real REST/GraphQL/SQL backend adapter can replace
 * LocalStorageAdapter later without rewriting feature modules.
 */
export interface StateRepository {
  loadState(): AppStateSnapshot;
  saveState(state: AppStateSnapshot): void;
  resetState(): AppStateSnapshot;
  validateBackup(rawJson: string): { ok: true; state: AppStateSnapshot } | { ok: false; error: string };
}

export class LocalStorageRepository implements StateRepository {
  loadState(): AppStateSnapshot {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) {
        const seed = createSeedState();
        this.saveState(seed);
        return seed;
      }
      const parsed = JSON.parse(raw) as Partial<AppStateSnapshot>;
      if (!parsed || typeof parsed !== 'object' || !Array.isArray(parsed.receivingLots)) {
        const seed = createSeedState();
        this.saveState(seed);
        return seed;
      }
      // Preserve user edits across reloads; backfill any missing top-level arrays safely
      const seed = createSeedState();
      return {
        ...seed,
        ...parsed,
        schemaVersion: SCHEMA_VERSION,
        settings: { ...seed.settings, ...(parsed.settings ?? {}) },
      };
    } catch {
      const seed = createSeedState();
      this.saveState(seed);
      return seed;
    }
  }

  saveState(state: AppStateSnapshot): void {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch (err) {
      console.error('LEO SeafoodPro: failed to persist local state', err);
    }
  }

  resetState(): AppStateSnapshot {
    const seed = createSeedState();
    this.saveState(seed);
    return seed;
  }

  validateBackup(rawJson: string): { ok: true; state: AppStateSnapshot } | { ok: false; error: string } {
    try {
      const parsed = JSON.parse(rawJson) as Partial<AppStateSnapshot>;
      if (!parsed || typeof parsed !== 'object') {
        return { ok: false, error: 'Backup file must contain a JSON object.' };
      }
      const requiredArrays: (keyof AppStateSnapshot)[] = [
        'branches',
        'suppliers',
        'buyers',
        'receivingLots',
        'lotGradings',
        'processingBatches',
        'qualityPacks',
        'buyerOrders',
        'accounts',
      ];
      for (const key of requiredArrays) {
        if (!Array.isArray(parsed[key])) {
          return { ok: false, error: `Missing or invalid collection: "${key}".` };
        }
      }
      if (!parsed.settings || typeof parsed.settings !== 'object') {
        return { ok: false, error: 'Missing settings object in backup.' };
      }

      // Relationship integrity checks
      const branchIds = new Set((parsed.branches ?? []).map((b) => b.id));
      const lotIds = new Set((parsed.receivingLots ?? []).map((l) => l.id));
      const batchIds = new Set((parsed.processingBatches ?? []).map((b) => b.id));
      const packIds = new Set((parsed.qualityPacks ?? []).map((p) => p.id));

      for (const lot of parsed.receivingLots ?? []) {
        if (!branchIds.has(lot.branchId)) {
          return { ok: false, error: `Receiving lot ${lot.refCode} references unknown branch "${lot.branchId}".` };
        }
      }
      for (const grd of parsed.lotGradings ?? []) {
        if (!lotIds.has(grd.receivingLotId)) {
          return { ok: false, error: `Grading ${grd.refCode} references missing receiving lot "${grd.receivingLotId}".` };
        }
      }
      for (const pack of parsed.qualityPacks ?? []) {
        if (!batchIds.has(pack.batchId)) {
          return { ok: false, error: `Quality pack ${pack.refCode} references missing batch "${pack.batchId}".` };
        }
      }
      for (const ord of parsed.buyerOrders ?? []) {
        for (const line of ord.lines ?? []) {
          if (!packIds.has(line.qualityPackId)) {
            return { ok: false, error: `Order ${ord.refCode} references missing pack "${line.qualityPackId}".` };
          }
        }
      }

      const seed = createSeedState();
      return {
        ok: true,
        state: {
          ...seed,
          ...parsed,
          schemaVersion: SCHEMA_VERSION,
          settings: { ...seed.settings, ...parsed.settings },
          lastUpdatedAt: new Date().toISOString(),
        },
      };
    } catch (err) {
      return {
        ok: false,
        error: err instanceof Error ? `Invalid JSON: ${err.message}` : 'Unable to parse backup JSON.',
      };
    }
  }
}

export const stateRepository: StateRepository = new LocalStorageRepository();

export function loadSessionPrefs(): SessionPrefs {
  try {
    const raw = localStorage.getItem(SESSION_KEY);
    if (!raw) {
      return { activeRole: 'super_admin', activeBranchId: 'ALL', sidebarCollapsed: false };
    }
    const parsed = JSON.parse(raw) as Partial<SessionPrefs>;
    return {
      activeRole: parsed.activeRole ?? 'super_admin',
      activeBranchId: parsed.activeBranchId ?? 'ALL',
      sidebarCollapsed: Boolean(parsed.sidebarCollapsed),
    };
  } catch {
    return { activeRole: 'super_admin', activeBranchId: 'ALL', sidebarCollapsed: false };
  }
}

export function saveSessionPrefs(prefs: SessionPrefs): void {
  try {
    localStorage.setItem(SESSION_KEY, JSON.stringify(prefs));
  } catch {
    // ignore storage errors
  }
}
