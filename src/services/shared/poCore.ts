import type {
  AppRole,
  PurchaseOrder,
  PurchaseOrderStatus,
  VendorNotification,
} from "@/types";
import { ForbiddenError } from "./authShared";
import {
  emitAppSyncEvent,
  isBrowser,
  readJsonStorage,
  STORAGE_KEYS,
  writeJsonStorage,
} from "./localStore";

export interface PoTransitionRule {
  from: PurchaseOrderStatus[];
  to: PurchaseOrderStatus;
  allowedRoles: AppRole[];
  label: string;
}

export const PO_TRANSITION_RULES: PoTransitionRule[] = [
  {
    from: ["ISSUED"],
    to: "ACCEPTED",
    allowedRoles: ["vendor"],
    label: "Accept Purchase Order",
  },
  {
    from: ["ISSUED", "CHANGE_REQUESTED"],
    to: "DECLINED",
    allowedRoles: ["vendor"],
    label: "Decline Purchase Order",
  },
  {
    from: ["ISSUED", "ACCEPTED"],
    to: "CHANGE_REQUESTED",
    allowedRoles: ["vendor"],
    label: "Request PO Change",
  },
  {
    from: ["CHANGE_REQUESTED"],
    to: "ACCEPTED",
    allowedRoles: ["admin", "poc"],
    label: "Approve Change & Accept PO",
  },
  {
    from: ["CHANGE_REQUESTED"],
    to: "ISSUED",
    allowedRoles: ["admin", "poc"],
    label: "Reject Change & Keep Terms",
  },
  {
    from: ["ACCEPTED", "AGREEMENT_PENDING"],
    to: "AGREEMENT_SIGNED",
    allowedRoles: ["vendor"],
    label: "Sign Terms & Agreement",
  },
  {
    from: ["AGREEMENT_SIGNED", "IN_PRODUCTION", "PARTIALLY_READY"],
    to: "IN_PRODUCTION",
    allowedRoles: ["vendor"],
    label: "Post Procurement Update",
  },
  {
    from: ["AGREEMENT_SIGNED", "IN_PRODUCTION", "PARTIALLY_READY"],
    to: "PARTIALLY_READY",
    allowedRoles: ["vendor"],
    label: "Mark Line Ready",
  },
  {
    from: ["AGREEMENT_SIGNED", "IN_PRODUCTION", "PARTIALLY_READY"],
    to: "READY_FOR_DISPATCH",
    allowedRoles: ["vendor"],
    label: "Mark Ready for Dispatch",
  },
  {
    from: ["PARTIALLY_READY", "READY_FOR_DISPATCH", "DISPATCHED"],
    to: "DISPATCHED",
    allowedRoles: ["vendor", "admin", "poc"],
    label: "Dispatch Consignment",
  },
  {
    from: ["DISPATCHED", "PARTIALLY_DELIVERED"],
    to: "PARTIALLY_DELIVERED",
    allowedRoles: ["admin", "poc"],
    label: "Record Partial Delivery",
  },
  {
    from: ["DISPATCHED", "PARTIALLY_DELIVERED"],
    to: "CLOSED",
    allowedRoles: ["admin", "poc"],
    label: "Close Purchase Order",
  },
  {
    from: [
      "ISSUED",
      "ACCEPTED",
      "CHANGE_REQUESTED",
      "AGREEMENT_PENDING",
      "AGREEMENT_SIGNED",
      "IN_PRODUCTION",
      "PARTIALLY_READY",
      "READY_FOR_DISPATCH",
    ],
    to: "CANCELLED",
    allowedRoles: ["admin"],
    label: "Cancel Purchase Order",
  },
];

export function assertPoTransition(
  from: PurchaseOrderStatus,
  to: PurchaseOrderStatus,
  role: AppRole
): void {
  const rule = PO_TRANSITION_RULES.find(
    (r) => r.from.includes(from) && r.to === to
  );
  if (!rule) {
    throw new Error(`Invalid PO transition: ${from} → ${to}`);
  }
  if (!rule.allowedRoles.includes(role)) {
    throw new ForbiddenError(
      `Role "${role}" cannot perform PO transition ${from} → ${to}.`
    );
  }
}

