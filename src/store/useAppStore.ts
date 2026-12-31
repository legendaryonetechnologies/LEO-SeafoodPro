import { create } from 'zustand';
import type {
  AccountLineItem,
  AccountRecord,
  AppSettings,
  AppStateSnapshot,
  AuditLogEntry,
  BatchStage,
  Branch,
  Buyer,
  BuyerOrder,
  CommunicationDraft,
  LotGrade,
  LotGrading,
  ModuleKey,
  ProcessingBatch,
  QualityPackRecord,
  ReceivingLot,
  ReleaseStatus,
  RoleId,
  StockMovement,
  Supplier,
  WeightUnit,
} from '@/types/domain';
import {
  computeAccountTotals,
  computeBatchYield,
  computeGradingVariance,
  convertToKg,
  generateId,
  getAvailableGradingWeightKg,
  getAvailablePackWeightKg,
  round2,
} from '@/domain/calculations';
import { getRoleDefinition, hasPermission } from '@/domain/permissions';
import {
  loadSessionPrefs,
  saveSessionPrefs,
  stateRepository,
} from '@/services/storageRepository';

type ActionResult<T = void> = { ok: true; data: T } | { ok: false; error: string };

interface AppStore {
  data: AppStateSnapshot;
  activeRole: RoleId;
  activeBranchId: string; // 'ALL' or branch.id
  sidebarCollapsed: boolean;

  setRole: (role: RoleId) => void;
  setActiveBranch: (branchId: string) => void;
  toggleSidebar: () => void;
  toggleTheme: () => void;

  // Receiving
  addReceivingLot: (input: {
    branchId: string;
    supplierId: string;
    speciesLabel: string;
    lotNumber: string;
    enteredQty: number;
    enteredUnit: WeightUnit;
    receivedAt: string;
    recordedTempLabel: string;
    recordedConditionNote: string;
    grade: LotGrade;
    unitCostInr: number;
  }) => ActionResult<ReceivingLot>;
  updateReceivingLot: (id: string, patch: Partial<ReceivingLot>) => ActionResult;
  archiveReceivingLot: (id: string, reason: string) => ActionResult;
  restoreReceivingLot: (id: string) => ActionResult;

  // Grading
  upsertLotGrading: (input: {
    receivingLotId: string;
    grade: LotGrade;
    acceptedWeightKg: number;
    rejectedWeightKg: number;
    coldLocation: string;
    holdStatus: boolean;
    holdReason?: string;
    expiryAsEntered: string;
    reviewNote: string;
    reviewedBy: string;
  }) => ActionResult<LotGrading>;
  toggleQuarantineGrading: (id: string, hold: boolean, reason: string) => ActionResult;

  // Processing
  addProcessingBatch: (input: {
    branchId: string;
    batchCode: string;
    inputs: { lotGradingId: string; allocatedWeightKg: number }[];
    outputProductLabel: string;
    outputGrade: LotGrade;
    outputWeightKg: number;
    operatorName: string;
    processDate: string;
    stage: BatchStage;
    notes?: string;
  }) => ActionResult<ProcessingBatch>;
  updateBatchStage: (id: string, stage: BatchStage, outputWeightKg?: number) => ActionResult;
  reverseProcessingBatch: (id: string, reason: string) => ActionResult;

  // Quality & Packing
  addQualityPack: (input: {
    batchId: string;
    recordedInspectionResult: QualityPackRecord['recordedInspectionResult'];
    inspectionSummaryNote: string;
    reviewerName: string;
    acceptedQtyKg: number;
    packSizeKg: number;
    packLotId: string;
    expiryLabel: string;
    releaseStatus: ReleaseStatus;
  }) => ActionResult<QualityPackRecord>;
  reviewQualityPack: (
    id: string,
    decision: ReleaseStatus,
    inspectionResult: QualityPackRecord['recordedInspectionResult'],
    note: string,
    reviewer: string
  ) => ActionResult;

  // Buyer Orders & Dispatch
  addBuyerOrder: (input: {
    branchId: string;
    buyerId: string;
    orderNumber: string;
    requestedDate: string;
    notes?: string;
    lines: { qualityPackId: string; packCount: number; ratePerKgInr: number }[];
  }) => ActionResult<BuyerOrder>;
  dispatchBuyerOrder: (id: string, dispatchRef: string) => ActionResult;
  recordOrderReturn: (id: string, returnedWeightKg: number, reason: string) => ActionResult;
  markOrderDelivered: (id: string) => ActionResult;
  cancelBuyerOrder: (id: string, reason: string) => ActionResult;

  // Accounts
  addAccountRecord: (input: {
    branchId: string;
    entryType: AccountRecord['entryType'];
    partyName: string;
    linkedRefCode: string;
    linkedReceivingLotId?: string;
    linkedOrderId?: string;
    linkedBatchId?: string;
    periodLabel: string;
    issueDate: string;
    dueDate: string;
    taxLabel: string;
    taxRatePct: number;
    extraChargesInr: number;
    paidAmountInr: number;
    estimatedBatchCostInr?: number;
    notes?: string;
    gstinSnapshot?: string;
    lines: AccountLineItem[];
  }) => ActionResult<AccountRecord>;
  recordAccountPayment: (id: string, amountInr: number) => ActionResult;
  voidAccountRecord: (id: string, reason: string) => ActionResult;

  // Communications
  addCommunicationDraft: (input: {
    branchId: string;
    channel: CommunicationDraft['channel'];
    eventType: string;
    recipientAlias: string;
    linkedRef: string;
    message: string;
  }) => ActionResult<CommunicationDraft>;
  updateCommunicationStatus: (
    id: string,
    status: CommunicationDraft['status'],
    message?: string
  ) => ActionResult;
  deleteCommunicationDraft: (id: string) => ActionResult;

  // Master data & Settings
  updateSettings: (patch: Partial<AppSettings>) => ActionResult;
  addBranch: (branch: Omit<Branch, 'id'>) => ActionResult<Branch>;
  addSupplier: (supplier: Omit<Supplier, 'id'>) => ActionResult<Supplier>;
  addBuyer: (buyer: Omit<Buyer, 'id'>) => ActionResult<Buyer>;

  // Backup / Reset
  restoreFromBackup: (rawJson: string) => ActionResult;
  resetDemoData: () => void;
}

