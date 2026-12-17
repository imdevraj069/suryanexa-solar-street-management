import { createClient as createSupabaseClient } from "@/lib/supabase/client";
import type {
  Alert,
  Discrepancy,
  PaymentMilestone,
  ReceiptLineItem,
  ReceiptRecord,
  Trip,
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

export interface SubmitReceiptInput {
  consignmentId: string;
  siteId: string;
  siteName: string;
  installerId: string;
  installerName: string;
  arrivalTime: string;
  distanceFromGeofenceMeters: number;
  insideGeofence: boolean;
  otpCode: string;
  otpVerified: boolean;
  unloadingVideoAssetId?: string;
  items: ReceiptLineItem[];
  evidenceAssetIds?: string[];
  allowSimulatorBypass?: boolean;
}

export const receiptService = {
  async list(): Promise<ReceiptRecord[]> {
    await simulateLatency(220, 420);
    if (!isBrowser()) return [];
    requireStaffSession();
    ensureManagementSeeded();
    return readJsonStorage<ReceiptRecord[]>(STORAGE_KEYS.RECEIPTS, []);
  },

  async getByConsignmentId(
    consignmentId: string
  ): Promise<ReceiptRecord | null> {
    await simulateLatency(200, 380);
    if (!isBrowser()) return null;
    requireStaffSession();
    ensureManagementSeeded();
    const list = readJsonStorage<ReceiptRecord[]>(STORAGE_KEYS.RECEIPTS, []);
    return list.find((r) => r.consignmentId === consignmentId) || null;
  },

  async submitAndReconcile(input: SubmitReceiptInput): Promise<{
    receipt: ReceiptRecord;
    discrepancy?: Discrepancy;
  }> {
    await simulateLatency(400, 720);
    if (!isBrowser()) throw new Error("Browser session required.");
    const session = input.allowSimulatorBypass
      ? requireStaffPermission("dev:simulator")
      : requireStaffPermission("receipt:verify");
    ensureManagementSeeded();

    const consignment = readConsignmentByIdShared(input.consignmentId);
    if (!consignment) throw new Error("Consignment not found.");

    const hasMismatch = input.items.some(
      (i) =>
        i.receivedQuantity !== i.loadedQuantity ||
        i.damagedQuantity > 0 ||
        i.serialsMissing.length > 0
    );

    const now = new Date().toISOString();
    const receipt: ReceiptRecord = {
      id: `RCP-${consignment.id.replace(/^NX-[CM]-/, "")}`,
      consignmentId: consignment.id,
      siteId: input.siteId,
      siteName: input.siteName,
      installerId: input.installerId,
      installerName: input.installerName,
      submittedAt: now,
      arrivalTime: input.arrivalTime || now,
      distanceFromGeofenceMeters: input.distanceFromGeofenceMeters,
      insideGeofence: input.insideGeofence,
      otpCode: input.otpCode,
      otpVerified: input.otpVerified,
      unloadingVideoAssetId: input.unloadingVideoAssetId,
      items: input.items,
      allMatched: !hasMismatch,
    };

    const existingReceipts = readJsonStorage<ReceiptRecord[]>(
      STORAGE_KEYS.RECEIPTS,
      []
    );
    const filteredReceipts = existingReceipts.filter(
      (r) => r.consignmentId !== consignment.id
    );
    writeJsonStorage(STORAGE_KEYS.RECEIPTS, [receipt, ...filteredReceipts]);

    // Step consignment to UNLOADED if it was ARRIVED or IN_TRANSIT
    if (consignment.status === "IN_TRANSIT") {
      executeStateTransition({
        consignmentId: consignment.id,
        toStatus: "ARRIVED",
        session,
        actorName: input.installerName,
        note: "Site arrival confirmed via unloading receipt",
        patch: { arrivalRecordedAt: input.arrivalTime || now },
      });
    }
    const afterArrival = readConsignmentByIdShared(consignment.id)!;
    if (afterArrival.status === "ARRIVED") {
      executeStateTransition({
        consignmentId: consignment.id,
        toStatus: "UNLOADED",
        session,
        actorName: input.installerName,
        note: "Unloading proof & item counts submitted",
      });
    }

    // Mark trip completed
    const trips = readJsonStorage<Trip[]>(STORAGE_KEYS.TRIPS, []);
    writeJsonStorage(
      STORAGE_KEYS.TRIPS,
      trips.map((t) =>
        t.consignmentId === consignment.id
          ? {
              ...t,
              status: "COMPLETED" as const,
              completedAt: now,
              arrivalOtp: input.otpCode,
              arrivalOtpVerified: input.otpVerified,
            }
          : t
      )
    );

    const updatedItems = consignment.items.map((item) => {
      const line = input.items.find((li) => li.productId === item.productId);
      if (!line) return item;
      return {
        ...item,
        receivedQuantity: line.receivedQuantity,
        damagedQuantity: line.damagedQuantity,
        serialsMatched: line.serialsMatched,
        serialsMissing: line.serialsMissing,
      };
    });

    const payments = readJsonStorage<PaymentMilestone[]>(
      STORAGE_KEYS.PAYMENTS,
      []
    );
    const existingPayIdx = payments.findIndex(
      (p) => p.consignmentId === consignment.id
    );

    if (!hasMismatch) {
      executeStateTransition({
        consignmentId: consignment.id,
        toStatus: "DELIVERY_VERIFIED",
        session,
        actorName: session.name,
        note: "Auto-reconciled cleanly: received units & serials match loaded manifest",
        patch: {
          items: updatedItems,
          deliveryVerifiedAt: now,
        },
      });

      const eligiblePay: PaymentMilestone = {
        id:
          existingPayIdx >= 0
            ? payments[existingPayIdx].id
            : `PAY-${consignment.id.replace(/^NX-[CM]-/, "")}`,
        consignmentId: consignment.id,
        projectId: consignment.projectId,
        vendorName: consignment.traderBusinessName || "Assigned Vendor",
        amountInr: consignment.ewayBill?.invoiceValue || 0,
        status: "ELIGIBLE",
        eligibilityReason: "Delivery verified cleanly with zero discrepancies",
        updatedAt: now,
      };
      const nextPayments =
        existingPayIdx >= 0
          ? payments.map((p, i) => (i === existingPayIdx ? eligiblePay : p))
          : [eligiblePay, ...payments];
      writeJsonStorage(STORAGE_KEYS.PAYMENTS, nextPayments);

      pushAppNotification({
        audience: "TRADER",
        targetUserId: consignment.traderId,
        severity: "success",
        title: `Delivery Verified: ${consignment.id}`,
        message: `All quantities matched at ${input.siteName}. Payment milestone eligible.`,
        linkHref: `/trader/consignments/${consignment.id}`,
      });

      emitAppSyncEvent("suryanexa:trips-updated");
      return { receipt };
    }

    // Mismatch path -> DISCREPANCY_RAISED
    const affected = input.items
      .filter(
        (i) => i.receivedQuantity !== i.loadedQuantity || i.damagedQuantity > 0
      )
      .map((i) => ({
        productId: i.productId,
        productName: i.productName,
        expectedQty: i.loadedQuantity,
        receivedQty: i.receivedQuantity,
        damagedQty: i.damagedQuantity,
        varianceQty: i.receivedQuantity - i.loadedQuantity,
      }));

    const hasDamage = affected.some((a) => a.damagedQty > 0);
    const disc: Discrepancy = {
      id: `DISC-${consignment.id.replace(/^NX-[CM]-/, "")}`,
      consignmentId: consignment.id,
      receiptId: receipt.id,
      projectId: consignment.projectId,
      siteId: input.siteId,
      siteName: input.siteName,
      vendorName: consignment.traderBusinessName || "Assigned Vendor",
      type: hasDamage ? "DAMAGE" : "SHORTAGE",
      severity: affected.some((a) => Math.abs(a.varianceQty) >= 5)
        ? "CRITICAL"
        : "HIGH",
      status: "OPEN",
      affectedItems: affected,
      evidenceAssetIds:
        input.evidenceAssetIds ||
        (input.unloadingVideoAssetId ? [input.unloadingVideoAssetId] : []),
      thread: [
        {
          id: `dmsg-${Date.now().toString(36)}`,
          authorName: input.installerName,
          authorRole: "installer",
          message: `Unloading mismatch logged: ${affected
            .map(
              (a) =>
                `${a.productName} (${a.receivedQty}/${a.expectedQty} received, ${a.damagedQty} damaged)`
            )
            .join("; ")}`,
          createdAt: now,
        },
      ],
      createdAt: now,
      updatedAt: now,
    };

    const existingDiscs = readJsonStorage<Discrepancy[]>(
      STORAGE_KEYS.DISCREPANCIES,
      []
    );
    writeJsonStorage(STORAGE_KEYS.DISCREPANCIES, [
      disc,
      ...existingDiscs.filter((d) => d.id !== disc.id),
    ]);

    executeStateTransition({
      consignmentId: consignment.id,
      toStatus: "DISCREPANCY_RAISED",
      session,
      actorName: session.name,
      note: `Auto-flagged discrepancy ${disc.id} from receipt ${receipt.id}`,
      patch: { items: updatedItems },
    });

    const lockedPay: PaymentMilestone = {
      id:
        existingPayIdx >= 0
          ? payments[existingPayIdx].id
          : `PAY-${consignment.id.replace(/^NX-[CM]-/, "")}`,
      consignmentId: consignment.id,
      projectId: consignment.projectId,
      vendorName: consignment.traderBusinessName || "Assigned Vendor",
      amountInr: consignment.ewayBill?.invoiceValue || 0,
      status: "LOCKED",
      eligibilityReason: `Held pending resolution of ${disc.id}`,
      updatedAt: now,
    };
    const nextPayments =
      existingPayIdx >= 0
        ? payments.map((p, i) => (i === existingPayIdx ? lockedPay : p))
        : [lockedPay, ...payments];
    writeJsonStorage(STORAGE_KEYS.PAYMENTS, nextPayments);

    const existingAlerts = readJsonStorage<Alert[]>(STORAGE_KEYS.ALERTS, []);
    writeJsonStorage(STORAGE_KEYS.ALERTS, [
      {
        id: `alrt-${Date.now().toString(36)}`,
        type: "DISCREPANCY",
        severity: "HIGH",
        status: "OPEN",
        title: `Discrepancy Raised: ${consignment.id}`,
        message: `${disc.id} auto-opened during site unloading reconciliation at ${input.siteName}.`,
        entityType: "DISCREPANCY",
        entityId: disc.id,
        createdAt: now,
        updatedAt: now,
      },
      ...existingAlerts,
    ]);

    pushAppNotification({
      audience: "MANAGEMENT",
      severity: "error",
      title: `Discrepancy Auto-Raised: ${disc.id}`,
      message: `${consignment.id} reported variance at ${input.siteName}. Payment held.`,
      linkHref: `/management/discrepancies/${disc.id}`,
    });

    pushAppNotification({
      audience: "TRADER",
      targetUserId: consignment.traderId,
      severity: "error",
      title: `Delivery Discrepancy: ${consignment.id}`,
      message: `${disc.id} raised on site unload at ${input.siteName}. Check reconciliation details.`,
      linkHref: `/trader/consignments/${consignment.id}`,
    });

    appendAuditEntry({
      actorId: session.userId,
      actorName: session.name,
      actorRole: session.role,
      action: "DISCREPANCY_AUTO_RAISED",
      entityType: "DISCREPANCY",
      entityId: disc.id,
      summary: `${disc.id} created from ${receipt.id}; milestone held`,
    });

    emitAppSyncEvent("suryanexa:trips-updated");
    emitAppSyncEvent("suryanexa:alerts-updated");
    const supabase = createSupabaseClient();
    const { data: cRow } = await supabase.from("consignments").select("id").eq("consignment_number", input.consignmentId).maybeSingle();
    if (cRow?.id) {
      const { error: rpcErr } = await supabase.rpc("submit_delivery_receipt", {
        p_consignment_id: cRow.id,
        p_items: input.items.map((l) => ({
          consignment_item_id: l.productId,
          received_qty: l.receivedQuantity,
          damage_qty: l.damagedQuantity || 0,
        })),
        p_notes: input.otpVerified ? "OTP Verified" : "Submitted via Management Hub",
        p_idempotency_key: `receipt-${cRow.id}-${Date.now()}`,
      });
      if (rpcErr) throw new Error(rpcErr.message);
    }
    return { receipt, discrepancy: disc };
  },
};
