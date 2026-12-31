import { useMemo, useState } from 'react';
import { CheckCircle2, Plus, RotateCcw, Search, Truck, XCircle } from 'lucide-react';
import { useAppStore } from '@/store/useAppStore';
import { useToastStore } from '@/store/useToastStore';
import {
  formatInr,
  formatWeight,
  getAvailablePackWeightKg,
  isDateOverdue,
} from '@/domain/calculations';
import { hasPermission } from '@/domain/permissions';
import type { BuyerOrder } from '@/types/domain';
import { EmptyState, ModalDialog, PageHeader, StatusBadge } from '@/components/ui/Primitives';

export function DispatchPage() {
  const {
    data,
    activeRole,
    activeBranchId,
    addBuyerOrder,
    dispatchBuyerOrder,
    recordOrderReturn,
    markOrderDelivered,
    cancelBuyerOrder,
  } = useAppStore();
  const pushToast = useToastStore((s) => s.push);

  const canCreate = hasPermission(activeRole, 'dispatch', 'create');
  const canEdit = hasPermission(activeRole, 'dispatch', 'edit');

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [createOpen, setCreateOpen] = useState(false);
  const [returnTarget, setReturnTarget] = useState<BuyerOrder | null>(null);
  const [returnWeight, setReturnWeight] = useState('10');
  const [returnReason, setReturnReason] = useState('');

  const releasedPacks = useMemo(
    () =>
      data.qualityPacks
        .filter((p) => !p.archived && p.releaseStatus === 'Released' && (activeBranchId === 'ALL' || p.branchId === activeBranchId))
        .map((p) => ({ ...p, availKg: getAvailablePackWeightKg(p, data.buyerOrders) }))
        .filter((p) => p.availKg >= p.packSizeKg),
    [data.qualityPacks, data.buyerOrders, activeBranchId]
  );

  const orders = useMemo(() => {
    const q = search.trim().toLowerCase();
    return data.buyerOrders
      .filter((o) => !o.archived && (activeBranchId === 'ALL' || o.branchId === activeBranchId))
      .filter((o) => (statusFilter === 'ALL' ? true : o.status === statusFilter))
      .filter((o) =>
        !q
          ? true
          : o.refCode.toLowerCase().includes(q) ||
            o.orderNumber.toLowerCase().includes(q) ||
            o.buyerName.toLowerCase().includes(q)
      );
  }, [data.buyerOrders, activeBranchId, statusFilter, search]);

  const defaultBranch = activeBranchId === 'ALL' ? data.branches[0]?.id ?? 'br-tut' : activeBranchId;
  const [form, setForm] = useState({
    branchId: defaultBranch,
    buyerId: data.buyers[0]?.id ?? '',
    orderNumber: '',
    requestedDate: new Date().toISOString().slice(0, 10),
    qualityPackId: releasedPacks[0]?.id ?? '',
    packCount: '5',
    ratePerKgInr: '720',
    notes: '',
  });
  const [formError, setFormError] = useState('');

  const selectedPack = releasedPacks.find((p) => p.id === form.qualityPackId);
  const previewWeightKg = selectedPack ? (Number(form.packCount) || 0) * selectedPack.packSizeKg : 0;
  const previewTotalInr = previewWeightKg * (Number(form.ratePerKgInr) || 0);

  function openCreate() {
    const first = releasedPacks[0];
    setFormError('');
    setForm({
      branchId: first?.branchId ?? defaultBranch,
      buyerId: data.buyers[0]?.id ?? '',
      orderNumber: `PO-${new Date().getMonth() + 1}${new Date().getDate()}-${Math.floor(Math.random() * 900 + 100)}`,
      requestedDate: new Date().toISOString().slice(0, 10),
      qualityPackId: first?.id ?? '',
      packCount: '5',
      ratePerKgInr: '720',
      notes: 'Partial allocation from released pack lot.',
    });
    setCreateOpen(true);
  }

  function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    setFormError('');
    if (!form.qualityPackId) {
      setFormError('No released stock available for allocation.');
      return;
    }
    const res = addBuyerOrder({
      branchId: form.branchId,
      buyerId: form.buyerId,
      orderNumber: form.orderNumber,
      requestedDate: form.requestedDate,
      notes: form.notes,
      lines: [
        {
          qualityPackId: form.qualityPackId,
          packCount: Number(form.packCount),
          ratePerKgInr: Number(form.ratePerKgInr),
        },
      ],
    });
    if (!res.ok) {
      setFormError(res.error);
      return;
    }
    pushToast({
      title: 'Order allocated',
      description: `${res.data.refCode} · ${formatWeight(res.data.totalWeightKg)}`,
      variant: 'success',
    });
    setCreateOpen(false);
  }

  function handleReturnSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!returnTarget) return;
    const res = recordOrderReturn(
      returnTarget.id,
      Number(returnWeight),
      returnReason || 'Return recorded against dispatch slip.'
    );
    if (!res.ok) {
      pushToast({ title: res.error, variant: 'error' });
      return;
    }
    pushToast({
      title: 'Return reconciled',
      description: `${returnTarget.refCode} · ${returnWeight} kg returned`,
      variant: 'warning',
    });
    setReturnTarget(null);
  }

  return (
    <div className="space-y-5">
      <PageHeader
        title="Buyer Orders & Dispatch"
        subtitle="Allocate released packs only with partial dispatch support and return reconciliation."
        actions={
          canCreate ? (
            <button onClick={openCreate} className="btn-primary">
              <Plus className="h-4 w-4" />
              New Buyer Order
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
              placeholder="Search order ref, PO #, buyer..."
              className="input-field pl-9"
            />
          </div>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="input-field w-auto"
          >
            <option value="ALL">All Statuses</option>
            <option value="Allocated">Allocated</option>
            <option value="Dispatched">Dispatched</option>
            <option value="Delivered">Delivered</option>
            <option value="Partially Returned">Partially Returned</option>
            <option value="Returned">Returned</option>
            <option value="Cancelled">Cancelled</option>
          </select>
        </div>
      </div>

      <div className="card overflow-hidden">
        {orders.length === 0 ? (
          <div className="p-6">
            <EmptyState
              icon={Truck}
              title="No buyer orders found"
              description="Allocate released quality packs to create a buyer order and dispatch record."
            />
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full divide-y divide-slate-200 dark:divide-ocean-800">
              <thead className="bg-slate-50/80 dark:bg-ocean-900/50">
                <tr>
                  <th className="table-th">Order Ref / PO #</th>
                  <th className="table-th">Buyer</th>
                  <th className="table-th">Allocated Pack(s)</th>
                  <th className="table-th">Weight / Value</th>
                  <th className="table-th">Requested Date</th>
                  <th className="table-th">Dispatch Ref</th>
                  <th className="table-th">Status</th>
                  <th className="table-th text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-ocean-800/60">
                {orders.map((o) => {
                  const overdue = o.status === 'Allocated' && isDateOverdue(o.requestedDate);
                  return (
                    <tr key={o.id} className="hover:bg-slate-50/70 dark:hover:bg-ocean-900/30">
                      <td className="table-td">
                        <div className="font-mono text-xs font-bold text-ocean-900 dark:text-tealbrand-300">
                          {o.refCode}
                        </div>
                        <div className="text-[11px] text-slate-400">{o.orderNumber}</div>
                      </td>
                      <td className="table-td text-xs font-medium">{o.buyerName}</td>
                      <td className="table-td text-xs">
                        {o.lines.map((l) => (
                          <div key={l.id} className="font-mono text-[11px]">
                            {l.packLotId} ({l.packCount}×{l.packSizeKg}kg)
                          </div>
                        ))}
                      </td>
                      <td className="table-td text-xs">
                        <div className="font-semibold">{formatWeight(o.totalWeightKg)}</div>
                        <div className="text-[11px] text-slate-500">{formatInr(o.subtotalInr)}</div>
                        {o.returnedWeightKg > 0 && (
                          <div className="text-[10px] font-medium text-rose-600">
                            Returned: {formatWeight(o.returnedWeightKg)}
                          </div>
                        )}
                      </td>
                      <td className="table-td text-xs">
                        <span className={overdue ? 'font-bold text-rose-600' : ''}>
                          {o.requestedDate}
                        </span>
                        {overdue && <div className="text-[10px] text-rose-500">Overdue dispatch</div>}
                      </td>
                      <td className="table-td font-mono text-xs text-slate-500">
                        {o.dispatchRecordRef ?? '—'}
                      </td>
                      <td className="table-td">
                        <StatusBadge status={o.status} />
                      </td>
                      <td className="table-td">
                        <div className="flex items-center justify-end gap-1.5">
                          {canEdit && o.status === 'Allocated' && (
                            <button
                              onClick={() => {
                                const dsp = `DSP-${Math.floor(Math.random() * 900 + 100)}`;
                                const res = dispatchBuyerOrder(o.id, dsp);
                                if (!res.ok) pushToast({ title: res.error, variant: 'error' });
                                else
                                  pushToast({
                                    title: `Dispatched ${o.refCode}`,
                                    description: `Ref: ${dsp}`,
                                    variant: 'success',
                                  });
                              }}
                              className="btn-teal px-2.5 py-1 text-xs"
                            >
                              Dispatch
                            </button>
                          )}
                          {canEdit && o.status === 'Dispatched' && (
                            <button
                              onClick={() => {
                                markOrderDelivered(o.id);
                                pushToast({ title: `Marked delivered: ${o.refCode}`, variant: 'success' });
                              }}
                              className="rounded-lg bg-emerald-50 p-1.5 text-emerald-700 hover:bg-emerald-100"
                              title="Mark Delivered"
                            >
                              <CheckCircle2 className="h-3.5 w-3.5" />
                            </button>
                          )}
                          {canEdit && (o.status === 'Dispatched' || o.status === 'Delivered') && (
                            <button
                              onClick={() => {
                                setReturnTarget(o);
                                setReturnWeight(String(Math.min(20, o.totalWeightKg)));
                                setReturnReason('');
                              }}
                              className="rounded-lg bg-amber-50 p-1.5 text-amber-700 hover:bg-amber-100"
                              title="Record Return"
                            >
                              <RotateCcw className="h-3.5 w-3.5" />
                            </button>
                          )}
                          {canEdit && o.status === 'Allocated' && (
                            <button
                              onClick={() => {
                                const res = cancelBuyerOrder(o.id, 'Cancelled before dispatch.');
                                if (!res.ok) pushToast({ title: res.error, variant: 'error' });
                                else pushToast({ title: `Cancelled ${o.refCode}`, variant: 'info' });
                              }}
                              className="rounded p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                              title="Cancel order"
                            >
                              <XCircle className="h-3.5 w-3.5" />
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

      {/* Create Order Modal */}
      <ModalDialog
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title="Allocate Buyer Order"
        subtitle="Only Released quality packs with available balance can be selected."
      >
        <form onSubmit={handleCreate} className="space-y-4">
          {formError && (
            <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
              {formError}
            </div>
          )}
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="label-text">Buyer *</label>
              <select
                value={form.buyerId}
                onChange={(e) => setForm({ ...form, buyerId: e.target.value })}
                className="input-field"
              >
                {data.buyers.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="label-text">Buyer Order / PO # *</label>
              <input
                value={form.orderNumber}
                onChange={(e) => setForm({ ...form, orderNumber: e.target.value })}
                className="input-field font-mono"
                required
              />
            </div>
            <div className="sm:col-span-2">
              <label className="label-text">Released Pack Lot *</label>
              <select
                value={form.qualityPackId}
                onChange={(e) => {
                  const p = releasedPacks.find((x) => x.id === e.target.value);
                  setForm({
                    ...form,
                    qualityPackId: e.target.value,
                    branchId: p?.branchId ?? form.branchId,
                  });
                }}
                className="input-field"
                required
              >
                {releasedPacks.length === 0 && <option value="">No released packs available</option>}
                {releasedPacks.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.packLotId} · {p.outputProductLabel} (Avail: {p.availKg} kg · {p.packSizeKg} kg/pack)
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="label-text">Pack Count *</label>
              <input
                type="number"
                min="1"
                step="1"
                value={form.packCount}
                onChange={(e) => setForm({ ...form, packCount: e.target.value })}
                className="input-field"
                required
              />
            </div>
            <div>
              <label className="label-text">Rate (₹ / kg) *</label>
              <input
                type="number"
                min="1"
                step="0.01"
                value={form.ratePerKgInr}
                onChange={(e) => setForm({ ...form, ratePerKgInr: e.target.value })}
                className="input-field"
                required
              />
            </div>
            <div>
              <label className="label-text">Requested Dispatch Date *</label>
              <input
                type="date"
                value={form.requestedDate}
                onChange={(e) => setForm({ ...form, requestedDate: e.target.value })}
                className="input-field"
                required
              />
            </div>
            <div>
              <label className="label-text">Notes</label>
              <input
                value={form.notes}
                onChange={(e) => setForm({ ...form, notes: e.target.value })}
                className="input-field"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-tealbrand-200 bg-tealbrand-50/60 px-4 py-2.5 text-xs dark:border-tealbrand-800 dark:bg-tealbrand-950/40">
            <span>
              Allocated Weight: <strong>{formatWeight(previewWeightKg)}</strong>
            </span>
            <span>
              Order Value: <strong>{formatInr(previewTotalInr)}</strong>
            </span>
          </div>

          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setCreateOpen(false)} className="btn-secondary">
              Cancel
            </button>
            <button type="submit" className="btn-primary">
              Allocate Order
            </button>
          </div>
        </form>
      </ModalDialog>

      {/* Return Modal */}
      <ModalDialog
        open={Boolean(returnTarget)}
        onClose={() => setReturnTarget(null)}
        title={`Record Return · ${returnTarget?.refCode ?? ''}`}
        size="sm"
      >
        <form onSubmit={handleReturnSubmit} className="space-y-4">
          <div>
            <label className="label-text">Returned Weight (kg) *</label>
            <input
              type="number"
              min="0.1"
              max={returnTarget?.totalWeightKg}
              step="0.1"
              value={returnWeight}
              onChange={(e) => setReturnWeight(e.target.value)}
              className="input-field"
              required
            />
          </div>
          <div>
            <label className="label-text">Return Reason *</label>
            <textarea
              rows={2}
              value={returnReason}
              onChange={(e) => setReturnReason(e.target.value)}
              className="input-field"
              placeholder="e.g., outer carton dent logged on unloading slip"
              required
            />
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setReturnTarget(null)} className="btn-secondary">
              Cancel
            </button>
            <button type="submit" className="btn-danger">
              Post Return
            </button>
          </div>
        </form>
      </ModalDialog>
    </div>
  );
}
