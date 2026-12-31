import { useState } from 'react';
import {
  Building2,
  DatabaseBackup,
  Download,
  RefreshCw,
  Shield,
  Upload,
} from 'lucide-react';
import { useAppStore } from '@/store/useAppStore';
import { useToastStore } from '@/store/useToastStore';
import { exportStateBackupJson } from '@/services/exporters';
import { PERMISSIONS_MATRIX, ROLE_DEFINITIONS, hasPermission } from '@/domain/permissions';
import { BrandLogo } from '@/components/ui/BrandLogo';
import { PageHeader, StatusBadge } from '@/components/ui/Primitives';

type SettingsTab = 'profile' | 'branches' | 'roles' | 'backup' | 'audit';

export function SettingsPage() {
  const {
    data,
    activeRole,
    updateSettings,
    addBranch,
    restoreFromBackup,
    resetDemoData,
  } = useAppStore();
  const pushToast = useToastStore((s) => s.push);
  const canConfigure = hasPermission(activeRole, 'settings', 'configure');

  const [tab, setTab] = useState<SettingsTab>('profile');
  const [profileForm, setProfileForm] = useState({
    companyName: data.settings.companyName,
    addressLine: data.settings.addressLine,
    gstinDemo: data.settings.gstinDemo,
    defaultTaxLabel: data.settings.defaultTaxLabel,
    defaultTaxRatePct: String(data.settings.defaultTaxRatePct),
    numberingPrefixLot: data.settings.numberingPrefixLot,
    numberingPrefixBatch: data.settings.numberingPrefixBatch,
    workingHoursLabel: data.settings.workingHoursLabel,
  });

  const [branchForm, setBranchForm] = useState({
    code: '',
    name: '',
    city: '',
    state: 'Tamil Nadu',
    address: '',
  });
  const [restoreMsg, setRestoreMsg] = useState<{ ok: boolean; text: string } | null>(null);

  function saveProfile(e: React.FormEvent) {
    e.preventDefault();
    const res = updateSettings({
      ...profileForm,
      defaultTaxRatePct: Number(profileForm.defaultTaxRatePct) || 0,
    });
    if (!res.ok) pushToast({ title: res.error, variant: 'error' });
    else pushToast({ title: 'Settings saved locally', description: 'Print outputs will reflect updates.', variant: 'success' });
  }

  async function handleRestoreFile(file: File) {
    const raw = await file.text();
    const res = restoreFromBackup(raw);
    if (!res.ok) {
      setRestoreMsg({ ok: false, text: res.error });
      pushToast({ title: 'Restore rejected', description: res.error, variant: 'error' });
    } else {
      setRestoreMsg({ ok: true, text: 'Backup validated and restored atomically.' });
      pushToast({ title: 'Backup restored successfully', variant: 'success' });
    }
  }

  return (
    <div className="space-y-5">
      <PageHeader
        title="Settings, Roles & Data Management"
        subtitle="Local configuration persisted in browser storage. Not a production security boundary."
      />

      <div className="card p-1.5">
        <div className="flex flex-wrap gap-1">
          {[
            { id: 'profile', label: 'Company & Defaults' },
            { id: 'branches', label: 'Branches / Sites' },
            { id: 'roles', label: 'Demo Roles Matrix' },
            { id: 'backup', label: 'Backup / Restore & Reset' },
            { id: 'audit', label: `Audit Log (${data.auditLogs.length})` },
          ].map((t) => (
            <button
              key={t.id}
              onClick={() => setTab(t.id as SettingsTab)}
              className={`rounded-lg px-3 py-2 text-xs font-medium transition ${
                tab === t.id
                  ? 'bg-ocean-900 text-white dark:bg-tealbrand-600'
                  : 'text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-ocean-800'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>

      {tab === 'profile' && (
        <form onSubmit={saveProfile} className="card space-y-5 p-5">
          <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-100 pb-4 dark:border-ocean-800">
            <BrandLogo darkBg={false} />
            <div className="text-right text-xs text-slate-500">
              <div className="font-semibold text-ocean-950 dark:text-white">
                {data.settings.productName}
              </div>
              <div>{data.settings.tagline}</div>
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="label-text">Company / Plant Profile Name</label>
              <input
                value={profileForm.companyName}
                onChange={(e) => setProfileForm({ ...profileForm, companyName: e.target.value })}
                className="input-field"
                disabled={!canConfigure}
              />
            </div>
            <div>
              <label className="label-text">GSTIN (Demo Placeholder)</label>
              <input
                value={profileForm.gstinDemo}
                onChange={(e) => setProfileForm({ ...profileForm, gstinDemo: e.target.value })}
                className="input-field font-mono"
                disabled={!canConfigure}
              />
            </div>
            <div className="sm:col-span-2">
              <label className="label-text">Plant Address (Shown on Printable Docs)</label>
              <input
                value={profileForm.addressLine}
                onChange={(e) => setProfileForm({ ...profileForm, addressLine: e.target.value })}
                className="input-field"
                disabled={!canConfigure}
              />
            </div>
            <div>
              <label className="label-text">Default Tax Label</label>
              <input
                value={profileForm.defaultTaxLabel}
                onChange={(e) => setProfileForm({ ...profileForm, defaultTaxLabel: e.target.value })}
                className="input-field"
                disabled={!canConfigure}
              />
            </div>
            <div>
              <label className="label-text">Default Tax Rate (%) — Editable Demo</label>
              <input
                type="number"
                step="0.5"
                min="0"
                max="50"
                value={profileForm.defaultTaxRatePct}
                onChange={(e) => setProfileForm({ ...profileForm, defaultTaxRatePct: e.target.value })}
                className="input-field"
                disabled={!canConfigure}
              />
            </div>
            <div>
              <label className="label-text">Receiving Lot Prefix</label>
              <input
                value={profileForm.numberingPrefixLot}
                onChange={(e) => setProfileForm({ ...profileForm, numberingPrefixLot: e.target.value })}
                className="input-field font-mono"
                disabled={!canConfigure}
              />
            </div>
            <div>
              <label className="label-text">Batch Prefix</label>
              <input
                value={profileForm.numberingPrefixBatch}
                onChange={(e) => setProfileForm({ ...profileForm, numberingPrefixBatch: e.target.value })}
                className="input-field font-mono"
                disabled={!canConfigure}
              />
            </div>
            <div className="sm:col-span-2">
              <label className="label-text">Configured Working Hours Label</label>
              <input
                value={profileForm.workingHoursLabel}
                onChange={(e) => setProfileForm({ ...profileForm, workingHoursLabel: e.target.value })}
                className="input-field"
                disabled={!canConfigure}
              />
            </div>
          </div>

          {canConfigure && (
            <div className="flex justify-end">
              <button type="submit" className="btn-primary">
                Save Configuration
              </button>
            </div>
          )}
        </form>
      )}

      {tab === 'branches' && (
        <div className="space-y-4">
          <div className="grid gap-4 md:grid-cols-2">
            {data.branches.map((b) => (
              <div key={b.id} className="card p-4">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Building2 className="h-4 w-4 text-tealbrand-600" />
                    <span className="font-semibold text-ocean-950 dark:text-white">{b.name}</span>
                  </div>
                  <span className="badge bg-ocean-50 font-mono text-ocean-800 dark:bg-ocean-800 dark:text-tealbrand-300">
                    {b.code}
                  </span>
                </div>
                <p className="mt-1.5 text-xs text-slate-500">
                  {b.address} · {b.city}, {b.state}
                </p>
              </div>
            ))}
          </div>
          {canConfigure && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!branchForm.code || !branchForm.name) return;
                addBranch({
                  ...branchForm,
                  phonePlaceholder: '+91 00000 00000 (Demo)',
                  isActive: true,
                });
                setBranchForm({ code: '', name: '', city: '', state: 'Tamil Nadu', address: '' });
                pushToast({ title: 'Branch added', variant: 'success' });
              }}
              className="card space-y-3 p-4"
            >
              <div className="text-sm font-semibold text-ocean-950 dark:text-white">
                Add Plant / Branch Site
              </div>
              <div className="grid gap-3 sm:grid-cols-3">
                <input
                  value={branchForm.code}
                  onChange={(e) => setBranchForm({ ...branchForm, code: e.target.value.toUpperCase() })}
                  placeholder="Code (e.g. MDU)"
                  className="input-field font-mono"
                  required
                />
                <input
                  value={branchForm.name}
                  onChange={(e) => setBranchForm({ ...branchForm, name: e.target.value })}
                  placeholder="Branch Name"
                  className="input-field sm:col-span-2"
                  required
                />
                <input
                  value={branchForm.city}
                  onChange={(e) => setBranchForm({ ...branchForm, city: e.target.value })}
                  placeholder="City"
                  className="input-field"
                  required
                />
                <input
                  value={branchForm.address}
                  onChange={(e) => setBranchForm({ ...branchForm, address: e.target.value })}
                  placeholder="Address"
                  className="input-field sm:col-span-2"
                  required
                />
              </div>
              <button type="submit" className="btn-teal">
                Add Branch
              </button>
            </form>
          )}
        </div>
      )}

      {tab === 'roles' && (
        <div className="card overflow-hidden">
          <div className="card-header">
            <div className="flex items-center gap-2">
              <Shield className="h-4 w-4 text-tealbrand-600" />
              <h2 className="text-sm font-semibold text-ocean-950 dark:text-white">
                Demo Roles & Permissions Matrix (not secure authentication)
              </h2>
            </div>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full divide-y divide-slate-200 text-xs dark:divide-ocean-800">
              <thead className="bg-slate-50 dark:bg-ocean-900">
                <tr>
                  <th className="table-th">Role</th>
                  <th className="table-th">Receiving</th>
                  <th className="table-th">Grading</th>
                  <th className="table-th">Processing</th>
                  <th className="table-th">Quality</th>
                  <th className="table-th">Dispatch</th>
                  <th className="table-th">Accounts</th>
                  <th className="table-th">Settings</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-ocean-800/60">
                {ROLE_DEFINITIONS.map((r) => {
                  const m = PERMISSIONS_MATRIX[r.id];
                  const fmt = (arr?: string[]) => (arr && arr.length ? arr.join(', ') : '—');
                  return (
                    <tr key={r.id} className={r.id === activeRole ? 'bg-tealbrand-50/50 dark:bg-tealbrand-950/30' : ''}>
                      <td className="table-td">
                        <div className="font-semibold">{r.label}</div>
                        <div className="text-[10px] text-slate-400">{r.category}</div>
                      </td>
                      <td className="table-td text-[11px]">{fmt(m.receiving)}</td>
                      <td className="table-td text-[11px]">{fmt(m.grading)}</td>
                      <td className="table-td text-[11px]">{fmt(m.processing)}</td>
                      <td className="table-td text-[11px]">{fmt(m.quality)}</td>
                      <td className="table-td text-[11px]">{fmt(m.dispatch)}</td>
                      <td className="table-td text-[11px]">{fmt(m.accounts)}</td>
                      <td className="table-td text-[11px]">{fmt(m.settings)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === 'backup' && (
        <div className="grid gap-4 md:grid-cols-2">
          <div className="card space-y-3 p-5">
            <div className="flex items-center gap-2 font-semibold text-ocean-950 dark:text-white">
              <DatabaseBackup className="h-4 w-4 text-tealbrand-600" />
              Export JSON Backup
            </div>
            <p className="text-xs text-slate-500">
              Downloads all local records, settings, stock movements, and audit logs as a single JSON
              file.
            </p>
            <button
              onClick={() => {
                exportStateBackupJson(data);
                pushToast({ title: 'Backup JSON downloaded', variant: 'success' });
              }}
              className="btn-primary"
            >
              <Download className="h-4 w-4" />
              Download Backup JSON
            </button>
          </div>

          <div className="card space-y-3 p-5">
            <div className="flex items-center gap-2 font-semibold text-ocean-950 dark:text-white">
              <Upload className="h-4 w-4 text-tealbrand-600" />
              Validate & Restore Backup
            </div>
            <p className="text-xs text-slate-500">
              Checks schema collections and foreign-key lot/batch/pack integrity before overwriting.
            </p>
            <input
              type="file"
              accept=".json"
              disabled={!canConfigure}
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) handleRestoreFile(file);
              }}
              className="block w-full text-xs text-slate-600 file:mr-3 file:rounded-lg file:border-0 file:bg-ocean-900 file:px-3 file:py-1.5 file:text-xs file:font-medium file:text-white disabled:opacity-50"
            />
            {restoreMsg && (
              <div
                className={`rounded-lg px-3 py-2 text-xs ${
                  restoreMsg.ok
                    ? 'bg-emerald-50 text-emerald-800'
                    : 'bg-rose-50 text-rose-700'
                }`}
              >
                {restoreMsg.text}
              </div>
            )}
          </div>

          <div className="card border-rose-200 p-5 md:col-span-2 dark:border-rose-900">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <div className="text-sm font-semibold text-rose-700 dark:text-rose-300">
                  Reset Demo Data
                </div>
                <p className="text-xs text-slate-500">
                  Clears all browser edits and restores the initial synthetic Tamil Nadu plant
                  fixtures.
                </p>
              </div>
              <button
                onClick={() => {
                  resetDemoData();
                  pushToast({ title: 'Demo data restored to initial seed', variant: 'warning' });
                }}
                className="btn-danger"
              >
                <RefreshCw className="h-4 w-4" />
                Reset Demo Data
              </button>
            </div>
          </div>
        </div>
      )}

      {tab === 'audit' && (
        <div className="card overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full divide-y divide-slate-200 text-xs dark:divide-ocean-800">
              <thead className="bg-slate-50 dark:bg-ocean-900">
                <tr>
                  <th className="table-th">Timestamp</th>
                  <th className="table-th">Module</th>
                  <th className="table-th">Action</th>
                  <th className="table-th">Ref</th>
                  <th className="table-th">Actor</th>
                  <th className="table-th">Summary</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-ocean-800/60">
                {data.auditLogs.map((a) => (
                  <tr key={a.id}>
                    <td className="table-td whitespace-nowrap text-[11px] text-slate-500">
                      {new Date(a.timestamp).toLocaleString('en-IN')}
                    </td>
                    <td className="table-td capitalize">{a.module}</td>
                    <td className="table-td">
                      <StatusBadge status={a.action} />
                    </td>
                    <td className="table-td font-mono font-semibold">{a.entityRef}</td>
                    <td className="table-td">{a.actorName}</td>
                    <td className="table-td">{a.summary}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
