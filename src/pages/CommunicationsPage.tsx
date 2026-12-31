import { useState } from 'react';
import { Check, Copy, MessageSquare, Plus, Trash2 } from 'lucide-react';
import { useAppStore } from '@/store/useAppStore';
import { useToastStore } from '@/store/useToastStore';
import { ModalDialog, PageHeader, StatusBadge } from '@/components/ui/Primitives';

export function CommunicationsPage() {
  const {
    data,
    activeBranchId,
    addCommunicationDraft,
    updateCommunicationStatus,
    deleteCommunicationDraft,
  } = useAppStore();
  const pushToast = useToastStore((s) => s.push);

  const [createOpen, setCreateOpen] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const defaultBranch = activeBranchId === 'ALL' ? data.branches[0]?.id ?? 'br-tut' : activeBranchId;
  const [form, setForm] = useState({
    branchId: defaultBranch,
    channel: 'WhatsApp notification demo' as 'WhatsApp notification demo' | 'Local reminder',
    eventType: 'Lot Received Notice',
    recipientAlias: 'Coromandel Catch Desk (Demo Alias)',
    linkedRef: data.receivingLots[0]?.refCode ?? '',
    message: data.settings.whatsappTemplates[0]?.body ?? '',
  });

  const drafts = data.communications.filter(
    (c) => activeBranchId === 'ALL' || c.branchId === activeBranchId
  );

  function applyTemplate(tplId: string) {
    const tpl = data.settings.whatsappTemplates.find((t) => t.id === tplId);
    if (!tpl) return;
    const branchName = data.branches.find((b) => b.id === form.branchId)?.name ?? 'Plant';
    setForm({
      ...form,
      eventType: tpl.label,
      message: tpl.body
        .replace('{{ref}}', form.linkedRef || 'REF-DEMO')
        .replace('{{qty}}', '500')
        .replace('{{branch}}', branchName),
    });
  }

  function handleSave(e: React.FormEvent) {
    e.preventDefault();
    addCommunicationDraft(form);
    pushToast({ title: 'Simulated draft saved locally', variant: 'success' });
    setCreateOpen(false);
  }

  return (
    <div className="space-y-5">
      <PageHeader
        title="Communications Workspace (Demo)"
        subtitle="WhatsApp notification demo draft preview and internal local reminders. Nothing is ever sent externally."
        actions={
          <button onClick={() => setCreateOpen(true)} className="btn-primary">
            <Plus className="h-4 w-4" />
            New Simulated Draft
          </button>
        }
      />

      <div className="rounded-xl border border-amber-200 bg-amber-50/70 px-4 py-2.5 text-xs text-amber-900 dark:border-amber-900 dark:bg-amber-950/40 dark:text-amber-200">
        <strong>Simulated Only:</strong> No WhatsApp API, phone credentials, or external messaging
        service is connected. Drafts can be reviewed, edited, copied, and marked as simulated in the
        local browser record only.
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        {drafts.map((d) => (
          <div key={d.id} className="card flex flex-col p-4">
            <div className="flex items-start justify-between gap-2">
              <div>
                <div className="flex items-center gap-2">
                  <MessageSquare className="h-4 w-4 text-tealbrand-600" />
                  <span className="text-xs font-semibold text-ocean-950 dark:text-white">
                    {d.eventType}
                  </span>
                </div>
                <div className="mt-0.5 text-[11px] text-slate-500">
                  {d.channel} · {d.recipientAlias}
                </div>
              </div>
              <StatusBadge status={d.status} />
            </div>

            <div className="mt-3 flex-1 rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs leading-relaxed text-slate-700 dark:border-ocean-800 dark:bg-ocean-900/50 dark:text-slate-200">
              {d.message}
            </div>

            <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-400">
              <span className="font-mono">Ref: {d.linkedRef}</span>
              <div className="flex items-center gap-1.5">
                <button
                  onClick={() => {
                    navigator.clipboard?.writeText(d.message);
                    setCopiedId(d.id);
                    pushToast({ title: 'Draft copied to clipboard', variant: 'info' });
                    setTimeout(() => setCopiedId(null), 1500);
                  }}
                  className="btn-secondary px-2.5 py-1 text-xs"
                >
                  {copiedId === d.id ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
                  Copy
                </button>
                {d.status !== 'Marked Simulated' && (
                  <button
                    onClick={() => {
                      updateCommunicationStatus(d.id, 'Marked Simulated');
                      pushToast({ title: 'Marked as Simulated locally', variant: 'success' });
                    }}
                    className="btn-teal px-2.5 py-1 text-xs"
                  >
                    Mark Simulated
                  </button>
                )}
                <button
                  onClick={() => {
                    deleteCommunicationDraft(d.id);
                    pushToast({ title: 'Draft removed', variant: 'info' });
                  }}
                  className="rounded p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                  title="Delete draft"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          </div>
        ))}
      </div>

      <ModalDialog
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title="Create WhatsApp Notification Demo Draft"
        subtitle="Fictional recipient alias only — stored locally."
      >
        <form onSubmit={handleSave} className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="label-text">Channel</label>
              <select
                value={form.channel}
                onChange={(e) => setForm({ ...form, channel: e.target.value as typeof form.channel })}
                className="input-field"
              >
                <option value="WhatsApp notification demo">WhatsApp notification demo</option>
                <option value="Local reminder">Local reminder</option>
              </select>
            </div>
            <div>
              <label className="label-text">Template</label>
              <select
                onChange={(e) => applyTemplate(e.target.value)}
                className="input-field"
                defaultValue={data.settings.whatsappTemplates[0]?.id}
              >
                {data.settings.whatsappTemplates.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.label}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="label-text">Recipient Alias *</label>
              <input
                value={form.recipientAlias}
                onChange={(e) => setForm({ ...form, recipientAlias: e.target.value })}
                className="input-field"
                required
              />
            </div>
            <div>
              <label className="label-text">Linked Record Ref *</label>
              <input
                value={form.linkedRef}
                onChange={(e) => setForm({ ...form, linkedRef: e.target.value })}
                className="input-field font-mono"
                required
              />
            </div>
          </div>
          <div>
            <label className="label-text">Draft Message *</label>
            <textarea
              rows={4}
              value={form.message}
              onChange={(e) => setForm({ ...form, message: e.target.value })}
              className="input-field"
              required
            />
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setCreateOpen(false)} className="btn-secondary">
              Cancel
            </button>
            <button type="submit" className="btn-primary">
              Save Local Draft
            </button>
          </div>
        </form>
      </ModalDialog>
    </div>
  );
}
