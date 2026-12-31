import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Anchor,
  Archive,
  Copy,
  Download,
  Edit3,
  Eye,
  Plus,
  RotateCcw,
  Search,
  Upload,
} from 'lucide-react';
import { useAppStore } from '@/store/useAppStore';
import { useToastStore } from '@/store/useToastStore';
import { receivingLotSchema } from '@/domain/validation';
import { convertToKg, formatInr, formatWeight, round2 } from '@/domain/calculations';
import { getRoleDefinition, hasPermission } from '@/domain/permissions';
import { exportRowsToCsv, exportRowsToExcel, parseSpreadsheetFile } from '@/services/exporters';
import type { LotGrade, ReceivingLot, WeightUnit } from '@/types/domain';
import {
  EmptyState,
  ModalDialog,
  PageHeader,
  SlideOver,
  StatusBadge,
} from '@/components/ui/Primitives';

const GRADES: LotGrade[] = ['Grade A', 'Grade B', 'Grade C', 'Rejected', 'Pending'];
const UNITS: WeightUnit[] = ['kg', 'g', 'MT', 'crates'];

export function ReceivingPage() {
  const {
    data,
    activeRole,
    activeBranchId,
    addReceivingLot,
    updateReceivingLot,
    archiveReceivingLot,
    restoreReceivingLot,
  } = useAppStore();
  const pushToast = useToastStore((s) => s.push);

  const canCreate = hasPermission(activeRole, 'receiving', 'create');
  const canEdit = hasPermission(activeRole, 'receiving', 'edit');
  const canArchive = hasPermission(activeRole, 'receiving', 'archive');
  const canExport = hasPermission(activeRole, 'receiving', 'export');
  const roleLabel = getRoleDefinition(activeRole).label;

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [gradeFilter, setGradeFilter] = useState('ALL');
  const [showArchived, setShowArchived] = useState(false);
  const [sortBy, setSortBy] = useState<'date' | 'weight' | 'cost'>('date');

  const [modalOpen, setModalOpen] = useState(false);
  const [editingLot, setEditingLot] = useState<ReceivingLot | null>(null);
  const [detailLot, setDetailLot] = useState<ReceivingLot | null>(null);
  const [importOpen, setImportOpen] = useState(false);
  const [importRows, setImportRows] = useState<Record<string, string>[]>([]);
  const [importHeaders, setImportHeaders] = useState<string[]>([]);
  const [importSummary, setImportSummary] = useState<string>('');

  const defaultBranch = activeBranchId === 'ALL' ? data.branches[0]?.id ?? 'br-tut' : activeBranchId;
  const [form, setForm] = useState({
    branchId: defaultBranch,
    supplierId: data.suppliers[0]?.id ?? '',
    speciesLabel: data.settings.speciesCatalog[0] ?? 'Vannamei Shrimp (Head-On)',
    lotNumber: '',
    enteredQty: '500',
    enteredUnit: 'kg' as WeightUnit,
    receivedAt: new Date().toISOString().slice(0, 16),
    recordedTempLabel: '2.0°C (entered)',
    recordedConditionNote: '',
    grade: 'Pending' as LotGrade,
    unitCostInr: '400',
  });
  const [formError, setFormError] = useState('');

  const filteredLots = useMemo(() => {
    const q = search.trim().toLowerCase();
    return data.receivingLots
      .filter((l) => (activeBranchId === 'ALL' ? true : l.branchId === activeBranchId))
      .filter((l) => (showArchived ? true : !l.archived))
      .filter((l) => (statusFilter === 'ALL' ? true : l.status === statusFilter))
      .filter((l) => (gradeFilter === 'ALL' ? true : l.grade === gradeFilter))
      .filter((l) =>
        !q
          ? true
          : l.refCode.toLowerCase().includes(q) ||
            l.lotNumber.toLowerCase().includes(q) ||
            l.supplierAlias.toLowerCase().includes(q) ||
            l.speciesLabel.toLowerCase().includes(q)
      )
      .sort((a, b) => {
        if (sortBy === 'weight') return b.receivedWeightKg - a.receivedWeightKg;
        if (sortBy === 'cost') return b.totalCostInr - a.totalCostInr;
        return b.receivedAt.localeCompare(a.receivedAt);
      });
  }, [data.receivingLots, activeBranchId, showArchived, statusFilter, gradeFilter, search, sortBy]);

  const previewWeightKg = convertToKg(Number(form.enteredQty) || 0, form.enteredUnit);
  const previewCostInr = round2(previewWeightKg * (Number(form.unitCostInr) || 0));

  function openCreate(duplicateFrom?: ReceivingLot) {
    setEditingLot(null);
    setFormError('');
    setForm({
      branchId: duplicateFrom?.branchId ?? defaultBranch,
      supplierId: duplicateFrom?.supplierId ?? data.suppliers[0]?.id ?? '',
      speciesLabel: duplicateFrom?.speciesLabel ?? data.settings.speciesCatalog[0] ?? '',
      lotNumber: duplicateFrom
        ? `${duplicateFrom.lotNumber}-COPY`
        : `RCV-${new Date().getMonth() + 1}${new Date().getDate()}-${Math.floor(Math.random() * 90 + 10)}`,
      enteredQty: duplicateFrom ? String(duplicateFrom.enteredQty) : '500',
      enteredUnit: duplicateFrom?.enteredUnit ?? 'kg',
      receivedAt: new Date().toISOString().slice(0, 16),
      recordedTempLabel: duplicateFrom?.recordedTempLabel ?? '2.0°C (entered)',
      recordedConditionNote: duplicateFrom?.recordedConditionNote ?? 'Standard arrival slip checked.',
      grade: duplicateFrom?.grade ?? 'Pending',
      unitCostInr: duplicateFrom ? String(duplicateFrom.unitCostInr) : '400',
    });
    setModalOpen(true);
  }

  function openEdit(lot: ReceivingLot) {
    setEditingLot(lot);
    setFormError('');
    setForm({
      branchId: lot.branchId,
      supplierId: lot.supplierId,
      speciesLabel: lot.speciesLabel,
      lotNumber: lot.lotNumber,
      enteredQty: String(lot.enteredQty),
      enteredUnit: lot.enteredUnit,
      receivedAt: lot.receivedAt.slice(0, 16),
      recordedTempLabel: lot.recordedTempLabel,
      recordedConditionNote: lot.recordedConditionNote,
      grade: lot.grade,
      unitCostInr: String(lot.unitCostInr),
    });
    setModalOpen(true);
  }

  function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setFormError('');
    const parsed = receivingLotSchema.safeParse({
      branchId: form.branchId,
      supplierId: form.supplierId,
      speciesLabel: form.speciesLabel,
      lotNumber: form.lotNumber,
      enteredQty: Number(form.enteredQty),
      enteredUnit: form.enteredUnit,
      receivedAt: new Date(form.receivedAt).toISOString(),
      recordedTempLabel: form.recordedTempLabel,
      recordedConditionNote: form.recordedConditionNote,
      grade: form.grade,
      unitCostInr: Number(form.unitCostInr),
    });
    if (!parsed.success) {
      setFormError(parsed.error.issues[0]?.message ?? 'Please check entered values.');
      return;
    }

    if (editingLot) {
      const receivedWeightKg = convertToKg(parsed.data.enteredQty, parsed.data.enteredUnit);
      const supplier = data.suppliers.find((s) => s.id === parsed.data.supplierId);
      const res = updateReceivingLot(editingLot.id, {
        ...parsed.data,
        supplierAlias: supplier?.alias ?? editingLot.supplierAlias,
        receivedWeightKg,
        totalCostInr: round2(receivedWeightKg * parsed.data.unitCostInr),
      });
      if (!res.ok) {
        setFormError(res.error);
        return;
      }
      pushToast({ title: 'Receiving lot updated', description: editingLot.refCode, variant: 'success' });
    } else {
      const res = addReceivingLot(parsed.data);
      if (!res.ok) {
        setFormError(res.error);
        return;
      }
      pushToast({
        title: 'Receiving lot recorded',
        description: `${res.data.refCode} (${formatWeight(res.data.receivedWeightKg)})`,
        variant: 'success',
      });
    }
    setModalOpen(false);
  }

  function handleExport(kind: 'csv' | 'xlsx') {
    const rows = filteredLots.map((l) => ({
      Reference: l.refCode,
      SupplierAlias: l.supplierAlias,
      Species: l.speciesLabel,
      LotNumber: l.lotNumber,
      WeightKg: l.receivedWeightKg,
      EnteredQty: `${l.enteredQty} ${l.enteredUnit}`,
      TempNote: l.recordedTempLabel,
      ConditionNote: l.recordedConditionNote,
      Grade: l.grade,
      UnitCostINR: l.unitCostInr,
      TotalCostINR: l.totalCostInr,
      Status: l.status,
      ReceivedAt: l.receivedAt.slice(0, 16).replace('T', ' '),
    }));
    if (kind === 'csv') exportRowsToCsv(rows, 'leo-seafoodpro-receiving-lots.csv');
    else exportRowsToExcel(rows, 'leo-seafoodpro-receiving-lots.xlsx', 'ReceivingLots');
    pushToast({ title: `Exported ${rows.length} rows (${kind.toUpperCase()})`, variant: 'info' });
  }

  async function handleImportFile(file: File) {
    const parsed = await parseSpreadsheetFile(file);
    setImportHeaders(parsed.headers);
    setImportRows(parsed.rows.slice(0, 50));
    setImportSummary('');
  }

  function executeImport() {
    let added = 0;
    let skipped = 0;
    for (const r of importRows) {
      const species = r.Species || r.speciesLabel || r.species || '';
      const lotNum = r.LotNumber || r.lotNumber || '';
      const qty = Number(r.WeightKg || r.enteredQty || 0);
      if (!species || !lotNum || !(qty > 0)) {
        skipped++;
        continue;
      }
      const res = addReceivingLot({
        branchId: defaultBranch,
        supplierId: data.suppliers[0]?.id ?? '',
        speciesLabel: species,
        lotNumber: lotNum,
        enteredQty: qty,
        enteredUnit: 'kg',
        receivedAt: new Date().toISOString(),
        recordedTempLabel: r.TempNote || '2.0°C (imported)',
        recordedConditionNote: r.ConditionNote || 'Imported from CSV/Excel preview.',
        grade: 'Pending',
        unitCostInr: Number(r.UnitCostINR || 350),
      });
      if (res.ok) added++;
      else skipped++;
    }
    setImportSummary(`Imported ${added} lot(s); skipped ${skipped} invalid or duplicate row(s).`);
    pushToast({ title: `Import complete: ${added} added, ${skipped} skipped`, variant: 'success' });
  }

  return (
    <div className="space-y-5">
      <PageHeader
        title="Supplier & Receiving Lots"
        subtitle="Trace fictional source lots with entered quantities, unit conversion, and intake notes. No handling or seafood safety advice."
        actions={
          <>
            {canCreate && (
              <button onClick={() => setImportOpen(true)} className="btn-secondary">
                <Upload className="h-4 w-4" />
                Import CSV/XLSX
              </button>
            )}
            {canExport && (
              <button onClick={() => handleExport('xlsx')} className="btn-secondary">
                <Download className="h-4 w-4" />
                Excel
              </button>
            )}
            {canCreate && (
              <button onClick={() => openCreate()} className="btn-primary">
                <Plus className="h-4 w-4" />
                Receive Lot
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
              placeholder="Filter by lot ref, supplier alias, species..."
              className="input-field pl-9"
            />
          </div>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="input-field w-auto"
          >
            <option value="ALL">All Statuses</option>
            <option value="Pending Grading">Pending Grading</option>
            <option value="Received">Received</option>
            <option value="Graded">Graded</option>
            <option value="Held">Held</option>
            <option value="Archived">Archived</option>
          </select>
          <select
            value={gradeFilter}
            onChange={(e) => setGradeFilter(e.target.value)}
            className="input-field w-auto"
          >
            <option value="ALL">All Grades</option>
            {GRADES.map((g) => (
              <option key={g} value={g}>
                {g}
              </option>
            ))}
          </select>
          <select
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as 'date' | 'weight' | 'cost')}
            className="input-field w-auto"
          >
            <option value="date">Sort: Latest</option>
            <option value="weight">Sort: Weight (High)</option>
            <option value="cost">Sort: Cost (High)</option>
          </select>
          <label className="flex items-center gap-1.5 text-xs text-slate-600 dark:text-slate-300">
            <input
              type="checkbox"
              checked={showArchived}
              onChange={(e) => setShowArchived(e.target.checked)}
              className="rounded border-slate-300 text-tealbrand-600 focus:ring-tealbrand-500"
            />
            Show archived
          </label>
        </div>
      </div>

      {/* Data Table */}
      <div className="card overflow-hidden">
        {filteredLots.length === 0 ? (
          <div className="p-6">
            <EmptyState
              icon={Anchor}
              title="No receiving lots match filters"
              description="Try clearing search/filters or record a new supplier arrival."
              action={
                canCreate ? (
                  <button onClick={() => openCreate()} className="btn-primary">
                    <Plus className="h-4 w-4" />
                    Receive Lot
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
                  <th className="table-th">Ref / Lot #</th>
                  <th className="table-th">Supplier Alias</th>
                  <th className="table-th">Species Label</th>
                  <th className="table-th">Weight (kg)</th>
                  <th className="table-th">Grade</th>
                  <th className="table-th">Total Cost</th>
                  <th className="table-th">Entered Temp</th>
                  <th className="table-th">Status</th>
                  <th className="table-th text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-ocean-800/60">
                {filteredLots.map((lot) => (
                  <tr key={lot.id} className="hover:bg-slate-50/70 dark:hover:bg-ocean-900/30">
                    <td className="table-td">
                      <button
                        onClick={() => setDetailLot(lot)}
                        className="font-mono text-xs font-bold text-ocean-900 hover:text-tealbrand-600 dark:text-tealbrand-300"
                      >
                        {lot.refCode}
                      </button>
                      <div className="text-[11px] text-slate-400">{lot.lotNumber}</div>
                    </td>
                    <td className="table-td text-xs font-medium">{lot.supplierAlias}</td>
                    <td className="table-td text-xs">{lot.speciesLabel}</td>
                    <td className="table-td text-xs font-semibold">
                      {formatWeight(lot.receivedWeightKg)}
                      {lot.enteredUnit !== 'kg' && (
                        <div className="text-[10px] font-normal text-slate-400">
                          ({lot.enteredQty} {lot.enteredUnit})
                        </div>
                      )}
                    </td>
                    <td className="table-td">
                      <span className="badge bg-ocean-50 text-ocean-800 dark:bg-ocean-800 dark:text-ocean-200">
                        {lot.grade}
                      </span>
                    </td>
                    <td className="table-td text-xs font-medium">{formatInr(lot.totalCostInr)}</td>
                    <td className="table-td text-xs text-slate-500">{lot.recordedTempLabel}</td>
                    <td className="table-td">
                      <StatusBadge status={lot.status} />
                    </td>
                    <td className="table-td">
                      <div className="flex items-center justify-end gap-1">
                        <button
                          onClick={() => setDetailLot(lot)}
                          className="rounded p-1.5 text-slate-500 hover:bg-slate-100 hover:text-ocean-900 dark:hover:bg-ocean-800"
                          title="View details"
                        >
                          <Eye className="h-3.5 w-3.5" />
                        </button>
                        {canEdit && !lot.archived && (
                          <button
                            onClick={() => openEdit(lot)}
                            className="rounded p-1.5 text-slate-500 hover:bg-slate-100 hover:text-tealbrand-700 dark:hover:bg-ocean-800"
                            title="Edit lot"
                          >
                            <Edit3 className="h-3.5 w-3.5" />
                          </button>
                        )}
                        {canCreate && !lot.archived && (
                          <button
                            onClick={() => openCreate(lot)}
                            className="rounded p-1.5 text-slate-500 hover:bg-slate-100 hover:text-ocean-900 dark:hover:bg-ocean-800"
                            title="Duplicate lot"
                          >
                            <Copy className="h-3.5 w-3.5" />
                          </button>
                        )}
                        {canArchive && !lot.archived && (
                          <button
                            onClick={() => {
                              const res = archiveReceivingLot(lot.id, 'Archived from intake list');
                              if (!res.ok) pushToast({ title: res.error, variant: 'error' });
                              else pushToast({ title: `Archived ${lot.refCode}`, variant: 'info' });
                            }}
                            className="rounded p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                            title="Archive lot"
                          >
                            <Archive className="h-3.5 w-3.5" />
                          </button>
                        )}
                        {canArchive && lot.archived && (
                          <button
                            onClick={() => {
                              restoreReceivingLot(lot.id);
                              pushToast({ title: `Restored ${lot.refCode}`, variant: 'success' });
                            }}
                            className="rounded p-1.5 text-emerald-600 hover:bg-emerald-50"
                            title="Restore lot"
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

      {/* Create / Edit Modal */}
      <ModalDialog
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editingLot ? `Edit Lot ${editingLot.refCode}` : 'Record New Receiving Lot'}
        subtitle={`Logged under demo role: ${roleLabel}. Enter manual arrival weights and reference notes.`}
      >
        <form onSubmit={handleSave} className="space-y-4">
          {formError && (
            <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700 dark:border-rose-900 dark:bg-rose-950/60 dark:text-rose-200">
              {formError}
            </div>
          )}
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="label-text">Branch / Plant *</label>
              <select
                value={form.branchId}
                onChange={(e) => setForm({ ...form, branchId: e.target.value })}
                className="input-field"
                disabled={Boolean(editingLot)}
              >
                {data.branches.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="label-text">Supplier Alias *</label>
              <select
                value={form.supplierId}
                onChange={(e) => setForm({ ...form, supplierId: e.target.value })}
                className="input-field"
              >
                {data.suppliers.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.alias} — {s.displayName}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="label-text">Species Label *</label>
              <input
                list="species-list"
                value={form.speciesLabel}
                onChange={(e) => setForm({ ...form, speciesLabel: e.target.value })}
                className="input-field"
                required
              />
              <datalist id="species-list">
                {data.settings.speciesCatalog.map((sp) => (
                  <option key={sp} value={sp} />
                ))}
              </datalist>
            </div>
            <div>
              <label className="label-text">Lot Number (Unique) *</label>
              <input
                value={form.lotNumber}
                onChange={(e) => setForm({ ...form, lotNumber: e.target.value })}
                className="input-field font-mono"
                required
              />
            </div>
            <div>
              <label className="label-text">Entered Quantity *</label>
              <input
                type="number"
                step="0.01"
                min="0.01"
                value={form.enteredQty}
                onChange={(e) => setForm({ ...form, enteredQty: e.target.value })}
                className="input-field"
                required
              />
            </div>
            <div>
              <label className="label-text">Unit (1 crate = 20 kg ref) *</label>
              <select
                value={form.enteredUnit}
                onChange={(e) => setForm({ ...form, enteredUnit: e.target.value as WeightUnit })}
                className="input-field"
              >
                {UNITS.map((u) => (
                  <option key={u} value={u}>
                    {u}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="label-text">Received Date/Time *</label>
              <input
                type="datetime-local"
                value={form.receivedAt}
                onChange={(e) => setForm({ ...form, receivedAt: e.target.value })}
                className="input-field"
                required
              />
            </div>
            <div>
              <label className="label-text">Initial Grade (Entered)</label>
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
              <label className="label-text">Recorded Temp Note *</label>
              <input
                value={form.recordedTempLabel}
                onChange={(e) => setForm({ ...form, recordedTempLabel: e.target.value })}
                className="input-field"
                placeholder="e.g. 2.1°C (entered)"
                required
              />
            </div>
            <div>
              <label className="label-text">Unit Cost (₹ / kg) *</label>
              <input
                type="number"
                step="0.01"
                min="0"
                value={form.unitCostInr}
                onChange={(e) => setForm({ ...form, unitCostInr: e.target.value })}
                className="input-field"
                required
              />
            </div>
          </div>

          <div>
            <label className="label-text">Recorded Condition / Arrival Note *</label>
            <textarea
              rows={2}
              value={form.recordedConditionNote}
              onChange={(e) => setForm({ ...form, recordedConditionNote: e.target.value })}
              className="input-field"
              placeholder="Administrative arrival slip observation (not a food safety determination)"
              required
            />
          </div>

          {/* Calculation Preview */}
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-tealbrand-200 bg-tealbrand-50/60 px-4 py-2.5 text-xs dark:border-tealbrand-800 dark:bg-tealbrand-950/40">
            <span>
              Converted weight: <strong>{formatWeight(previewWeightKg)}</strong>
            </span>
            <span>
              Estimated lot cost: <strong>{formatInr(previewCostInr)}</strong>
            </span>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setModalOpen(false)} className="btn-secondary">
              Cancel
            </button>
            <button type="submit" className="btn-primary">
              {editingLot ? 'Save Changes' : 'Post Receiving Lot'}
            </button>
          </div>
        </form>
      </ModalDialog>

      {/* Detail Drawer */}
      <SlideOver
        open={Boolean(detailLot)}
        onClose={() => setDetailLot(null)}
        title={detailLot?.refCode ?? ''}
        subtitle={detailLot ? `${detailLot.speciesLabel} · ${detailLot.supplierAlias}` : ''}
      >
        {detailLot && (
          <div className="space-y-4 text-xs">
            <div className="flex items-center justify-between">
              <StatusBadge status={detailLot.status} />
              <Link
                to="/grading"
                onClick={() => setDetailLot(null)}
                className="btn-teal py-1.5 text-xs"
              >
                Open Grading & Stock
              </Link>
            </div>
            <div className="grid grid-cols-2 gap-3 rounded-xl bg-slate-50 p-4 dark:bg-ocean-900/50">
              <div>
                <span className="text-slate-400">Lot Number</span>
                <div className="font-mono font-semibold">{detailLot.lotNumber}</div>
              </div>
              <div>
                <span className="text-slate-400">Received Weight</span>
                <div className="font-semibold">{formatWeight(detailLot.receivedWeightKg)}</div>
              </div>
              <div>
                <span className="text-slate-400">Entered Quantity</span>
                <div className="font-semibold">
                  {detailLot.enteredQty} {detailLot.enteredUnit}
                </div>
              </div>
              <div>
                <span className="text-slate-400">Total Cost</span>
                <div className="font-semibold">{formatInr(detailLot.totalCostInr)}</div>
              </div>
              <div>
                <span className="text-slate-400">Grade</span>
                <div className="font-semibold">{detailLot.grade}</div>
              </div>
              <div>
                <span className="text-slate-400">Temp Note (entered)</span>
                <div className="font-semibold">{detailLot.recordedTempLabel}</div>
              </div>
            </div>
            <div>
              <div className="label-text">Condition Note</div>
              <p className="rounded-lg border border-slate-200 p-3 text-slate-600 dark:border-ocean-800 dark:text-slate-300">
                {detailLot.recordedConditionNote}
              </p>
            </div>
            <div>
              <div className="label-text">Linked Stock Movements</div>
              <div className="space-y-1.5">
                {data.stockMovements
                  .filter((m) => m.refCode === detailLot.refCode || m.entityId === detailLot.id)
                  .map((m) => (
                    <div
                      key={m.id}
                      className="flex items-center justify-between rounded-lg border border-slate-200 px-3 py-2 dark:border-ocean-800"
                    >
                      <div>
                        <div className="font-semibold">{m.label}</div>
                        <div className="text-[11px] text-slate-400">{m.note}</div>
                      </div>
                      <span className="font-mono font-semibold text-tealbrand-700 dark:text-tealbrand-300">
                        {m.quantityKg > 0 ? `+${m.quantityKg}` : m.quantityKg} kg
                      </span>
                    </div>
                  ))}
              </div>
            </div>
          </div>
        )}
      </SlideOver>

      {/* Import CSV/XLSX Modal */}
      <ModalDialog
        open={importOpen}
        onClose={() => setImportOpen(false)}
        title="Import Receiving Lots (CSV / Excel)"
        subtitle="Preview columns and validate before adding. Invalid or duplicate Lot Numbers are safely skipped."
      >
        <div className="space-y-4 text-xs">
          <div className="rounded-lg border border-dashed border-slate-300 bg-slate-50 p-4 dark:border-ocean-700 dark:bg-ocean-900/40">
            <input
              type="file"
              accept=".csv,.xlsx,.xls"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) handleImportFile(file);
              }}
              className="block w-full text-xs text-slate-600 file:mr-3 file:rounded-lg file:border-0 file:bg-ocean-900 file:px-3 file:py-1.5 file:text-xs file:font-medium file:text-white"
            />
            <p className="mt-2 text-[11px] text-slate-500">
              Expected columns: <code>Species</code>, <code>LotNumber</code>, <code>WeightKg</code>,{' '}
              <code>UnitCostINR</code>, <code>TempNote</code>, <code>ConditionNote</code>
            </p>
          </div>

          {importRows.length > 0 && (
            <div className="max-h-52 overflow-auto rounded-lg border border-slate-200 dark:border-ocean-800">
              <table className="w-full text-left text-[11px]">
                <thead className="bg-slate-50 dark:bg-ocean-900">
                  <tr>
                    {importHeaders.slice(0, 5).map((h) => (
                      <th key={h} className="px-2.5 py-2 font-semibold">
                        {h}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-ocean-800">
                  {importRows.slice(0, 8).map((r, i) => (
                    <tr key={i}>
                      {importHeaders.slice(0, 5).map((h) => (
                        <td key={h} className="px-2.5 py-1.5">
                          {r[h]}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {importSummary && (
            <div className="rounded-lg bg-emerald-50 px-3 py-2 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-200">
              {importSummary}
            </div>
          )}

          <div className="flex justify-end gap-2">
            <button onClick={() => setImportOpen(false)} className="btn-secondary">
              Close
            </button>
            <button
              onClick={executeImport}
              disabled={importRows.length === 0}
              className="btn-primary"
            >
              Validate & Import ({importRows.length})
            </button>
          </div>
        </div>
      </ModalDialog>
    </div>
  );
}
