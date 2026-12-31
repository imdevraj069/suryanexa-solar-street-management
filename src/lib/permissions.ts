import type { AppRole, StaffRole } from "@/types";

export type PermissionAction =
  | "trader:manage_consignment"
  | "vendor:portal"
  | "management:view"
  | "verification:review"
  | "consignment:transition"
  | "tracking:manage_alerts"
  | "receipt:verify"
  | "discrepancy:resolve"
  | "installation:approve"
  | "qc:approve"
  | "partners:write"
  | "payments:view"
  | "payments:release"
  | "audit:view"
  | "settings:write"
  | "settings.sla.edit"
  | "settings.staff.manage"
  | "settings.projects.manage"
  | "settings.data.manage"
  | "settings.security.manage"
  | "prefs.edit.self"
  | "po.create"
  | "po.issue"
  | "po.cancel"
  | "po.change.review"
  | "vendor.manage"
  | "warranty.review";

const ROLE_CAPABILITIES: Record<AppRole, ReadonlySet<PermissionAction>> = {
  trader: new Set<PermissionAction>(["trader:manage_consignment"]),
  vendor: new Set<PermissionAction>(["vendor:portal"]),
  viewer: new Set<PermissionAction>(["management:view", "prefs.edit.self"]),
  poc: new Set<PermissionAction>([
    "management:view",
    "verification:review",
    "consignment:transition",
    "tracking:manage_alerts",
    "receipt:verify",
    "discrepancy:resolve",
    "installation:approve",
    "qc:approve",
    "partners:write",
    "prefs.edit.self",
    "po.change.review",
    "warranty.review",
  ]),
  admin: new Set<PermissionAction>([
    "management:view",
    "verification:review",
    "consignment:transition",
    "tracking:manage_alerts",
    "receipt:verify",
    "discrepancy:resolve",
    "installation:approve",
    "qc:approve",
    "partners:write",
    "payments:view",
    "payments:release",
    "audit:view",
    "settings:write",
    "settings.sla.edit",
    "settings.staff.manage",
    "settings.projects.manage",
    "settings.data.manage",
    "settings.security.manage",
    "prefs.edit.self",
    "po.create",
    "po.issue",
    "po.cancel",
    "po.change.review",
    "vendor.manage",
    "warranty.review",
  ]),
};

export interface PermissionMatrixEntry {
  action: PermissionAction;
  label: string;
  group: "Operations" | "Finance & Audit" | "Settings";
}

export const MANAGEMENT_PERMISSION_MATRIX: PermissionMatrixEntry[] = [
  { action: "management:view", label: "View Console & Reports", group: "Operations" },
  { action: "verification:review", label: "Approve / Reject Verification Queue", group: "Operations" },
  { action: "consignment:transition", label: "Advance Consignment States", group: "Operations" },
  { action: "tracking:manage_alerts", label: "Acknowledge & Resolve Telemetry Alerts", group: "Operations" },
  { action: "receipt:verify", label: "Verify Unloading Receipts", group: "Operations" },
  { action: "discrepancy:resolve", label: "Resolve Discrepancies", group: "Operations" },
  { action: "installation:approve", label: "Approve Installation Stages", group: "Operations" },
  { action: "qc:approve", label: "Approve QC & Issue Handover PDFs", group: "Operations" },
  { action: "partners:write", label: "Edit Vendors, Installers & Depots", group: "Operations" },
  { action: "payments:view", label: "View Payment Milestones", group: "Finance & Audit" },
  { action: "payments:release", label: "Release Payment Milestones", group: "Finance & Audit" },
  { action: "audit:view", label: "View Audit Log & Change History", group: "Finance & Audit" },
  { action: "prefs.edit.self", label: "Edit Own Notification & Display Prefs", group: "Settings" },
  { action: "settings.sla.edit", label: "Edit Alerts & SLA Thresholds", group: "Settings" },
  { action: "settings.staff.manage", label: "Manage Staff Users & Roles", group: "Settings" },
  { action: "settings.projects.manage", label: "Manage Projects, Sites & CSV Import", group: "Settings" },
  { action: "settings.security.manage", label: "Configure Org Security Policies", group: "Settings" },
  { action: "settings.data.manage", label: "Export/Import Settings & Reset Demo Data", group: "Settings" },
  { action: "po.create", label: "Create Purchase Orders", group: "Operations" },
  { action: "po.issue", label: "Issue Purchase Orders to Vendors", group: "Operations" },
  { action: "po.cancel", label: "Cancel Purchase Orders", group: "Operations" },
  { action: "po.change.review", label: "Review PO Change Requests", group: "Operations" },
  { action: "vendor.manage", label: "Onboard, Verify & Suspend Vendors", group: "Settings" },
  { action: "warranty.review", label: "Review & Accept/Reject Warranty Docs", group: "Operations" },
];

/**
 * Single authoritative RBAC check used across UI controls and mock services.
 */
export function can(
  role: AppRole | null | undefined,
  action: PermissionAction
): boolean {
  if (!role) return false;
  return ROLE_CAPABILITIES[role]?.has(action) ?? false;
}

export function isStaffRole(role: AppRole | null | undefined): role is StaffRole {
  return role === "admin" || role === "poc" || role === "viewer";
}

export const STAFF_ROLE_META: Record<
  StaffRole,
  {
    label: string;
    shortLabel: string;
    badgeVariant: "emerald" | "slate" | "zinc" | "amber";
    description: string;
  }
> = {
  admin: {
    label: "Admin",
    shortLabel: "Admin",
    badgeVariant: "emerald",
    description:
      "Full console access including SLA config, staff users, analytics, and audit trail.",
  },
  poc: {
    label: "POC Verifier",
    shortLabel: "POC",
    badgeVariant: "amber",
    description:
      "Approves dispatches, manages alerts, verifies receipts, resolves discrepancies, and signs off installations & QC.",
  },
  viewer: {
    label: "Viewer (Read-Only)",
    shortLabel: "Viewer",
    badgeVariant: "zinc",
    description:
      "Read-only visibility across dashboard, tracking, consignments, installations, and reports.",
  },
};
