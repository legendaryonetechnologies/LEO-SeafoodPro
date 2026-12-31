import { useMemo, useState } from 'react';
import { BarChart3, Download, Printer } from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { useAppStore } from '@/store/useAppStore';
import { useToastStore } from '@/store/useToastStore';
import {
  formatInr,
  formatWeight,
  getAvailableGradingWeightKg,
  round2,
} from '@/domain/calculations';
import { exportRowsToCsv, exportRowsToExcel } from '@/services/exporters';
import { PageHeader, StatusBadge } from '@/components/ui/Primitives';

type ReportTab = 'yield' | 'stock' | 'dispatch' | 'accounts';

export function ReportsPage() {
  const { data, activeBranchId } = useAppStore();
  const pushToast = useToastStore((s) => s.push);
  const [tab, setTab] = useState<ReportTab>('yield');
  const [fromDate, setFromDate] = useState('2026-12-01');
  const [toDate, setToDate] = useState('2026-12-31');

  const matchBranch = (branchId: string) => activeBranchId === 'ALL' || branchId === activeBranchId;
  const inRange = (isoDate: string) => {
    const d = isoDate.slice(0, 10);
    return (!fromDate || d >= fromDate) && (!toDate || d <= toDate);
  };

  const yieldRows = useMemo(
    () =>
      data.processingBatches
        .filter((b) => !b.archived && matchBranch(b.branchId) && inRange(b.processDate))
        .map((b) => ({
          BatchRef: b.refCode,
          BatchCode: b.batchCode,
          Date: b.processDate,
          Product: b.outputProductLabel,
          InputKg: b.totalInputWeightKg,
          OutputKg: b.outputWeightKg,
          LossKg: b.recordedLossKg,
          YieldPct: b.recordedYieldPct,
          Stage: b.stage,
        })),
    [data.processingBatches, activeBranchId, fromDate, toDate]
  );

  const stockRows = useMemo(
    () =>
      data.lotGradings
        .filter((g) => !g.archived && matchBranch(g.branchId))
        .map((g) => ({
          GradingRef: g.refCode,
          LotRef: g.lotRefCode,
          Species: g.speciesLabel,
          Location: g.coldLocation,
          AcceptedKg: g.acceptedWeightKg,
          RejectedKg: g.rejectedWeightKg,
          AvailableKg: getAvailableGradingWeightKg(g, data.processingBatches),
          Hold: g.holdStatus ? 'Yes' : 'No',
          ExpiryEntered: g.expiryAsEntered,
          Status: g.status,
        })),
    [data.lotGradings, data.processingBatches, activeBranchId]
  );

  const dispatchRows = useMemo(
    () =>
      data.buyerOrders
        .filter((o) => !o.archived && matchBranch(o.branchId) && inRange(o.requestedDate))
        .map((o) => ({
          OrderRef: o.refCode,
          Buyer: o.buyerName,
          RequestedDate: o.requestedDate,
          WeightKg: o.totalWeightKg,
          ReturnedKg: o.returnedWeightKg,
          ValueINR: o.subtotalInr,
          DispatchRef: o.dispatchRecordRef ?? '—',
          Status: o.status,
        })),
    [data.buyerOrders, activeBranchId, fromDate, toDate]
  );

  const accountRows = useMemo(
    () =>
      data.accounts
        .filter((a) => !a.archived && matchBranch(a.branchId) && inRange(a.issueDate))
        .map((a) => ({
          Ref: a.refCode,
          Type: a.entryType === 'supplier_bill' ? 'Supplier Bill' : 'Buyer Invoice',
          Party: a.partyName,
          IssueDate: a.issueDate,
          GrandTotalINR: a.grandTotalInr,
          PaidINR: a.paidAmountInr,
          DueINR: a.dueAmountInr,
          EstMarginINR: a.estimatedMarginInr,
          Status: a.status,
        })),
    [data.accounts, activeBranchId, fromDate, toDate]
  );

  const activeRows =
    tab === 'yield'
      ? yieldRows
      : tab === 'stock'
      ? stockRows
      : tab === 'dispatch'
      ? dispatchRows
      : accountRows;

  function doExport(kind: 'csv' | 'xlsx') {
    if (!activeRows.length) {
      pushToast({ title: 'No rows to export for current filter', variant: 'warning' });
      return;
    }
    const name = `leo-seafoodpro-${tab}-report`;
    if (kind === 'csv') exportRowsToCsv(activeRows, `${name}.csv`);
    else exportRowsToExcel(activeRows, `${name}.xlsx`, tab);
    pushToast({ title: `Exported ${activeRows.length} rows (${kind.toUpperCase()})`, variant: 'success' });
  }

  const yieldSummary = useMemo(() => {
    const totalIn = round2(yieldRows.reduce((s, r) => s + r.InputKg, 0));
    const totalOut = round2(yieldRows.reduce((s, r) => s + r.OutputKg, 0));
    const totalLoss = round2(yieldRows.reduce((s, r) => s + r.LossKg, 0));
    const avgYield = totalIn > 0 ? round2((totalOut / totalIn) * 100) : 0;
    return { totalIn, totalOut, totalLoss, avgYield };
  }, [yieldRows]);

  return (
    <div className="space-y-5">
      <PageHeader
        title="Reports Center"
        subtitle="Filtered summaries and underlying rows derived from local records. Export matches the exact table displayed."
        actions={
          <>
            <button onClick={() => doExport('csv')} className="no-print btn-secondary">
              <Download className="h-4 w-4" />
              CSV
            </button>
            <button onClick={() => doExport('xlsx')} className="no-print btn-secondary">
              <Download className="h-4 w-4" />
              Excel
            </button>
            <button onClick={() => window.print()} className="no-print btn-primary">
              <Printer className="h-4 w-4" />
              Print / PDF
            </button>
          </>
        }
      />

      {/* Tabs + Date filters */}
      <div className="no-print card p-3.5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="inline-flex flex-wrap rounded-lg border border-slate-200 p-0.5 dark:border-ocean-700">
            {[
              { id: 'yield', label: 'Recorded Yield & Loss' },
              { id: 'stock', label: 'Cold Stock Balance' },
              { id: 'dispatch', label: 'Dispatches & Returns' },
              { id: 'accounts', label: 'Accounts & Dues' },
            ].map((t) => (
              <button
                key={t.id}
                onClick={() => setTab(t.id as ReportTab)}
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
          {tab !== 'stock' && (
            <div className="flex items-center gap-2 text-xs">
              <input
                type="date"
                value={fromDate}
                onChange={(e) => setFromDate(e.target.value)}
                className="input-field w-auto py-1"
              />
              <span className="text-slate-400">to</span>
              <input
                type="date"
                value={toDate}
                onChange={(e) => setToDate(e.target.value)}
                className="input-field w-auto py-1"
              />
            </div>
          )}
        </div>
      </div>

      {/* Yield Summary + Chart */}
      {tab === 'yield' && (
        <div className="grid gap-4 lg:grid-cols-12">
          <div className="grid grid-cols-2 gap-3 lg:col-span-4">
            <div className="card p-4">
              <div className="text-xs text-slate-500">Total Input</div>
              <div className="mt-1 text-lg font-bold">{formatWeight(yieldSummary.totalIn)}</div>
            </div>
            <div className="card p-4">
              <div className="text-xs text-slate-500">Total Output</div>
              <div className="mt-1 text-lg font-bold text-tealbrand-700 dark:text-tealbrand-300">
                {formatWeight(yieldSummary.totalOut)}
              </div>
            </div>
            <div className="card p-4">
              <div className="text-xs text-slate-500">Recorded Loss</div>
              <div className="mt-1 text-lg font-bold text-amber-600">
                {formatWeight(yieldSummary.totalLoss)}
              </div>
            </div>
            <div className="card p-4">
              <div className="text-xs text-slate-500">Weighted Yield</div>
              <div className="mt-1 text-lg font-bold">{yieldSummary.avgYield}%</div>
            </div>
          </div>
          <div className="card h-56 p-4 lg:col-span-8">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={yieldRows}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.25)" />
                <XAxis dataKey="BatchCode" tick={{ fontSize: 11 }} />
                <YAxis tick={{ fontSize: 11 }} />
                <Tooltip />
                <Bar dataKey="OutputKg" fill="#19807e" radius={[4, 4, 0, 0]} />
                <Bar dataKey="LossKg" fill="#f59e0b" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      )}

      {/* Underlying Report Table */}
      <div className="card overflow-hidden">
        <div className="card-header">
          <div className="flex items-center gap-2">
            <BarChart3 className="h-4 w-4 text-tealbrand-600" />
            <h2 className="text-sm font-semibold text-ocean-950 dark:text-white">
              Report Rows ({activeRows.length})
            </h2>
          </div>
          <span className="text-[11px] text-slate-400">
            Branch: {activeBranchId === 'ALL' ? 'All Plants' : data.branches.find((b) => b.id === activeBranchId)?.name}
          </span>
        </div>
        {activeRows.length === 0 ? (
          <div className="p-8 text-center text-xs text-slate-500">
            No matching rows in the selected date/branch scope.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full divide-y divide-slate-200 dark:divide-ocean-800">
              <thead className="bg-slate-50/80 dark:bg-ocean-900/50">
                <tr>
                  {Object.keys(activeRows[0]).map((col) => (
                    <th key={col} className="table-th">
                      {col}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-ocean-800/60">
                {activeRows.map((row, idx) => (
                  <tr key={idx} className="hover:bg-slate-50/60 dark:hover:bg-ocean-900/30">
                    {Object.entries(row).map(([k, val]) => (
                      <td key={k} className="table-td text-xs">
                        {k === 'Status' || k === 'Stage' ? (
                          <StatusBadge status={String(val)} />
                        ) : k.endsWith('INR') ? (
                          formatInr(Number(val))
                        ) : k.endsWith('Kg') ? (
                          formatWeight(Number(val))
                        ) : k === 'YieldPct' ? (
                          `${val}%`
                        ) : (
                          String(val)
                        )}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
