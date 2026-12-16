import type {
  QcChecklistResult,
  Site,
  WarrantyRecord,
} from "@/types";
import { requireStaffPermission, requireStaffSession } from "../shared/authShared";
import {
  appendAuditEntry,
  readAllConsignmentsRaw,
  readAllProductsShared,
} from "../shared/consignmentCore";
import {
  isBrowser,
  readJsonStorage,
  simulateLatency,
  STORAGE_KEYS,
  writeJsonStorage,
} from "../shared/localStore";
import { ensureManagementSeeded } from "./seedData";

function computeExpiryDate(dispatchIso: string, warrantyMonths: number): string {
  const base = new Date(dispatchIso);
  if (Number.isNaN(base.getTime())) return dispatchIso.slice(0, 10);
  base.setMonth(base.getMonth() + warrantyMonths);
  return base.toISOString().slice(0, 10);
}

export const qcService = {
  async listQcSites(): Promise<{
    sites: Site[];
    qcMap: Record<string, QcChecklistResult>;
  }> {
    await simulateLatency(240, 440);
    if (!isBrowser()) return { sites: [], qcMap: {} };
    requireStaffSession();
    ensureManagementSeeded();

    const sites = readJsonStorage<Site[]>(STORAGE_KEYS.SITES, []);
    const qcList = readJsonStorage<QcChecklistResult[]>(
      STORAGE_KEYS.QC_RESULTS,
      []
    );
    const qcMap: Record<string, QcChecklistResult> = {};
    qcList.forEach((q) => {
      qcMap[q.siteId] = q;
    });

    return { sites, qcMap };
  },

  async saveQcChecklist(
    input: Omit<QcChecklistResult, "verifiedBy" | "verifiedAt">
  ): Promise<QcChecklistResult> {
    await simulateLatency(300, 520);
    if (!isBrowser()) throw new Error("Browser session required.");
    const session = requireStaffPermission("qc:approve");
    ensureManagementSeeded();

    const list = readJsonStorage<QcChecklistResult[]>(
      STORAGE_KEYS.QC_RESULTS,
      []
    );
    const now = new Date().toISOString();
    const record: QcChecklistResult = {
      ...input,
      verifiedBy: session.name,
      verifiedAt: now,
    };

    const next = [record, ...list.filter((q) => q.siteId !== input.siteId)];
    writeJsonStorage(STORAGE_KEYS.QC_RESULTS, next);

    appendAuditEntry({
      actorId: session.userId,
      actorName: session.name,
      actorRole: session.role,
      action: "QC_CHECKLIST_SAVED",
      entityType: "SITE",
      entityId: input.siteId,
      summary: `Saved QC checklist for site ${input.siteId}`,
    });

    return record;
  },

  async completeHandover(siteId: string): Promise<Site> {
    await simulateLatency(360, 620);
    if (!isBrowser()) throw new Error("Browser session required.");
    const session = requireStaffPermission("qc:approve");
    ensureManagementSeeded();

    const qcList = readJsonStorage<QcChecklistResult[]>(
      STORAGE_KEYS.QC_RESULTS,
      []
    );
    const qc = qcList.find((q) => q.siteId === siteId);
    if (
      !qc ||
      !qc.foundationOk ||
      !qc.poleAlignmentOk ||
      !qc.luminaireWorkingOk ||
      !qc.finalPhotosVerified ||
      !qc.serialWarrantyComplete
    ) {
      throw new Error(
        "Save all 5 QC inspection items as verified before completing handover."
      );
    }

    const sites = readJsonStorage<Site[]>(STORAGE_KEYS.SITES, []);
    const idx = sites.findIndex((s) => s.id === siteId);
    if (idx === -1) throw new Error("Site not found.");

    const now = new Date().toISOString();
    const updated: Site = {
      ...sites[idx],
      stage: "HANDOVER_COMPLETE",
      progressPercent: 100,
      installedPoles: sites[idx].plannedPoles,
      qcApproved: true,
      handoverComplete: true,
      handoverDate: now.slice(0, 10),
      lastUpdatedAt: now,
    };
    const nextSites = [...sites];
    nextSites[idx] = updated;
    writeJsonStorage(STORAGE_KEYS.SITES, nextSites);

    appendAuditEntry({
      actorId: session.userId,
      actorName: session.name,
      actorRole: session.role,
      action: "SITE_HANDOVER_COMPLETED",
      entityType: "SITE",
      entityId: siteId,
      summary: `Generated handover pack and marked ${updated.code} HandoverComplete`,
    });

    return updated;
  },

  async listWarrantyRegister(projectId?: string): Promise<WarrantyRecord[]> {
    await simulateLatency(240, 440);
    if (!isBrowser()) return [];
    requireStaffSession();
    ensureManagementSeeded();

    const seeded = readJsonStorage<WarrantyRecord[]>(
      STORAGE_KEYS.WARRANTIES,
      []
    );
    const consignments = readAllConsignmentsRaw().filter(
      (c) => c.status !== "DRAFT"
    );
    const products = readAllProductsShared();

    const seenSerials = new Set(
      seeded.map((w) => `${w.consignmentId}:${w.serialNumber}`)
    );
    const derived: WarrantyRecord[] = [];

    for (const c of consignments) {
      for (const item of c.items) {
        const matchedProd = products.find((p) => p.id === item.productId);
        const warrantyMonths = matchedProd?.warrantyMonths ?? 60;
        const dispatchDate = (c.submittedAt || c.createdAt).slice(0, 10);

        if (item.serialNumbers.length > 0) {
          for (const sn of item.serialNumbers) {
            const key = `${c.id}:${sn}`;
            if (seenSerials.has(key)) continue;
            seenSerials.add(key);
            derived.push({
              id: `WAR-${c.id}-${sn}`,
              serialNumber: sn,
              consignmentId: c.id,
              productId: item.productId,
              productName: item.productName,
              category: item.category,
              brand: item.brand,
              siteId: c.siteId,
              siteName: c.siteName,
              projectId: c.projectId,
              warrantyMonths,
              dispatchDate,
              expiryDate: computeExpiryDate(dispatchDate, warrantyMonths),
              documentStatus: item.serialsMissing?.includes(sn)
                ? "PENDING_SERIAL"
                : c.ewayBill?.fileAssetId
                ? "VERIFIED"
                : "PENDING_DOC",
            });
          }
        } else if (item.serialTracking) {
          const placeholderKey = `${c.id}:UNLISTED:${item.productId}`;
          if (!seenSerials.has(placeholderKey)) {
            seenSerials.add(placeholderKey);
            derived.push({
              id: `WAR-${c.id}-${item.productId}`,
              serialNumber: "PENDING SERIALS",
              consignmentId: c.id,
              productId: item.productId,
              productName: item.productName,
              category: item.category,
              brand: item.brand,
              siteId: c.siteId,
              siteName: c.siteName,
              projectId: c.projectId,
              warrantyMonths,
              dispatchDate,
              expiryDate: computeExpiryDate(dispatchDate, warrantyMonths),
              documentStatus: "PENDING_SERIAL",
            });
          }
        }
      }
    }

    const merged = [...seeded, ...derived];
    if (projectId && projectId !== "ALL") {
      return merged.filter((w) => w.projectId === projectId);
    }
    return merged;
  },
};
