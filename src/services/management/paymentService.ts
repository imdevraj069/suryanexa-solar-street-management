import type { Discrepancy, PaymentMilestone } from "@/types";
import { requireStaffPermission } from "../shared/authShared";
import {
  appendAuditEntry,
  executeStateTransition,
  pushAppNotification,
  readConsignmentByIdShared,
} from "../shared/consignmentCore";
import {
  isBrowser,
  readJsonStorage,
  simulateLatency,
  STORAGE_KEYS,
  writeJsonStorage,
} from "../shared/localStore";
import { ensureManagementSeeded } from "./seedData";

export const paymentService = {
  async list(): Promise<PaymentMilestone[]> {
    await simulateLatency(240, 420);
    if (!isBrowser()) return [];
    requireStaffPermission("payments:view");
    ensureManagementSeeded();
    const list = readJsonStorage<PaymentMilestone[]>(STORAGE_KEYS.PAYMENTS, []);
    return list.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  },

  async releaseMilestone(
    milestoneId: string,
    referenceNumber: string
  ): Promise<PaymentMilestone> {
    await simulateLatency(380, 650);
    if (!isBrowser()) throw new Error("Browser session required.");
    const session = requireStaffPermission("payments:release");
    ensureManagementSeeded();

    if (!referenceNumber.trim()) {
      throw new Error("Payment reference / UTR number is required.");
    }

    const list = readJsonStorage<PaymentMilestone[]>(STORAGE_KEYS.PAYMENTS, []);
    const idx = list.findIndex((p) => p.id === milestoneId);
    if (idx === -1) throw new Error("Payment milestone not found.");

    const current = list[idx];
    if (current.status !== "ELIGIBLE") {
      throw new Error(
        `Milestone cannot be released while status is "${current.status}".`
      );
    }

    const openDiscrepancy = readJsonStorage<Discrepancy[]>(
      STORAGE_KEYS.DISCREPANCIES,
      []
    ).some(
      (d) => d.consignmentId === current.consignmentId && d.status !== "RESOLVED"
    );
    if (openDiscrepancy) {
      throw new Error(
        "Milestone is held because an open discrepancy still exists for this consignment."
      );
    }

    const now = new Date().toISOString();
    const updated: PaymentMilestone = {
      ...current,
      status: "RELEASED",
      referenceNumber: referenceNumber.trim().toUpperCase(),
      releasedBy: session.name,
      releasedAt: now,
      updatedAt: now,
    };

    const next = [...list];
    next[idx] = updated;
    writeJsonStorage(STORAGE_KEYS.PAYMENTS, next);

    const consignment = readConsignmentByIdShared(updated.consignmentId);
    if (
      consignment &&
      (consignment.status === "DELIVERY_VERIFIED" ||
        consignment.status === "DELIVERED" ||
        consignment.status === "DISCREPANCY_RESOLVED")
    ) {
      executeStateTransition({
        consignmentId: consignment.id,
        toStatus: "COMPLETED",
        session,
        actorName: session.name,
        note: `Payment released (Ref: ${updated.referenceNumber})`,
        patch: { completedAt: now },
      });
    }

    if (consignment) {
      pushAppNotification({
        audience: "TRADER",
        targetUserId: consignment.traderId,
        severity: "success",
        title: `Payment Milestone Released: ${consignment.id}`,
        message: `UTR/Ref ${updated.referenceNumber} recorded by ${session.name}.`,
        linkHref: `/trader/consignments/${consignment.id}`,
      });
    }

    appendAuditEntry({
      actorId: session.userId,
      actorName: session.name,
      actorRole: session.role,
      action: "PAYMENT_MILESTONE_RELEASED",
      entityType: "PAYMENT",
      entityId: updated.id,
      summary: `Released milestone ${updated.id} (${updated.consignmentId}) · Ref ${updated.referenceNumber}`,
    });

    return updated;
  },
};