const initialSession = loadSessionPrefs();
const initialData = stateRepository.loadState();

function persist(data: AppStateSnapshot): AppStateSnapshot {
  const next = { ...data, lastUpdatedAt: new Date().toISOString() };
  stateRepository.saveState(next);
  return next;
}

function makeAudit(
  branchId: string,
  role: RoleId,
  module: ModuleKey,
  action: string,
  entityRef: string,
  summary: string
): AuditLogEntry {
  const def = getRoleDefinition(role);
  return {
    id: generateId('AUD'),
    timestamp: new Date().toISOString(),
    branchId,
    actorRole: role,
    actorName: def.defaultName,
    module,
    action,
    entityRef,
    summary,
  };
}

function makeMovement(
  m: Omit<StockMovement, 'id' | 'timestamp'>
): StockMovement {
  return {
    ...m,
    id: generateId('MV'),
    timestamp: new Date().toISOString(),
  };
}

function nextRef(prefix: string, branchCode: string, existingCount: number): string {
  const num = String(existingCount + 1).padStart(3, '0');
  const year = new Date().getFullYear();
  return `${prefix}-${branchCode}-${year}-${num}`;
}

export const useAppStore = create<AppStore>((set, get) => ({
  data: initialData,
  activeRole: (initialSession.activeRole as RoleId) || 'super_admin',
  activeBranchId: initialSession.activeBranchId || 'ALL',
  sidebarCollapsed: initialSession.sidebarCollapsed,

  setRole: (role) => {
    set({ activeRole: role });
    saveSessionPrefs({
      activeRole: role,
      activeBranchId: get().activeBranchId,
      sidebarCollapsed: get().sidebarCollapsed,
    });
  },

  setActiveBranch: (branchId) => {
    set({ activeBranchId: branchId });
    saveSessionPrefs({
      activeRole: get().activeRole,
      activeBranchId: branchId,
      sidebarCollapsed: get().sidebarCollapsed,
    });
  },

  toggleSidebar: () => {
    const next = !get().sidebarCollapsed;
    set({ sidebarCollapsed: next });
    saveSessionPrefs({
      activeRole: get().activeRole,
      activeBranchId: get().activeBranchId,
      sidebarCollapsed: next,
    });
  },

  toggleTheme: () => {
    const current = get().data.settings.theme;
    const nextTheme = current === 'dark' ? 'light' : 'dark';
    const next = persist({
      ...get().data,
      settings: { ...get().data.settings, theme: nextTheme },
    });
    set({ data: next });
  },

  addReceivingLot: (input) => {
    const { activeRole, data } = get();
    if (!hasPermission(activeRole, 'receiving', 'create')) {
      return { ok: false, error: 'Current demo role cannot create receiving lots.' };
    }
    const supplier = data.suppliers.find((s) => s.id === input.supplierId);
    const branch = data.branches.find((b) => b.id === input.branchId);
    if (!supplier || !branch) {
      return { ok: false, error: 'Valid supplier and branch are required.' };
    }
    const dup = data.receivingLots.some(
      (l) => !l.archived && l.lotNumber.toLowerCase() === input.lotNumber.trim().toLowerCase()
    );
    if (dup) {
      return { ok: false, error: `Lot number "${input.lotNumber}" already exists.` };
    }
    const receivedWeightKg = convertToKg(input.enteredQty, input.enteredUnit);
    const totalCostInr = round2(receivedWeightKg * input.unitCostInr);
    const refCode = nextRef(
      data.settings.numberingPrefixLot || 'LOT',
      branch.code,
      data.receivingLots.filter((l) => l.branchId === branch.id).length
    );
    const now = new Date().toISOString();
    const record: ReceivingLot = {
      id: generateId('LOT'),
      refCode,
      branchId: branch.id,
      supplierId: supplier.id,
      supplierAlias: supplier.alias,
      speciesLabel: input.speciesLabel.trim(),
      lotNumber: input.lotNumber.trim(),
      receivedWeightKg,
      enteredQty: input.enteredQty,
      enteredUnit: input.enteredUnit,
      receivedAt: input.receivedAt,
      recordedTempLabel: input.recordedTempLabel.trim(),
      recordedConditionNote: input.recordedConditionNote.trim(),
      grade: input.grade,
      unitCostInr: input.unitCostInr,
      totalCostInr,
      status: input.grade === 'Pending' ? 'Pending Grading' : 'Received',
      archived: false,
      createdAt: now,
      updatedAt: now,
      createdByRole: activeRole,
    };

    const next = persist({
      ...data,
      receivingLots: [record, ...data.receivingLots],
      stockMovements: [
        makeMovement({
          branchId: branch.id,
          movementType: 'RECEIPT',
          refCode,
          entityType: 'receiving',
          entityId: record.id,
          label: `${record.speciesLabel} received`,
          quantityKg: receivedWeightKg,
          location: 'Intake Dock',
          actorRole: activeRole,
          note: `Entered ${input.enteredQty} ${input.enteredUnit} (${receivedWeightKg} kg).`,
        }),
        ...data.stockMovements,
      ],
      auditLogs: [
        makeAudit(
          branch.id,
          activeRole,
          'receiving',
          'CREATE',
          refCode,
          `Recorded lot ${record.lotNumber} (${receivedWeightKg} kg) from ${supplier.alias}.`
        ),
        ...data.auditLogs,
      ],
    });
    set({ data: next });
    return { ok: true, data: record };
  },

  updateReceivingLot: (id, patch) => {
    const { activeRole, data } = get();
    if (!hasPermission(activeRole, 'receiving', 'edit')) {
      return { ok: false, error: 'Current demo role cannot edit receiving lots.' };
    }
    const existing = data.receivingLots.find((l) => l.id === id);
    if (!existing) return { ok: false, error: 'Lot not found.' };
    const updated: ReceivingLot = {
      ...existing,
      ...patch,
      updatedAt: new Date().toISOString(),
    };
    const next = persist({
      ...data,
      receivingLots: data.receivingLots.map((l) => (l.id === id ? updated : l)),
      auditLogs: [
        makeAudit(
          existing.branchId,
          activeRole,
          'receiving',
          'UPDATE',
          existing.refCode,
          `Updated receiving lot ${existing.refCode}.`
        ),
        ...data.auditLogs,
      ],
    });
    set({ data: next });
    return { ok: true, data: undefined };
  },

  archiveReceivingLot: (id, reason) => {
    const { activeRole, data } = get();
    if (!hasPermission(activeRole, 'receiving', 'archive')) {
      return { ok: false, error: 'Current demo role cannot archive receiving lots.' };
    }
    const existing = data.receivingLots.find((l) => l.id === id);
    if (!existing) return { ok: false, error: 'Lot not found.' };
    const linkedGrading = data.lotGradings.some((g) => g.receivingLotId === id && !g.archived);
    if (linkedGrading) {
      return {
        ok: false,
        error: 'Cannot archive lot while active grading records reference it.',
      };
    }
    const next = persist({
      ...data,
      receivingLots: data.receivingLots.map((l) =>
        l.id === id
          ? { ...l, archived: true, status: 'Archived', archiveReason: reason, updatedAt: new Date().toISOString() }
          : l
      ),
      auditLogs: [
        makeAudit(existing.branchId, activeRole, 'receiving', 'ARCHIVE', existing.refCode, `Archived: ${reason}`),
        ...data.auditLogs,
      ],
    });
    set({ data: next });
    return { ok: true, data: undefined };
  },

  restoreReceivingLot: (id) => {
    const { activeRole, data } = get();
    if (!hasPermission(activeRole, 'receiving', 'archive')) {
      return { ok: false, error: 'Insufficient role privilege.' };
    }
    const existing = data.receivingLots.find((l) => l.id === id);
    if (!existing) return { ok: false, error: 'Lot not found.' };
    const next = persist({
      ...data,
      receivingLots: data.receivingLots.map((l) =>
        l.id === id
          ? { ...l, archived: false, status: 'Received', updatedAt: new Date().toISOString() }
          : l
      ),
      auditLogs: [
        makeAudit(existing.branchId, activeRole, 'receiving', 'RESTORE', existing.refCode, 'Restored archived lot.'),
        ...data.auditLogs,
      ],
    });
    set({ data: next });
    return { ok: true, data: undefined };
  },

  upsertLotGrading: (input) => {
    const { activeRole, data } = get();
    if (!hasPermission(activeRole, 'grading', 'create') && !hasPermission(activeRole, 'grading', 'edit')) {
      return { ok: false, error: 'Current demo role cannot record grading.' };
    }
    const lot = data.receivingLots.find((l) => l.id === input.receivingLotId);
    if (!lot) return { ok: false, error: 'Selected receiving lot not found.' };

    const varianceKg = computeGradingVariance(
      lot.receivedWeightKg,
      input.acceptedWeightKg,
      input.rejectedWeightKg
    );
    if (varianceKg < -0.01) {
      return {
        ok: false,
        error: `Accepted (${input.acceptedWeightKg} kg) + Rejected (${input.rejectedWeightKg} kg) exceeds received (${lot.receivedWeightKg} kg).`,
      };
    }

    const existing = data.lotGradings.find((g) => g.receivingLotId === lot.id && !g.archived);
    const now = new Date().toISOString();
    const status = input.holdStatus
      ? 'Quarantined'
      : input.rejectedWeightKg > 0
      ? 'Partially Accepted'
      : 'Accepted';

    const record: LotGrading = existing
      ? {
          ...existing,
          grade: input.grade,
          acceptedWeightKg: input.acceptedWeightKg,
          rejectedWeightKg: input.rejectedWeightKg,
          varianceKg,
          coldLocation: input.coldLocation,
          holdStatus: input.holdStatus,
          holdReason: input.holdReason,
          expiryAsEntered: input.expiryAsEntered,
          reviewNote: input.reviewNote,
          reviewedBy: input.reviewedBy,
          status,
          updatedAt: now,
        }
      : {
          id: generateId('GRD'),
          refCode: `GRD-${new Date().getFullYear()}-${String(data.lotGradings.length + 1).padStart(3, '0')}`,
          branchId: lot.branchId,
          receivingLotId: lot.id,
          lotRefCode: lot.refCode,
          speciesLabel: lot.speciesLabel,
          grade: input.grade,
          totalReceivedKg: lot.receivedWeightKg,
          acceptedWeightKg: input.acceptedWeightKg,
          rejectedWeightKg: input.rejectedWeightKg,
          varianceKg,
          coldLocation: input.coldLocation,
          holdStatus: input.holdStatus,
          holdReason: input.holdReason,
          expiryAsEntered: input.expiryAsEntered,
          reviewNote: input.reviewNote,
          reviewedBy: input.reviewedBy,
          status,
          archived: false,
          createdAt: now,
          updatedAt: now,
        };

    const nextGradings = existing
      ? data.lotGradings.map((g) => (g.id === existing.id ? record : g))
      : [record, ...data.lotGradings];

    const nextLots = data.receivingLots.map((l) =>
      l.id === lot.id
        ? {
            ...l,
            grade: input.grade,
            status: (input.holdStatus ? 'Held' : 'Graded') as ReceivingLot['status'],
            updatedAt: now,
          }
        : l
    );

    const next = persist({
      ...data,
      lotGradings: nextGradings,
      receivingLots: nextLots,
      stockMovements: [
        makeMovement({
          branchId: lot.branchId,
          movementType: input.holdStatus ? 'HOLD' : 'GRADE_ACCEPT',
          refCode: record.refCode,
          entityType: 'grading',
          entityId: record.id,
          label: `${lot.speciesLabel} — ${status}`,
          quantityKg: input.acceptedWeightKg,
          location: input.coldLocation,
          actorRole: activeRole,
          note: `Accepted ${input.acceptedWeightKg} kg, Rejected ${input.rejectedWeightKg} kg.`,
        }),
        ...data.stockMovements,
      ],
      auditLogs: [
        makeAudit(
          lot.branchId,
          activeRole,
          'grading',
          existing ? 'UPDATE' : 'CREATE',
          record.refCode,
          `Graded ${lot.refCode}: ${input.acceptedWeightKg} kg accepted, ${input.rejectedWeightKg} kg rejected (${status}).`
        ),
        ...data.auditLogs,
      ],
    });
    set({ data: next });
    return { ok: true, data: record };
  },

  toggleQuarantineGrading: (id, hold, reason) => {
    const { activeRole, data } = get();
    if (!hasPermission(activeRole, 'grading', 'review') && !hasPermission(activeRole, 'grading', 'edit')) {
      return { ok: false, error: 'Current demo role cannot update quarantine status.' };
    }
    const existing = data.lotGradings.find((g) => g.id === id);
    if (!existing) return { ok: false, error: 'Grading record not found.' };
    const status = hold
      ? 'Quarantined'
      : existing.rejectedWeightKg > 0
      ? 'Partially Accepted'
      : 'Accepted';
    const next = persist({
      ...data,
      lotGradings: data.lotGradings.map((g) =>
        g.id === id
          ? {
              ...g,
              holdStatus: hold,
              holdReason: hold ? reason : undefined,
              coldLocation: hold ? 'Quarantine Cage Q-01' : g.coldLocation,
              status,
              updatedAt: new Date().toISOString(),
            }
          : g
      ),
      receivingLots: data.receivingLots.map((l) =>
        l.id === existing.receivingLotId
          ? { ...l, status: hold ? 'Held' : 'Graded', updatedAt: new Date().toISOString() }
          : l
      ),
      stockMovements: [
        makeMovement({
          branchId: existing.branchId,
          movementType: hold ? 'HOLD' : 'RELEASE_HOLD',
          refCode: existing.refCode,
          entityType: 'grading',
          entityId: existing.id,
          label: hold ? 'Placed on manual quarantine' : 'Released from manual hold',
          quantityKg: existing.acceptedWeightKg,
          location: hold ? 'Quarantine Cage Q-01' : existing.coldLocation,
          actorRole: activeRole,
          note: reason,
        }),
        ...data.stockMovements,
      ],
      auditLogs: [
        makeAudit(
          existing.branchId,
          activeRole,
          'grading',
          hold ? 'HOLD' : 'RELEASE_HOLD',
          existing.refCode,
          reason
        ),
        ...data.auditLogs,
      ],
    });
    set({ data: next });
    return { ok: true, data: undefined };
  },

  addProcessingBatch: (input) => {
    const { activeRole, data } = get();
    if (!hasPermission(activeRole, 'processing', 'create')) {
      return { ok: false, error: 'Current demo role cannot create processing batches.' };
    }
    const branch = data.branches.find((b) => b.id === input.branchId);
    if (!branch) return { ok: false, error: 'Branch not found.' };
    const dup = data.processingBatches.some(
      (b) => !b.archived && b.batchCode.toLowerCase() === input.batchCode.trim().toLowerCase()
    );
    if (dup) {
      return { ok: false, error: `Batch code "${input.batchCode}" already exists.` };
    }

    const resolvedInputs = [];
    for (const line of input.inputs) {
      const grd = data.lotGradings.find((g) => g.id === line.lotGradingId);
      if (!grd) return { ok: false, error: 'Referenced grading lot does not exist.' };
      if (grd.holdStatus || grd.status === 'Quarantined') {
        return { ok: false, error: `Lot ${grd.refCode} is on quarantine hold and cannot be allocated.` };
      }
      const avail = getAvailableGradingWeightKg(grd, data.processingBatches);
      if (line.allocatedWeightKg > avail + 0.01) {
        return {
          ok: false,
          error: `Cannot allocate ${line.allocatedWeightKg} kg from ${grd.refCode}; only ${avail} kg available.`,
        };
      }
      resolvedInputs.push({
        lotGradingId: grd.id,
        receivingLotId: grd.receivingLotId,
        lotRefCode: grd.lotRefCode,
        speciesLabel: grd.speciesLabel,
        allocatedWeightKg: round2(line.allocatedWeightKg),
      });
    }

    const totalInputWeightKg = round2(resolvedInputs.reduce((s, i) => s + i.allocatedWeightKg, 0));
    if (input.outputWeightKg > totalInputWeightKg + 0.01) {
      return { ok: false, error: 'Output weight cannot exceed total input weight.' };
    }
    const { recordedLossKg, recordedYieldPct } = computeBatchYield(totalInputWeightKg, input.outputWeightKg);
    const refCode = nextRef(
      data.settings.numberingPrefixBatch || 'BCH',
      branch.code,
      data.processingBatches.filter((b) => b.branchId === branch.id).length
    );
    const now = new Date().toISOString();
    const record: ProcessingBatch = {
      id: generateId('BCH'),
      refCode,
      branchId: branch.id,
      batchCode: input.batchCode.trim(),
      inputs: resolvedInputs,
      totalInputWeightKg,
      outputProductLabel: input.outputProductLabel,
      outputGrade: input.outputGrade,
      outputWeightKg: round2(input.outputWeightKg),
      recordedLossKg,
      recordedYieldPct,
      operatorName: input.operatorName.trim(),
      processDate: input.processDate,
      stage: input.stage,
      notes: input.notes?.trim() ?? '',
      archived: false,
      createdAt: now,
      updatedAt: now,
    };

    const next = persist({
      ...data,
      processingBatches: [record, ...data.processingBatches],
      stockMovements: [
        makeMovement({
          branchId: branch.id,
          movementType: 'BATCH_INPUT',
          refCode,
          entityType: 'processing',
          entityId: record.id,
          label: `Batch input ${record.batchCode}`,
          quantityKg: -totalInputWeightKg,
          location: 'Processing Floor',
          actorRole: activeRole,
          note: `${resolvedInputs.length} lot(s) allocated.`,
        }),
        ...(record.outputWeightKg > 0
          ? [
              makeMovement({
                branchId: branch.id,
                movementType: 'BATCH_OUTPUT',
                refCode,
                entityType: 'processing',
                entityId: record.id,
                label: `${record.outputProductLabel} output`,
                quantityKg: record.outputWeightKg,
                location: 'Packing Staging',
                actorRole: activeRole,
                note: `Recorded loss ${recordedLossKg} kg (${recordedYieldPct}% yield).`,
              }),
            ]
          : []),
        ...data.stockMovements,
      ],
      auditLogs: [
        makeAudit(
          branch.id,
          activeRole,
          'processing',
          'CREATE',
          refCode,
          `Created batch ${record.batchCode} (${totalInputWeightKg} kg in -> ${record.outputWeightKg} kg out, ${recordedYieldPct}% yield).`
        ),
        ...data.auditLogs,
      ],
    });
    set({ data: next });
    return { ok: true, data: record };
  },

  updateBatchStage: (id, stage, outputWeightKg) => {
    const { activeRole, data } = get();
    if (!hasPermission(activeRole, 'processing', 'edit')) {
      return { ok: false, error: 'Current demo role cannot update batch stage.' };
    }
    const existing = data.processingBatches.find((b) => b.id === id);
    if (!existing) return { ok: false, error: 'Batch not found.' };
    const newOut = outputWeightKg !== undefined ? round2(outputWeightKg) : existing.outputWeightKg;
    if (newOut > existing.totalInputWeightKg + 0.01) {
      return { ok: false, error: 'Output weight cannot exceed input weight.' };
    }
    const { recordedLossKg, recordedYieldPct } = computeBatchYield(existing.totalInputWeightKg, newOut);
    const next = persist({
      ...data,
      processingBatches: data.processingBatches.map((b) =>
        b.id === id
          ? {
              ...b,
              stage,
              outputWeightKg: newOut,
              recordedLossKg,
              recordedYieldPct,
              updatedAt: new Date().toISOString(),
            }
          : b
      ),
      auditLogs: [
        makeAudit(
          existing.branchId,
          activeRole,
          'processing',
          'STAGE_UPDATE',
          existing.refCode,
          `Updated stage to ${stage} (output ${newOut} kg, yield ${recordedYieldPct}%).`
        ),
        ...data.auditLogs,
      ],
    });
    set({ data: next });
    return { ok: true, data: undefined };
  },

  reverseProcessingBatch: (id, reason) => {
    const { activeRole, data } = get();
    if (!hasPermission(activeRole, 'processing', 'approve') && !hasPermission(activeRole, 'processing', 'edit')) {
      return { ok: false, error: 'Insufficient role privilege to reverse a batch.' };
    }
    const existing = data.processingBatches.find((b) => b.id === id);
    if (!existing) return { ok: false, error: 'Batch not found.' };
    const hasReleasedPack = data.qualityPacks.some(
      (p) => p.batchId === id && p.releaseStatus === 'Released' && !p.archived
    );
    if (hasReleasedPack) {
      return { ok: false, error: 'Cannot reverse batch with released quality packs.' };
    }
    const next = persist({
      ...data,
      processingBatches: data.processingBatches.map((b) =>
        b.id === id
          ? { ...b, stage: 'Reversed', notes: `${b.notes}\n[REVERSED]: ${reason}`.trim(), updatedAt: new Date().toISOString() }
          : b
      ),
      stockMovements: [
        makeMovement({
          branchId: existing.branchId,
          movementType: 'REVERSAL',
          refCode: existing.refCode,
          entityType: 'processing',
          entityId: existing.id,
          label: `Batch reversed: ${existing.batchCode}`,
          quantityKg: existing.totalInputWeightKg,
          location: 'Cold Store',
          actorRole: activeRole,
          note: reason,
        }),
        ...data.stockMovements,
      ],
      auditLogs: [
        makeAudit(existing.branchId, activeRole, 'processing', 'REVERSE', existing.refCode, reason),
        ...data.auditLogs,
      ],
    });
    set({ data: next });
    return { ok: true, data: undefined };
  },

  addQualityPack: (input) => {
    const { activeRole, data } = get();
    if (!hasPermission(activeRole, 'quality', 'create')) {
      return { ok: false, error: 'Current demo role cannot create quality/pack records.' };
    }
    const batch = data.processingBatches.find((b) => b.id === input.batchId);
    if (!batch) return { ok: false, error: 'Processing batch not found.' };
    if (input.acceptedQtyKg > batch.outputWeightKg + 0.01) {
      return {
        ok: false,
        error: `Accepted pack weight (${input.acceptedQtyKg} kg) cannot exceed batch output (${batch.outputWeightKg} kg).`,
      };
    }
    const dupPack = data.qualityPacks.some(
      (p) => !p.archived && p.packLotId.toLowerCase() === input.packLotId.trim().toLowerCase()
    );
    if (dupPack) return { ok: false, error: `Pack/Lot ID "${input.packLotId}" already exists.` };

    const packCount = Math.max(1, Math.floor(input.acceptedQtyKg / input.packSizeKg));
    const now = new Date().toISOString();
    const record: QualityPackRecord = {
      id: generateId('QPK'),
      refCode: `QPK-${new Date().getFullYear()}-${String(data.qualityPacks.length + 1).padStart(3, '0')}`,
      branchId: batch.branchId,
      batchId: batch.id,
      batchRefCode: batch.refCode,
      outputProductLabel: batch.outputProductLabel,
      recordedInspectionResult: input.recordedInspectionResult,
      inspectionSummaryNote: input.inspectionSummaryNote.trim(),
      reviewerName: input.reviewerName.trim(),
      acceptedQtyKg: round2(input.acceptedQtyKg),
      packSizeKg: input.packSizeKg,
      packCount,
      packLotId: input.packLotId.trim(),
      expiryLabel: input.expiryLabel,
      releaseStatus: input.releaseStatus,
      version: 1,
      history: [
        {
          version: 1,
          timestamp: now,
          reviewer: input.reviewerName.trim(),
          decision: input.releaseStatus,
          inspectionNote: input.inspectionSummaryNote.trim(),
          acceptedQtyKg: round2(input.acceptedQtyKg),
        },
      ],
      archived: false,
      createdAt: now,
      updatedAt: now,
    };

    const next = persist({
      ...data,
      qualityPacks: [record, ...data.qualityPacks],
      stockMovements: [
        ...(input.releaseStatus === 'Released'
          ? [
              makeMovement({
                branchId: batch.branchId,
                movementType: 'PACK_RELEASE',
                refCode: record.refCode,
                entityType: 'quality',
                entityId: record.id,
                label: `${record.packLotId} released`,
                quantityKg: record.acceptedQtyKg,
                location: 'Dispatch Dock D-01',
                actorRole: activeRole,
                note: `v1 manual review released ${packCount} packs.`,
              }),
            ]
          : []),
        ...data.stockMovements,
      ],
      auditLogs: [
        makeAudit(
          batch.branchId,
          activeRole,
          'quality',
          'CREATE',
          record.refCode,
          `Created pack record ${record.packLotId} (${record.acceptedQtyKg} kg, ${record.releaseStatus}).`
        ),
        ...data.auditLogs,
      ],
    });
    set({ data: next });
    return { ok: true, data: record };
  },

  reviewQualityPack: (id, decision, inspectionResult, note, reviewer) => {
    const { activeRole, data } = get();
    if (!hasPermission(activeRole, 'quality', 'review') && !hasPermission(activeRole, 'quality', 'approve')) {
      return { ok: false, error: 'Current demo role cannot approve or review quality packs.' };
    }
    const existing = data.qualityPacks.find((p) => p.id === id);
    if (!existing) return { ok: false, error: 'Quality record not found.' };
    const now = new Date().toISOString();
    const nextVersion = existing.version + 1;
    const updated: QualityPackRecord = {
      ...existing,
      releaseStatus: decision,
      recordedInspectionResult: inspectionResult,
      inspectionSummaryNote: note,
      reviewerName: reviewer,
      version: nextVersion,
      history: [
        ...existing.history,
        {
          version: nextVersion,
          timestamp: now,
          reviewer,
          decision,
          inspectionNote: note,
          acceptedQtyKg: existing.acceptedQtyKg,
        },
      ],
      updatedAt: now,
    };

    const next = persist({
      ...data,
      qualityPacks: data.qualityPacks.map((p) => (p.id === id ? updated : p)),
      stockMovements: [
        makeMovement({
          branchId: existing.branchId,
          movementType: decision === 'Released' ? 'PACK_RELEASE' : 'HOLD',
          refCode: existing.refCode,
          entityType: 'quality',
          entityId: existing.id,
          label: `${existing.packLotId} v${nextVersion} -> ${decision}`,
          quantityKg: existing.acceptedQtyKg,
          location: decision === 'Released' ? 'Dispatch Dock D-01' : 'Quarantine Cage Q-01',
          actorRole: activeRole,
          note,
        }),
        ...data.stockMovements,
      ],
      auditLogs: [
        makeAudit(
          existing.branchId,
          activeRole,
          'quality',
          `REVIEW_${decision.toUpperCase()}`,
          existing.refCode,
          `Version ${nextVersion}: ${decision} by ${reviewer}.`
        ),
        ...data.auditLogs,
      ],
    });
    set({ data: next });
    return { ok: true, data: undefined };
  },

  addBuyerOrder: (input) => {
    const { activeRole, data } = get();
    if (!hasPermission(activeRole, 'dispatch', 'create')) {
      return { ok: false, error: 'Current demo role cannot create buyer orders.' };
    }
    const branch = data.branches.find((b) => b.id === input.branchId);
    const buyer = data.buyers.find((b) => b.id === input.buyerId);
    if (!branch || !buyer) return { ok: false, error: 'Valid branch and buyer are required.' };

    const lines = [];
    for (const l of input.lines) {
      const pack = data.qualityPacks.find((p) => p.id === l.qualityPackId);
      if (!pack) return { ok: false, error: 'Selected quality pack not found.' };
      if (pack.releaseStatus !== 'Released') {
        return {
          ok: false,
          error: `Pack ${pack.packLotId} is "${pack.releaseStatus}". Only Released stock can be allocated.`,
        };
      }
      const weightKg = round2(l.packCount * pack.packSizeKg);
      const avail = getAvailablePackWeightKg(pack, data.buyerOrders);
      if (weightKg > avail + 0.01) {
        return {
          ok: false,
          error: `Requested ${weightKg} kg exceeds available released balance (${avail} kg) for ${pack.packLotId}.`,
        };
      }
      lines.push({
        id: generateId('OL'),
        qualityPackId: pack.id,
        packLotId: pack.packLotId,
        productLabel: pack.outputProductLabel,
        packCount: l.packCount,
        packSizeKg: pack.packSizeKg,
        weightKg,
        ratePerKgInr: l.ratePerKgInr,
        amountInr: round2(weightKg * l.ratePerKgInr),
      });
    }

    const totalPackCount = lines.reduce((s, l) => s + l.packCount, 0);
    const totalWeightKg = round2(lines.reduce((s, l) => s + l.weightKg, 0));
    const subtotalInr = round2(lines.reduce((s, l) => s + l.amountInr, 0));
    const avgRate = totalWeightKg > 0 ? round2(subtotalInr / totalWeightKg) : 0;
    const refCode = nextRef(
      data.settings.numberingPrefixOrder || 'ORD',
      branch.code,
      data.buyerOrders.filter((o) => o.branchId === branch.id).length
    );
    const now = new Date().toISOString();
    const record: BuyerOrder = {
      id: generateId('ORD'),
      refCode,
      branchId: branch.id,
      buyerId: buyer.id,
      buyerName: buyer.name,
      orderNumber: input.orderNumber.trim(),
      lines,
      totalPackCount,
      totalWeightKg,
      ratePerKgInr: avgRate,
      subtotalInr,
      requestedDate: input.requestedDate,
      returnedWeightKg: 0,
      status: 'Allocated',
      notes: input.notes?.trim() ?? '',
      archived: false,
      createdAt: now,
      updatedAt: now,
    };

    const next = persist({
      ...data,
      buyerOrders: [record, ...data.buyerOrders],
      auditLogs: [
        makeAudit(
          branch.id,
          activeRole,
          'dispatch',
          'ALLOCATE',
          refCode,
          `Allocated ${totalWeightKg} kg (${totalPackCount} packs) for ${buyer.name}.`
        ),
        ...data.auditLogs,
      ],
    });
    set({ data: next });
    return { ok: true, data: record };
  },

  dispatchBuyerOrder: (id, dispatchRef) => {
    const { activeRole, data } = get();
    if (!hasPermission(activeRole, 'dispatch', 'edit')) {
      return { ok: false, error: 'Current demo role cannot dispatch orders.' };
    }
    const existing = data.buyerOrders.find((o) => o.id === id);
    if (!existing) return { ok: false, error: 'Order not found.' };
    if (existing.status !== 'Allocated' && existing.status !== 'Draft') {
      return { ok: false, error: `Cannot dispatch order in status "${existing.status}".` };
    }
    const now = new Date().toISOString();
    const next = persist({
      ...data,
      buyerOrders: data.buyerOrders.map((o) =>
        o.id === id
          ? { ...o, status: 'Dispatched', dispatchedAt: now, dispatchRecordRef: dispatchRef, updatedAt: now }
          : o
      ),
      stockMovements: [
        makeMovement({
          branchId: existing.branchId,
          movementType: 'DISPATCH_OUT',
          refCode: existing.refCode,
          entityType: 'dispatch',
          entityId: existing.id,
          label: `Dispatched to ${existing.buyerName}`,
          quantityKg: -existing.totalWeightKg,
          location: 'Dispatch Dock D-01',
          actorRole: activeRole,
          note: `Dispatch ref ${dispatchRef}.`,
        }),
        ...data.stockMovements,
      ],
      auditLogs: [
        makeAudit(
          existing.branchId,
          activeRole,
          'dispatch',
          'DISPATCH',
          existing.refCode,
          `Dispatched ${existing.totalWeightKg} kg with ref ${dispatchRef}.`
        ),
        ...data.auditLogs,
      ],
    });
    set({ data: next });
    return { ok: true, data: undefined };
  },

  recordOrderReturn: (id, returnedWeightKg, reason) => {
    const { activeRole, data } = get();
    if (!hasPermission(activeRole, 'dispatch', 'edit')) {
      return { ok: false, error: 'Insufficient role privilege.' };
    }
    const existing = data.buyerOrders.find((o) => o.id === id);
    if (!existing) return { ok: false, error: 'Order not found.' };
    if (returnedWeightKg <= 0 || returnedWeightKg > existing.totalWeightKg) {
      return { ok: false, error: 'Returned weight must be between 0 and dispatched weight.' };
    }
    const status = returnedWeightKg >= existing.totalWeightKg ? 'Returned' : 'Partially Returned';
    const next = persist({
      ...data,
      buyerOrders: data.buyerOrders.map((o) =>
        o.id === id
          ? { ...o, returnedWeightKg: round2(returnedWeightKg), returnReason: reason, status, updatedAt: new Date().toISOString() }
          : o
      ),
      stockMovements: [
        makeMovement({
          branchId: existing.branchId,
          movementType: 'CUSTOMER_RETURN',
          refCode: existing.refCode,
          entityType: 'dispatch',
          entityId: existing.id,
          label: `Return logged (${existing.buyerName})`,
          quantityKg: round2(returnedWeightKg),
          location: 'Quarantine Cage Q-01',
          actorRole: activeRole,
          note: reason,
        }),
        ...data.stockMovements,
      ],
      auditLogs: [
        makeAudit(existing.branchId, activeRole, 'dispatch', 'RETURN', existing.refCode, `Returned ${returnedWeightKg} kg: ${reason}`),
        ...data.auditLogs,
      ],
    });
    set({ data: next });
    return { ok: true, data: undefined };
  },

  markOrderDelivered: (id) => {
    const { activeRole, data } = get();
    if (!hasPermission(activeRole, 'dispatch', 'edit')) {
      return { ok: false, error: 'Insufficient role privilege.' };
    }
    const existing = data.buyerOrders.find((o) => o.id === id);
    if (!existing) return { ok: false, error: 'Order not found.' };
    const next = persist({
      ...data,
      buyerOrders: data.buyerOrders.map((o) =>
        o.id === id ? { ...o, status: 'Delivered', updatedAt: new Date().toISOString() } : o
      ),
      auditLogs: [
        makeAudit(existing.branchId, activeRole, 'dispatch', 'DELIVERED', existing.refCode, 'Marked delivered.'),
        ...data.auditLogs,
      ],
    });
    set({ data: next });
    return { ok: true, data: undefined };
  },

  cancelBuyerOrder: (id, reason) => {
    const { activeRole, data } = get();
    if (!hasPermission(activeRole, 'dispatch', 'archive') && !hasPermission(activeRole, 'dispatch', 'edit')) {
      return { ok: false, error: 'Insufficient role privilege.' };
    }
    const existing = data.buyerOrders.find((o) => o.id === id);
    if (!existing) return { ok: false, error: 'Order not found.' };
    if (existing.status === 'Dispatched' || existing.status === 'Delivered') {
      return { ok: false, error: 'Dispatched orders cannot be cancelled directly; record a return instead.' };
    }
    const next = persist({
      ...data,
      buyerOrders: data.buyerOrders.map((o) =>
        o.id === id ? { ...o, status: 'Cancelled', notes: `${o.notes}\n[CANCELLED]: ${reason}`.trim(), updatedAt: new Date().toISOString() } : o
      ),
      auditLogs: [
        makeAudit(existing.branchId, activeRole, 'dispatch', 'CANCEL', existing.refCode, reason),
        ...data.auditLogs,
      ],
    });
    set({ data: next });
    return { ok: true, data: undefined };
  },

  addAccountRecord: (input) => {
    const { activeRole, data } = get();
    if (!hasPermission(activeRole, 'accounts', 'create')) {
      return { ok: false, error: 'Current demo role cannot create account entries.' };
    }
    const totals = computeAccountTotals(
      input.lines,
      input.taxRatePct,
      input.extraChargesInr,
      input.paidAmountInr
    );
    const prefix = input.entryType === 'supplier_bill' ? 'BILL' : data.settings.numberingPrefixInvoice || 'INV';
    const refCode = `${prefix}-${new Date().getFullYear()}-${String(data.accounts.length + 1).padStart(3, '0')}`;
    const estCost = input.estimatedBatchCostInr ?? 0;
    const estMargin = input.entryType === 'buyer_invoice' ? round2(totals.subtotalInr - estCost) : 0;
    const status: AccountRecord['status'] =
      totals.dueAmountInr <= 0.01
        ? 'Paid'
        : input.paidAmountInr > 0
        ? 'Partially Paid'
        : 'Posted';
    const now = new Date().toISOString();
    const record: AccountRecord = {
      id: generateId('ACC'),
      refCode,
      branchId: input.branchId,
      entryType: input.entryType,
      partyName: input.partyName.trim(),
      linkedReceivingLotId: input.linkedReceivingLotId,
      linkedOrderId: input.linkedOrderId,
      linkedBatchId: input.linkedBatchId,
      linkedRefCode: input.linkedRefCode,
      periodLabel: input.periodLabel,
      issueDate: input.issueDate,
      dueDate: input.dueDate,
      lines: input.lines,
      ...totals,
      taxLabel: input.taxLabel,
      taxRatePct: input.taxRatePct,
      extraChargesInr: input.extraChargesInr,
      paidAmountInr: input.paidAmountInr,
      estimatedBatchCostInr: estCost,
      estimatedMarginInr: estMargin,
      status,
      notes: input.notes ?? '',
      gstinSnapshot: input.gstinSnapshot ?? data.settings.gstinDemo,
      archived: false,
      createdAt: now,
      updatedAt: now,
    };
    const next = persist({
      ...data,
      accounts: [record, ...data.accounts],
      auditLogs: [
        makeAudit(
          input.branchId,
          activeRole,
          'accounts',
          'CREATE',
          refCode,
          `Posted ${input.entryType} for ${input.partyName} totalling ₹${totals.grandTotalInr}.`
        ),
        ...data.auditLogs,
      ],
    });
    set({ data: next });
    return { ok: true, data: record };
  },

  recordAccountPayment: (id, amountInr) => {
    const { activeRole, data } = get();
    if (!hasPermission(activeRole, 'accounts', 'edit')) {
      return { ok: false, error: 'Insufficient role privilege.' };
    }
    const existing = data.accounts.find((a) => a.id === id);
    if (!existing) return { ok: false, error: 'Account record not found.' };
    if (existing.status === 'Void') return { ok: false, error: 'Cannot pay a voided record.' };
    const newPaid = round2(Math.min(existing.grandTotalInr, existing.paidAmountInr + amountInr));
    const newDue = round2(Math.max(0, existing.grandTotalInr - newPaid));
    const status: AccountRecord['status'] = newDue <= 0.01 ? 'Paid' : 'Partially Paid';
    const next = persist({
      ...data,
      accounts: data.accounts.map((a) =>
        a.id === id
          ? { ...a, paidAmountInr: newPaid, dueAmountInr: newDue, status, updatedAt: new Date().toISOString() }
          : a
      ),
      auditLogs: [
        makeAudit(existing.branchId, activeRole, 'accounts', 'PAYMENT', existing.refCode, `Recorded demo payment ₹${amountInr}.`),
        ...data.auditLogs,
      ],
    });
    set({ data: next });
    return { ok: true, data: undefined };
  },

  voidAccountRecord: (id, reason) => {
    const { activeRole, data } = get();
    if (!hasPermission(activeRole, 'accounts', 'archive') && !hasPermission(activeRole, 'accounts', 'approve')) {
      return { ok: false, error: 'Insufficient role privilege to void ledger records.' };
    }
    const existing = data.accounts.find((a) => a.id === id);
    if (!existing) return { ok: false, error: 'Record not found.' };
    const next = persist({
      ...data,
      accounts: data.accounts.map((a) =>
        a.id === id
          ? { ...a, status: 'Void', notes: `${a.notes}\n[VOID]: ${reason}`.trim(), updatedAt: new Date().toISOString() }
          : a
      ),
      auditLogs: [
        makeAudit(existing.branchId, activeRole, 'accounts', 'VOID', existing.refCode, reason),
        ...data.auditLogs,
      ],
    });
    set({ data: next });
    return { ok: true, data: undefined };
  },

  addCommunicationDraft: (input) => {
    const { activeRole, data } = get();
    const now = new Date().toISOString();
    const draft: CommunicationDraft = {
      id: generateId('COM'),
      ...input,
      status: 'Draft',
      createdAt: now,
      updatedAt: now,
    };
    const next = persist({
      ...data,
      communications: [draft, ...data.communications],
      auditLogs: [
        makeAudit(input.branchId, activeRole, 'communications', 'DRAFT', draft.linkedRef, `Created simulated ${input.channel} draft.`),
        ...data.auditLogs,
      ],
    });
    set({ data: next });
    return { ok: true, data: draft };
  },

  updateCommunicationStatus: (id, status, message) => {
    const { data } = get();
    const next = persist({
      ...data,
      communications: data.communications.map((c) =>
        c.id === id ? { ...c, status, message: message ?? c.message, updatedAt: new Date().toISOString() } : c
      ),
    });
    set({ data: next });
    return { ok: true, data: undefined };
  },

  deleteCommunicationDraft: (id) => {
    const { data } = get();
    const next = persist({
      ...data,
      communications: data.communications.filter((c) => c.id !== id),
    });
    set({ data: next });
    return { ok: true, data: undefined };
  },

  updateSettings: (patch) => {
    const { activeRole, data } = get();
    if (!hasPermission(activeRole, 'settings', 'configure') && !hasPermission(activeRole, 'settings', 'edit')) {
      return { ok: false, error: 'Current demo role cannot modify system settings.' };
    }
    const next = persist({
      ...data,
      settings: { ...data.settings, ...patch },
      auditLogs: [
        makeAudit(
          data.branches[0]?.id ?? 'br-tut',
          activeRole,
          'settings',
          'CONFIG_UPDATE',
          'SETTINGS',
          'Updated local application settings.'
        ),
        ...data.auditLogs,
      ],
    });
    set({ data: next });
    return { ok: true, data: undefined };
  },

  addBranch: (branch) => {
    const { activeRole, data } = get();
    if (!hasPermission(activeRole, 'settings', 'configure')) {
      return { ok: false, error: 'Only Super/Business Admin can add branches.' };
    }
    const record: Branch = { ...branch, id: generateId('BR') };
    const next = persist({ ...data, branches: [...data.branches, record] });
    set({ data: next });
    return { ok: true, data: record };
  },

  addSupplier: (supplier) => {
    const { data } = get();
    const record: Supplier = { ...supplier, id: generateId('SUP') };
    const next = persist({ ...data, suppliers: [...data.suppliers, record] });
    set({ data: next });
    return { ok: true, data: record };
  },

  addBuyer: (buyer) => {
    const { data } = get();
    const record: Buyer = { ...buyer, id: generateId('BUY') };
    const next = persist({ ...data, buyers: [...data.buyers, record] });
    set({ data: next });
    return { ok: true, data: record };
  },

  restoreFromBackup: (rawJson) => {
    const { activeRole } = get();
    if (!hasPermission(activeRole, 'settings', 'configure')) {
      return { ok: false, error: 'Only Super/Business Admin can restore backups.' };
    }
    const result = stateRepository.validateBackup(rawJson);
    if (!result.ok) return result;
    const saved = persist(result.state);
    set({ data: saved });
    return { ok: true, data: undefined };
  },

  resetDemoData: () => {
    const fresh = stateRepository.resetState();
    set({ data: fresh, activeBranchId: 'ALL' });
  },
}));
