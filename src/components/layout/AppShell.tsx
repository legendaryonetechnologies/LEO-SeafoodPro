import React, { useMemo, useState } from 'react';
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom';
import {
  Anchor,
  BarChart3,
  Bell,
  Bot,
  Boxes,
  ChevronLeft,
  ChevronRight,
  ClipboardCheck,
  Factory,
  GitBranch,
  LayoutDashboard,
  Menu,
  MessageSquare,
  Moon,
  ReceiptIndianRupee,
  Search,
  Settings,
  ShieldCheck,
  Sun,
  Truck,
  X,
} from 'lucide-react';
import { useAppStore } from '@/store/useAppStore';
import { ROLE_DEFINITIONS, getRoleDefinition, hasPermission } from '@/domain/permissions';
import { isDateOverdue } from '@/domain/calculations';
import type { ModuleKey, RoleId } from '@/types/domain';
import { BrandLogo } from '@/components/ui/BrandLogo';

interface NavGroup {
  title: string;
  items: {
    to: string;
    label: string;
    module: ModuleKey;
    icon: React.ComponentType<{ className?: string }>;
  }[];
}

const NAV_GROUPS: NavGroup[] = [
  {
    title: 'Overview',
    items: [
      { to: '/', label: 'Dashboard', module: 'dashboard', icon: LayoutDashboard },
      { to: '/lineage', label: 'Lot Genealogy', module: 'lineage', icon: GitBranch },
    ],
  },
  {
    title: 'Traceability Flow',
    items: [
      { to: '/receiving', label: 'Supplier & Receiving', module: 'receiving', icon: Anchor },
      { to: '/grading', label: 'Lot Grading & Stock', module: 'grading', icon: Boxes },
      { to: '/processing', label: 'Processing Batches', module: 'processing', icon: Factory },
      { to: '/quality', label: 'Quality & Packing', module: 'quality', icon: ClipboardCheck },
      { to: '/dispatch', label: 'Buyer Orders & Dispatch', module: 'dispatch', icon: Truck },
    ],
  },
  {
    title: 'Business & Insights',
    items: [
      { to: '/accounts', label: 'Accounts & Settlements', module: 'accounts', icon: ReceiptIndianRupee },
      { to: '/reports', label: 'Reports Center', module: 'reports', icon: BarChart3 },
      { to: '/assistant', label: 'Local AI Assistant', module: 'assistant', icon: Bot },
      { to: '/communications', label: 'Communications Demo', module: 'communications', icon: MessageSquare },
    ],
  },
  {
    title: 'System',
    items: [{ to: '/settings', label: 'Settings & Backup', module: 'settings', icon: Settings }],
  },
];

