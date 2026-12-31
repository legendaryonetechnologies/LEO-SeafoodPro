import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Anchor,
  ArrowRight,
  Boxes,
  ClipboardCheck,
  Factory,
  GitBranch,
  Printer,
  Truck,
} from 'lucide-react';
import { useAppStore } from '@/store/useAppStore';
import { formatInr, formatWeight } from '@/domain/calculations';
import { EmptyState, PageHeader, StatusBadge } from '@/components/ui/Primitives';

export function LineagePage() {
  const { data, activeBranchId } = useAppStore();
  const lots = useMemo(
    () =>
      data.receivingLots.filter(
        (l) => !l.archived && (activeBranchId === 'ALL' || l.branchId === activeBranchId)
      ),
    [data.receivingLots, activeBranchId]
  );

  const [selectedLotId, setSelectedLotId] = useState<string>(lots[0]?.id ?? '');
  const activeLot = lots.find((l) => l.id === selectedLotId) ?? lots[0];

  const chain = useMemo(() => {
    if (!activeLot) return null;
    const gradings = data.lotGradings.filter(
      (g) => !g.archived && g.receivingLotId === activeLot.id
    );
    const gradingIds = new Set(gradings.map((g) => g.id));
    const batches = data.processingBatches.filter(
      (b) =>
        !b.archived &&
        b.inputs.some((i) => gradingIds.has(i.lotGradingId) || i.receivingLotId === activeLot.id)
    );
    const batchIds = new Set(batches.map((b) => b.id));
    const packs = data.qualityPacks.filter((p) => !p.archived && batchIds.has(p.batchId));
    const packIds = new Set(packs.map((p) => p.id));
    const orders = data.buyerOrders.filter(
      (o) => !o.archived && o.lines.some((line) => packIds.has(line.qualityPackId))
    );
    return { gradings, batches, packs, orders };
  }, [activeLot, data]);

  return (
    <div className="space-y-5">
      <PageHeader
        title="Lot Genealogy & Traceability Tree"
        subtitle="End-to-end visual lineage from supplier receiving lot through grading, processing batches, QA packing, and buyer dispatch."
        actions={
          <button onClick={() => window.print()} className="no-print btn-secondary">
            <Printer className="h-4 w-4" />
            Print Traceability Sheet
          </button>
        }
      />

      {lots.length === 0 ? (
        <EmptyState
          icon={GitBranch}
          title="No active lots to trace"
          description="Create a receiving lot first to inspect its downstream genealogy."
          action={
            <Link to="/receiving" className="btn-primary">
              Go to Receiving
            </Link>
          }
        />
      ) : (
        <div className="grid gap-5 lg:grid-cols-12">
          {/* Left selector list */}
          <div className="no-print card lg:col-span-4">
            <div className="card-header">
              <h2 className="text-sm font-semibold text-ocean-950 dark:text-white">
                Select Receiving Lot ({lots.length})
              </h2>
            </div>
            <div className="max-h-[600px] divide-y divide-slate-100 overflow-y-auto p-2 dark:divide-ocean-800/60">
              {lots.map((l) => {
                const isSelected = activeLot?.id === l.id;
                return (
                  <button
                    key={l.id}
                    onClick={() => setSelectedLotId(l.id)}
                    className={`w-full rounded-lg p-3 text-left transition ${
                      isSelected
                        ? 'bg-tealbrand-50 ring-1 ring-tealbrand-400 dark:bg-tealbrand-950/50 dark:ring-tealbrand-600'
                        : 'hover:bg-slate-50 dark:hover:bg-ocean-900/40'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-xs font-bold text-ocean-950 dark:text-white">
                        {l.refCode}
                      </span>
                      <StatusBadge status={l.status} />
                    </div>
                    <div className="mt-1 text-xs font-medium text-slate-700 dark:text-slate-300">
                      {l.speciesLabel}
                    </div>
                    <div className="mt-0.5 flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400">
                      <span>{l.supplierAlias}</span>
                      <span>{formatWeight(l.receivedWeightKg)}</span>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Right genealogy visual */}
          <div className="space-y-4 lg:col-span-8">
            {activeLot && chain && (
              <>
                {/* Stage 1: Receiving */}
                <div className="card border-l-4 border-l-ocean-700 p-4">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="flex items-center gap-2.5">
                      <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-ocean-100 text-ocean-800 dark:bg-ocean-800 dark:text-ocean-200">
                        <Anchor className="h-4 w-4" />
                      </div>
                      <div>
                        <div className="text-[11px] font-semibold uppercase tracking-wider text-ocean-600 dark:text-ocean-300">
                          Stage 1 · Supplier Receiving Lot
                        </div>
                        <div className="font-mono text-sm font-bold text-ocean-950 dark:text-white">
                          {activeLot.refCode} ({activeLot.lotNumber})
                        </div>
                      </div>
                    </div>
                    <StatusBadge status={activeLot.status} />
                  </div>
                  <div className="mt-3 grid grid-cols-2 gap-3 rounded-lg bg-slate-50 p-3 text-xs dark:bg-ocean-900/50 sm:grid-cols-4">
                    <div>
                      <span className="text-slate-400">Supplier Alias</span>
                      <div className="font-semibold text-slate-800 dark:text-slate-100">
                        {activeLot.supplierAlias}
                      </div>
                    </div>
                    <div>
                      <span className="text-slate-400">Species Label</span>
                      <div className="font-semibold text-slate-800 dark:text-slate-100">
                        {activeLot.speciesLabel}
                      </div>
                    </div>
                    <div>
                      <span className="text-slate-400">Received Weight</span>
                      <div className="font-semibold text-slate-800 dark:text-slate-100">
                        {formatWeight(activeLot.receivedWeightKg)}
                      </div>
                    </div>
                    <div>
                      <span className="text-slate-400">Entered Cost</span>
                      <div className="font-semibold text-slate-800 dark:text-slate-100">
                        {formatInr(activeLot.totalCostInr)}
                      </div>
                    </div>
                  </div>
                </div>

                {/* Stage 2: Grading */}
                <div className="flex items-center gap-2 pl-6 text-xs text-tealbrand-700 dark:text-tealbrand-300">
                  <ArrowRight className="h-4 w-4 rotate-90" />
                  <span>Grading & Cold-Stock Split ({chain.gradings.length})</span>
                </div>
                <div className="grid gap-3 sm:grid-cols-2">
                  {chain.gradings.length === 0 ? (
                    <div className="card p-4 text-xs text-slate-500 sm:col-span-2">
                      No grading record entered yet.{' '}
                      <Link to="/grading" className="font-medium text-tealbrand-700 hover:underline">
                        Record grading →
                      </Link>
                    </div>
                  ) : (
                    chain.gradings.map((g) => (
                      <div key={g.id} className="card border-l-4 border-l-tealbrand-500 p-4">
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2">
                            <Boxes className="h-4 w-4 text-tealbrand-600" />
                            <span className="font-mono text-xs font-bold text-ocean-950 dark:text-white">
                              {g.refCode}
                            </span>
                          </div>
                          <StatusBadge status={g.status} />
                        </div>
                        <div className="mt-2 space-y-1 text-xs text-slate-600 dark:text-slate-300">
                          <div>
                            Accepted: <strong>{formatWeight(g.acceptedWeightKg)}</strong> · Rejected:{' '}
                            <strong>{formatWeight(g.rejectedWeightKg)}</strong>
                          </div>
                          <div>
                            Location: <strong>{g.coldLocation}</strong> · Expiry (entered):{' '}
                            <strong>{g.expiryAsEntered}</strong>
                          </div>
                        </div>
                      </div>
                    ))
                  )}
                </div>

                {/* Stage 3: Processing Batches */}
                <div className="flex items-center gap-2 pl-6 text-xs text-tealbrand-700 dark:text-tealbrand-300">
                  <ArrowRight className="h-4 w-4 rotate-90" />
                  <span>Processing Batch Records ({chain.batches.length})</span>
                </div>
                <div className="grid gap-3 sm:grid-cols-2">
                  {chain.batches.length === 0 ? (
                    <div className="card p-4 text-xs text-slate-500 sm:col-span-2">
                      No processing batches allocated from this lot yet.{' '}
                      <Link to="/processing" className="font-medium text-tealbrand-700 hover:underline">
                        Allocate batch →
                      </Link>
                    </div>
                  ) : (
                    chain.batches.map((b) => (
                      <div key={b.id} className="card border-l-4 border-l-sky-600 p-4">
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2">
                            <Factory className="h-4 w-4 text-sky-600" />
                            <span className="font-mono text-xs font-bold text-ocean-950 dark:text-white">
                              {b.batchCode}
                            </span>
                          </div>
                          <StatusBadge status={b.stage} />
                        </div>
                        <div className="mt-2 text-xs font-semibold text-slate-800 dark:text-slate-100">
                          {b.outputProductLabel}
                        </div>
                        <div className="mt-1 text-xs text-slate-600 dark:text-slate-300">
                          In: {formatWeight(b.totalInputWeightKg)} → Out:{' '}
                          <strong>{formatWeight(b.outputWeightKg)}</strong> ({b.recordedYieldPct}% yield)
                        </div>
                        <div className="mt-0.5 text-[11px] text-slate-500">
                          Loss: {formatWeight(b.recordedLossKg)} · {b.operatorName}
                        </div>
                      </div>
                    ))
                  )}
                </div>

                {/* Stage 4: Quality & Pack */}
                <div className="flex items-center gap-2 pl-6 text-xs text-tealbrand-700 dark:text-tealbrand-300">
                  <ArrowRight className="h-4 w-4 rotate-90" />
                  <span>Quality Review & Pack Lots ({chain.packs.length})</span>
                </div>
                <div className="grid gap-3 sm:grid-cols-2">
                  {chain.packs.length === 0 ? (
                    <div className="card p-4 text-xs text-slate-500 sm:col-span-2">
                      No quality/packing records linked yet.
                    </div>
                  ) : (
                    chain.packs.map((p) => (
                      <div key={p.id} className="card border-l-4 border-l-emerald-600 p-4">
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2">
                            <ClipboardCheck className="h-4 w-4 text-emerald-600" />
                            <span className="font-mono text-xs font-bold text-ocean-950 dark:text-white">
                              {p.packLotId}
                            </span>
                          </div>
                          <StatusBadge status={p.releaseStatus} />
                        </div>
                        <div className="mt-2 text-xs text-slate-600 dark:text-slate-300">
                          {p.packCount} packs × {p.packSizeKg} kg ={' '}
                          <strong>{formatWeight(p.acceptedQtyKg)}</strong>
                        </div>
                        <div className="mt-0.5 text-[11px] text-slate-500">
                          v{p.version} · {p.recordedInspectionResult} · {p.reviewerName}
                        </div>
                      </div>
                    ))
                  )}
                </div>

                {/* Stage 5: Buyer Orders & Dispatch */}
                <div className="flex items-center gap-2 pl-6 text-xs text-tealbrand-700 dark:text-tealbrand-300">
                  <ArrowRight className="h-4 w-4 rotate-90" />
                  <span>Buyer Orders & Dispatches ({chain.orders.length})</span>
                </div>
                <div className="grid gap-3 sm:grid-cols-2">
                  {chain.orders.length === 0 ? (
                    <div className="card p-4 text-xs text-slate-500 sm:col-span-2">
                      No buyer orders dispatched from this lot yet.
                    </div>
                  ) : (
                    chain.orders.map((o) => (
                      <div key={o.id} className="card border-l-4 border-l-indigo-600 p-4">
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2">
                            <Truck className="h-4 w-4 text-indigo-600" />
                            <span className="font-mono text-xs font-bold text-ocean-950 dark:text-white">
                              {o.refCode}
                            </span>
                          </div>
                          <StatusBadge status={o.status} />
                        </div>
                        <div className="mt-2 text-xs font-semibold text-slate-800 dark:text-slate-100">
                          {o.buyerName}
                        </div>
                        <div className="mt-0.5 text-xs text-slate-600 dark:text-slate-300">
                          {formatWeight(o.totalWeightKg)} · {formatInr(o.subtotalInr)}
                          {o.returnedWeightKg > 0 && (
                            <span className="ml-1 text-rose-600">
                              (Returned {formatWeight(o.returnedWeightKg)})
                            </span>
                          )}
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
