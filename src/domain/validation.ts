import { z } from 'zod';

export const receivingLotSchema = z.object({
  branchId: z.string().min(1, 'Branch is required'),
  supplierId: z.string().min(1, 'Supplier is required'),
  speciesLabel: z.string().trim().min(2, 'Species label is required'),
  lotNumber: z.string().trim().min(2, 'Lot number is required'),
  enteredQty: z.number().positive('Quantity must be greater than 0').max(100000, 'Exceeds demo bound'),
  enteredUnit: z.enum(['kg', 'g', 'MT', 'crates']),
  receivedAt: z.string().min(1, 'Received date/time is required'),
  recordedTempLabel: z.string().trim().min(1, 'Recorded temperature note is required'),
  recordedConditionNote: z.string().trim().min(2, 'Condition note is required'),
  grade: z.enum(['Grade A', 'Grade B', 'Grade C', 'Rejected', 'Pending']),
  unitCostInr: z.number().nonnegative('Cost cannot be negative').max(50000, 'Rate exceeds demo bound'),
});

export const lotGradingSchema = z
  .object({
    receivingLotId: z.string().min(1, 'Receiving lot is required'),
    grade: z.enum(['Grade A', 'Grade B', 'Grade C', 'Rejected', 'Pending']),
    acceptedWeightKg: z.number().nonnegative('Accepted weight cannot be negative'),
    rejectedWeightKg: z.number().nonnegative('Rejected weight cannot be negative'),
    totalReceivedKg: z.number().positive('Total received weight must be positive'),
    coldLocation: z.string().trim().min(1, 'Storage location is required'),
    holdStatus: z.boolean(),
    holdReason: z.string().optional(),
    expiryAsEntered: z.string().min(1, 'Expiry date as entered is required'),
    reviewNote: z.string().trim().min(2, 'Review note is required'),
    reviewedBy: z.string().trim().min(2, 'Reviewer name is required'),
  })
  .refine(
    (data) => data.acceptedWeightKg + data.rejectedWeightKg <= data.totalReceivedKg + 0.01,
    {
      message: 'Accepted + Rejected weights cannot exceed total received weight',
      path: ['acceptedWeightKg'],
    }
  );

export const processingBatchSchema = z
  .object({
    branchId: z.string().min(1, 'Branch is required'),
    batchCode: z.string().trim().min(2, 'Batch code is required'),
    inputs: z
      .array(
        z.object({
          lotGradingId: z.string().min(1),
          allocatedWeightKg: z.number().positive('Allocated weight must be > 0'),
        })
      )
      .min(1, 'Select at least one accepted input lot'),
    outputProductLabel: z.string().trim().min(2, 'Output product is required'),
    outputGrade: z.enum(['Grade A', 'Grade B', 'Grade C', 'Rejected', 'Pending']),
    outputWeightKg: z.number().nonnegative('Output weight cannot be negative'),
    operatorName: z.string().trim().min(2, 'Operator name is required'),
    processDate: z.string().min(1, 'Process date is required'),
    stage: z.enum(['Planned', 'In Progress', 'Completed', 'Held', 'Reversed']),
    notes: z.string().optional(),
  })
  .refine(
    (data) => {
      const totalIn = data.inputs.reduce((s, i) => s + i.allocatedWeightKg, 0);
      return data.outputWeightKg <= totalIn + 0.01;
    },
    {
      message: 'Output weight cannot exceed total input weight (check mass balance)',
      path: ['outputWeightKg'],
    }
  );

export const qualityPackSchema = z.object({
  batchId: z.string().min(1, 'Processing batch is required'),
  recordedInspectionResult: z.enum([
    'Pass (Entered)',
    'Conditional (Entered)',
    'Hold (Entered)',
    'Reject (Entered)',
  ]),
  inspectionSummaryNote: z.string().trim().min(3, 'Enter review summary note'),
  reviewerName: z.string().trim().min(2, 'Reviewer name is required'),
  acceptedQtyKg: z.number().nonnegative('Accepted quantity cannot be negative'),
  packSizeKg: z.number().positive('Pack size must be > 0'),
  packLotId: z.string().trim().min(2, 'Pack/Lot ID is required'),
  expiryLabel: z.string().min(1, 'Expiry label date is required'),
  releaseStatus: z.enum(['Pending Review', 'Released', 'Held', 'Rejected']),
});

export const buyerOrderSchema = z.object({
  branchId: z.string().min(1, 'Branch is required'),
  buyerId: z.string().min(1, 'Buyer is required'),
  orderNumber: z.string().trim().min(2, 'Order reference is required'),
  requestedDate: z.string().min(1, 'Requested date is required'),
  notes: z.string().optional(),
  lines: z
    .array(
      z.object({
        qualityPackId: z.string().min(1, 'Select released pack lot'),
        packCount: z.number().int().positive('Pack count must be a positive integer'),
        ratePerKgInr: z.number().positive('Rate must be > 0'),
      })
    )
    .min(1, 'Add at least one released lot line'),
});

export const accountRecordSchema = z.object({
  branchId: z.string().min(1),
  entryType: z.enum(['supplier_bill', 'buyer_invoice']),
  partyName: z.string().trim().min(2, 'Party name is required'),
  periodLabel: z.string().trim().min(4, 'Period is required'),
  issueDate: z.string().min(1, 'Issue date is required'),
  dueDate: z.string().min(1, 'Due date is required'),
  taxLabel: z.string().trim().min(1),
  taxRatePct: z.number().min(0).max(50),
  extraChargesInr: z.number().min(0),
  paidAmountInr: z.number().min(0),
  notes: z.string().optional(),
  lines: z
    .array(
      z.object({
        id: z.string(),
        description: z.string().trim().min(1, 'Description required'),
        qty: z.number().positive(),
        unit: z.string().min(1),
        rateInr: z.number().nonnegative(),
        discountPct: z.number().min(0).max(100),
        lineTotalInr: z.number().nonnegative(),
      })
    )
    .min(1, 'At least one line item required'),
});