export function AppShell({ children }: { children: React.ReactNode }) {
  const {
    data,
    activeRole,
    activeBranchId,
    sidebarCollapsed,
    setRole,
    setActiveBranch,
    toggleSidebar,
    toggleTheme,
  } = useAppStore();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchOpen, setSearchOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const location = useLocation();
  const navigate = useNavigate();

  const roleDef = getRoleDefinition(activeRole);
  const isDark = data.settings.theme === 'dark';

  const alerts = useMemo(() => {
    const items: { id: string; title: string; detail: string; to: string; tone: 'rose' | 'amber' }[] = [];
    const scopedLots = data.receivingLots.filter(
      (l) => !l.archived && (activeBranchId === 'ALL' || l.branchId === activeBranchId)
    );
    const pendingGrading = scopedLots.filter((l) => l.status === 'Pending Grading');
    if (pendingGrading.length) {
      items.push({
        id: 'pending-grd',
        title: `${pendingGrading.length} lot(s) pending grading`,
        detail: pendingGrading.map((l) => l.refCode).slice(0, 2).join(', '),
        to: '/receiving',
        tone: 'amber',
      });
    }
    const quarantined = data.lotGradings.filter(
      (g) => !g.archived && g.holdStatus && (activeBranchId === 'ALL' || g.branchId === activeBranchId)
    );
    if (quarantined.length) {
      items.push({
        id: 'quarantine',
        title: `${quarantined.length} lot(s) in manual quarantine`,
        detail: quarantined.map((g) => g.refCode).join(', '),
        to: '/grading',
        tone: 'rose',
      });
    }
    const overdueExpiry = data.lotGradings.filter(
      (g) => !g.archived && isDateOverdue(g.expiryAsEntered) && (activeBranchId === 'ALL' || g.branchId === activeBranchId)
    );
    if (overdueExpiry.length) {
      items.push({
        id: 'overdue-exp',
        title: `${overdueExpiry.length} grading lot(s) past entered expiry`,
        detail: overdueExpiry.map((g) => g.refCode).join(', '),
        to: '/grading',
        tone: 'rose',
      });
    }
    const overdueOrders = data.buyerOrders.filter(
      (o) =>
        !o.archived &&
        o.status === 'Allocated' &&
        isDateOverdue(o.requestedDate) &&
        (activeBranchId === 'ALL' || o.branchId === activeBranchId)
    );
    if (overdueOrders.length) {
      items.push({
        id: 'overdue-ord',
        title: `${overdueOrders.length} allocated order(s) overdue dispatch`,
        detail: overdueOrders.map((o) => o.refCode).join(', '),
        to: '/dispatch',
        tone: 'amber',
      });
    }
    const overdueBills = data.accounts.filter(
      (a) =>
        !a.archived &&
        a.dueAmountInr > 0 &&
        a.status !== 'Void' &&
        isDateOverdue(a.dueDate) &&
        (activeBranchId === 'ALL' || a.branchId === activeBranchId)
    );
    if (overdueBills.length) {
      items.push({
        id: 'overdue-acc',
        title: `${overdueBills.length} account record(s) past due date`,
        detail: overdueBills.map((a) => a.refCode).join(', '),
        to: '/accounts',
        tone: 'rose',
      });
    }
    return items;
  }, [data, activeBranchId]);

  const searchResults = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (q.length < 2) return [];
    const results: { label: string; sub: string; badge: string; to: string }[] = [];
    for (const l of data.receivingLots) {
      if (
        l.refCode.toLowerCase().includes(q) ||
        l.lotNumber.toLowerCase().includes(q) ||
        l.speciesLabel.toLowerCase().includes(q) ||
        l.supplierAlias.toLowerCase().includes(q)
      ) {
        results.push({ label: l.refCode, sub: `${l.speciesLabel} · ${l.supplierAlias}`, badge: 'Lot', to: '/receiving' });
      }
    }
    for (const b of data.processingBatches) {
      if (
        b.refCode.toLowerCase().includes(q) ||
        b.batchCode.toLowerCase().includes(q) ||
        b.outputProductLabel.toLowerCase().includes(q)
      ) {
        results.push({ label: b.refCode, sub: `${b.batchCode} · ${b.outputProductLabel}`, badge: 'Batch', to: '/processing' });
      }
    }
    for (const p of data.qualityPacks) {
      if (
        p.refCode.toLowerCase().includes(q) ||
        p.packLotId.toLowerCase().includes(q) ||
        p.outputProductLabel.toLowerCase().includes(q)
      ) {
        results.push({ label: p.packLotId, sub: `${p.outputProductLabel} · ${p.releaseStatus}`, badge: 'Pack', to: '/quality' });
      }
    }
    for (const o of data.buyerOrders) {
      if (
        o.refCode.toLowerCase().includes(q) ||
        o.orderNumber.toLowerCase().includes(q) ||
        o.buyerName.toLowerCase().includes(q)
      ) {
        results.push({ label: o.refCode, sub: `${o.buyerName} · ${o.status}`, badge: 'Order', to: '/dispatch' });
      }
    }
    for (const a of data.accounts) {
      if (a.refCode.toLowerCase().includes(q) || a.partyName.toLowerCase().includes(q)) {
        results.push({ label: a.refCode, sub: `${a.partyName} · ${a.status}`, badge: 'Ledger', to: '/accounts' });
      }
    }
    return results.slice(0, 8);
  }, [data, searchQuery]);

  const currentBreadcrumb = useMemo(() => {
    for (const g of NAV_GROUPS) {
      const hit = g.items.find((i) =>
        i.to === '/' ? location.pathname === '/' : location.pathname.startsWith(i.to)
      );
      if (hit) return { group: g.title, label: hit.label };
    }
    return { group: 'Workspace', label: 'Dashboard' };
  }, [location.pathname]);

  const renderSidebarContent = (collapsed: boolean, onNavClick?: () => void) => (
    <div className="flex h-full flex-col bg-ocean-900 text-slate-200">
      <div className="flex h-16 items-center justify-between border-b border-ocean-800/80 px-4">
        <Link to="/" onClick={onNavClick} className="min-w-0">
          <BrandLogo compact={collapsed} darkBg />
        </Link>
        {!onNavClick && (
          <button
            onClick={toggleSidebar}
            className="hidden rounded-lg p-1.5 text-ocean-300 transition hover:bg-ocean-800 hover:text-white lg:inline-flex"
            aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          >
            {collapsed ? <ChevronRight className="h-4 w-4" /> : <ChevronLeft className="h-4 w-4" />}
          </button>
        )}
      </div>

      <nav className="flex-1 overflow-y-auto px-2.5 py-4 space-y-5" aria-label="Primary Navigation">
        {NAV_GROUPS.map((group) => {
          const visibleItems = group.items.filter((i) => hasPermission(activeRole, i.module, 'view'));
          if (!visibleItems.length) return null;
          return (
            <div key={group.title}>
              {!collapsed && (
                <div className="mb-1.5 px-2.5 text-[10px] font-semibold uppercase tracking-wider text-ocean-300/75">
                  {group.title}
                </div>
              )}
              <div className="space-y-0.5">
                {visibleItems.map((item) => {
                  const Icon = item.icon;
                  return (
                    <NavLink
                      key={item.to}
                      to={item.to}
                      end={item.to === '/'}
                      onClick={onNavClick}
                      title={collapsed ? item.label : undefined}
                      className={({ isActive }) =>
                        `flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-sm font-medium transition ${
                          isActive
                            ? 'bg-tealbrand-600 text-white shadow-sm'
                            : 'text-ocean-100/85 hover:bg-ocean-800/80 hover:text-white'
                        } ${collapsed ? 'justify-center' : ''}`
                      }
                    >
                      <Icon className="h-4 w-4 shrink-0" />
                      {!collapsed && <span className="truncate">{item.label}</span>}
                    </NavLink>
                  );
                })}
              </div>
            </div>
          );
        })}
      </nav>

      <div className="border-t border-ocean-800/80 p-3">
        {!collapsed ? (
          <div className="rounded-lg bg-ocean-950/60 p-2.5 text-[11px] text-ocean-200/85">
            <div className="flex items-center gap-1.5 font-semibold text-tealbrand-300">
              <ShieldCheck className="h-3.5 w-3.5" />
              Local Demo Mode
            </div>
            <p className="mt-1 leading-snug text-ocean-200/70">
              Synthetic data saved in browser. No live backend.
            </p>
            <a
              href={data.settings.website}
              target="_blank"
              rel="noreferrer"
              className="mt-1.5 inline-block text-[10px] font-medium text-tealbrand-300 hover:underline"
            >
              Powered by Legendary One
            </a>
          </div>
        ) : (
          <div className="flex justify-center" title="Powered by Legendary One">
            <ShieldCheck className="h-4 w-4 text-tealbrand-400" />
          </div>
        )}
      </div>
    </div>
  );

  return (
    <div className="flex min-h-screen bg-[var(--surface-bg)]">
      {/* Desktop Sidebar */}
      <aside
        className={`no-print hidden shrink-0 transition-all duration-200 lg:block ${
          sidebarCollapsed ? 'w-[70px]' : 'w-64'
        }`}
      >
        <div className="sticky top-0 h-screen">{renderSidebarContent(sidebarCollapsed)}</div>
      </aside>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="no-print fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-ocean-950/60"
            onClick={() => setMobileMenuOpen(false)}
          />
          <div className="relative z-10 h-full w-64 shadow-2xl">
            <button
              onClick={() => setMobileMenuOpen(false)}
              className="absolute right-3 top-4 rounded-lg p-1.5 text-ocean-200 hover:bg-ocean-800"
              aria-label="Close navigation menu"
            >
              <X className="h-4 w-4" />
            </button>
            {renderSidebarContent(false, () => setMobileMenuOpen(false))}
          </div>
        </div>
      )}

      {/* Main content area */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Top bar */}
        <header className="no-print sticky top-0 z-30 flex h-16 items-center justify-between gap-3 border-b border-slate-200/80 bg-white/95 px-4 backdrop-blur dark:border-ocean-800/80 dark:bg-ocean-950/95 lg:px-6">
          <div className="flex min-w-0 items-center gap-3">
            <button
              onClick={() => setMobileMenuOpen(true)}
              className="rounded-lg p-2 text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-ocean-800 lg:hidden"
              aria-label="Open navigation menu"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="hidden min-w-0 sm:block">
              <div className="text-[11px] font-medium text-slate-400 dark:text-slate-500">
                {currentBreadcrumb.group}
              </div>
              <div className="truncate text-sm font-semibold text-ocean-950 dark:text-white">
                {currentBreadcrumb.label}
              </div>
            </div>
          </div>

          {/* Global Search */}
          <div className="relative flex-1 max-w-md">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="search"
              value={searchQuery}
              onFocus={() => setSearchOpen(true)}
              onBlur={() => setTimeout(() => setSearchOpen(false), 180)}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search lots, batches, packs, orders..."
              className="w-full rounded-lg border border-slate-200 bg-slate-50 py-1.5 pl-9 pr-3 text-sm text-slate-800 placeholder-slate-400 focus:border-tealbrand-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-tealbrand-500/20 dark:border-ocean-700 dark:bg-ocean-900/60 dark:text-slate-100 dark:focus:bg-ocean-900"
              aria-label="Global record search"
            />
            {searchOpen && searchQuery.trim().length >= 2 && (
              <div className="absolute left-0 right-0 top-11 z-40 rounded-xl border border-slate-200 bg-white p-1.5 shadow-xl dark:border-ocean-700 dark:bg-ocean-950">
                {searchResults.length === 0 ? (
                  <div className="px-3 py-4 text-center text-xs text-slate-500">
                    No matching records for "{searchQuery}".
                  </div>
                ) : (
                  searchResults.map((r, i) => (
                    <button
                      key={`${r.label}-${i}`}
                      onMouseDown={() => {
                        navigate(r.to);
                        setSearchQuery('');
                        setSearchOpen(false);
                      }}
                      className="flex w-full items-center justify-between gap-2 rounded-lg px-3 py-2 text-left text-xs hover:bg-slate-50 dark:hover:bg-ocean-900"
                    >
                      <div className="min-w-0">
                        <div className="truncate font-semibold text-ocean-950 dark:text-white">{r.label}</div>
                        <div className="truncate text-slate-500 dark:text-slate-400">{r.sub}</div>
                      </div>
                      <span className="badge bg-ocean-50 text-ocean-700 dark:bg-ocean-800 dark:text-tealbrand-300">
                        {r.badge}
                      </span>
                    </button>
                  ))
                )}
              </div>
            )}
          </div>

          {/* Right Controls */}
          <div className="flex items-center gap-2">
            {/* Branch Selector */}
            <select
              value={activeBranchId}
              onChange={(e) => setActiveBranch(e.target.value)}
              className="hidden rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 focus:border-tealbrand-500 focus:outline-none dark:border-ocean-700 dark:bg-ocean-900 dark:text-slate-200 md:block"
              aria-label="Active branch filter"
            >
              <option value="ALL">All Plants (Combined)</option>
              {data.branches.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.code} — {b.city}
                </option>
              ))}
            </select>

            {/* Role Switcher */}
            <select
              value={activeRole}
              onChange={(e) => setRole(e.target.value as RoleId)}
              title="Demo roles — not secure authentication"
              className="max-w-[140px] rounded-lg border border-tealbrand-200 bg-tealbrand-50/70 px-2 py-1.5 text-xs font-medium text-tealbrand-800 focus:border-tealbrand-500 focus:outline-none dark:border-tealbrand-800 dark:bg-tealbrand-950/60 dark:text-tealbrand-200 sm:max-w-[170px]"
              aria-label="Demo role switcher"
            >
              {ROLE_DEFINITIONS.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.shortLabel} (Demo)
                </option>
              ))}
            </select>

            {/* Notifications */}
            <div className="relative">
              <button
                onClick={() => setNotifOpen((v) => !v)}
                className="relative rounded-lg p-2 text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-ocean-800"
                aria-label="Local alerts and notifications"
              >
                <Bell className="h-4 w-4" />
                {alerts.length > 0 && (
                  <span className="absolute right-1.5 top-1.5 flex h-2 w-2 rounded-full bg-rose-500" />
                )}
              </button>
              {notifOpen && (
                <div className="absolute right-0 top-11 z-40 w-80 rounded-xl border border-slate-200 bg-white p-3 shadow-xl dark:border-ocean-700 dark:bg-ocean-950">
                  <div className="mb-2 flex items-center justify-between">
                    <span className="text-xs font-semibold text-ocean-950 dark:text-white">
                      Local Operational Alerts ({alerts.length})
                    </span>
                    <button
                      onClick={() => setNotifOpen(false)}
                      className="text-[11px] text-slate-400 hover:text-slate-600"
                    >
                      Close
                    </button>
                  </div>
                  {alerts.length === 0 ? (
                    <div className="py-4 text-center text-xs text-slate-500">
                      No active exceptions or overdue items.
                    </div>
                  ) : (
                    <div className="space-y-1.5">
                      {alerts.map((a) => (
                        <button
                          key={a.id}
                          onClick={() => {
                            navigate(a.to);
                            setNotifOpen(false);
                          }}
                          className={`block w-full rounded-lg border px-3 py-2 text-left text-xs transition hover:opacity-90 ${
                            a.tone === 'rose'
                              ? 'border-rose-200 bg-rose-50 text-rose-800 dark:border-rose-900 dark:bg-rose-950/50 dark:text-rose-200'
                              : 'border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-900 dark:bg-amber-950/50 dark:text-amber-200'
                          }`}
                        >
                          <div className="font-semibold">{a.title}</div>
                          <div className="mt-0.5 truncate opacity-80">{a.detail}</div>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Theme Toggle */}
            <button
              onClick={toggleTheme}
              className="rounded-lg p-2 text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-ocean-800"
              aria-label="Toggle light or dark mode"
              title={`Switch to ${isDark ? 'light' : 'dark'} mode`}
            >
              {isDark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </button>
          </div>
        </header>

        {/* Subtle demo banner */}
        <div className="no-print flex flex-wrap items-center justify-between gap-2 border-b border-ocean-100 bg-ocean-50/70 px-4 py-1 text-[11px] text-ocean-800 dark:border-ocean-900 dark:bg-ocean-950/50 dark:text-ocean-200 lg:px-6">
          <span>
            Active session: <strong>{roleDef.defaultName}</strong> · Demo roles — not secure
            authentication
          </span>
          <span className="text-ocean-600 dark:text-tealbrand-300">
            {data.settings.companyName} · {activeBranchId === 'ALL' ? 'All Branches' : data.branches.find((b) => b.id === activeBranchId)?.name}
          </span>
        </div>

        <main className="flex-1 p-4 lg:p-6">{children}</main>

        <footer className="no-print border-t border-slate-200/70 px-4 py-3 text-center text-[11px] text-slate-500 dark:border-ocean-900 dark:text-slate-400">
          {data.settings.productName} — {data.settings.tagline} · Powered by{' '}
          <a
            href={data.settings.website}
            target="_blank"
            rel="noreferrer"
            className="font-medium text-tealbrand-700 hover:underline dark:text-tealbrand-300"
          >
            Legendary One
          </a>{' '}
          · Frontend-only demonstration with synthetic local data.
        </footer>
      </div>
    </div>
  );
}
