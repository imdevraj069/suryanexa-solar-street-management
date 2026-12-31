import type {
  AppNotification,
  AppRole,
  AuditLogEntry,
  Consignment,
  ConsignmentStatus,
  Product,
  User,
} from "@/types";
import {
  assertRole,
  ConflictError,
  ensureSeededTraders,
  ForbiddenError,
  ValidationError,
} from "./authShared";
import {
  emitAppSyncEvent,
  isBrowser,
  readJsonStorage,
  STORAGE_KEYS,
  writeJsonStorage,
} from "./localStore";

export interface TransitionRule {
  from: ConsignmentStatus[];
  to: ConsignmentStatus;
  allowedRoles: AppRole[];
  label: string;
}

export const CONSIGNMENT_TRANSITION_RULES: TransitionRule[] = [
  {
    from: ["DRAFT", "LOADED", "RESUBMISSION_REQUESTED"],
    to: "LOADED_PENDING_VERIFICATION",
    allowedRoles: ["trader", "vendor"],
    label: "Submit for Surya Sangam Verification",
  },
  {
    from: ["LOADED_PENDING_VERIFICATION"],
    to: "DISPATCH_APPROVED",
    allowedRoles: ["poc", "admin"],
    label: "Approve Dispatch",
  },
  {
    from: ["LOADED_PENDING_VERIFICATION"],
    to: "RESUBMISSION_REQUESTED",
    allowedRoles: ["poc", "admin"],
    label: "Request Resubmission",
  },
  {
    from: ["LOADED_PENDING_VERIFICATION"],
    to: "REJECTED",
    allowedRoles: ["poc", "admin"],
    label: "Reject Consignment",
  },
  {
    from: ["DISPATCH_APPROVED"],
    to: "IN_TRANSIT",
    allowedRoles: ["poc", "admin"],
    label: "Mark Dispatched / In Transit",
  },
  {
    from: ["IN_TRANSIT"],
    to: "ARRIVED",
    allowedRoles: ["poc", "admin"],
    label: "Record Arrival at Site",
  },
  {
    from: ["ARRIVED"],
    to: "UNLOADED",
    allowedRoles: ["poc", "admin"],
    label: "Mark Unloaded",
  },
  {
    from: ["UNLOADED"],
    to: "DELIVERY_VERIFIED",
    allowedRoles: ["poc", "admin"],
    label: "Verify Delivery",
  },
  {
    from: ["UNLOADED"],
    to: "DISCREPANCY_RAISED",
    allowedRoles: ["poc", "admin"],
    label: "Raise Discrepancy",
  },
  {
    from: ["DISCREPANCY_RAISED"],
    to: "DISCREPANCY_RESOLVED",
    allowedRoles: ["poc", "admin"],
    label: "Resolve Discrepancy",
  },
  {
    from: ["DELIVERY_VERIFIED", "DELIVERED", "DISCREPANCY_RESOLVED"],
    to: "COMPLETED",
    allowedRoles: ["poc", "admin"],
    label: "Mark Completed",
  },
];

export function normalizeConsignmentStatus(
  status: ConsignmentStatus
): ConsignmentStatus {
  if (status === "DELIVERED") return "DELIVERY_VERIFIED";
  return status;
}

export function getAllowedNextTransitions(
  currentStatus: ConsignmentStatus,
  role: AppRole | null | undefined
): TransitionRule[] {
  if (!role) return [];
  const normalized = normalizeConsignmentStatus(currentStatus);
  return CONSIGNMENT_TRANSITION_RULES.filter(
    (rule) =>
      (rule.from.includes(currentStatus) || rule.from.includes(normalized)) &&
      rule.allowedRoles.includes(role)
  );
}

export function findTransitionRule(
  fromStatus: ConsignmentStatus,
  toStatus: ConsignmentStatus
): TransitionRule | undefined {
  const normalizedFrom = normalizeConsignmentStatus(fromStatus);
  const normalizedTo = normalizeConsignmentStatus(toStatus);
  return CONSIGNMENT_TRANSITION_RULES.find(
    (rule) =>
      (rule.from.includes(fromStatus) || rule.from.includes(normalizedFrom)) &&
      normalizeConsignmentStatus(rule.to) === normalizedTo
  );
}

