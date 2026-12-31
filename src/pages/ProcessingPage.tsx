import { useMemo, useState } from 'react';
import { CheckCircle2, Download, Factory, Plus, RotateCcw, Search } from 'lucide-react';
import { useAppStore } from '@/store/useAppStore';
import { useToastStore } from '@/store/useToastStore';
import {
  computeBatchYield,
  formatWeight,
  getAvailableGradingWeightKg,
} from '@/domain/calculations';
import { hasPermission } from '@/domain/permissions';
import { exportRowsToExcel } from '@/services/exporters';
import type { BatchStage, LotGrade } from '@/types/domain';
import { EmptyState, ModalDialog, PageHeader, StatusBadge } from '@/components/ui/Primitives';

export function ProcessingPage() {
  const {
    data,
    activeRole,
    activeBranchId,
    addProcessingBatch,
    updateBatchStage,
    reverseProcessingBatch,
  } = useAppStore();
  const pushToast = useToastStore((s) => s.push);

  const canCreate = hasPermission(activeRole, 'processing', 'create');
  const canEdit = hasPermission(activeRole, 'processing', 'edit');

  const [search, setSearch] = useState('');
  const [stageFilter, setStageFilter] = useState('ALL');
  const [modalOpen, setModalOpen] = useState(false);

  const availableGradings = useMemo(
    () =>
      data.lotGradings
        .filter((g) => !g.archived && !g.holdStatus && (activeBranchId === 'ALL' || g.branchId === activeBranchId))
        .map((g) => ({ ...g, availableKg: getAvailableGradingWeightKg(g, data.processingBatches) }))
        .filter((g) => g.availableKg > 0),
    [data.lotGradings, data.processingBatches, activeBranchId]
  );

  const batches = useMemo(() => {
    const q = search.trim().toLowerCase();
    return data.processingBatches
      .filter((b) => !b.archived && (activeBranchId === 'ALL' || b.branchId === activeBranchId))
      .filter((b) => (stageFilter === 'ALL' ? true : b.stage === stageFilter))
      .filter((b) =>
        !q
          ? true
          : b.refCode.toLowerCase().includes(q) ||
            b.batchCode.toLowerCase().includes(q) ||
            b.outputProductLabel.toLowerCase().includes(q) ||
            b.operatorName.toLowerCase().includes(q)
      );
  }, [data.processingBatches, activeBranchId, stageFilter, search]);

  const defaultBranch = activeBranchId === 'ALL' ? data.branches[0]?.id ?? 'br-tut' : activeBranchId;
  const [form, setForm] = useState({
    branchId: defaultBranch,
    batchCode: '',
    lotGradingId: availableGradings[0]?.id ?? '',
    allocatedWeightKg: '100',
    outputProductLabel: data.settings.outputProductCatalog[0] ?? 'HLSO Shrimp Block (Grade A)',
    outputGrade: 'Grade A' as LotGrade,
    outputWeightKg: '80',
    operatorName: 'Priya Dharshini (Prod)',
    processDate: new Date().toISOString().slice(0, 10),
    stage: 'Completed' as BatchStage,
    notes: '',
  });
  const [formError, setFormError] = useState('');

  const preview = computeBatchYield(
    Number(form.allocatedWeightKg) || 0,
    Number(form.outputWeightKg) || 0
  );

  function openNew() {
    const first = availableGradings[0];
    setFormError('');
    setForm({
      branchId: first?.branchId ?? defaultBranch,
      batchCode: `PR-${new Date().getMonth() + 1}${new Date().getDate()}-${Math.floor(Math.random() * 90 + 10)}`,
      lotGradingId: first?.id ?? '',
      allocatedWeightKg: first ? String(Math.min(200, first.availableKg)) : '0',
      outputProductLabel: data.settings.outputProductCatalog[0] ?? 'HLSO Shrimp Block (Grade A)',
      outputGrade: 'Grade A',
      outputWeightKg: first ? String(Math.round(Math.min(200, first.availableKg) * 0.78)) : '0',
      operatorName: 'Priya Dharshini (Prod)',
      processDate: new Date().toISOString().slice(0, 10),
      stage: 'Completed',
      notes: 'Manual input/output batch record (no process instructions).',
    });
    setModalOpen(true);
  }

  function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    setFormError('');
    if (!form.lotGradingId) {
      setFormError('Select an available accepted grading lot.');
      return;
    }
    const res = addProcessingBatch({
      branchId: form.branchId,
      batchCode: form.batchCode,
      inputs: [
        {
          lotGradingId: form.lotGradingId,
          allocatedWeightKg: Number(form.allocatedWeightKg),
        },
      ],
      outputProductLabel: form.outputProductLabel,
      outputGrade: form.outputGrade,
      outputWeightKg: Number(form.outputWeightKg),
      operatorName: form.operatorName,
      processDate: form.processDate,
      stage: form.stage,
      notes: form.notes,
    });
    if (!res.ok) {
      setFormError(res.error);
      return;
    }
    pushToast({
      title: 'Processing batch logged',
      description: `${res.data.batchCode} · ${res.data.recordedYieldPct}% recorded yield`,
      variant: 'success',
    });
    setModalOpen(false);
  }

  return (
    <div className="space-y-5">
      <PageHeader
        title="Processing Batch Records"
        subtitle="Trace input lot allocations against recorded output and loss weights. Administrative ledger only — no machine settings or recipes."
        actions={
          <>
            <button
              onClick={() => {
                exportRowsToExcel(
                  batches.map((b) => ({
                    Ref: b.refCode,
                    BatchCode: b.batchCode,
                    Inputs: b.inputs.map((i) => `${i.lotRefCode}:${i.allocatedWeightKg}kg`).join('; '),
                    InputKg: b.totalInputWeightKg,
                    OutputProduct: b.outputProductLabel,
                    OutputGrade: b.outputGrade,
                    OutputKg: b.outputWeightKg,
                    RecordedLossKg: b.recordedLossKg,
                    YieldPct: b.recordedYieldPct,
                    Operator: b.operatorName,
                    Date: b.processDate,
                    Stage: b.stage,
                  })),
                  'leo-seafoodpro-processing-batches.xlsx',
                  'Batches'
                );
                pushToast({ title: 'Exported processing batches', variant: 'info' });
              }}
              className="btn-secondary"
            >
              <Download className="h-4 w-4" />
              Export Excel
            </button>
            {canCreate && (
              <button onClick={openNew} className="btn-primary">
                <Plus className="h-4 w-4" />
                Allocate Batch
              </button>
            )}
          </>
        }
      />

      {/* Filter Bar */}
      <div className="card p-3.5">
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="relative min-w-[200px] flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search batch code, output product, operator..."
              className="input-field pl-9"
            />
          </div>
          <select
            value={stageFilter}
            onChange={(e) => setStageFilter(e.target.value)}
            className="input-field w-auto"
          >
            <option value="ALL">All Stages</option>
            <option value="Planned">Planned</option>
            <option value="In Progress">In Progress</option>
            <option value="Completed">Completed</option>
            <option value="Held">Held</option>
            <option value="Reversed">Reversed</option>
          </select>
        </div>
      </div>

      {/* Table */}
      <div className="card overflow-hidden">
        {batches.length === 0 ? (
          <div className="p-6">
            <EmptyState
              icon={Factory}
              title="No processing batches found"
              description="Allocate an available accepted grading lot to record batch output and loss."
              action={
                canCreate ? (
                  <button onClick={openNew} className="btn-primary">
                    Allocate Batch
                  </button>
                ) : undefined
              }
            />
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full divide-y divide-slate-200 dark:divide-ocean-800">
              <thead className="bg-slate-50/80 dark:bg-ocean-900/50">
                <tr>
                  <th className="table-th">Batch Ref / Code</th>
                  <th className="table-th">Input Lot(s)</th>
                  <th className="table-th">Output Product</th>
                  <th className="table-th">In → Out (kg)</th>
                  <th className="table-th">Yield / Loss</th>
                  <th className="table-th">Operator / Date</th>
                  <th className="table-th">Stage</th>
                  <th className="table-th text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-ocean-800/60">
                {batches.map((b) => (
                  <tr key={b.id} className="hover:bg-slate-50/70 dark:hover:bg-ocean-900/30">
                    <td className="table-td">
                      <div className="font-mono text-xs font-bold text-ocean-900 dark:text-tealbrand-300">
                        {b.batchCode}
                      </div>
                      <div className="text-[11px] text-slate-400">{b.refCode}</div>
                    </td>
                    <td className="table-td text-xs">
                      {b.inputs.map((inp) => (
                        <div key={inp.lotGradingId} className="font-mono text-[11px]">
                          {inp.lotRefCode} ({inp.allocatedWeightKg} kg)
                        </div>
                      ))}
                    </td>
                    <td className="table-td text-xs">
                      <div className="font-medium">{b.outputProductLabel}</div>
                      <div className="text-[11px] text-slate-400">{b.outputGrade}</div>
                    </td>
                    <td className="table-td text-xs font-semibold">
                      {b.totalInputWeightKg} → {b.outputWeightKg} kg
                    </td>
                    <td className="table-td text-xs">
                      <span className="font-bold text-tealbrand-700 dark:text-tealbrand-300">
                        {b.recordedYieldPct}%
                      </span>
                      <div className="text-[11px] text-amber-600">
                        Loss: {formatWeight(b.recordedLossKg)}
                      </div>
                    </td>
                    <td className="table-td text-xs">
                      <div>{b.operatorName}</div>
                      <div className="text-[11px] text-slate-400">{b.processDate}</div>
                    </td>
                    <td className="table-td">
                      <StatusBadge status={b.stage} />
                    </td>
                    <td className="table-td">
                      <div className="flex items-center justify-end gap-1.5">
                        {canEdit && b.stage === 'In Progress' && (
                          <button
                            onClick={() => {
                              updateBatchStage(b.id, 'Completed');
                              pushToast({ title: `Completed ${b.batchCode}`, variant: 'success' });
                            }}
                            className="inline-flex items-center gap-1 rounded-lg bg-emerald-50 px-2 py-1 text-xs font-medium text-emerald-700 hover:bg-emerald-100"
                          >
                            <CheckCircle2 className="h-3.5 w-3.5" />
                            Complete
                          </button>
                        )}
                        {canEdit && b.stage !== 'Reversed' && (
                          <button
                            onClick={() => {
                              const res = reverseProcessingBatch(b.id, 'Manual batch reversal requested');
                              if (!res.ok) pushToast({ title: res.error, variant: 'error' });
                              else pushToast({ title: `Reversed ${b.batchCode}`, variant: 'warning' });
                            }}
                            className="rounded p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                            title="Reverse batch (guarded)"
                          >
                            <RotateCcw className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Create Batch Modal */}
      <ModalDialog
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title="Allocate Processing Batch Record"
        subtitle="Only non-quarantined grading lots with available unallocated balance are shown."
      >
        <form onSubmit={handleCreate} className="space-y-4">
          {formError && (
            <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
              {formError}
            </div>
          )}
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <label className="label-text">Input Grading Lot (Available Balance) *</label>
              <select
                value={form.lotGradingId}
                onChange={(e) => {
                  const g = availableGradings.find((x) => x.id === e.target.value);
                  setForm({
                    ...form,
                    lotGradingId: e.target.value,
                    branchId: g?.branchId ?? form.branchId,
                  });
                }}
                className="input-field"
                required
              >
                {availableGradings.length === 0 && <option value="">No available stock</option>}
                {availableGradings.map((g) => (
                  <option key={g.id} value={g.id}>
                    {g.refCode} · {g.lotRefCode} · {g.speciesLabel} (Avail: {g.availableKg} kg)
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="label-text">Batch Code *</label>
              <input
                value={form.batchCode}
                onChange={(e) => setForm({ ...form, batchCode: e.target.value })}
                className="input-field font-mono"
                required
              />
            </div>
            <div>
              <label className="label-text">Process Date *</label>
              <input
                type="date"
                value={form.processDate}
                onChange={(e) => setForm({ ...form, processDate: e.target.value })}
                className="input-field"
                required
              />
            </div>
            <div>
              <label className="label-text">Allocated Input Weight (kg) *</label>
              <input
                type="number"
                step="0.01"
                min="0.01"
                value={form.allocatedWeightKg}
                onChange={(e) => setForm({ ...form, allocatedWeightKg: e.target.value })}
                className="input-field"
                required
              />
            </div>
            <div>
              <label className="label-text">Recorded Output Weight (kg) *</label>
              <input
                type="number"
                step="0.01"
                min="0"
                value={form.outputWeightKg}
                onChange={(e) => setForm({ ...form, outputWeightKg: e.target.value })}
                className="input-field"
                required
              />
            </div>
            <div>
              <label className="label-text">Output Product Label *</label>
              <input
                list="output-products"
                value={form.outputProductLabel}
                onChange={(e) => setForm({ ...form, outputProductLabel: e.target.value })}
                className="input-field"
                required
              />
              <datalist id="output-products">
                {data.settings.outputProductCatalog.map((op) => (
                  <option key={op} value={op} />
                ))}
              </datalist>
            </div>
            <div>
              <label className="label-text">Output Grade *</label>
              <select
                value={form.outputGrade}
                onChange={(e) => setForm({ ...form, outputGrade: e.target.value as LotGrade })}
                className="input-field"
              >
                <option value="Grade A">Grade A</option>
                <option value="Grade B">Grade B</option>
                <option value="Grade C">Grade C</option>
              </select>
            </div>
            <div>
              <label className="label-text">Operator Name *</label>
              <input
                value={form.operatorName}
                onChange={(e) => setForm({ ...form, operatorName: e.target.value })}
                className="input-field"
                required
              />
            </div>
            <div>
              <label className="label-text">Stage *</label>
              <select
                value={form.stage}
                onChange={(e) => setForm({ ...form, stage: e.target.value as BatchStage })}
                className="input-field"
              >
                <option value="Planned">Planned</option>
                <option value="In Progress">In Progress</option>
                <option value="Completed">Completed</option>
              </select>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-tealbrand-200 bg-tealbrand-50/60 px-4 py-2.5 text-xs dark:border-tealbrand-800 dark:bg-tealbrand-950/40">
            <span>
              Recorded Yield: <strong>{preview.recordedYieldPct}%</strong>
            </span>
            <span>
              Recorded Loss: <strong>{formatWeight(preview.recordedLossKg)}</strong>
            </span>
          </div>

          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setModalOpen(false)} className="btn-secondary">
              Cancel
            </button>
            <button type="submit" className="btn-primary">
              Post Batch Record
            </button>
          </div>
        </form>
      </ModalDialog>
    </div>
  );
}
