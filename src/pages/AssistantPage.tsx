import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Bot, Send, Sparkles } from 'lucide-react';
import { useAppStore } from '@/store/useAppStore';
import { formatInr, formatWeight, isDateOverdue, round2 } from '@/domain/calculations';
import { PageHeader } from '@/components/ui/Primitives';

interface AssistantReply {
  id: string;
  question: string;
  summary: string;
  appliedFilters: string;
  bullets: string[];
  links: { label: string; to: string }[];
  abstained?: boolean;
}

const SUGGESTED_QUESTIONS = [
  'Show held or quarantined stock',
  'Which lots are pending grading?',
  'What is our recorded yield and process loss?',
  'Show overdue dispatches and pending dues',
  'Summarize incoming lot weight and grade mix',
  'Which quality packs are pending review?',
];

export function AssistantPage() {
  const { data, activeBranchId } = useAppStore();
  const [query, setQuery] = useState('');
  const [history, setHistory] = useState<AssistantReply[]>([]);

  const matchBranch = (branchId: string) => activeBranchId === 'ALL' || branchId === activeBranchId;
  const branchLabel =
    activeBranchId === 'ALL'
      ? 'All Plants (Combined)'
      : data.branches.find((b) => b.id === activeBranchId)?.name ?? activeBranchId;

  function answerQuestion(raw: string) {
    const q = raw.trim().toLowerCase();
    if (!q) return;

    const lots = data.receivingLots.filter((l) => !l.archived && matchBranch(l.branchId));
    const gradings = data.lotGradings.filter((g) => !g.archived && matchBranch(g.branchId));
    const batches = data.processingBatches.filter((b) => !b.archived && b.stage !== 'Reversed' && matchBranch(b.branchId));
    const packs = data.qualityPacks.filter((p) => !p.archived && matchBranch(p.branchId));
    const orders = data.buyerOrders.filter((o) => !o.archived && o.status !== 'Cancelled' && matchBranch(o.branchId));
    const accounts = data.accounts.filter((a) => !a.archived && a.status !== 'Void' && matchBranch(a.branchId));

    let reply: AssistantReply;

    if (q.includes('held') || q.includes('quarantine') || q.includes('hold')) {
      const heldG = gradings.filter((g) => g.holdStatus);
      const heldP = packs.filter((p) => p.releaseStatus === 'Held');
      const totalKg = round2(
        heldG.reduce((s, g) => s + g.acceptedWeightKg, 0) +
          heldP.reduce((s, p) => s + p.acceptedQtyKg, 0)
      );
      reply = {
        id: `r-${Date.now()}`,
        question: raw,
        summary: `Found ${heldG.length} quarantined grading lot(s) and ${heldP.length} held quality pack(s), totalling ${formatWeight(totalKg)}.`,
        appliedFilters: `Branch: ${branchLabel} · Status: Hold / Quarantined · Excluded archived records`,
        bullets: [
          ...heldG.map((g) => `${g.refCode} (${g.speciesLabel}): ${formatWeight(g.acceptedWeightKg)} at ${g.coldLocation}`),
          ...heldP.map((p) => `${p.packLotId} (${p.outputProductLabel}): ${formatWeight(p.acceptedQtyKg)} — ${p.inspectionSummaryNote}`),
        ],
        links: [
          { label: 'Open Lot Grading & Stock', to: '/grading' },
          { label: 'Open Quality & Packing', to: '/quality' },
        ],
      };
    } else if (q.includes('pending grading') || q.includes('ungraded') || q.includes('intake')) {
      const pending = lots.filter((l) => l.status === 'Pending Grading');
      reply = {
        id: `r-${Date.now()}`,
        question: raw,
        summary:
          pending.length === 0
            ? 'No receiving lots are currently marked Pending Grading in this scope.'
            : `${pending.length} receiving lot(s) are awaiting grading reconciliation (${formatWeight(pending.reduce((s, l) => s + l.receivedWeightKg, 0))}).`,
        appliedFilters: `Branch: ${branchLabel} · Module: Receiving · Status: Pending Grading`,
        bullets: pending.map((l) => `${l.refCode} (${l.speciesLabel}, ${formatWeight(l.receivedWeightKg)}) from ${l.supplierAlias}`),
        links: [{ label: 'Open Supplier & Receiving', to: '/receiving' }],
      };
    } else if (q.includes('yield') || q.includes('loss') || q.includes('batch')) {
      const totalIn = round2(batches.reduce((s, b) => s + b.totalInputWeightKg, 0));
      const totalOut = round2(batches.reduce((s, b) => s + b.outputWeightKg, 0));
      const totalLoss = round2(batches.reduce((s, b) => s + b.recordedLossKg, 0));
      const pct = totalIn > 0 ? round2((totalOut / totalIn) * 100) : 0;
      reply = {
        id: `r-${Date.now()}`,
        question: raw,
        summary: `Across ${batches.length} active batch(es): ${formatWeight(totalIn)} input produced ${formatWeight(totalOut)} output (${pct}% weighted yield) with ${formatWeight(totalLoss)} recorded loss.`,
        appliedFilters: `Branch: ${branchLabel} · Excludes archived/reversed batches · Yield = Output ÷ Input`,
        bullets: batches.map((b) => `${b.batchCode}: ${b.totalInputWeightKg} → ${b.outputWeightKg} kg (${b.recordedYieldPct}%, loss ${b.recordedLossKg} kg)`),
        links: [
          { label: 'Open Processing Batches', to: '/processing' },
          { label: 'Open Yield Report', to: '/reports' },
        ],
      };
    } else if (q.includes('overdue') || q.includes('due') || q.includes('dispatch')) {
      const overdueOrd = orders.filter((o) => o.status === 'Allocated' && isDateOverdue(o.requestedDate));
      const overdueAcc = accounts.filter((a) => a.dueAmountInr > 0 && isDateOverdue(a.dueDate));
      const overdueExp = gradings.filter((g) => isDateOverdue(g.expiryAsEntered));
      reply = {
        id: `r-${Date.now()}`,
        question: raw,
        summary: `Detected ${overdueOrd.length} overdue dispatch(es), ${overdueAcc.length} past-due account entry(ies), and ${overdueExp.length} grading lot(s) past entered expiry date.`,
        appliedFilters: `Branch: ${branchLabel} · Reference date: today (${new Date().toISOString().slice(0, 10)})`,
        bullets: [
          ...overdueOrd.map((o) => `Order ${o.refCode} (${o.buyerName}) requested ${o.requestedDate}`),
          ...overdueAcc.map((a) => `Ledger ${a.refCode} (${a.partyName}): ${formatInr(a.dueAmountInr)} due ${a.dueDate}`),
          ...overdueExp.map((g) => `Grading ${g.refCode} (${g.speciesLabel}): entered expiry ${g.expiryAsEntered}`),
        ],
        links: [
          { label: 'Open Dispatch', to: '/dispatch' },
          { label: 'Open Accounts', to: '/accounts' },
        ],
      };
    } else if (q.includes('incoming') || q.includes('grade') || q.includes('weight')) {
      const totalKg = round2(lots.reduce((s, l) => s + l.receivedWeightKg, 0));
      const byGrade = new Map<string, number>();
      for (const l of lots) byGrade.set(l.grade, round2((byGrade.get(l.grade) ?? 0) + l.receivedWeightKg));
      reply = {
        id: `r-${Date.now()}`,
        question: raw,
        summary: `Total incoming weight is ${formatWeight(totalKg)} across ${lots.length} active receiving lot(s).`,
        appliedFilters: `Branch: ${branchLabel} · Grouped by entered intake grade`,
        bullets: Array.from(byGrade.entries()).map(([g, kg]) => `${g}: ${formatWeight(kg)}`),
        links: [{ label: 'Open Dashboard', to: '/' }],
      };
    } else if (q.includes('quality') || q.includes('pack') || q.includes('review')) {
      const pend = packs.filter((p) => p.releaseStatus === 'Pending Review');
      reply = {
        id: `r-${Date.now()}`,
        question: raw,
        summary: `${pend.length} quality pack record(s) are Pending Review (${formatWeight(pend.reduce((s, p) => s + p.acceptedQtyKg, 0))}).`,
        appliedFilters: `Branch: ${branchLabel} · Release Status: Pending Review`,
        bullets: pend.map((p) => `${p.packLotId}: ${p.outputProductLabel} (${p.packCount} packs)`),
        links: [{ label: 'Open Quality & Packing', to: '/quality' }],
      };
    } else {
      reply = {
        id: `r-${Date.now()}`,
        question: raw,
        abstained: true,
        summary:
          'I cannot answer that question from the supported local selectors. This simulated assistant only queries stored demo counts for receiving lots, grading holds, batch yields, QA packs, dispatches, and ledger dues.',
        appliedFilters: 'Abstained — no external AI or speculative inference used.',
        bullets: ['Try one of the suggested questions below to inspect verified local records.'],
        links: [{ label: 'Open Reports Center', to: '/reports' }],
      };
    }

    setHistory((prev) => [reply, ...prev]);
    setQuery('');
  }

  return (
    <div className="space-y-5">
      <PageHeader
        title="Local AI Assistant (Demo)"
        subtitle="Simulated local assistant — no external AI. Answers strictly from stored browser records using transparent rule-based selectors."
      />

      <div className="rounded-xl border border-tealbrand-200 bg-tealbrand-50/60 px-4 py-3 text-xs text-tealbrand-900 dark:border-tealbrand-800 dark:bg-tealbrand-950/40 dark:text-tealbrand-200">
        <div className="flex items-center gap-2 font-semibold">
          <Sparkles className="h-4 w-4" />
          Simulated local assistant — no external AI
        </div>
        <p className="mt-1 opacity-90">
          Zero API calls, zero predictions, zero food safety or financial advice. Scope currently set
          to <strong>{branchLabel}</strong>.
        </p>
      </div>

      {/* Input Card */}
      <div className="card p-4">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            answerQuestion(query);
          }}
          className="flex flex-col gap-2 sm:flex-row"
        >
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Ask about held stock, yields, pending grading, overdue dispatches..."
            className="input-field flex-1"
          />
          <button type="submit" className="btn-primary shrink-0">
            <Send className="h-4 w-4" />
            Query Records
          </button>
        </form>
        <div className="mt-3 flex flex-wrap gap-2">
          {SUGGESTED_QUESTIONS.map((sq) => (
            <button
              key={sq}
              onClick={() => answerQuestion(sq)}
              className="rounded-full border border-slate-200 bg-slate-50 px-3 py-1 text-xs text-slate-700 transition hover:border-tealbrand-400 hover:bg-tealbrand-50 dark:border-ocean-700 dark:bg-ocean-900 dark:text-slate-200"
            >
              {sq}
            </button>
          ))}
        </div>
      </div>

      {/* Responses */}
      <div className="space-y-4">
        {history.length === 0 ? (
          <div className="card flex flex-col items-center justify-center p-10 text-center">
            <Bot className="mb-3 h-8 w-8 text-tealbrand-600" />
            <div className="text-sm font-semibold text-ocean-950 dark:text-white">
              Ready to summarize your local records
            </div>
            <p className="mt-1 max-w-md text-xs text-slate-500">
              Select a suggested prompt above or type a keyword like "held", "yield", "overdue", or
              "pending grading".
            </p>
          </div>
        ) : (
          history.map((r) => (
            <div
              key={r.id}
              className={`card p-4 ${
                r.abstained ? 'border-amber-200 dark:border-amber-800' : ''
              }`}
            >
              <div className="text-[11px] font-medium text-slate-400">You asked:</div>
              <div className="text-sm font-semibold text-ocean-950 dark:text-white">{r.question}</div>
              <p className="mt-2 text-xs leading-relaxed text-slate-700 dark:text-slate-200">
                {r.summary}
              </p>
              <div className="mt-2 rounded-lg bg-slate-50 px-3 py-1.5 font-mono text-[11px] text-slate-500 dark:bg-ocean-900/60 dark:text-slate-400">
                Filters applied: {r.appliedFilters}
              </div>
              {r.bullets.length > 0 && (
                <ul className="mt-3 list-disc space-y-1 pl-5 text-xs text-slate-600 dark:text-slate-300">
                  {r.bullets.map((b, i) => (
                    <li key={i}>{b}</li>
                  ))}
                </ul>
              )}
              <div className="mt-3 flex flex-wrap gap-2">
                {r.links.map((l) => (
                  <Link key={l.to} to={l.to} className="btn-secondary px-3 py-1 text-xs">
                    {l.label} →
                  </Link>
                ))}
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
}
