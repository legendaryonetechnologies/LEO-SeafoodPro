import { useMemo, useState } from 'react';
import { ClipboardCheck, History, Plus, Search } from 'lucide-react';
import { useAppStore } from '@/store/useAppStore';
import { useToastStore } from '@/store/useToastStore';
import { formatWeight, getAvailablePackWeightKg } from '@/domain/calculations';
import { hasPermission } from '@/domain/permissions';
import type { QualityPackRecord, ReleaseStatus } from '@/types/domain';
import {
  EmptyState,
  ModalDialog,
  PageHeader,
  SlideOver,
  StatusBadge,
} from '@/components/ui/Primitives';

export function QualityPage() {
  const { data, activeRole, activeBranchId, addQualityPack, reviewQualityPack } = useAppStore();
  const pushToast = useToastStore((s) => s.push);

  const canCreate = hasPermission(activeRole, 'quality', 'create');
  const canReview =
    hasPermission(activeRole, 'quality', 'review') || hasPermission(activeRole, 'quality', 'approve');

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [createOpen, setCreateOpen] = useState(false);
  const [reviewTarget, setReviewTarget] = useState<QualityPackRecord | null>(null);
  const [historyTarget, setHistoryTarget] = useState<QualityPackRecord | null>(null);

  const eligibleBatches = useMemo(
    () =>
      data.processingBatches.filter(
        (b) =>
          !b.archived &&
          b.stage !== 'Reversed' &&
          (activeBranchId === 'ALL' || b.branchId === activeBranchId)
      ),
    [data.processingBatches, activeBranchId]
  );

  const packs = useMemo(() => {
    const q = search.trim().toLowerCase();
    return data.qualityPacks
      .filter((p) => !p.archived && (activeBranchId === 'ALL' || p.branchId === activeBranchId))
      .filter((p) => (statusFilter === 'ALL' ? true : p.releaseStatus === statusFilter))
      .filter((p) =>
        !q
          ? true
          : p.refCode.toLowerCase().includes(q) ||
            p.packLotId.toLowerCase().includes(q) ||
            p.batchRefCode.toLowerCase().includes(q) ||
            p.outputProductLabel.toLowerCase().includes(q)
      );
  }, [data.qualityPacks, activeBranchId, statusFilter, search]);

  const [form, setForm] = useState({
    batchId: eligibleBatches[0]?.id ?? '',
    recordedInspectionResult: 'Pass (Entered)' as QualityPackRecord['recordedInspectionResult'],
    inspectionSummaryNote: 'Manual label & weight check recorded.',
    reviewerName: 'Dr. Kavitha Nair (QA Demo)',
    acceptedQtyKg: String(eligibleBatches[0]?.outputWeightKg ?? 100),
    packSizeKg: '10',
    packLotId: `PK-${new Date().getMonth() + 1}${new Date().getDate()}-${Math.floor(Math.random() * 90 + 10)}`,
    expiryLabel: '2027-06-30',
    releaseStatus: 'Pending Review' as ReleaseStatus,
  });
  const [formError, setFormError] = useState('');

  const [reviewForm, setReviewForm] = useState({
    decision: 'Released' as ReleaseStatus,
    result: 'Pass (Entered)' as QualityPackRecord['recordedInspectionResult'],
    note: '',
    reviewer: 'Dr. Kavitha Nair (QA Demo)',
  });

  function openCreate() {
    const first = eligibleBatches[0];
    setFormError('');
    setForm({
      batchId: first?.id ?? '',
      recordedInspectionResult: 'Pass (Entered)',
      inspectionSummaryNote: 'Entered pack count and seal check summary.',
      reviewerName: 'Dr. Kavitha Nair (QA Demo)',
      acceptedQtyKg: first ? String(first.outputWeightKg) : '0',
      packSizeKg: '10',
      packLotId: `PK-${new Date().getMonth() + 1}${new Date().getDate()}-${Math.floor(Math.random() * 90 + 10)}`,
      expiryLabel: '2027-06-30',
      releaseStatus: 'Pending Review',
    });
    setCreateOpen(true);
  }

  function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    setFormError('');
    const res = addQualityPack({
      ...form,
      acceptedQtyKg: Number(form.acceptedQtyKg),
      packSizeKg: Number(form.packSizeKg),
    });
    if (!res.ok) {
      setFormError(res.error);
      return;
    }
    pushToast({
      title: 'Quality & Pack record created',
      description: `${res.data.packLotId} (${res.data.packCount} packs)`,
      variant: 'success',
    });
    setCreateOpen(false);
  }

  function handleReviewSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!reviewTarget) return;
    const res = reviewQualityPack(
      reviewTarget.id,
      reviewForm.decision,
      reviewForm.result,
      reviewForm.note || `Manual review updated to ${reviewForm.decision}.`,
      reviewForm.reviewer
    );
    if (!res.ok) {
      pushToast({ title: res.error, variant: 'error' });
      return;
    }
    pushToast({
      title: `Review v${reviewTarget.version + 1} saved`,
      description: `${reviewTarget.packLotId} -> ${reviewForm.decision}`,
      variant: reviewForm.decision === 'Released' ? 'success' : 'warning',
    });
    setReviewTarget(null);
  }

  return (
    <div className="space-y-5">
      <PageHeader
        title="Quality Review & Packing Records"
        subtitle="Versioned manual review entries and pack traceability. No official food safety or certification claims."
        actions={
          canCreate ? (
            <button onClick={openCreate} className="btn-primary">
              <Plus className="h-4 w-4" />
              New Pack Record
            </button>
          ) : undefined
        }
      />

      <div className="card p-3.5">
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="relative min-w-[200px] flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search pack/lot ID, batch ref, product..."
              className="input-field pl-9"
            />
          </div>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="input-field w-auto"
          >
            <option value="ALL">All Release States</option>
            <option value="Pending Review">Pending Review</option>
            <option value="Released">Released</option>
            <option value="Held">Held</option>
            <option value="Rejected">Rejected</option>
          </select>
        </div>
      </div>

      <div className="card overflow-hidden">
        {packs.length === 0 ? (
          <div className="p-6">
            <EmptyState
              icon={ClipboardCheck}
              title="No quality/packing records found"
              description="Create a pack record from a processing batch to log versioned manual reviews."
            />
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full divide-y divide-slate-200 dark:divide-ocean-800">
              <thead className="bg-slate-50/80 dark:bg-ocean-900/50">
                <tr>
                  <th className="table-th">Pack / Lot ID</th>
                  <th className="table-th">Source Batch</th>
                  <th className="table-th">Entered Result</th>
                  <th className="table-th">Packs / Accepted Qty</th>
                  <th className="table-th">Dispatch Balance</th>
                  <th className="table-th">Version / Reviewer</th>
                  <th className="table-th">Release Status</th>
                  <th className="table-th text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-ocean-800/60">
                {packs.map((p) => {
                  const avail = getAvailablePackWeightKg(p, data.buyerOrders);
                  return (
                    <tr key={p.id} className="hover:bg-slate-50/70 dark:hover:bg-ocean-900/30">
                      <td className="table-td">
                        <div className="font-mono text-xs font-bold text-ocean-900 dark:text-tealbrand-300">
                          {p.packLotId}
                        </div>
                        <div className="text-[11px] text-slate-400">{p.refCode}</div>
                      </td>
                      <td className="table-td text-xs">
                        <div className="font-medium">{p.outputProductLabel}</div>
                        <div className="font-mono text-[11px] text-slate-400">{p.batchRefCode}</div>
                      </td>
                      <td className="table-td text-xs">
                        <StatusBadge status={p.recordedInspectionResult} />
                      </td>
                      <td className="table-td text-xs">
                        <div className="font-semibold">{formatWeight(p.acceptedQtyKg)}</div>
                        <div className="text-[11px] text-slate-400">
                          {p.packCount} × {p.packSizeKg} kg
                        </div>
                      </td>
                      <td className="table-td text-xs font-bold text-emerald-700 dark:text-emerald-300">
                        {p.releaseStatus === 'Released' ? formatWeight(avail) : 'Locked'}
                      </td>
                      <td className="table-td text-xs">
                        <span className="font-mono font-semibold">v{p.version}</span>
                        <div className="text-[11px] text-slate-500">{p.reviewerName}</div>
                      </td>
                      <td className="table-td">
                        <StatusBadge status={p.releaseStatus} />
                      </td>
                      <td className="table-td">
                        <div className="flex items-center justify-end gap-1.5">
                          <button
                            onClick={() => setHistoryTarget(p)}
                            className="rounded p-1.5 text-slate-500 hover:bg-slate-100 hover:text-ocean-900 dark:hover:bg-ocean-800"
                            title="Version history"
                          >
                            <History className="h-3.5 w-3.5" />
                          </button>
                          {canReview && (
                            <button
                              onClick={() => {
                                setReviewTarget(p);
                                setReviewForm({
                                  decision: p.releaseStatus === 'Released' ? 'Held' : 'Released',
                                  result: p.releaseStatus === 'Released' ? 'Hold (Entered)' : 'Pass (Entered)',
                                  note: '',
                                  reviewer: 'Dr. Kavitha Nair (QA Demo)',
                                });
                              }}
                              className="btn-teal px-2.5 py-1 text-xs"
                            >
                              Review
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Create Pack Modal */}
      <ModalDialog
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title="Create Quality & Packing Record"
        subtitle="Link to a recorded processing batch. Accepted qty cannot exceed batch output."
      >
        <form onSubmit={handleCreate} className="space-y-4">
          {formError && (
            <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
              {formError}
            </div>
          )}
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <label className="label-text">Processing Batch *</label>
              <select
                value={form.batchId}
                onChange={(e) => {
                  const b = eligibleBatches.find((x) => x.id === e.target.value);
                  setForm({
                    ...form,
                    batchId: e.target.value,
                    acceptedQtyKg: b ? String(b.outputWeightKg) : '0',
                  });
                }}
                className="input-field"
              >
                {eligibleBatches.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.refCode} · {b.outputProductLabel} (Output: {b.outputWeightKg} kg)
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="label-text">Pack / Lot ID (Unique) *</label>
              <input
                value={form.packLotId}
                onChange={(e) => setForm({ ...form, packLotId: e.target.value })}
                className="input-field font-mono"
                required
              />
            </div>
            <div>
              <label className="label-text">Expiry Label Date *</label>
              <input
                type="date"
                value={form.expiryLabel}
                onChange={(e) => setForm({ ...form, expiryLabel: e.target.value })}
                className="input-field"
                required
              />
            </div>
            <div>
              <label className="label-text">Accepted Qty (kg) *</label>
              <input
                type="number"
                step="0.01"
                min="0"
                value={form.acceptedQtyKg}
                onChange={(e) => setForm({ ...form, acceptedQtyKg: e.target.value })}
                className="input-field"
                required
              />
            </div>
            <div>
              <label className="label-text">Pack Size (kg / pack) *</label>
              <input
                type="number"
                step="0.1"
                min="0.1"
                value={form.packSizeKg}
                onChange={(e) => setForm({ ...form, packSizeKg: e.target.value })}
                className="input-field"
                required
              />
            </div>
            <div>
              <label className="label-text">Entered Inspection Result *</label>
              <select
                value={form.recordedInspectionResult}
                onChange={(e) =>
                  setForm({
                    ...form,
                    recordedInspectionResult: e.target.value as QualityPackRecord['recordedInspectionResult'],
                  })
                }
                className="input-field"
              >
                <option value="Pass (Entered)">Pass (Entered)</option>
                <option value="Conditional (Entered)">Conditional (Entered)</option>
                <option value="Hold (Entered)">Hold (Entered)</option>
                <option value="Reject (Entered)">Reject (Entered)</option>
              </select>
            </div>
            <div>
              <label className="label-text">Release Status *</label>
              <select
                value={form.releaseStatus}
                onChange={(e) => setForm({ ...form, releaseStatus: e.target.value as ReleaseStatus })}
                className="input-field"
              >
                <option value="Pending Review">Pending Review</option>
                <option value="Released">Released</option>
                <option value="Held">Held</option>
                <option value="Rejected">Rejected</option>
              </select>
            </div>
          </div>
          <div>
            <label className="label-text">Reviewer Name *</label>
            <input
              value={form.reviewerName}
              onChange={(e) => setForm({ ...form, reviewerName: e.target.value })}
              className="input-field"
              required
            />
          </div>
          <div>
            <label className="label-text">Inspection Summary Note *</label>
            <textarea
              rows={2}
              value={form.inspectionSummaryNote}
              onChange={(e) => setForm({ ...form, inspectionSummaryNote: e.target.value })}
              className="input-field"
              required
            />
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setCreateOpen(false)} className="btn-secondary">
              Cancel
            </button>
            <button type="submit" className="btn-primary">
              Save Pack Record
            </button>
          </div>
        </form>
      </ModalDialog>

      {/* Review Decision Modal */}
      <ModalDialog
        open={Boolean(reviewTarget)}
        onClose={() => setReviewTarget(null)}
        title={`Versioned Review · ${reviewTarget?.packLotId ?? ''}`}
        subtitle={`Creates version ${(reviewTarget?.version ?? 0) + 1} in the audit history.`}
        size="md"
      >
        <form onSubmit={handleReviewSubmit} className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="label-text">Release Decision *</label>
              <select
                value={reviewForm.decision}
                onChange={(e) => setReviewForm({ ...reviewForm, decision: e.target.value as ReleaseStatus })}
                className="input-field"
              >
                <option value="Released">Released</option>
                <option value="Held">Held</option>
                <option value="Rejected">Rejected</option>
                <option value="Pending Review">Pending Review</option>
              </select>
            </div>
            <div>
              <label className="label-text">Entered Result *</label>
              <select
                value={reviewForm.result}
                onChange={(e) =>
                  setReviewForm({
                    ...reviewForm,
                    result: e.target.value as QualityPackRecord['recordedInspectionResult'],
                  })
                }
                className="input-field"
              >
                <option value="Pass (Entered)">Pass (Entered)</option>
                <option value="Conditional (Entered)">Conditional (Entered)</option>
                <option value="Hold (Entered)">Hold (Entered)</option>
                <option value="Reject (Entered)">Reject (Entered)</option>
              </select>
            </div>
          </div>
          <div>
            <label className="label-text">Reviewer Name *</label>
            <input
              value={reviewForm.reviewer}
              onChange={(e) => setReviewForm({ ...reviewForm, reviewer: e.target.value })}
              className="input-field"
              required
            />
          </div>
          <div>
            <label className="label-text">Review Note *</label>
            <textarea
              rows={3}
              value={reviewForm.note}
              onChange={(e) => setReviewForm({ ...reviewForm, note: e.target.value })}
              className="input-field"
              placeholder="Document manual review decision and rationale..."
              required
            />
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setReviewTarget(null)} className="btn-secondary">
              Cancel
            </button>
            <button type="submit" className="btn-teal">
              Save Review Version
            </button>
          </div>
        </form>
      </ModalDialog>

      {/* Version History Drawer */}
      <SlideOver
        open={Boolean(historyTarget)}
        onClose={() => setHistoryTarget(null)}
        title={`Version History · ${historyTarget?.packLotId ?? ''}`}
        subtitle={historyTarget?.outputProductLabel}
      >
        {historyTarget && (
          <div className="space-y-3 text-xs">
            {[...historyTarget.history].reverse().map((h) => (
              <div
                key={h.version}
                className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 dark:border-ocean-800 dark:bg-ocean-900/40"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono font-bold text-ocean-950 dark:text-white">
                    Version {h.version}
                  </span>
                  <StatusBadge status={h.decision} />
                </div>
                <p className="mt-1.5 text-slate-700 dark:text-slate-300">{h.inspectionNote}</p>
                <div className="mt-1.5 flex items-center justify-between text-[11px] text-slate-400">
                  <span>{h.reviewer}</span>
                  <span>{new Date(h.timestamp).toLocaleString('en-IN')}</span>
                </div>
              </div>
            ))}
          </div>
        )}
      </SlideOver>
    </div>
  );
}
