export type RoleId =
  | 'super_admin'
  | 'business_admin'
  | 'processor_owner'
  | 'intake_clerk'
  | 'production_recorder'
  | 'quality_reviewer'
  | 'cold_stock_clerk'
  | 'employee';

export type ModuleKey =
  | 'dashboard'
  | 'receiving'
  | 'grading'
  | 'processing'
  | 'quality'
  | 'dispatch'
  | 'accounts'
  | 'reports'
  | 'assistant'
  | 'communications'
  | 'lineage'
  | 'settings';

export type PermissionAction =
  | 'view'
  | 'create'
  | 'edit'
  | 'approve'
  | 'review'
  | 'archive'
  | 'export'
  | 'configure';

export type LotGrade = 'Grade A' | 'Grade B' | 'Grade C' | 'Rejected' | 'Pending';
export type WeightUnit = 'kg' | 'g' | 'MT' | 'crates';

export type ReceivingStatus = 'Received' | 'Pending Grading' | 'Graded' | 'Held' | 'Archived';
export type GradingStatus = 'Open' | 'Accepted' | 'Quarantined' | 'Partially Accepted' | 'Archived';
export type BatchStage = 'Planned' | 'In Progress' | 'Completed' | 'Held' | 'Reversed' | 'Archived';
export type ReleaseStatus = 'Pending Review' | 'Released' | 'Held' | 'Rejected' | 'Archived';
export type OrderStatus =
  | 'Draft'
  | 'Allocated'
  | 'Dispatched'
  | 'Partially Returned'
  | 'Returned'
  | 'Delivered'
  | 'Cancelled'
  | 'Archived';
export type LedgerEntryStatus = 'Draft' | 'Posted' | 'Partially Paid' | 'Paid' | 'Void' | 'Archived';

export interface Branch {
  id: string;
  code: string;
  name: string;
  city: string;
  state: string;
  address: string;
  phonePlaceholder: string;
  isActive: boolean;
}

export interface Supplier {
  id: string;
  alias: string;
  displayName: string;
  region: string;
  branchId: string;
  contactPlaceholder: string;
  gstinDemo: string;
  isActive: boolean;
}

export interface Buyer {
  id: string;
  code: string;
  name: string;
  city: string;
  branchId: string;
  contactPlaceholder: string;
  gstinDemo: string;
  isActive: boolean;
}

export interface ReceivingLot {
  id: string;
  refCode: string;
  branchId: string;
  supplierId: string;
  supplierAlias: string;
  speciesLabel: string;
  lotNumber: string;
  receivedWeightKg: number;
  enteredQty: number;
  enteredUnit: WeightUnit;
  receivedAt: string; // ISO date-time
  recordedConditionNote: string;
  recordedTempLabel: string;
  grade: LotGrade;
  unitCostInr: number;
  totalCostInr: number;
  status: ReceivingStatus;
  archived: boolean;
  archiveReason?: string;
  createdAt: string;
  updatedAt: string;
  createdByRole: RoleId;
}

export interface LotGrading {
  id: string;
  refCode: string;
  branchId: string;
  receivingLotId: string;
  lotRefCode: string;
  speciesLabel: string;
  grade: LotGrade;
  totalReceivedKg: number;
  acceptedWeightKg: number;
  rejectedWeightKg: number;
  varianceKg: number;
  coldLocation: string;
  holdStatus: boolean;
  holdReason?: string;
  expiryAsEntered: string; // ISO date
  reviewNote: string;
  reviewedBy: string;
  status: GradingStatus;
  archived: boolean;
  archiveReason?: string;
  createdAt: string;
  updatedAt: string;
}

export interface BatchInputAllocation {
  lotGradingId: string;
  receivingLotId: string;
  lotRefCode: string;
  speciesLabel: string;
  allocatedWeightKg: number;
}

export interface ProcessingBatch {
  id: string;
  refCode: string;
  branchId: string;
  batchCode: string;
  inputs: BatchInputAllocation[];
  totalInputWeightKg: number;
  outputProductLabel: string;
  outputGrade: LotGrade;
  outputWeightKg: number;
  recordedLossKg: number;
  recordedYieldPct: number;
  operatorName: string;
  processDate: string; // ISO date
  stage: BatchStage;
  notes: string;
  archived: boolean;
  archiveReason?: string;
  createdAt: string;
  updatedAt: string;
}

export interface ReviewVersion {
  version: number;
  timestamp: string;
  reviewer: string;
  decision: ReleaseStatus;
  inspectionNote: string;
  acceptedQtyKg: number;
}

export interface QualityPackRecord {
  id: string;
  refCode: string;
  branchId: string;
  batchId: string;
  batchRefCode: string;
  outputProductLabel: string;
  recordedInspectionResult: 'Pass (Entered)' | 'Conditional (Entered)' | 'Hold (Entered)' | 'Reject (Entered)';
  inspectionSummaryNote: string;
  reviewerName: string;
  acceptedQtyKg: number;
  packSizeKg: number;
  packCount: number;
  packLotId: string;
  expiryLabel: string; // ISO date
  releaseStatus: ReleaseStatus;
  version: number;
  history: ReviewVersion[];
  archived: boolean;
  archiveReason?: string;
  createdAt: string;
  updatedAt: string;
}

