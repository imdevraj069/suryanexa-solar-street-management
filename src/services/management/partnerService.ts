import type {
  Discrepancy,
  Installer,
  TransporterRate,
  VendorPartner,
  VerificationReview,
  Warehouse,
} from "@/types";
import { requireStaffPermission, requireStaffSession } from "../shared/authShared";
import { appendAuditEntry, readAllConsignmentsRaw } from "../shared/consignmentCore";
import {
  isBrowser,
  readJsonStorage,
  simulateLatency,
  STORAGE_KEYS,
  writeJsonStorage,
} from "../shared/localStore";
import { ensureManagementSeeded } from "./seedData";

export interface VendorScorecard {
  vendorId: string;
  vendorName: string;
  totalConsignments: number;
  onTimeDispatchPct: number;
  resubmissionRatePct: number;
  mismatchRatePct: number;
  avgVerificationHours: number;
  discrepanciesPer100Items: number;
  trend: Array<{ month: string; score: number }>;
}

export const partnerService = {
  async listVendors(): Promise<VendorPartner[]> {
    await simulateLatency(220, 400);
    if (!isBrowser()) return [];
    requireStaffSession();
    ensureManagementSeeded();
    return readJsonStorage<VendorPartner[]>(STORAGE_KEYS.VENDORS, []);
  },

  async saveVendor(
    input: Omit<VendorPartner, "id" | "empanelledAt" | "rating"> & { id?: string }
  ): Promise<VendorPartner> {
    await simulateLatency(300, 520);
    if (!isBrowser()) throw new Error("Browser session required.");
    const session = requireStaffPermission("partners:write");
    ensureManagementSeeded();

    const vendors = readJsonStorage<VendorPartner[]>(STORAGE_KEYS.VENDORS, []);
    const existing = input.id
      ? vendors.find((v) => v.id === input.id)
      : undefined;

    const saved: VendorPartner = existing
      ? { ...existing, ...input }
      : {
          ...input,
          id: `vnd-${Date.now().toString(36)}`,
          rating: 4.5,
          empanelledAt: new Date().toISOString().slice(0, 10),
        };

    const next = existing
      ? vendors.map((v) => (v.id === saved.id ? saved : v))
      : [saved, ...vendors];
    writeJsonStorage(STORAGE_KEYS.VENDORS, next);

    appendAuditEntry({
      actorId: session.userId,
      actorName: session.name,
      actorRole: session.role,
      action: existing ? "VENDOR_UPDATED" : "VENDOR_CREATED",
      entityType: "VENDOR",
      entityId: saved.id,
      summary: `${existing ? "Updated" : "Added"} vendor ${saved.businessName}`,
    });

    return saved;
  },

  async toggleVendorActive(vendorId: string): Promise<VendorPartner> {
    await simulateLatency(240, 420);
    if (!isBrowser()) throw new Error("Browser session required.");
    const session = requireStaffPermission("partners:write");
    ensureManagementSeeded();

    const vendors = readJsonStorage<VendorPartner[]>(STORAGE_KEYS.VENDORS, []);
    const idx = vendors.findIndex((v) => v.id === vendorId);
    if (idx === -1) throw new Error("Vendor not found.");

    const updated = { ...vendors[idx], active: !vendors[idx].active };
    const next = [...vendors];
    next[idx] = updated;
    writeJsonStorage(STORAGE_KEYS.VENDORS, next);

    appendAuditEntry({
      actorId: session.userId,
      actorName: session.name,
      actorRole: session.role,
      action: updated.active ? "VENDOR_ACTIVATED" : "VENDOR_DEACTIVATED",
      entityType: "VENDOR",
      entityId: vendorId,
      summary: `${updated.active ? "Activated" : "Deactivated"} ${updated.businessName}`,
    });
    return updated;
  },

  async listVendorScorecards(): Promise<VendorScorecard[]> {
    await simulateLatency(260, 440);
    if (!isBrowser()) return [];
    requireStaffSession();
    ensureManagementSeeded();

    const vendors = readJsonStorage<VendorPartner[]>(STORAGE_KEYS.VENDORS, []);
    const consignments = readAllConsignmentsRaw().filter(
      (c) => c.status !== "DRAFT"
    );
    const reviews = readJsonStorage<VerificationReview[]>(
      STORAGE_KEYS.VERIFICATION_REVIEWS,
      []
    );
    const discrepancies = readJsonStorage<Discrepancy[]>(
      STORAGE_KEYS.DISCREPANCIES,
      []
    );

    return vendors.map((vendor) => {
      const ownCons = consignments.filter(
        (c) =>
          c.traderId === vendor.id ||
          c.traderId === vendor.traderUserId ||
          c.traderBusinessName === vendor.businessName
      );
      const total = ownCons.length || 1;
      const ownIds = new Set(ownCons.map((c) => c.id));
      const approvedCount = ownCons.filter((c) =>
        [
          "DISPATCH_APPROVED",
          "IN_TRANSIT",
          "ARRIVED",
          "UNLOADED",
          "DELIVERY_VERIFIED",
          "DELIVERED",
          "COMPLETED",
        ].includes(c.status)
      ).length;

      const resubCount =
        ownCons.filter(
          (c) =>
            c.status === "RESUBMISSION_REQUESTED" ||
            c.status === "REJECTED" ||
            c.timeline.some((t) => t.status === "RESUBMISSION_REQUESTED")
        ).length +
        reviews.filter(
          (r) =>
            ownIds.has(r.consignmentId) && r.outcome === "RESUBMISSION_REQUESTED"
        ).length;

      const mismatchCount = ownCons.filter((c) =>
        c.items.some(
          (i) =>
            i.loadedQuantity !== undefined &&
            i.loadedQuantity !== i.plannedQuantity
        )
      ).length;

      const verificationHours: number[] = [];
      ownCons.forEach((c) => {
        if (c.submittedAt && c.approvedAt) {
          const hrs =
            (new Date(c.approvedAt).getTime() -
              new Date(c.submittedAt).getTime()) /
            3600000;
          if (hrs >= 0) verificationHours.push(hrs);
        }
      });
      const avgVerHrs =
        verificationHours.length > 0
          ? verificationHours.reduce((s, h) => s + h, 0) /
            verificationHours.length
          : 3.4;

      const totalUnits = ownCons.reduce(
        (sum, c) =>
          sum +
          c.items.reduce(
            (s, i) => s + (i.loadedQuantity ?? i.plannedQuantity),
            0
          ),
        0
      );
      const discItemsCount = discrepancies
        .filter((d) => ownIds.has(d.consignmentId))
        .reduce(
          (sum, d) =>
            sum +
            d.affectedItems.reduce(
              (s, a) => s + Math.abs(a.varianceQty) + a.damagedQty,
              0
            ),
          0
        );

      const onTimePct = ownCons.length
        ? Math.round((approvedCount / total) * 100)
        : 92;

      return {
        vendorId: vendor.id,
        vendorName: vendor.businessName,
        totalConsignments: ownCons.length,
        onTimeDispatchPct: Math.min(100, Math.max(60, onTimePct)),
        resubmissionRatePct: ownCons.length
          ? Math.round((resubCount / total) * 100)
          : 0,
        mismatchRatePct: ownCons.length
          ? Math.round((mismatchCount / total) * 100)
          : 0,
        avgVerificationHours: Number(avgVerHrs.toFixed(1)),
        discrepanciesPer100Items:
          totalUnits > 0
            ? Number(((discItemsCount / totalUnits) * 100).toFixed(1))
            : 0,
        trend: [
          { month: "Sep", score: Math.max(72, Math.round(vendor.rating * 18)) },
          { month: "Oct", score: Math.max(75, Math.round(vendor.rating * 18.5)) },
          { month: "Nov", score: Math.max(78, Math.round(vendor.rating * 19)) },
          { month: "Dec", score: Math.min(99, Math.round(vendor.rating * 19.6)) },
        ],
      };
    });
  },

  async listInstallers(): Promise<Installer[]> {
    await simulateLatency(200, 360);
    if (!isBrowser()) return [];
    requireStaffSession();
    ensureManagementSeeded();
    return readJsonStorage<Installer[]>(STORAGE_KEYS.INSTALLERS, []);
  },

  async saveInstaller(
    input: Omit<Installer, "id" | "rating"> & { id?: string }
  ): Promise<Installer> {
    await simulateLatency(280, 480);
    if (!isBrowser()) throw new Error("Browser session required.");
    const session = requireStaffPermission("partners:write");
    ensureManagementSeeded();

    const list = readJsonStorage<Installer[]>(STORAGE_KEYS.INSTALLERS, []);
    const existing = input.id ? list.find((i) => i.id === input.id) : undefined;
    const saved: Installer = existing
      ? { ...existing, ...input }
      : { ...input, id: `inst-${Date.now().toString(36)}`, rating: 4.5 };

    const next = existing
      ? list.map((i) => (i.id === saved.id ? saved : i))
      : [saved, ...list];
    writeJsonStorage(STORAGE_KEYS.INSTALLERS, next);

    appendAuditEntry({
      actorId: session.userId,
      actorName: session.name,
      actorRole: session.role,
      action: existing ? "INSTALLER_UPDATED" : "INSTALLER_CREATED",
      entityType: "INSTALLER",
      entityId: saved.id,
      summary: `${existing ? "Updated" : "Added"} installer ${saved.companyName}`,
    });
    return saved;
  },

  async listWarehouses(): Promise<Warehouse[]> {
    await simulateLatency(180, 320);
    if (!isBrowser()) return [];
    requireStaffSession();
    ensureManagementSeeded();
    return readJsonStorage<Warehouse[]>(STORAGE_KEYS.WAREHOUSES, []);
  },

  async saveWarehouse(
    input: Omit<Warehouse, "id"> & { id?: string }
  ): Promise<Warehouse> {
    await simulateLatency(260, 460);
    if (!isBrowser()) throw new Error("Browser session required.");
    const session = requireStaffPermission("partners:write");
    ensureManagementSeeded();

    const list = readJsonStorage<Warehouse[]>(STORAGE_KEYS.WAREHOUSES, []);
    const existing = input.id ? list.find((w) => w.id === input.id) : undefined;
    const saved: Warehouse = existing
      ? { ...existing, ...input }
      : { ...input, id: `wh-${Date.now().toString(36)}` };
    const next = existing
      ? list.map((w) => (w.id === saved.id ? saved : w))
      : [saved, ...list];
    writeJsonStorage(STORAGE_KEYS.WAREHOUSES, next);

    appendAuditEntry({
      actorId: session.userId,
      actorName: session.name,
      actorRole: session.role,
      action: existing ? "WAREHOUSE_UPDATED" : "WAREHOUSE_CREATED",
      entityType: "WAREHOUSE",
      entityId: saved.id,
      summary: `${existing ? "Updated" : "Added"} warehouse ${saved.name}`,
    });
    return saved;
  },

  async listRates(): Promise<TransporterRate[]> {
    await simulateLatency(180, 320);
    if (!isBrowser()) return [];
    requireStaffSession();
    ensureManagementSeeded();
    return readJsonStorage<TransporterRate[]>(STORAGE_KEYS.RATES, []);
  },

  async saveRate(
    input: Omit<TransporterRate, "id"> & { id?: string }
  ): Promise<TransporterRate> {
    await simulateLatency(260, 440);
    if (!isBrowser()) throw new Error("Browser session required.");
    const session = requireStaffPermission("partners:write");
    ensureManagementSeeded();

    const list = readJsonStorage<TransporterRate[]>(STORAGE_KEYS.RATES, []);
    const existing = input.id ? list.find((r) => r.id === input.id) : undefined;
    const saved: TransporterRate = existing
      ? { ...existing, ...input }
      : { ...input, id: `rate-${Date.now().toString(36)}` };
    const next = existing
      ? list.map((r) => (r.id === saved.id ? saved : r))
      : [saved, ...list];
    writeJsonStorage(STORAGE_KEYS.RATES, next);

    appendAuditEntry({
      actorId: session.userId,
      actorName: session.name,
      actorRole: session.role,
      action: existing ? "RATE_UPDATED" : "RATE_CREATED",
      entityType: "RATE",
      entityId: saved.id,
      summary: `Saved rate lane ${saved.routeFrom} → ${saved.routeTo}`,
    });
    return saved;
  },
};
