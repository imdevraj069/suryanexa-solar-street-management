import type { AppRole, StaffRole } from "@/types";

export type PermissionAction =
  | "trader:manage_consignment"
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
  | "dev:simulator";

const ROLE_CAPABILITIES: Record<AppRole, ReadonlySet<PermissionAction>> = {
  trader: new Set<PermissionAction>(["trader:manage_consignment"]),
  viewer: new Set<PermissionAction>(["management:view"]),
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
    "dev:simulator",
  ]),
};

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
      "Full console access including payments release, SLA config, staff users, and audit trail.",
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
