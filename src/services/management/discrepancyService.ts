import type {
  Discrepancy,
  DiscrepancyStatus,
  DiscrepancyType,
  PaymentMilestone,
} from "@/types";
import { requireStaffPermission, requireStaffSession } from "../shared/authShared";
import {
  appendAuditEntry,
  executeStateTransition,
  pushAppNotification,
  readConsignmentByIdShared,
} from "../shared/consignmentCore";
import {
  emitAppSyncEvent,
  isBrowser,
  readJsonStorage,
  simulateLatency,
  STORAGE_KEYS,
  writeJsonStorage,
} from "../shared/localStore";
import { ensureManagementSeeded } from "./seedData";

export interface DiscrepancyFilters {
  type?: "ALL" | DiscrepancyType;
  severity?: "ALL" | Discrepancy["severity"];
  status?: "ALL" | DiscrepancyStatus;
}

export const discrepancyService = {
  async list(filters: DiscrepancyFilters = {}): Promise<Discrepancy[]> {
    await simulateLatency(240, 420);
    if (!isBrowser()) return [];
    requireStaffSession();
    ensureManagementSeeded();

    let list = readJsonStorage<Discrepancy[]>(STORAGE_KEYS.DISCREPANCIES, []);
    if (filters.type && filters.type !== "ALL") {
      list = list.filter((d) => d.type === filters.type);
    }
    if (filters.severity && filters.severity !== "ALL") {
      list = list.filter((d) => d.severity === filters.severity);
    }
    if (filters.status && filters.status !== "ALL") {
      list = list.filter((d) => d.status === filters.status);
    }
    return list.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  },

  async get(id: string): Promise<Discrepancy | null> {
    await simulateLatency(200, 380);
    if (!isBrowser()) return null;
    requireStaffSession();
    ensureManagementSeeded();
    const list = readJsonStorage<Discrepancy[]>(STORAGE_KEYS.DISCREPANCIES, []);
    return list.find((d) => d.id === id) || null;
  },

  async addThreadMessage(
    discrepancyId: string,
    message: string,
    attachmentAssetIds?: string[]
  ): Promise<Discrepancy> {
    await simulateLatency(260, 460);
    if (!isBrowser()) throw new Error("Browser session required.");
    const session = requireStaffPermission("discrepancy:resolve");
    ensureManagementSeeded();

    const list = readJsonStorage<Discrepancy[]>(STORAGE_KEYS.DISCREPANCIES, []);
    const idx = list.findIndex((d) => d.id === discrepancyId);
    if (idx === -1) throw new Error("Discrepancy not found.");

    const now = new Date().toISOString();
    const updated: Discrepancy = {
      ...list[idx],
      updatedAt: now,
      thread: [
        ...list[idx].thread,
        {
          id: `dmsg-${Date.now().toString(36)}`,
          authorName: session.name,
          authorRole: session.role,
          message: message.trim(),
          attachmentAssetIds,
          createdAt: now,
        },
      ],
    };
    const next = [...list];
    next[idx] = updated;
    writeJsonStorage(STORAGE_KEYS.DISCREPANCIES, next);
    return updated;
  },

  async requestVendorExplanation(
    discrepancyId: string,
    note: string
  ): Promise<Discrepancy> {
    await simulateLatency(300, 520);
    if (!isBrowser()) throw new Error("Browser session required.");
    const session = requireStaffPermission("discrepancy:resolve");
    ensureManagementSeeded();

    const list = readJsonStorage<Discrepancy[]>(STORAGE_KEYS.DISCREPANCIES, []);
    const idx = list.findIndex((d) => d.id === discrepancyId);
    if (idx === -1) throw new Error("Discrepancy not found.");

    const now = new Date().toISOString();
    const updated: Discrepancy = {
      ...list[idx],
      status: "VENDOR_EXPLANATION_REQUESTED",
      updatedAt: now,
      thread: [
        ...list[idx].thread,
        {
          id: `dmsg-${Date.now().toString(36)}`,
          authorName: session.name,
          authorRole: session.role,
          message: `Vendor Explanation Requested: ${note.trim()}`,
          createdAt: now,
        },
      ],
    };
    const next = [...list];
    next[idx] = updated;
    writeJsonStorage(STORAGE_KEYS.DISCREPANCIES, next);

    const consignment = readConsignmentByIdShared(updated.consignmentId);
    if (consignment) {
      pushAppNotification({
        audience: "TRADER",
        targetUserId: consignment.traderId,
        severity: "warning",
        title: `Explanation Requested: ${updated.id}`,
        message: note.trim(),
        linkHref: `/trader/consignments/${consignment.id}`,
      });
    }

    appendAuditEntry({
      actorId: session.userId,
      actorName: session.name,
      actorRole: session.role,
      action: "DISCREPANCY_EXPLANATION_REQUESTED",
      entityType: "DISCREPANCY",
      entityId: discrepancyId,
      summary: `Requested vendor explanation on ${discrepancyId}`,
    });

    return updated;
  },

  async resolve(
    discrepancyId: string,
    resolutionType:
      | "ACCEPTED_ADJUSTED"
      | "REPLACEMENT_ORDERED"
      | "RESOLVED_WITH_NOTES",
    notes: string
  ): Promise<Discrepancy> {
    await simulateLatency(380, 650);
    if (!isBrowser()) throw new Error("Browser session required.");
    const session = requireStaffPermission("discrepancy:resolve");
    ensureManagementSeeded();

    if (!notes.trim()) {
      throw new Error("Resolution notes are required.");
    }

    const list = readJsonStorage<Discrepancy[]>(STORAGE_KEYS.DISCREPANCIES, []);
    const idx = list.findIndex((d) => d.id === discrepancyId);
    if (idx === -1) throw new Error("Discrepancy not found.");

    const now = new Date().toISOString();
    const replacementRef =
      resolutionType === "REPLACEMENT_ORDERED"
        ? `NX-REP-${Date.now().toString().slice(-4)}`
        : undefined;

    const updated: Discrepancy = {
      ...list[idx],
      status: "RESOLVED",
      resolutionType,
      replacementConsignmentId: replacementRef,
      resolutionNotes: notes.trim(),
      resolvedBy: session.name,
      resolvedAt: now,
      updatedAt: now,
      thread: [
        ...list[idx].thread,
        {
          id: `dmsg-${Date.now().toString(36)}`,
          authorName: session.name,
          authorRole: session.role,
          message: `Resolved (${resolutionType}${
            replacementRef ? ` · Follow-up ref ${replacementRef}` : ""
          }): ${notes.trim()}`,
          createdAt: now,
        },
      ],
    };
    const next = [...list];
    next[idx] = updated;
    writeJsonStorage(STORAGE_KEYS.DISCREPANCIES, next);

    const consignment = readConsignmentByIdShared(updated.consignmentId);
    if (consignment && consignment.status === "DISCREPANCY_RAISED") {
      executeStateTransition({
        consignmentId: consignment.id,
        toStatus: "DISCREPANCY_RESOLVED",
        session,
        actorName: session.name,
        note: `${resolutionType}: ${notes.trim()}`,
      });
    }

    // Unlock payment milestone -> ELIGIBLE
    const payments = readJsonStorage<PaymentMilestone[]>(
      STORAGE_KEYS.PAYMENTS,
      []
    );
    const nextPayments = payments.map((p) =>
      p.consignmentId === updated.consignmentId && p.status === "LOCKED"
        ? {
            ...p,
            status: "ELIGIBLE" as const,
            eligibilityReason: `${updated.id} resolved (${resolutionType})`,
            updatedAt: now,
          }
        : p
    );
    writeJsonStorage(STORAGE_KEYS.PAYMENTS, nextPayments);

    if (consignment) {
      pushAppNotification({
        audience: "TRADER",
        targetUserId: consignment.traderId,
        severity: "success",
        title: `Discrepancy Resolved: ${updated.id}`,
        message: `${resolutionType} — payment milestone eligible for release.`,
        linkHref: `/trader/consignments/${consignment.id}`,
      });
    }

    appendAuditEntry({
      actorId: session.userId,
      actorName: session.name,
      actorRole: session.role,
      action: "DISCREPANCY_RESOLVED",
      entityType: "DISCREPANCY",
      entityId: discrepancyId,
      summary: `Resolved ${discrepancyId} via ${resolutionType}`,
    });
    emitAppSyncEvent("suryanexa:alerts-updated");

    return updated;
  },
};