export function appendAuditEntry(entry: Omit<AuditLogEntry, "id" | "timestamp">): AuditLogEntry {
  const full: AuditLogEntry = {
    ...entry,
    id: `aud-${Date.now().toString(36)}-${Math.random()
      .toString(36)
      .slice(2, 6)}`,
    timestamp: new Date().toISOString(),
  };
  if (!isBrowser()) return full;
  const current = readJsonStorage<AuditLogEntry[]>(STORAGE_KEYS.AUDIT_LOG, []);
  writeJsonStorage(STORAGE_KEYS.AUDIT_LOG, [full, ...current].slice(0, 600));
  return full;
}

export function pushAppNotification(
  input: Omit<AppNotification, "id" | "read" | "createdAt">
): AppNotification {
  const note: AppNotification = {
    ...input,
    id: `notif-${Date.now().toString(36)}-${Math.random()
      .toString(36)
      .slice(2, 6)}`,
    read: false,
    createdAt: new Date().toISOString(),
  };
  if (!isBrowser()) return note;
  const current = readJsonStorage<AppNotification[]>(
    STORAGE_KEYS.NOTIFICATIONS,
    []
  );
  writeJsonStorage(STORAGE_KEYS.NOTIFICATIONS, [note, ...current].slice(0, 200));
  emitAppSyncEvent("suryanexa:notifications-updated");
  return note;
}

export function readAllConsignmentsRaw(): Consignment[] {
  if (!isBrowser()) return [];
  return readJsonStorage<Consignment[]>(STORAGE_KEYS.CONSIGNMENTS, []);
}

export function writeAllConsignmentsRaw(items: Consignment[]): void {
  if (!isBrowser()) return;
  writeJsonStorage(STORAGE_KEYS.CONSIGNMENTS, items);
  emitAppSyncEvent("suryanexa:consignments-updated");
}

export function readConsignmentByIdShared(id: string): Consignment | null {
  return readAllConsignmentsRaw().find((c) => c.id === id) || null;
}

export function readAllProductsShared(): Product[] {
  if (!isBrowser()) return [];
  return readJsonStorage<Product[]>(STORAGE_KEYS.PRODUCTS, []);
}

export function readAllTradersPublicShared(): User[] {
  return ensureSeededTraders().map(({ password: _p, ...user }) => user);
}

export interface TransitionParams {
  consignmentId: string;
  toStatus: ConsignmentStatus;
  session: { userId: string; role: AppRole; name?: string };
  actorName: string;
  note?: string;
  patch?: Partial<Consignment>;
  /** Optimistic concurrency guard: if provided and different from current.updatedAt, throws 409 ConflictError. */
  expectedUpdatedAt?: string;
}

export function executeStateTransition({
  consignmentId,
  toStatus,
  session,
  actorName,
  note,
  patch,
  expectedUpdatedAt,
}: TransitionParams): Consignment {
  if (!isBrowser()) {
    throw new ValidationError("Consignment transitions require a browser session.");
  }

  const all = readAllConsignmentsRaw();
  const idx = all.findIndex((c) => c.id === consignmentId);
  if (idx === -1) {
    throw new ValidationError(`Consignment ${consignmentId} not found.`);
  }

  const current = all[idx];
  if (expectedUpdatedAt && current.updatedAt !== expectedUpdatedAt) {
    throw new ConflictError(
      `Consignment ${consignmentId} was changed by another user. Reload and review before retrying.`
    );
  }
  const rule = findTransitionRule(current.status, toStatus);
  if (!rule) {
    throw new ValidationError(
      `Invalid consignment transition from "${current.status}" to "${toStatus}".`
    );
  }

  assertRole(session, rule.allowedRoles);

  if (session.role === "trader" && current.traderId !== session.userId) {
    throw new ForbiddenError("You can only transition your own consignments.");
  }

  const now = new Date().toISOString();
  const updated: Consignment = {
    ...current,
    ...patch,
    status: toStatus,
    updatedAt: now,
    timeline: [
      ...current.timeline,
      {
        status: toStatus,
        timestamp: now,
        actor: actorName,
        actorRole: session.role,
        actorId: session.userId,
        note: note || rule.label,
      },
    ],
  };

  const nextAll = [...all];
  nextAll[idx] = updated;
  writeAllConsignmentsRaw(nextAll);

  appendAuditEntry({
    actorId: session.userId,
    actorName,
    actorRole: session.role,
    action: `CONSIGNMENT_${toStatus}`,
    entityType: "CONSIGNMENT",
    entityId: updated.id,
    summary: `${updated.id}: ${current.status} → ${toStatus}${note ? ` (${note})` : ""}`,
    metadata: { from: current.status, to: toStatus },
  });

  return updated;
}
