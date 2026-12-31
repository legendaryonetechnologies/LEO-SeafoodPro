import { useMemo } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  Anchor,
  ArrowRight,
  Bot,
  Boxes,
  ClipboardCheck,
  Factory,
  GitBranch,
  Plus,
  Scale,
  Truck,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { useAppStore } from '@/store/useAppStore';
import {
  formatInr,
  formatWeight,
  isDateOverdue,
  round2,
} from '@/domain/calculations';
import { PageHeader, StatusBadge } from '@/components/ui/Primitives';

const GRADE_COLORS: Record<string, string> = {
  'Grade A': '#19807e',
  'Grade B': '#2d88ac',
  'Grade C': '#d97706',
  Rejected: '#e11d48',
  Pending: '#94a3b8',
};

export function DashboardPage() {
  const { data, activeBranchId } = useAppStore();

  const scoped = useMemo(() => {
    const match = (branchId: string) => activeBranchId === 'ALL' || branchId === activeBranchId;
    return {
      lots: data.receivingLots.filter((l) => !l.archived && match(l.branchId)),
      gradings: data.lotGradings.filter((g) => !g.archived && match(g.branchId)),
      batches: data.processingBatches.filter((b) => !b.archived && b.stage !== 'Reversed' && match(b.branchId)),
      packs: data.qualityPacks.filter((p) => !p.archived && match(p.branchId)),
      orders: data.buyerOrders.filter((o) => !o.archived && o.status !== 'Cancelled' && match(o.branchId)),
      accounts: data.accounts.filter((a) => !a.archived && a.status !== 'Void' && match(a.branchId)),
      audits: data.auditLogs.filter((a) => match(a.branchId)).slice(0, 7),
    };
  }, [data, activeBranchId]);

  const metrics = useMemo(() => {
    const incomingWeightKg = round2(scoped.lots.reduce((s, l) => s + l.receivedWeightKg, 0));
    const outputWeightKg = round2(scoped.batches.reduce((s, b) => s + b.outputWeightKg, 0));
    const inputToBatchKg = round2(scoped.batches.reduce((s, b) => s + b.totalInputWeightKg, 0));
    const recordedLossKg = round2(scoped.batches.reduce((s, b) => s + b.recordedLossKg, 0));
    const avgYieldPct = inputToBatchKg > 0 ? round2((outputWeightKg / inputToBatchKg) * 100) : 0;

    const heldGradingKg = round2(
      scoped.gradings.filter((g) => g.holdStatus).reduce((s, g) => s + g.acceptedWeightKg, 0)
    );
    const heldPackKg = round2(
      scoped.packs.filter((p) => p.releaseStatus === 'Held').reduce((s, p) => s + p.acceptedQtyKg, 0)
    );
    const heldStockKg = round2(heldGradingKg + heldPackKg);

    const dispatchedOrders = scoped.orders.filter(
      (o) => o.status === 'Dispatched' || o.status === 'Delivered' || o.status === 'Partially Returned'
    );
    const dispatchedKg = round2(dispatchedOrders.reduce((s, o) => s + o.totalWeightKg, 0));
    const totalReturnedKg = round2(scoped.orders.reduce((s, o) => s + o.returnedWeightKg, 0));

    const openDuesInr = round2(scoped.accounts.reduce((s, a) => s + a.dueAmountInr, 0));
    return {
      incomingWeightKg,
      outputWeightKg,
      recordedLossKg,
      avgYieldPct,
      heldStockKg,
      heldLotsCount:
        scoped.gradings.filter((g) => g.holdStatus).length +
        scoped.packs.filter((p) => p.releaseStatus === 'Held').length,
      dispatchedKg,
      dispatchedCount: dispatchedOrders.length,
      totalReturnedKg,
      openDuesInr,
    };
  }, [scoped]);

  const gradeMixData = useMemo(() => {
    const map = new Map<string, number>();
    for (const l of scoped.lots) {
      map.set(l.grade, round2((map.get(l.grade) ?? 0) + l.receivedWeightKg));
    }
    return Array.from(map.entries()).map(([name, value]) => ({
      name,
      value,
      color: GRADE_COLORS[name] ?? '#64748b',
    }));
  }, [scoped.lots]);

  const batchChartData = useMemo(
    () =>
      scoped.batches.slice(0, 6).map((b) => ({
        name: b.batchCode,
        Output: b.outputWeightKg,
        Loss: b.recordedLossKg,
        yieldPct: b.recordedYieldPct,
      })),
    [scoped.batches]
  );

  const pendingQueue = useMemo(() => {
    const items: { id: string; tag: string; title: string; meta: string; to: string; tone: string }[] = [];
    for (const l of scoped.lots.filter((x) => x.status === 'Pending Grading')) {
      items.push({
        id: l.id,
        tag: 'Intake',
        title: `${l.refCode} · ${l.speciesLabel}`,
        meta: `${formatWeight(l.receivedWeightKg)} awaiting grading split`,
        to: '/receiving',
        tone: 'bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-950/50 dark:text-amber-200 dark:border-amber-800',
      });
    }
    for (const g of scoped.gradings.filter((x) => x.holdStatus || isDateOverdue(x.expiryAsEntered))) {
      items.push({
        id: g.id,
        tag: g.holdStatus ? 'Quarantine' : 'Overdue Expiry',
        title: `${g.refCode} · ${g.speciesLabel}`,
        meta: g.holdStatus
          ? g.holdReason ?? 'Manual hold active'
          : `Entered expiry ${g.expiryAsEntered} has passed`,
        to: '/grading',
        tone: 'bg-rose-50 text-rose-800 border-rose-200 dark:bg-rose-950/50 dark:text-rose-200 dark:border-rose-800',
      });
    }
    for (const p of scoped.packs.filter((x) => x.releaseStatus === 'Pending Review')) {
      items.push({
        id: p.id,
        tag: 'QA Review',
        title: `${p.packLotId} · ${p.outputProductLabel}`,
        meta: `${formatWeight(p.acceptedQtyKg)} (${p.packCount} packs) pending release`,
        to: '/quality',
        tone: 'bg-sky-50 text-sky-800 border-sky-200 dark:bg-sky-950/50 dark:text-sky-200 dark:border-sky-800',
      });
    }
    for (const o of scoped.orders.filter((x) => x.status === 'Allocated' && isDateOverdue(x.requestedDate))) {
      items.push({
        id: o.id,
        tag: 'Overdue Dispatch',
        title: `${o.refCode} · ${o.buyerName}`,
        meta: `${formatWeight(o.totalWeightKg)} · requested ${o.requestedDate}`,
        to: '/dispatch',
        tone: 'bg-rose-50 text-rose-800 border-rose-200 dark:bg-rose-950/50 dark:text-rose-200 dark:border-rose-800',
      });
    }
    return items.slice(0, 6);
  }, [scoped]);

  const kpis = [
    {
      label: 'Incoming Lot Weight',
      value: formatWeight(metrics.incomingWeightKg),
      sub: `${scoped.lots.length} active receiving lot(s)`,
      icon: Anchor,
      to: '/receiving',
      accent: 'text-ocean-700 bg-ocean-100 dark:text-ocean-200 dark:bg-ocean-800',
    },
    {
      label: 'Output Batches',
      value: formatWeight(metrics.outputWeightKg),
      sub: `${scoped.batches.length} batch(es) · ${metrics.avgYieldPct}% recorded yield`,
      icon: Factory,
      to: '/processing',
      accent: 'text-tealbrand-700 bg-tealbrand-100 dark:text-tealbrand-200 dark:bg-tealbrand-900/60',
    },
    {
      label: 'Held / Quarantined',
      value: formatWeight(metrics.heldStockKg),
      sub: `${metrics.heldLotsCount} lot/pack record(s) on hold`,
      icon: AlertTriangle,
      to: '/grading',
      accent: 'text-rose-700 bg-rose-100 dark:text-rose-200 dark:bg-rose-950',
    },
    {
      label: 'Dispatched Weight',
      value: formatWeight(metrics.dispatchedKg),
      sub: `${metrics.dispatchedCount} order(s) · ${formatWeight(metrics.totalReturnedKg)} returned`,
      icon: Truck,
      to: '/dispatch',
      accent: 'text-emerald-700 bg-emerald-100 dark:text-emerald-200 dark:bg-emerald-950',
    },
    {
      label: 'Recorded Process Loss',
      value: formatWeight(metrics.recordedLossKg),
      sub: 'Input minus recorded output weight',
      icon: Scale,
      to: '/reports',
      accent: 'text-amber-700 bg-amber-100 dark:text-amber-200 dark:bg-amber-950',
    },
    {
      label: 'Open Ledger Dues',
      value: formatInr(metrics.openDuesInr),
      sub: `${scoped.accounts.filter((a) => a.dueAmountInr > 0).length} unsettled entry(ies)`,
      icon: ClipboardCheck,
      to: '/accounts',
      accent: 'text-indigo-700 bg-indigo-100 dark:text-indigo-200 dark:bg-indigo-950',
    },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Plant Operations & Traceability Dashboard"
        subtitle="Real-time metrics derived solely from stored local records across receiving, grading, batches, QA packs, and dispatch."
        actions={
          <>
            <Link to="/lineage" className="btn-secondary">
              <GitBranch className="h-4 w-4" />
              Lot Genealogy
            </Link>
            <Link to="/assistant" className="btn-secondary">
              <Bot className="h-4 w-4" />
              Ask Assistant
            </Link>
            <Link to="/receiving" className="btn-primary">
              <Plus className="h-4 w-4" />
              Receive Lot
            </Link>
          </>
        }
      />

      {/* End-to-End Workflow Strip */}
      <div className="card p-4">
        <div className="mb-2 flex items-center justify-between">
          <span className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
            Primary Traceability Pipeline
          </span>
          <span className="text-[11px] text-slate-400">Click any stage to jump in</span>
        </div>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6">
          {[
            { label: '1. Receive Lot', count: scoped.lots.length, to: '/receiving', icon: Anchor },
            { label: '2. Grade & Stock', count: scoped.gradings.length, to: '/grading', icon: Boxes },
            { label: '3. Processing Batch', count: scoped.batches.length, to: '/processing', icon: Factory },
            { label: '4. QA & Pack', count: scoped.packs.length, to: '/quality', icon: ClipboardCheck },
            { label: '5. Dispatch', count: scoped.orders.length, to: '/dispatch', icon: Truck },
            { label: '6. Genealogy', count: 'View', to: '/lineage', icon: GitBranch },
          ].map((step) => {
            const Icon = step.icon;
            return (
              <Link
                key={step.label}
                to={step.to}
                className="group flex items-center justify-between rounded-lg border border-slate-200 bg-slate-50/70 px-3 py-2.5 transition hover:border-tealbrand-400 hover:bg-tealbrand-50/40 dark:border-ocean-800 dark:bg-ocean-900/40 dark:hover:border-tealbrand-600"
              >
                <div className="min-w-0">
                  <div className="truncate text-xs font-semibold text-ocean-950 dark:text-white">
                    {step.label}
                  </div>
                  <div className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                    {step.count} record{typeof step.count === 'number' && step.count !== 1 ? 's' : ''}
                  </div>
                </div>
                <Icon className="h-4 w-4 shrink-0 text-ocean-600 transition group-hover:text-tealbrand-600 dark:text-tealbrand-400" />
              </Link>
            );
          })}
        </div>
      </div>

      {/* KPI Grid */}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {kpis.map((k) => {
          const Icon = k.icon;
          return (
            <Link
              key={k.label}
              to={k.to}
              className="card group p-4 transition hover:border-tealbrand-400 hover:shadow-md dark:hover:border-tealbrand-600"
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
                    {k.label}
                  </div>
                  <div className="mt-1.5 text-2xl font-bold tracking-tight text-ocean-950 dark:text-white">
                    {k.value}
                  </div>
                  <div className="mt-1 text-xs text-slate-500 dark:text-slate-400">{k.sub}</div>
                </div>
                <div className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${k.accent}`}>
                  <Icon className="h-5 w-5" />
                </div>
              </div>
              <div className="mt-3 flex items-center gap-1 text-[11px] font-medium text-tealbrand-700 opacity-80 group-hover:opacity-100 dark:text-tealbrand-300">
                View records <ArrowRight className="h-3 w-3" />
              </div>
            </Link>
          );
        })}
      </div>

      {/* Charts */}
      <div className="grid gap-5 lg:grid-cols-12">
        <div className="card lg:col-span-7">
          <div className="card-header">
            <div>
              <h2 className="text-sm font-semibold text-ocean-950 dark:text-white">
                Recorded Batch Output vs Loss (kg)
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Yield % denominator = total allocated batch input weight
              </p>
            </div>
            <Link to="/processing" className="text-xs font-medium text-tealbrand-700 hover:underline dark:text-tealbrand-300">
              Open Batches
            </Link>
          </div>
          <div className="h-64 p-4">
            {batchChartData.length === 0 ? (
              <div className="flex h-full items-center justify-center text-xs text-slate-400">
                No batch records in current scope.
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={batchChartData} margin={{ top: 8, right: 12, left: -12, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.25)" />
                  <XAxis dataKey="name" tick={{ fontSize: 11 }} />
                  <YAxis tick={{ fontSize: 11 }} />
                  <Tooltip
                    formatter={(val: number, name: string) => [`${val} kg`, name]}
                    contentStyle={{
                      fontSize: '12px',
                      borderRadius: '10px',
                      borderColor: '#cbd5e1',
                    }}
                  />
                  <Bar dataKey="Output" stackId="a" fill="#19807e" radius={[0, 0, 0, 0]} />
                  <Bar dataKey="Loss" stackId="a" fill="#f59e0b" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            )}
          </div>
        </div>

        <div className="card lg:col-span-5">
          <div className="card-header">
            <div>
              <h2 className="text-sm font-semibold text-ocean-950 dark:text-white">
                Incoming Grade Mix (kg)
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Entered intake grades across active receiving lots
              </p>
            </div>
            <Link to="/receiving" className="text-xs font-medium text-tealbrand-700 hover:underline dark:text-tealbrand-300">
              View Lots
            </Link>
          </div>
          <div className="h-64 p-4">
            {gradeMixData.length === 0 ? (
              <div className="flex h-full items-center justify-center text-xs text-slate-400">
                No receiving lots in current scope.
              </div>
            ) : (
              <div className="flex h-full flex-col items-center justify-center sm:flex-row">
                <div className="h-44 w-full sm:h-full sm:w-3/5">
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie
                        data={gradeMixData}
                        dataKey="value"
                        nameKey="name"
                        innerRadius={44}
                        outerRadius={72}
                        paddingAngle={2}
                      >
                        {gradeMixData.map((entry) => (
                          <Cell key={entry.name} fill={entry.color} />
                        ))}
                      </Pie>
                      <Tooltip formatter={(val: number) => `${val} kg`} />
                    </PieChart>
                  </ResponsiveContainer>
                </div>
                <div className="mt-2 flex flex-wrap justify-center gap-x-4 gap-y-1.5 text-xs sm:mt-0 sm:w-2/5 sm:flex-col">
                  {gradeMixData.map((g) => (
                    <div key={g.name} className="flex items-center gap-2">
                      <span
                        className="h-2.5 w-2.5 rounded-full shrink-0"
                        style={{ backgroundColor: g.color }}
                      />
                      <span className="text-slate-600 dark:text-slate-300">{g.name}:</span>
                      <span className="font-semibold text-ocean-950 dark:text-white">
                        {g.value} kg
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Actionable Queue & Recent Activity */}
      <div className="grid gap-5 lg:grid-cols-12">
        <div className="card lg:col-span-6">
          <div className="card-header">
            <h2 className="text-sm font-semibold text-ocean-950 dark:text-white">
              Pending Reviews & Exceptions ({pendingQueue.length})
            </h2>
          </div>
          <div className="divide-y divide-slate-100 p-2 dark:divide-ocean-800/60">
            {pendingQueue.length === 0 ? (
              <div className="p-6 text-center text-xs text-slate-500">
                All queues are clear in the selected branch scope.
              </div>
            ) : (
              pendingQueue.map((item) => (
                <Link
                  key={item.id}
                  to={item.to}
                  className="flex items-center justify-between gap-3 rounded-lg p-3 transition hover:bg-slate-50 dark:hover:bg-ocean-900/50"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className={`badge border ${item.tone}`}>{item.tag}</span>
                      <span className="truncate text-xs font-semibold text-ocean-950 dark:text-white">
                        {item.title}
                      </span>
                    </div>
                    <div className="mt-1 truncate text-xs text-slate-500 dark:text-slate-400">
                      {item.meta}
                    </div>
                  </div>
                  <ArrowRight className="h-4 w-4 shrink-0 text-slate-400" />
                </Link>
              ))
            )}
          </div>
        </div>

        <div className="card lg:col-span-6">
          <div className="card-header">
            <h2 className="text-sm font-semibold text-ocean-950 dark:text-white">
              Recent Local Audit Activity
            </h2>
            <Link to="/settings" className="text-xs font-medium text-tealbrand-700 hover:underline dark:text-tealbrand-300">
              Full Log
            </Link>
          </div>
          <div className="divide-y divide-slate-100 px-4 dark:divide-ocean-800/60">
            {scoped.audits.length === 0 ? (
              <div className="py-6 text-center text-xs text-slate-500">
                No recent audit entries.
              </div>
            ) : (
              scoped.audits.map((a) => (
                <div key={a.id} className="py-3 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <StatusBadge status={a.action} />
                      <span className="font-mono font-semibold text-ocean-900 dark:text-tealbrand-300">
                        {a.entityRef}
                      </span>
                    </div>
                    <span className="text-[11px] text-slate-400">
                      {new Date(a.timestamp).toLocaleDateString('en-IN', {
                        day: '2-digit',
                        month: 'short',
                      })}
                    </span>
                  </div>
                  <p className="mt-1 text-slate-600 dark:text-slate-300">{a.summary}</p>
                  <div className="mt-0.5 text-[11px] text-slate-400">{a.actorName}</div>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
