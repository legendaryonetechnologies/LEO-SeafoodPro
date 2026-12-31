import { useMemo, useState } from 'react';
import {
  Ban,
  Download,
  IndianRupee,
  Plus,
  Printer,
  ReceiptIndianRupee,
  Search,
} from 'lucide-react';
import { useAppStore } from '@/store/useAppStore';
import { useToastStore } from '@/store/useToastStore';
import {
  computeAccountTotals,
  formatInr,
  isDateOverdue,
  round2,
} from '@/domain/calculations';
import { getRoleDefinition, hasPermission } from '@/domain/permissions';
import { exportRowsToExcel } from '@/services/exporters';
import type { AccountRecord } from '@/types/domain';
import {
  AccessRestrictedBanner,
  EmptyState,
  ModalDialog,
  PageHeader,
  StatusBadge,
} from '@/components/ui/Primitives';
import { BrandLogo } from '@/components/ui/BrandLogo';

export function AccountsPage() {
  const {
    data,
    activeRole,
    activeBranchId,
    addAccountRecord,
    recordAccountPayment,
    voidAccountRecord,
  } = useAppStore();
  const pushToast = useToastStore((s) => s.push);

  const canView = hasPermission(activeRole, 'accounts', 'view');
  const canCreate = hasPermission(activeRole, 'accounts', 'create');
  const canEdit = hasPermission(activeRole, 'accounts', 'edit');

  const [tab, setTab] = useState<'ALL' | 'supplier_bill' | 'buyer_invoice'>('ALL');
  const [search, setSearch] = useState('');
  const [createOpen, setCreateOpen] = useState(false);
  const [payTarget, setPayTarget] = useState<AccountRecord | null>(null);
  const [payAmount, setPayAmount] = useState('0');
  const [invoiceTarget, setInvoiceTarget] = useState<AccountRecord | null>(null);

  const records = useMemo(() => {
    const q = search.trim().toLowerCase();
    return data.accounts
      .filter((a) => !a.archived && (activeBranchId === 'ALL' || a.branchId === activeBranchId))
      .filter((a) => (tab === 'ALL' ? true : a.entryType === tab))
      .filter((a) =>
        !q
          ? true
          : a.refCode.toLowerCase().includes(q) ||
            a.partyName.toLowerCase().includes(q) ||
            a.linkedRefCode.toLowerCase().includes(q)
      );
  }, [data.accounts, activeBranchId, tab, search]);

  const summary = useMemo(() => {
    const bills = records.filter((r) => r.entryType === 'supplier_bill' && r.status !== 'Void');
    const invs = records.filter((r) => r.entryType === 'buyer_invoice' && r.status !== 'Void');
    return {
      totalBills: round2(bills.reduce((s, r) => s + r.grandTotalInr, 0)),
      totalInvoices: round2(invs.reduce((s, r) => s + r.grandTotalInr, 0)),
      totalDues: round2([...bills, ...invs].reduce((s, r) => s + r.dueAmountInr, 0)),
      estMargin: round2(invs.reduce((s, r) => s + r.estimatedMarginInr, 0)),
    };
  }, [records]);

  const defaultBranch = activeBranchId === 'ALL' ? data.branches[0]?.id ?? 'br-tut' : activeBranchId;
  const [form, setForm] = useState({
    branchId: defaultBranch,
    entryType: 'buyer_invoice' as AccountRecord['entryType'],
    partyName: data.buyers[0]?.name ?? '',
    linkedRefCode: data.buyerOrders[0]?.refCode ?? '',
    description: 'Processed seafood supply (Demo)',
    qty: '100',
    rateInr: '700',
    discountPct: '0',
    taxRatePct: String(data.settings.defaultTaxRatePct),
    extraChargesInr: '1500',
    paidAmountInr: '0',
    estimatedBatchCostInr: '48000',
    issueDate: new Date().toISOString().slice(0, 10),
    dueDate: '2027-01-15',
    periodLabel: '2026-12',
    notes: 'Synthetic demo document — not an official tax invoice.',
  });

  if (!canView) {
    return (
      <AccessRestrictedBanner
        moduleName="Accounts & Settlements"
        roleLabel={getRoleDefinition(activeRole).label}
      />
    );
  }

  const previewLine = {
    id: 'tmp',
    description: form.description,
    qty: Number(form.qty) || 0,
    unit: 'kg',
    rateInr: Number(form.rateInr) || 0,
    discountPct: Number(form.discountPct) || 0,
    lineTotalInr: round2((Number(form.qty) || 0) * (Number(form.rateInr) || 0)),
  };
  const previewTotals = computeAccountTotals(
    [previewLine],
    Number(form.taxRatePct) || 0,
    Number(form.extraChargesInr) || 0,
    Number(form.paidAmountInr) || 0
  );

  function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    const res = addAccountRecord({
      branchId: form.branchId,
      entryType: form.entryType,
      partyName: form.partyName,
      linkedRefCode: form.linkedRefCode || 'MANUAL',
      periodLabel: form.periodLabel,
      issueDate: form.issueDate,
      dueDate: form.dueDate,
      taxLabel: data.settings.defaultTaxLabel,
      taxRatePct: Number(form.taxRatePct) || 0,
      extraChargesInr: Number(form.extraChargesInr) || 0,
      paidAmountInr: Number(form.paidAmountInr) || 0,
      estimatedBatchCostInr: Number(form.estimatedBatchCostInr) || 0,
      notes: form.notes,
      lines: [previewLine],
    });
    if (!res.ok) {
      pushToast({ title: res.error, variant: 'error' });
      return;
    }
    pushToast({
      title: `Posted ${res.data.refCode}`,
      description: formatInr(res.data.grandTotalInr),
      variant: 'success',
    });
    setCreateOpen(false);
  }

  return (
    <div className="space-y-5">
      <PageHeader
        title="Accounts & Settlements (Demo Ledger)"
        subtitle="Supplier bills, buyer invoices, configurable demo GST-style tax fields, paid/dues and estimated batch margin."
        actions={
          <>
            <button
              onClick={() => {
                exportRowsToExcel(
                  records.map((r) => ({
                    Ref: r.refCode,
                    Type: r.entryType,
                    Party: r.partyName,
                    LinkedRef: r.linkedRefCode,
                    Period: r.periodLabel,
                    SubtotalINR: r.subtotalInr,
                    TaxINR: r.taxAmountInr,
                    GrandTotalINR: r.grandTotalInr,
                    PaidINR: r.paidAmountInr,
                    DueINR: r.dueAmountInr,
                    EstMarginINR: r.estimatedMarginInr,
                    Status: r.status,
                    DueDate: r.dueDate,
                  })),
                  'leo-seafoodpro-accounts-ledger.xlsx',
                  'Accounts'
                );
                pushToast({ title: 'Exported accounts ledger', variant: 'info' });
              }}
              className="btn-secondary"
            >
              <Download className="h-4 w-4" />
              Export Excel
            </button>
            {canCreate && (
              <button onClick={() => setCreateOpen(true)} className="btn-primary">
                <Plus className="h-4 w-4" />
                New Bill / Invoice
              </button>
            )}
          </>
        }
      />

      {/* Summary Cards */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="card p-4">
          <div className="text-xs text-slate-500">Buyer Invoices Total</div>
          <div className="mt-1 text-xl font-bold text-ocean-950 dark:text-white">
            {formatInr(summary.totalInvoices)}
          </div>
        </div>
        <div className="card p-4">
          <div className="text-xs text-slate-500">Supplier Bills Total</div>
          <div className="mt-1 text-xl font-bold text-ocean-950 dark:text-white">
            {formatInr(summary.totalBills)}
          </div>
        </div>
        <div className="card p-4">
          <div className="text-xs text-slate-500">Pending Dues</div>
          <div className="mt-1 text-xl font-bold text-rose-600 dark:text-rose-400">
            {formatInr(summary.totalDues)}
          </div>
        </div>
        <div className="card p-4">
          <div className="text-xs text-slate-500">Est. Invoice Margin</div>
          <div className="mt-1 text-xl font-bold text-tealbrand-700 dark:text-tealbrand-300">
            {formatInr(summary.estMargin)}
          </div>
        </div>
      </div>

      {/* Filter */}
      <div className="card p-3.5">
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="inline-flex rounded-lg border border-slate-200 p-0.5 dark:border-ocean-700">
            {[
              { id: 'ALL', label: 'All Entries' },
              { id: 'buyer_invoice', label: 'Buyer Invoices' },
              { id: 'supplier_bill', label: 'Supplier Bills' },
            ].map((t) => (
              <button
                key={t.id}
                onClick={() => setTab(t.id as typeof tab)}
                className={`rounded-md px-3 py-1.5 text-xs font-medium transition ${
                  tab === t.id
                    ? 'bg-ocean-900 text-white dark:bg-tealbrand-600'
                    : 'text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-ocean-800'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>
          <div className="relative min-w-[200px] flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search ref code, party, linked lot/order..."
              className="input-field pl-9"
            />
          </div>
        </div>
      </div>

      {/* Table */}
      <div className="card overflow-hidden">
        {records.length === 0 ? (
          <div className="p-6">
            <EmptyState
              icon={ReceiptIndianRupee}
              title="No ledger records found"
              description="Create a demo supplier bill or buyer invoice."
            />
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full divide-y divide-slate-200 dark:divide-ocean-800">
              <thead className="bg-slate-50/80 dark:bg-ocean-900/50">
                <tr>
                  <th className="table-th">Ref / Linked</th>
                  <th className="table-th">Party</th>
                  <th className="table-th">Period / Due</th>
                  <th className="table-th">Grand Total</th>
                  <th className="table-th">Paid / Dues</th>
                  <th className="table-th">Est. Margin</th>
                  <th className="table-th">Status</th>
                  <th className="table-th text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-ocean-800/60">
                {records.map((r) => {
                  const overdue = r.dueAmountInr > 0 && r.status !== 'Void' && isDateOverdue(r.dueDate);
                  return (
                    <tr key={r.id} className="hover:bg-slate-50/70 dark:hover:bg-ocean-900/30">
                      <td className="table-td">
                        <button
                          onClick={() => setInvoiceTarget(r)}
                          className="font-mono text-xs font-bold text-ocean-900 hover:text-tealbrand-600 dark:text-tealbrand-300"
                        >
                          {r.refCode}
                        </button>
                        <div className="text-[11px] text-slate-400">{r.linkedRefCode}</div>
                      </td>
                      <td className="table-td text-xs">
                        <div className="font-medium">{r.partyName}</div>
                        <div className="text-[10px] uppercase text-slate-400">
                          {r.entryType === 'supplier_bill' ? 'Supplier Bill' : 'Buyer Invoice'}
                        </div>
                      </td>
                      <td className="table-td text-xs">
                        <div>{r.periodLabel}</div>
                        <div className={overdue ? 'font-semibold text-rose-600' : 'text-[11px] text-slate-400'}>
                          Due: {r.dueDate}
                        </div>
                      </td>
                      <td className="table-td text-xs font-bold">{formatInr(r.grandTotalInr)}</td>
                      <td className="table-td text-xs">
                        <div className="text-emerald-700 dark:text-emerald-300">
                          Paid: {formatInr(r.paidAmountInr)}
                        </div>
                        <div className={r.dueAmountInr > 0 ? 'font-semibold text-rose-600' : 'text-slate-400'}>
                          Due: {formatInr(r.dueAmountInr)}
                        </div>
                      </td>
                      <td className="table-td text-xs font-medium text-tealbrand-700 dark:text-tealbrand-300">
                        {r.entryType === 'buyer_invoice' ? formatInr(r.estimatedMarginInr) : '—'}
                      </td>
                      <td className="table-td">
                        <StatusBadge status={r.status} />
                      </td>
                      <td className="table-td">
                        <div className="flex items-center justify-end gap-1.5">
                          <button
                            onClick={() => setInvoiceTarget(r)}
                            className="rounded p-1.5 text-slate-500 hover:bg-slate-100 hover:text-ocean-900 dark:hover:bg-ocean-800"
                            title="Print Demo Document"
                          >
                            <Printer className="h-3.5 w-3.5" />
                          </button>
                          {canEdit && r.dueAmountInr > 0 && r.status !== 'Void' && (
                            <button
                              onClick={() => {
                                setPayTarget(r);
                                setPayAmount(String(r.dueAmountInr));
                              }}
                              className="inline-flex items-center gap-1 rounded-lg bg-emerald-50 px-2 py-1 text-xs font-medium text-emerald-700 hover:bg-emerald-100"
                            >
                              <IndianRupee className="h-3 w-3" />
                              Pay
                            </button>
                          )}
                          {canEdit && r.status !== 'Void' && (
                            <button
                              onClick={() => {
                                voidAccountRecord(r.id, 'Voided manually in demo ledger.');
                                pushToast({ title: `Voided ${r.refCode}`, variant: 'warning' });
                              }}
                              className="rounded p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                              title="Void entry"
                            >
                              <Ban className="h-3.5 w-3.5" />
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

      {/* Create Modal */}
      <ModalDialog
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title="New Demo Bill / Invoice"
        subtitle="Synthetic local document only. Not for official GST filing or legal compliance."
      >
        <form onSubmit={handleCreate} className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="label-text">Document Type</label>
              <select
                value={form.entryType}
                onChange={(e) => setForm({ ...form, entryType: e.target.value as AccountRecord['entryType'] })}
                className="input-field"
              >
                <option value="buyer_invoice">Buyer Invoice</option>
                <option value="supplier_bill">Supplier Bill</option>
              </select>
            </div>
            <div>
              <label className="label-text">Party Name *</label>
              <input
                value={form.partyName}
                onChange={(e) => setForm({ ...form, partyName: e.target.value })}
                className="input-field"
                required
              />
            </div>
            <div>
              <label className="label-text">Linked Ref (Lot / Order)</label>
              <input
                value={form.linkedRefCode}
                onChange={(e) => setForm({ ...form, linkedRefCode: e.target.value })}
                className="input-field font-mono"
              />
            </div>
            <div>
              <label className="label-text">Period *</label>
              <input
                value={form.periodLabel}
                onChange={(e) => setForm({ ...form, periodLabel: e.target.value })}
                className="input-field"
                placeholder="2026-12"
                required
              />
            </div>
            <div className="sm:col-span-2">
              <label className="label-text">Line Item Description *</label>
              <input
                value={form.description}
                onChange={(e) => setForm({ ...form, description: e.target.value })}
                className="input-field"
                required
              />
            </div>
            <div>
              <label className="label-text">Quantity (kg)</label>
              <input
                type="number"
                min="1"
                value={form.qty}
                onChange={(e) => setForm({ ...form, qty: e.target.value })}
                className="input-field"
              />
            </div>
            <div>
              <label className="label-text">Rate (₹ / kg)</label>
              <input
                type="number"
                min="0"
                value={form.rateInr}
                onChange={(e) => setForm({ ...form, rateInr: e.target.value })}
                className="input-field"
              />
            </div>
            <div>
              <label className="label-text">Discount (%)</label>
              <input
                type="number"
                min="0"
                max="100"
                value={form.discountPct}
                onChange={(e) => setForm({ ...form, discountPct: e.target.value })}
                className="input-field"
              />
            </div>
            <div>
              <label className="label-text">Demo Tax Rate (%)</label>
              <input
                type="number"
                min="0"
                max="50"
                step="0.5"
                value={form.taxRatePct}
                onChange={(e) => setForm({ ...form, taxRatePct: e.target.value })}
                className="input-field"
              />
            </div>
            <div>
              <label className="label-text">Extra Charges (₹)</label>
              <input
                type="number"
                min="0"
                value={form.extraChargesInr}
                onChange={(e) => setForm({ ...form, extraChargesInr: e.target.value })}
                className="input-field"
              />
            </div>
            <div>
              <label className="label-text">Paid Now (₹)</label>
              <input
                type="number"
                min="0"
                value={form.paidAmountInr}
                onChange={(e) => setForm({ ...form, paidAmountInr: e.target.value })}
                className="input-field"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-tealbrand-200 bg-tealbrand-50/60 px-4 py-2.5 text-xs dark:border-tealbrand-800 dark:bg-tealbrand-950/40">
            <span>Subtotal: <strong>{formatInr(previewTotals.subtotalInr)}</strong></span>
            <span>Tax: <strong>{formatInr(previewTotals.taxAmountInr)}</strong></span>
            <span>Grand Total: <strong>{formatInr(previewTotals.grandTotalInr)}</strong></span>
            <span>Due: <strong>{formatInr(previewTotals.dueAmountInr)}</strong></span>
          </div>

          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setCreateOpen(false)} className="btn-secondary">
              Cancel
            </button>
            <button type="submit" className="btn-primary">
              Post Entry
            </button>
          </div>
        </form>
      </ModalDialog>

      {/* Record Payment Modal */}
      <ModalDialog
        open={Boolean(payTarget)}
        onClose={() => setPayTarget(null)}
        title={`Record Demo Payment · ${payTarget?.refCode ?? ''}`}
        size="sm"
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!payTarget) return;
            recordAccountPayment(payTarget.id, Number(payAmount));
            pushToast({ title: 'Demo payment recorded', description: formatInr(Number(payAmount)), variant: 'success' });
            setPayTarget(null);
          }}
          className="space-y-4"
        >
          <div className="text-xs text-slate-500">
            Outstanding balance: <strong>{formatInr(payTarget?.dueAmountInr ?? 0)}</strong>
          </div>
          <div>
            <label className="label-text">Payment Amount (₹)</label>
            <input
              type="number"
              min="1"
              max={payTarget?.dueAmountInr}
              step="0.01"
              value={payAmount}
              onChange={(e) => setPayAmount(e.target.value)}
              className="input-field"
              required
            />
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setPayTarget(null)} className="btn-secondary">
              Cancel
            </button>
            <button type="submit" className="btn-teal">
              Confirm Demo Payment
            </button>
          </div>
        </form>
      </ModalDialog>

      {/* Printable Demo Invoice Modal */}
      <ModalDialog
        open={Boolean(invoiceTarget)}
        onClose={() => setInvoiceTarget(null)}
        title={`DEMO ${invoiceTarget?.entryType === 'supplier_bill' ? 'SUPPLIER BILL' : 'INVOICE'} — ${invoiceTarget?.refCode ?? ''}`}
        size="lg"
      >
        {invoiceTarget && (
          <div className="space-y-5 text-xs">
            <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-200 pb-4 dark:border-ocean-800">
              <div className="space-y-1">
                <BrandLogo darkBg={false} />
                <div className="pt-1 text-slate-600 dark:text-slate-300">
                  {data.settings.companyName}
                </div>
                <div className="text-[11px] text-slate-500">{data.settings.addressLine}</div>
                <div className="font-mono text-[11px] text-slate-500">
                  GSTIN (Demo): {data.settings.gstinDemo}
                </div>
              </div>
              <div className="text-right">
                <div className="badge bg-amber-100 text-amber-800">SYNTHETIC DEMO DOCUMENT</div>
                <div className="mt-2 font-mono text-sm font-bold">{invoiceTarget.refCode}</div>
                <div className="text-slate-500">Issue: {invoiceTarget.issueDate}</div>
                <div className="text-slate-500">Due: {invoiceTarget.dueDate}</div>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div>
                <div className="text-[10px] font-semibold uppercase text-slate-400">Party</div>
                <div className="font-semibold text-ocean-950 dark:text-white">
                  {invoiceTarget.partyName}
                </div>
                <div className="font-mono text-[11px] text-slate-500">
                  GSTIN (Demo): {invoiceTarget.gstinSnapshot}
                </div>
              </div>
              <div className="text-right">
                <div className="text-[10px] font-semibold uppercase text-slate-400">Status</div>
                <div className="mt-1">
                  <StatusBadge status={invoiceTarget.status} />
                </div>
              </div>
            </div>

            <table className="w-full border border-slate-200 text-left dark:border-ocean-800">
              <thead className="bg-slate-50 dark:bg-ocean-900">
                <tr>
                  <th className="p-2.5">Description</th>
                  <th className="p-2.5 text-right">Qty</th>
                  <th className="p-2.5 text-right">Rate</th>
                  <th className="p-2.5 text-right">Amount</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-ocean-800">
                {invoiceTarget.lines.map((l) => (
                  <tr key={l.id}>
                    <td className="p-2.5">{l.description}</td>
                    <td className="p-2.5 text-right">
                      {l.qty} {l.unit}
                    </td>
                    <td className="p-2.5 text-right">{formatInr(l.rateInr)}</td>
                    <td className="p-2.5 text-right font-semibold">{formatInr(l.lineTotalInr)}</td>
                  </tr>
                ))}
              </tbody>
            </table>

            <div className="ml-auto max-w-xs space-y-1">
              <div className="flex justify-between">
                <span>Subtotal</span>
                <span>{formatInr(invoiceTarget.subtotalInr)}</span>
              </div>
              <div className="flex justify-between">
                <span>
                  {invoiceTarget.taxLabel} ({invoiceTarget.taxRatePct}%)
                </span>
                <span>{formatInr(invoiceTarget.taxAmountInr)}</span>
              </div>
              <div className="flex justify-between">
                <span>Extra Charges</span>
                <span>{formatInr(invoiceTarget.extraChargesInr)}</span>
              </div>
              <div className="flex justify-between border-t border-slate-200 pt-1 text-sm font-bold dark:border-ocean-700">
                <span>Grand Total</span>
                <span>{formatInr(invoiceTarget.grandTotalInr)}</span>
              </div>
              <div className="flex justify-between text-emerald-700">
                <span>Paid</span>
                <span>{formatInr(invoiceTarget.paidAmountInr)}</span>
              </div>
              <div className="flex justify-between text-rose-600">
                <span>Balance Due</span>
                <span>{formatInr(invoiceTarget.dueAmountInr)}</span>
              </div>
            </div>

            <div className="rounded-lg bg-slate-50 p-3 text-[11px] text-slate-500 dark:bg-ocean-900/60">
              {data.settings.printFooterNote}
            </div>

            <div className="no-print flex justify-end gap-2">
              <button onClick={() => setInvoiceTarget(null)} className="btn-secondary">
                Close
              </button>
              <button onClick={() => window.print()} className="btn-primary">
                <Printer className="h-4 w-4" />
                Print / Save PDF
              </button>
            </div>
          </div>
        )}
      </ModalDialog>
    </div>
  );
}