export interface DispatchLineItem {
  id: string;
  qualityPackId: string;
  packLotId: string;
  productLabel: string;
  packCount: number;
  packSizeKg: number;
  weightKg: number;
  ratePerKgInr: number;
  amountInr: number;
}

export interface BuyerOrder {
  id: string;
  refCode: string;
  branchId: string;
  buyerId: string;
  buyerName: string;
  orderNumber: string;
  lines: DispatchLineItem[];
  totalPackCount: number;
  totalWeightKg: number;
  ratePerKgInr: number;
  subtotalInr: number;
  requestedDate: string; // ISO date
  dispatchedAt?: string;
  dispatchRecordRef?: string;
  returnedWeightKg: number;
  returnReason?: string;
  status: OrderStatus;
  notes: string;
  archived: boolean;
  archiveReason?: string;
  createdAt: string;
  updatedAt: string;
}

export interface AccountLineItem {
  id: string;
  description: string;
  qty: number;
  unit: string;
  rateInr: number;
  discountPct: number;
  lineTotalInr: number;
}

export interface AccountRecord {
  id: string;
  refCode: string;
  branchId: string;
  entryType: 'supplier_bill' | 'buyer_invoice';
  partyName: string;
  linkedReceivingLotId?: string;
  linkedOrderId?: string;
  linkedBatchId?: string;
  linkedRefCode: string;
  periodLabel: string; // e.g., 2026-12
  issueDate: string; // ISO date
  dueDate: string; // ISO date
  lines: AccountLineItem[];
  subtotalInr: number;
  discountTotalInr: number;
  taxLabel: string;
  taxRatePct: number;
  taxAmountInr: number;
  extraChargesInr: number;
  grandTotalInr: number;
  paidAmountInr: number;
  dueAmountInr: number;
  estimatedBatchCostInr: number;
  estimatedMarginInr: number;
  status: LedgerEntryStatus;
  notes: string;
  gstinSnapshot: string;
  archived: boolean;
  archiveReason?: string;
  createdAt: string;
  updatedAt: string;
}

export type StockMovementType =
  | 'RECEIPT'
  | 'GRADE_ACCEPT'
  | 'GRADE_REJECT'
  | 'BATCH_INPUT'
  | 'BATCH_OUTPUT'
  | 'PACK_RELEASE'
  | 'DISPATCH_OUT'
  | 'CUSTOMER_RETURN'
  | 'HOLD'
  | 'RELEASE_HOLD'
  | 'REVERSAL';

export interface StockMovement {
  id: string;
  branchId: string;
  movementType: StockMovementType;
  refCode: string;
  entityType: 'receiving' | 'grading' | 'processing' | 'quality' | 'dispatch';
  entityId: string;
  label: string;
  quantityKg: number; // positive = in, negative = out
  location: string;
  timestamp: string;
  actorRole: RoleId;
  note: string;
}

export interface AuditLogEntry {
  id: string;
  timestamp: string;
  branchId: string;
  actorRole: RoleId;
  actorName: string;
  module: ModuleKey;
  action: string;
  entityRef: string;
  summary: string;
}

export interface CommunicationDraft {
  id: string;
  branchId: string;
  channel: 'WhatsApp notification demo' | 'Local reminder';
  eventType: string;
  recipientAlias: string;
  linkedRef: string;
  message: string;
  status: 'Draft' | 'Reviewed' | 'Marked Simulated';
  createdAt: string;
  updatedAt: string;
}

export interface AppSettings {
  companyName: string;
  productName: string;
  tagline: string;
  website: string;
  gstinDemo: string;
  addressLine: string;
  phonePlaceholder: string;
  emailPlaceholder: string;
  currencyCode: 'INR';
  currencySymbol: '₹';
  defaultTaxLabel: string;
  defaultTaxRatePct: number;
  dateFormat: 'dd MMM yyyy' | 'yyyy-MM-dd';
  theme: 'light' | 'dark';
  numberingPrefixLot: string;
  numberingPrefixBatch: string;
  numberingPrefixOrder: string;
  numberingPrefixInvoice: string;
  workingHoursLabel: string;
  speciesCatalog: string[];
  coldLocations: string[];
  outputProductCatalog: string[];
  whatsappTemplates: {
    id: string;
    label: string;
    body: string;
  }[];
  printFooterNote: string;
}

export interface AppStateSnapshot {
  schemaVersion: number;
  lastUpdatedAt: string;
  settings: AppSettings;
  branches: Branch[];
  suppliers: Supplier[];
  buyers: Buyer[];
  receivingLots: ReceivingLot[];
  lotGradings: LotGrading[];
  processingBatches: ProcessingBatch[];
  qualityPacks: QualityPackRecord[];
  buyerOrders: BuyerOrder[];
  accounts: AccountRecord[];
  stockMovements: StockMovement[];
  auditLogs: AuditLogEntry[];
  communications: CommunicationDraft[];
}
