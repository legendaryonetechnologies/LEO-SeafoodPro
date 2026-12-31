import type { ModuleKey, PermissionAction, RoleId } from '@/types/domain';

export interface RoleDefinition {
  id: RoleId;
  label: string;
  shortLabel: string;
  category: 'Admin Demo' | 'Operational Role';
  description: string;
  defaultName: string;
}

export const ROLE_DEFINITIONS: RoleDefinition[] = [
  {
    id: 'super_admin',
    label: 'Super Admin',
    shortLabel: 'Super Admin',
    category: 'Admin Demo',
    description: 'Full cross-branch demo access, configuration, approvals, and backup/restore.',
    defaultName: 'Arjun Raman (Demo Admin)',
  },
  {
    id: 'business_admin',
    label: 'Business Admin',
    shortLabel: 'Biz Admin',
    category: 'Admin Demo',
    description: 'Full operational and reporting access across assigned plant modules.',
    defaultName: 'Meera Sundaram (Admin)',
  },
  {
    id: 'processor_owner',
    label: 'Processor Owner',
    shortLabel: 'Owner',
    category: 'Operational Role',
    description: 'Oversight of receiving, yields, QA release approvals, accounts, and reports.',
    defaultName: 'Karthik Meyyappan (Owner)',
  },
  {
    id: 'intake_clerk',
    label: 'Intake Clerk',
    shortLabel: 'Intake',
    category: 'Operational Role',
    description: 'Records supplier arrivals, lot weights, condition notes, and initial grading drafts.',
    defaultName: 'Senthil Murugan (Intake)',
  },
  {
    id: 'production_recorder',
    label: 'Production Recorder',
    shortLabel: 'Production',
    category: 'Operational Role',
    description: 'Logs batch allocations, input/output weights, recorded loss, and stage updates.',
    defaultName: 'Priya Dharshini (Prod)',
  },
  {
    id: 'quality_reviewer',
    label: 'Quality Reviewer',
    shortLabel: 'QA Review',
    category: 'Operational Role',
    description: 'Enters versioned review notes, quarantine holds, and packing release decisions.',
    defaultName: 'Dr. Kavitha Nair (QA Demo)',
  },
  {
    id: 'cold_stock_clerk',
    label: 'Cold-Stock Clerk',
    shortLabel: 'Cold Stock',
    category: 'Operational Role',
    description: 'Manages cold-room locations, accepted stock allocation, dispatches, and returns.',
    defaultName: 'Vignesh Selvam (Stock)',
  },
  {
    id: 'employee',
    label: 'Employee (Read-mostly)',
    shortLabel: 'Employee',
    category: 'Admin Demo',
    description: 'View-only operational access with local assistant and limited communications.',
    defaultName: 'Deepak Raj (Staff)',
  },
];

const ALL_MODULES: ModuleKey[] = [
  'dashboard',
  'receiving',
  'grading',
  'processing',
  'quality',
  'dispatch',
  'accounts',
  'reports',
  'assistant',
  'communications',
  'lineage',
  'settings',
];

const ALL_ACTIONS: PermissionAction[] = [
  'view',
  'create',
  'edit',
  'approve',
  'review',
  'archive',
  'export',
  'configure',
];

type RoleMatrix = Record<RoleId, Partial<Record<ModuleKey, PermissionAction[]>>>;

export const PERMISSIONS_MATRIX: RoleMatrix = {
  super_admin: Object.fromEntries(ALL_MODULES.map((m) => [m, [...ALL_ACTIONS]])),
  business_admin: Object.fromEntries(
    ALL_MODULES.map((m) => [
      m,
      m === 'settings'
        ? ['view', 'edit', 'configure']
        : ['view', 'create', 'edit', 'approve', 'review', 'archive', 'export'],
    ])
  ),
  processor_owner: {
    dashboard: ['view', 'export'],
    receiving: ['view', 'create', 'edit', 'approve', 'export'],
    grading: ['view', 'create', 'edit', 'approve', 'review', 'export'],
    processing: ['view', 'create', 'edit', 'approve', 'export'],
    quality: ['view', 'review', 'approve', 'export'],
    dispatch: ['view', 'create', 'edit', 'approve', 'export'],
    accounts: ['view', 'create', 'edit', 'approve', 'archive', 'export'],
    reports: ['view', 'export'],
    assistant: ['view'],
    communications: ['view', 'create', 'edit'],
    lineage: ['view', 'export'],
    settings: ['view', 'edit'],
  },
  intake_clerk: {
    dashboard: ['view'],
    receiving: ['view', 'create', 'edit', 'export'],
    grading: ['view', 'create'],
    processing: ['view'],
    quality: ['view'],
    dispatch: ['view'],
    accounts: ['view'],
    reports: ['view'],
    assistant: ['view'],
    communications: ['view', 'create'],
    lineage: ['view'],
    settings: ['view'],
  },
  production_recorder: {
    dashboard: ['view'],
    receiving: ['view'],
    grading: ['view'],
    processing: ['view', 'create', 'edit', 'export'],
    quality: ['view', 'create'],
    dispatch: ['view'],
    accounts: [],
    reports: ['view', 'export'],
    assistant: ['view'],
    communications: ['view'],
    lineage: ['view'],
    settings: ['view'],
  },
  quality_reviewer: {
    dashboard: ['view'],
    receiving: ['view'],
    grading: ['view', 'review', 'approve', 'edit'],
    processing: ['view'],
    quality: ['view', 'create', 'edit', 'review', 'approve', 'export'],
    dispatch: ['view'],
    accounts: [],
    reports: ['view', 'export'],
    assistant: ['view'],
    communications: ['view', 'create', 'edit'],
    lineage: ['view', 'export'],
    settings: ['view'],
  },
  cold_stock_clerk: {
    dashboard: ['view'],
    receiving: ['view'],
    grading: ['view', 'edit'],
    processing: ['view'],
    quality: ['view'],
    dispatch: ['view', 'create', 'edit', 'export'],
    accounts: ['view'],
    reports: ['view', 'export'],
    assistant: ['view'],
    communications: ['view', 'create', 'edit'],
    lineage: ['view'],
    settings: ['view'],
  },
  employee: {
    dashboard: ['view'],
    receiving: ['view'],
    grading: ['view'],
    processing: ['view'],
    quality: ['view'],
    dispatch: ['view'],
    accounts: [],
    reports: ['view'],
    assistant: ['view'],
    communications: ['view'],
    lineage: ['view'],
    settings: ['view'],
  },
};

export function hasPermission(role: RoleId, module: ModuleKey, action: PermissionAction): boolean {
  const allowed = PERMISSIONS_MATRIX[role]?.[module];
  if (!allowed) return false;
  return allowed.includes(action);
}

export function getRoleDefinition(role: RoleId): RoleDefinition {
  return ROLE_DEFINITIONS.find((r) => r.id === role) ?? ROLE_DEFINITIONS[0];
}
