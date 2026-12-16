import type {
  AuditLogEntry,
  Consignment,
  ConsignmentStatus,
  Discrepancy,
  PaginatedResult,
  PaymentMilestone,
  ReceiptRecord,
  Trip,
  VerificationReview,
} from "@/types";
import { requireStaffPermission, requireStaffSession } from "../shared/authShared";
import { buildPaginatedResult } from "../shared/apiClient";
import {
  executeStateTransition,
  getAllowedNextTransitions,
  readAllConsignmentsRaw,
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

export interface ConsignmentListFilters {
  search?: string;
  statuses?: ConsignmentStatus[];
  vendor?: string;
  fromDate?: string;
  toDate?: string;
  sortBy?: "newest" | "oldest" | "value_desc" | "value_asc";
  page?: number;
  pageSize?: number;
}

function applyConsignmentFilters(
  all: Consignment[],
  filters: ConsignmentListFilters
): Consignment[] {
  let list = all.filter((c) => c.status !== "DRAFT");

  if (filters.search?.trim()) {
    const q = filters.search.trim().toLowerCase();
    list = list.filter(
      (c) =>
        c.id.toLowerCase().includes(q) ||
        (c.poNumber || "").toLowerCase().includes(q) ||
        (c.vehicle?.registrationNumber || "").toLowerCase().includes(q) ||
        (c.traderBusinessName || "").toLowerCase().includes(q) ||
        (c.siteName || "").toLowerCase().includes(q) ||
        (c.district || "").toLowerCase().includes(q) ||
        (c.driver?.name || "").toLowerCase().includes(q)
    );
  }

  if (filters.statuses && filters.statuses.length > 0) {
    const allowed = new Set(filters.statuses);
    list = list.filter((c) => allowed.has(c.status));
  }

  if (filters.vendor && filters.vendor !== "ALL") {
    list = list.filter((c) => c.traderBusinessName === filters.vendor);
  }

  if (filters.fromDate) {
    list = list.filter((c) => c.updatedAt.slice(0, 10) >= filters.fromDate!);
  }
  if (filters.toDate) {
    list = list.filter((c) => c.updatedAt.slice(0, 10) <= filters.toDate!);
  }

  const sortBy = filters.sortBy || "newest";
  list = [...list].sort((a, b) => {
    if (sortBy === "oldest") return a.updatedAt.localeCompare(b.updatedAt);
    if (sortBy === "value_desc") {
      return (b.ewayBill?.invoiceValue || 0) - (a.ewayBill?.invoiceValue || 0);
    }
    if (sortBy === "value_asc") {
      return (a.ewayBill?.invoiceValue || 0) - (b.ewayBill?.invoiceValue || 0);
    }
    return b.updatedAt.localeCompare(a.updatedAt);
  });

  return list;
}

export const consignmentAdminService = {
  async list(
    filters: ConsignmentListFilters = {}
  ): Promise<PaginatedResult<Consignment>> {
    await simulateLatency(260, 480);
    if (!isBrowser()) return buildPaginatedResult([], 1, 20);
    requireStaffSession();
    ensureManagementSeeded();

    const filtered = applyConsignmentFilters(readAllConsignmentsRaw(), filters);
    return buildPaginatedResult(
      filtered,
      filters.page || 1,
      filters.pageSize || 20
    );
  },

  async listAllForExport(
    filters: ConsignmentListFilters = {}
  ): Promise<Consignment[]> {
    await simulateLatency(200, 380);
    if (!isBrowser()) return [];
    requireStaffSession();
    ensureManagementSeeded();
    return applyConsignmentFilters(readAllConsignmentsRaw(), filters);
  },

  async globalSearch(query: string): Promise<Consignment[]> {
    if (!isBrowser() || !query.trim()) return [];
    requireStaffSession();
    ensureManagementSeeded();
    return applyConsignmentFilters(readAllConsignmentsRaw(), {
      search: query,
    }).slice(0, 8);
  },

  async getDetail(id: string): Promise<{
    consignment: Consignment | null;
    review: VerificationReview | null;
    trip: Trip | null;
    receipt: ReceiptRecord | null;
    discrepancy: Discrepancy | null;
    payment: PaymentMilestone | null;
    auditTrail: AuditLogEntry[];
    nextTransitions: ReturnType<typeof getAllowedNextTransitions>;
  }> {
    await simulateLatency(260, 460);
    if (!isBrowser()) {
      return {
        consignment: null,
        review: null,
        trip: null,
        receipt: null,
        discrepancy: null,
        payment: null,
        auditTrail: [],
        nextTransitions: [],
      };
    }
    const session = requireStaffSession();
    ensureManagementSeeded();

    const consignment = readConsignmentByIdShared(id);
    if (!consignment) {
      return {
        consignment: null,
        review: null,
        trip: null,
        receipt: null,
        discrepancy: null,
        payment: null,
        auditTrail: [],
        nextTransitions: [],
      };
    }

    const reviews = readJsonStorage<VerificationReview[]>(
      STORAGE_KEYS.VERIFICATION_REVIEWS,
      []
    );
    const trips = readJsonStorage<Trip[]>(STORAGE_KEYS.TRIPS, []);
    const receipts = readJsonStorage<ReceiptRecord[]>(STORAGE_KEYS.RECEIPTS, []);
    const discrepancies = readJsonStorage<Discrepancy[]>(
      STORAGE_KEYS.DISCREPANCIES,
      []
    );
    const payments = readJsonStorage<PaymentMilestone[]>(
      STORAGE_KEYS.PAYMENTS,
      []
    );
    const auditLogs = readJsonStorage<AuditLogEntry[]>(
      STORAGE_KEYS.AUDIT_LOG,
      []
    );

    return {
      consignment,
      review: reviews.find((r) => r.consignmentId === id) || null,
      trip: trips.find((t) => t.consignmentId === id) || null,
      receipt: receipts.find((r) => r.consignmentId === id) || null,
      discrepancy: discrepancies.find((d) => d.consignmentId === id) || null,
      payment: payments.find((p) => p.consignmentId === id) || null,
      auditTrail: auditLogs.filter((a) => a.entityId === id),
      nextTransitions: getAllowedNextTransitions(
        consignment.status,
        session.role
      ),
    };
  },

  async transitionStatus(
    consignmentId: string,
    toStatus: ConsignmentStatus,
    note?: string
  ): Promise<Consignment> {
    await simulateLatency(320, 580);
    if (!isBrowser()) throw new Error("Browser session required.");
    const session = requireStaffPermission("consignment:transition");
    ensureManagementSeeded();

    const updated = executeStateTransition({
      consignmentId,
      toStatus,
      session,
      actorName: session.name,
      note,
    });

    // If transitioning DISPATCH_APPROVED -> IN_TRANSIT, activate its trip
    if (toStatus === "IN_TRANSIT") {
      const trips = readJsonStorage<Trip[]>(STORAGE_KEYS.TRIPS, []);
      const nextTrips = trips.map((t) =>
        t.consignmentId === consignmentId
          ? {
              ...t,
              status: "ACTIVE" as const,
              currentSpeedKmph: 48,
              lastPingAt: new Date().toISOString(),
            }
          : t
      );
      writeJsonStorage(STORAGE_KEYS.TRIPS, nextTrips);
      emitAppSyncEvent("suryanexa:trips-updated");
    }

    return updated;
  },
};
