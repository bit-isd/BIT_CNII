/**
 * Single source of truth for permission keys and the default role → permission matrix.
 * Permissions are seeded into the database; roles (other than Super Administrator) can be
 * edited at runtime from the admin portal. The backend checks permissions on every protected
 * endpoint via @RequirePermissions(); hiding UI elements is only a convenience.
 */
export const PERMISSIONS = {
  DASHBOARD_VIEW: 'dashboard.view',
  ANALYTICS_VIEW: 'analytics.view',

  PARTICIPANTS_READ: 'participants.read',
  PARTICIPANTS_VIEW_CONTACT: 'participants.view_contact',
  PARTICIPANTS_CREATE: 'participants.create',
  PARTICIPANTS_UPDATE: 'participants.update',
  PARTICIPANTS_DELETE: 'participants.delete',
  PARTICIPANTS_BULK: 'participants.bulk',

  CHECKIN_PERFORM: 'checkin.perform',
  CHECKIN_OVERRIDE: 'checkin.override',

  EXPORTS_RUN: 'exports.run',

  EVENT_MANAGE: 'event.manage',
  CONTENT_MANAGE: 'content.manage',
  AGENDA_MANAGE: 'agenda.manage',
  CATEGORIES_MANAGE: 'categories.manage',
  MATERIALS_MANAGE: 'materials.manage',

  USERS_READ: 'users.read',
  USERS_MANAGE: 'users.manage',
  ROLES_MANAGE: 'roles.manage',
  AUDIT_READ: 'audit.read',
  SYSTEM_SETTINGS: 'system.settings',
} as const;

export type PermissionKey = (typeof PERMISSIONS)[keyof typeof PERMISSIONS];

export const PERMISSION_CATALOGUE: { key: PermissionKey; module: string; description: string }[] = [
  { key: PERMISSIONS.DASHBOARD_VIEW, module: 'Dashboard', description: 'View the administrative dashboard and KPI cards' },
  { key: PERMISSIONS.ANALYTICS_VIEW, module: 'Analytics', description: 'View registration analytics and charts' },
  { key: PERMISSIONS.PARTICIPANTS_READ, module: 'Participants', description: 'View, search and filter participant records' },
  { key: PERMISSIONS.PARTICIPANTS_VIEW_CONTACT, module: 'Participants', description: 'See participant email addresses and phone numbers unmasked' },
  { key: PERMISSIONS.PARTICIPANTS_CREATE, module: 'Participants', description: 'Register participants manually' },
  { key: PERMISSIONS.PARTICIPANTS_UPDATE, module: 'Participants', description: 'Edit participant records and registration status' },
  { key: PERMISSIONS.PARTICIPANTS_DELETE, module: 'Participants', description: 'Archive (soft-delete) and restore participant records' },
  { key: PERMISSIONS.PARTICIPANTS_BULK, module: 'Participants', description: 'Run bulk actions on selected participants' },
  { key: PERMISSIONS.CHECKIN_PERFORM, module: 'Check-in', description: 'Check participants in by QR scan or manually' },
  { key: PERMISSIONS.CHECKIN_OVERRIDE, module: 'Check-in', description: 'Override or undo an existing check-in' },
  { key: PERMISSIONS.EXPORTS_RUN, module: 'Reports', description: 'Export participant data to CSV, Excel and PDF' },
  { key: PERMISSIONS.EVENT_MANAGE, module: 'Event', description: 'Edit core event details and registration settings' },
  { key: PERMISSIONS.CONTENT_MANAGE, module: 'Event', description: 'Edit landing-page content sections' },
  { key: PERMISSIONS.AGENDA_MANAGE, module: 'Event', description: 'Edit the event programme / agenda' },
  { key: PERMISSIONS.CATEGORIES_MANAGE, module: 'Configuration', description: 'Manage registration dropdown lists and options' },
  { key: PERMISSIONS.MATERIALS_MANAGE, module: 'Materials', description: 'Upload, publish, unpublish and remove event materials' },
  { key: PERMISSIONS.USERS_READ, module: 'Administration', description: 'View administrative user accounts' },
  { key: PERMISSIONS.USERS_MANAGE, module: 'Administration', description: 'Create, edit, activate/deactivate administrative users' },
  { key: PERMISSIONS.ROLES_MANAGE, module: 'Administration', description: 'Create and modify roles and their permissions' },
  { key: PERMISSIONS.AUDIT_READ, module: 'Administration', description: 'View the audit log' },
  { key: PERMISSIONS.SYSTEM_SETTINGS, module: 'Administration', description: 'Change system-level settings (upload limits, security)' },
];

export const ALL_PERMISSION_KEYS: PermissionKey[] = PERMISSION_CATALOGUE.map((p) => p.key);

const P = PERMISSIONS;

export const SUPER_ADMIN_ROLE = 'Super Administrator';

export const DEFAULT_ROLES: { name: string; description: string; isSuperAdmin?: boolean; permissions: PermissionKey[] }[] = [
  {
    name: SUPER_ADMIN_ROLE,
    description: 'Full access to every module, including users, roles and system settings.',
    isSuperAdmin: true,
    permissions: ALL_PERMISSION_KEYS,
  },
  {
    name: 'Event Administrator',
    description: 'Manages participants, event information, categories, materials, analytics and exports.',
    permissions: [
      P.DASHBOARD_VIEW, P.ANALYTICS_VIEW,
      P.PARTICIPANTS_READ, P.PARTICIPANTS_VIEW_CONTACT, P.PARTICIPANTS_CREATE, P.PARTICIPANTS_UPDATE,
      P.PARTICIPANTS_DELETE, P.PARTICIPANTS_BULK,
      P.CHECKIN_PERFORM, P.CHECKIN_OVERRIDE,
      P.EXPORTS_RUN,
      P.EVENT_MANAGE, P.CONTENT_MANAGE, P.AGENDA_MANAGE, P.CATEGORIES_MANAGE, P.MATERIALS_MANAGE,
    ],
  },
  {
    name: 'Registration Officer',
    description: 'Registers and checks in participants, edits permitted details, views statistics.',
    permissions: [
      P.DASHBOARD_VIEW, P.ANALYTICS_VIEW,
      P.PARTICIPANTS_READ, P.PARTICIPANTS_VIEW_CONTACT, P.PARTICIPANTS_CREATE, P.PARTICIPANTS_UPDATE,
      P.CHECKIN_PERFORM,
    ],
  },
  {
    name: 'Data Analyst',
    description: 'Read-only access to participant records, analytics and report exports.',
    permissions: [P.DASHBOARD_VIEW, P.ANALYTICS_VIEW, P.PARTICIPANTS_READ, P.PARTICIPANTS_VIEW_CONTACT, P.EXPORTS_RUN],
  },
  {
    name: 'Content Manager',
    description: 'Manages landing-page content, agenda and event materials.',
    permissions: [P.DASHBOARD_VIEW, P.CONTENT_MANAGE, P.AGENDA_MANAGE, P.MATERIALS_MANAGE],
  },
  {
    name: 'Viewer',
    description: 'Read-only dashboard, analytics and participant list with contact details masked.',
    permissions: [P.DASHBOARD_VIEW, P.ANALYTICS_VIEW, P.PARTICIPANTS_READ],
  },
];
