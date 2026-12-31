import { useMemo, useState } from 'react';
import { Boxes, Download, Lock, Plus, Search, Unlock } from 'lucide-react';
import { useAppStore } from '@/store/useAppStore';
import { useToastStore } from '@/store/useToastStore';
import {
  computeGradingVariance,
  formatWeight,
  getAvailableGradingWeightKg,
  isDateOverdue,
} from '@/domain/calculations';
import { hasPermission } from '@/domain/permissions';
import { exportRowsToExcel } from '@/services/exporters';
import type { LotGrade, LotGrading } from '@/types/domain';
import { EmptyState, ModalDialog, PageHeader, StatusBadge } from '@/components/ui/Primitives';

const GRADES: LotGrade[] = ['Grade A', 'Grade B', 'Grade C', 'Rejected'];

export function GradingPage() {
  const { data, activeRole, activeBranchId, upsertLotGrading, toggleQuarantineGrading } =
    useAppStore();
  const pushToast = useToastStore((s) => s.push);

  const canEdit =
    hasPermission(activeRole, 'grading', 'create') || hasPermission(activeRole, 'grading', 'edit');
  const canReview =
    hasPermission(activeRole, 'grading', 'review') || hasPermission(activeRole, 'grading', 'edit');

  const [search, setSearch] = useState('');
  const [holdFilter, setHoldFilter] = useState<'ALL' | 'OPEN' | 'HELD' | 'OVERDUE'>('ALL');
  const [modalOpen, setModalOpen] = useState(false);

  const scopedLots = useMemo(
    () =>
      data.receivingLots.filter(
        (l) => !l.archived && (activeBranchId === 'ALL' || l.branchId === activeBranchId)
      ),
    [data.receivingLots, activeBranchId]
  );

  const scopedGradings = useMemo(() => {
    const q = search.trim().toLowerCase();
    return data.lotGradings
      .filter((g) => !g.archived && (activeBranchId === 'ALL' || g.branchId === activeBranchId))
      .filter((g) => {
        if (holdFilter === 'HELD') return g.holdStatus;
        if (holdFilter === 'OPEN') return !g.holdStatus;
        if (holdFilter === 'OVERDUE') return isDateOverdue(g.expiryAsEntered);
        return true;
      })
      .filter((g) =>
        !q
          ? true
          : g.refCode.toLowerCase().includes(q) ||
            g.lotRefCode.toLowerCase().includes(q) ||
            g.speciesLabel.toLowerCase().includes(q) ||
            g.coldLocation.toLowerCase().includes(q)
      );
  }, [data.lotGradings, activeBranchId, holdFilter, search]);

  const [form, setForm] = useState({
    receivingLotId: scopedLots[0]?.id ?? '',
    grade: 'Grade A' as LotGrade,
    acceptedWeightKg: '0',
    rejectedWeightKg: '0',
    coldLocation: data.settings.coldLocations[0] ?? 'Cold Store C-01',
    holdStatus: false,
    holdReason: '',
    expiryAsEntered: '2027-02-28',
    reviewNote: '',
    reviewedBy: 'Dr. Kavitha Nair (QA Demo)',
  });
  const [formError, setFormError] = useState('');

  const selectedLot = data.receivingLots.find((l) => l.id === form.receivingLotId);
  const previewVariance = selectedLot
    ? computeGradingVariance(
        selectedLot.receivedWeightKg,
        Number(form.acceptedWeightKg) || 0,
        Number(form.rejectedWeightKg) || 0
      )
    : 0;

  function openNew(lotId?: string, existing?: LotGrading) {
    const targetId = lotId ?? existing?.receivingLotId ?? scopedLots[0]?.id ?? '';
    const lot = data.receivingLots.find((l) => l.id === targetId);
    setFormError('');
    setForm({
      receivingLotId: targetId,
      grade: existing?.grade ?? (lot?.grade === 'Pending' ? 'Grade A' : lot?.grade ?? 'Grade A'),
      acceptedWeightKg: existing ? String(existing.acceptedWeightKg) : String(lot?.receivedWeightKg ?? 0),
      rejectedWeightKg: existing ? String(existing.rejectedWeightKg) : '0',
      coldLocation: existing?.coldLocation ?? data.settings.coldLocations[0] ?? 'Cold Store C-01',
      holdStatus: existing?.holdStatus ?? false,
      holdReason: existing?.holdReason ?? '',
      expiryAsEntered: existing?.expiryAsEntered ?? '2027-02-28',
      reviewNote: existing?.reviewNote ?? 'Manual arithmetic reconciliation entered.',
      reviewedBy: existing?.reviewedBy ?? 'Senthil Murugan (Intake)',
    });
    setModalOpen(true);
  }

  function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setFormError('');
    const res = upsertLotGrading({
      receivingLotId: form.receivingLotId,
      grade: form.grade,
      acceptedWeightKg: Number(form.acceptedWeightKg),
      rejectedWeightKg: Number(form.rejectedWeightKg),
      coldLocation: form.coldLocation,
      holdStatus: form.holdStatus,
      holdReason: form.holdReason,
      expiryAsEntered: form.expiryAsEntered,
      reviewNote: form.reviewNote,
      reviewedBy: form.reviewedBy,
    });
    if (!res.ok) {
      setFormError(res.error);
      return;
    }
    pushToast({
      title: 'Grading record saved',
      description: `${res.data.refCode} · ${res.data.status}`,
      variant: 'success',
    });
    setModalOpen(false);
  }

  const locationSummary = useMemo(() => {
    const map = new Map<string, { weightKg: number; count: number; held: boolean }>();
    for (const g of scopedGradings) {
      const avail = getAvailableGradingWeightKg(g, data.processingBatches);
      const curr = map.get(g.coldLocation) ?? { weightKg: 0, count: 0, held: false };
      map.set(g.coldLocation, {
        weightKg: curr.weightKg + (g.holdStatus ? g.acceptedWeightKg : avail),
        count: curr.count + 1,
        held: curr.held || g.holdStatus,
      });
    }
    return Array.from(map.entries());
  }, [scopedGradings, data.processingBatches]);

  return (
    <div className="space-y-5">
      <PageHeader
        title="Lot Grading & Cold-Room Stock"
        subtitle="Arithmetic weight reconciliation and manual quarantine holds. Never infers actual food safety or freshness."
        actions={
          <>
            <button
              onClick={() => {
                exportRowsToExcel(
                  scopedGradings.map((g) => ({
                    Ref: g.refCode,
                    Lot: g.lotRefCode,
                    Species: g.speciesLabel,
                    Grade: g.grade,
                    ReceivedKg: g.totalReceivedKg,
                    AcceptedKg: g.acceptedWeightKg,
                    RejectedKg: g.rejectedWeightKg,
                    AvailableForBatchKg: getAvailableGradingWeightKg(g, data.processingBatches),
                    Location: g.coldLocation,
                    HoldStatus: g.holdStatus ? 'Quarantined' : 'Clear',
                    ExpiryAsEntered: g.expiryAsEntered,
                    Status: g.status,
                  })),
                  'leo-seafoodpro-grading-stock.xlsx',
                  'GradingStock'
                );
                pushToast({ title: 'Exported grading & stock ledger', variant: 'info' });
              }}
              className="btn-secondary"
            >
              <Download className="h-4 w-4" />
              Export Excel
            </button>
            {canEdit && (
              <button onClick={() => openNew()} className="btn-primary">
                <Plus className="h-4 w-4" />
                Record Grading
              </button>
            )}
          </>
        }
      />

      {/* Cold-Room Location Summary Cards */}
      {locationSummary.length > 0 && (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {locationSummary.map(([loc, info]) => (
            <div
              key={loc}
              className={`card p-3.5 ${
                info.held ? 'border-rose-200 dark:border-rose-900' : ''
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="truncate text-xs font-semibold text-ocean-950 dark:text-white">
                  {loc}
                </span>
                {info.held && <StatusBadge status="Hold" />}
              </div>
              <div className="mt-1.5 text-lg font-bold text-ocean-900 dark:text-tealbrand-300">
                {formatWeight(info.weightKg)}
              </div>
              <div className="text-[11px] text-slate-500">{info.count} lot record(s)</div>
            </div>
          ))}
        </div>
      )}

      {/* Filter Bar */}
      <div className="card p-3.5">
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="relative min-w-[200px] flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search grading ref, lot, species, cold location..."
              className="input-field pl-9"
            />
          </div>
          <select
            value={holdFilter}
            onChange={(e) => setHoldFilter(e.target.value as 'ALL' | 'OPEN' | 'HELD' | 'OVERDUE')}
            className="input-field w-auto"
          >
            <option value="ALL">All Records</option>
            <option value="OPEN">Available / Clear</option>
            <option value="HELD">Quarantined / Hold</option>
            <option value="OVERDUE">Past Entered Expiry</option>
          </select>
        </div>
      </div>

      {/* Table */}
      <div className="card overflow-hidden">
        {scopedGradings.length === 0 ? (
          <div className="p-6">
            <EmptyState
              icon={Boxes}
              title="No grading records found"
              description="Grade a receiving lot to reconcile accepted vs rejected weights."
              action={
                canEdit ? (
                  <button onClick={() => openNew()} className="btn-primary">
                    Record Grading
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
                  <th className="table-th">Grading / Lot</th>
                  <th className="table-th">Species & Grade</th>
                  <th className="table-th">Accepted / Rejected</th>
                  <th className="table-th">Available Balance</th>
                  <th className="table-th">Location</th>
                  <th className="table-th">Expiry (Entered)</th>
                  <th className="table-th">Status</th>
                  <th className="table-th text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-ocean-800/60">
                {scopedGradings.map((g) => {
                  const avail = getAvailableGradingWeightKg(g, data.processingBatches);
                  const overdue = isDateOverdue(g.expiryAsEntered);
                  return (
                    <tr key={g.id} className="hover:bg-slate-50/70 dark:hover:bg-ocean-900/30">
                      <td className="table-td">
                        <div className="font-mono text-xs font-bold text-ocean-900 dark:text-tealbrand-300">
                          {g.refCode}
                        </div>
                        <div className="text-[11px] text-slate-400">{g.lotRefCode}</div>
                      </td>
                      <td className="table-td text-xs">
                        <div className="font-medium">{g.speciesLabel}</div>
                        <div className="text-[11px] text-slate-500">{g.grade}</div>
                      </td>
                      <td className="table-td text-xs">
                        <span className="font-semibold text-emerald-700 dark:text-emerald-300">
                          {g.acceptedWeightKg} kg
                        </span>{' '}
                        /{' '}
                        <span className="text-rose-600 dark:text-rose-300">
                          {g.rejectedWeightKg} kg
                        </span>
                      </td>
                      <td className="table-td text-xs font-bold text-ocean-950 dark:text-white">
                        {formatWeight(avail)}
                      </td>
                      <td className="table-td text-xs">{g.coldLocation}</td>
                      <td className="table-td text-xs">
                        <span className={overdue ? 'font-semibold text-rose-600' : ''}>
                          {g.expiryAsEntered}
                        </span>
                        {overdue && <div className="text-[10px] text-rose-500">Past entered date</div>}
                      </td>
                      <td className="table-td">
                        <StatusBadge status={g.status} />
                      </td>
                      <td className="table-td">
                        <div className="flex items-center justify-end gap-1.5">
                          {canEdit && (
                            <button
                              onClick={() => openNew(g.receivingLotId, g)}
                              className="btn-secondary px-2.5 py-1 text-xs"
                            >
                              Edit
                            </button>
                          )}
                          {canReview && (
                            <button
                              onClick={() => {
                                const res = toggleQuarantineGrading(
                                  g.id,
                                  !g.holdStatus,
                                  !g.holdStatus
                                    ? 'Manual quarantine hold toggled from stock table.'
                                    : 'Released from manual quarantine hold.'
                                );
                                if (!res.ok) pushToast({ title: res.error, variant: 'error' });
                                else
                                  pushToast({
                                    title: !g.holdStatus ? 'Placed on Quarantine' : 'Hold Released',
                                    description: g.refCode,
                                    variant: !g.holdStatus ? 'warning' : 'success',
                                  });
                              }}
                              className={`rounded-lg p-1.5 text-xs ${
                                g.holdStatus
                                  ? 'bg-emerald-50 text-emerald-700 hover:bg-emerald-100'
                                  : 'bg-rose-50 text-rose-700 hover:bg-rose-100'
                              }`}
                              title={g.holdStatus ? 'Release hold' : 'Quarantine hold'}
                            >
                              {g.holdStatus ? <Unlock className="h-3.5 w-3.5" /> : <Lock className="h-3.5 w-3.5" />}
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

      {/* Modal */}
      <ModalDialog
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title="Record Lot Grading & Stock Split"
        subtitle="Accepted + Rejected must not exceed the receiving lot's entered weight."
      >
        <form onSubmit={handleSave} className="space-y-4">
          {formError && (
            <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
              {formError}
            </div>
          )}
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <label className="label-text">Receiving Lot *</label>
              <select
                value={form.receivingLotId}
                onChange={(e) => {
                  const lot = data.receivingLots.find((l) => l.id === e.target.value);
                  setForm({
                    ...form,
                    receivingLotId: e.target.value,
                    acceptedWeightKg: lot ? String(lot.receivedWeightKg) : '0',
                    rejectedWeightKg: '0',
                  });
                }}
                className="input-field"
              >
                {scopedLots.map((l) => (
                  <option key={l.id} value={l.id}>
                    {l.refCode} — {l.speciesLabel} ({l.receivedWeightKg} kg)
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="label-text">Assigned Grade *</label>
              <select
                value={form.grade}
                onChange={(e) => setForm({ ...form, grade: e.target.value as LotGrade })}
                className="input-field"
              >
                {GRADES.map((g) => (
                  <option key={g} value={g}>
                    {g}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="label-text">Cold-Room Location *</label>
              <select
                value={form.coldLocation}
                onChange={(e) => setForm({ ...form, coldLocation: e.target.value })}
                className="input-field"
              >
                {data.settings.coldLocations.map((loc) => (
                  <option key={loc} value={loc}>
                    {loc}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="label-text">Accepted Weight (kg) *</label>
              <input
                type="number"
                step="0.01"
                min="0"
                value={form.acceptedWeightKg}
                onChange={(e) => setForm({ ...form, acceptedWeightKg: e.target.value })}
                className="input-field"
                required
              />
            </div>
            <div>
              <label className="label-text">Rejected Weight (kg) *</label>
              <input
                type="number"
                step="0.01"
                min="0"
                value={form.rejectedWeightKg}
                onChange={(e) => setForm({ ...form, rejectedWeightKg: e.target.value })}
                className="input-field"
                required
              />
            </div>
            <div>
              <label className="label-text">Expiry As Entered *</label>
              <input
                type="date"
                value={form.expiryAsEntered}
                onChange={(e) => setForm({ ...form, expiryAsEntered: e.target.value })}
                className="input-field"
                required
              />
            </div>
            <div>
              <label className="label-text">Reviewed By *</label>
              <input
                value={form.reviewedBy}
                onChange={(e) => setForm({ ...form, reviewedBy: e.target.value })}
                className="input-field"
                required
              />
            </div>
          </div>

          <label className="flex items-center gap-2 rounded-lg border border-rose-200 bg-rose-50/50 p-2.5 text-xs text-rose-800 dark:border-rose-900 dark:bg-rose-950/30 dark:text-rose-200">
            <input
              type="checkbox"
              checked={form.holdStatus}
              onChange={(e) => setForm({ ...form, holdStatus: e.target.checked })}
              className="rounded border-rose-300 text-rose-600 focus:ring-rose-500"
            />
            Place lot under manual quarantine hold (blocks batch allocation)
          </label>

          {form.holdStatus && (
            <div>
              <label className="label-text">Quarantine Hold Reason</label>
              <input
                value={form.holdReason}
                onChange={(e) => setForm({ ...form, holdReason: e.target.value })}
                className="input-field"
                placeholder="Administrative hold note"
              />
            </div>
          )}

          <div>
            <label className="label-text">Review Note *</label>
            <textarea
              rows={2}
              value={form.reviewNote}
              onChange={(e) => setForm({ ...form, reviewNote: e.target.value })}
              className="input-field"
              required
            />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-tealbrand-200 bg-tealbrand-50/60 px-4 py-2.5 text-xs dark:border-tealbrand-800 dark:bg-tealbrand-950/40">
            <span>
              Lot Received: <strong>{selectedLot ? `${selectedLot.receivedWeightKg} kg` : '—'}</strong>
            </span>
            <span className={previewVariance < 0 ? 'font-bold text-rose-600' : ''}>
              Unreconciled Variance: <strong>{previewVariance} kg</strong>
            </span>
          </div>

          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setModalOpen(false)} className="btn-secondary">
              Cancel
            </button>
            <button type="submit" className="btn-primary">
              Save Grading Record
            </button>
          </div>
        </form>
      </ModalDialog>
    </div>
  );
}