export type PoTatHealth = "ON_TRACK" | "AT_RISK" | "DELAYED" | "COMPLETE";

export function computePoTatHealth(
  po: PurchaseOrder,
  nowMs: number
): { health: PoTatHealth; daysRemaining: number } {
  if (po.status === "CLOSED" || po.status === "CANCELLED" || po.status === "DECLINED") {
    return { health: "COMPLETE", daysRemaining: 0 };
  }
  const dueMs = new Date(po.requiredByDate).getTime();
  const diffDays = Math.ceil((dueMs - nowMs) / (24 * 3600 * 1000));
  if (diffDays < 0) return { health: "DELAYED", daysRemaining: diffDays };
  if (diffDays <= 5) return { health: "AT_RISK", daysRemaining: diffDays };
  return { health: "ON_TRACK", daysRemaining: diffDays };
}

export const PO_STATUS_META: Record<
  PurchaseOrderStatus,
  {
    label: string;
    variant: "green" | "emerald" | "amber" | "red" | "slate" | "zinc";
  }
> = {
  ISSUED: { label: "Issued", variant: "amber" },
  ACCEPTED: { label: "Accepted", variant: "slate" },
  DECLINED: { label: "Declined", variant: "red" },
  CHANGE_REQUESTED: { label: "Change Requested", variant: "amber" },
  AGREEMENT_PENDING: { label: "Agreement Pending", variant: "amber" },
  AGREEMENT_SIGNED: { label: "Agreement Signed", variant: "emerald" },
  IN_PRODUCTION: { label: "In Production", variant: "slate" },
  PARTIALLY_READY: { label: "Partially Ready", variant: "amber" },
  READY_FOR_DISPATCH: { label: "Ready for Dispatch", variant: "emerald" },
  DISPATCHED: { label: "Dispatched", variant: "slate" },
  PARTIALLY_DELIVERED: { label: "Partially Delivered", variant: "amber" },
  CLOSED: { label: "Closed", variant: "green" },
  CANCELLED: { label: "Cancelled", variant: "zinc" },
};

export function pushVendorNotification(
  input: Omit<VendorNotification, "id" | "read" | "createdAt">
): VendorNotification {
  const note: VendorNotification = {
    ...input,
    id: `vnotif-${Date.now().toString(36)}-${Math.random()
      .toString(36)
      .slice(2, 6)}`,
    read: false,
    createdAt: new Date().toISOString(),
  };
  if (!isBrowser()) return note;
  const current = readJsonStorage<VendorNotification[]>(
    STORAGE_KEYS.VENDOR_NOTIFICATIONS,
    []
  );
  writeJsonStorage(STORAGE_KEYS.VENDOR_NOTIFICATIONS, [note, ...current].slice(0, 200));
  emitAppSyncEvent("suryanexa:vendor-notifications-updated");
  return note;
}

export function isProcurementUpdateOverdue(
  po: PurchaseOrder,
  intervalHours: number,
  nowMs = Date.now()
): boolean {
  if (
    !["AGREEMENT_SIGNED", "IN_PRODUCTION", "PARTIALLY_READY"].includes(
      po.status
    )
  ) {
    return false;
  }
  const refIso = po.lastProcurementUpdateAt || po.updatedAt || po.issueDate;
  const elapsedHours = (nowMs - new Date(refIso).getTime()) / (3600 * 1000);
  return elapsedHours > intervalHours;
}

export function nextPoId(): string {
  const counters = readJsonStorage<{ poSeq?: number }>(
    STORAGE_KEYS.VENDOR_COUNTERS,
    { poSeq: 6 }
  );
  const next = (counters.poSeq ?? 6) + 1;
  writeJsonStorage(STORAGE_KEYS.VENDOR_COUNTERS, { ...counters, poSeq: next });
  return `NX-PO-${String(next).padStart(6, "0")}`;
}
