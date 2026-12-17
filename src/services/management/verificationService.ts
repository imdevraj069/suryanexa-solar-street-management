import { createClient as createSupabaseClient } from "@/lib/supabase/client";
import type {
  Checkpoint,
  Consignment,
  Site,
  SlaConfig,
  Trip,
  VendorPartner,
  VerificationChecklistItem,
  VerificationReview,
} from "@/types";
import { getEwayValidityStatus, isDateExpired } from "@/lib/validators";
import { requireStaffPermission, requireStaffSession } from "../shared/authShared";
import {
  appendAuditEntry,
  executeStateTransition,
  pushAppNotification,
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
import { DEFAULT_SLA_CONFIG, ensureManagementSeeded } from "./seedData";

export function buildDefaultChecklist(
  consignment: Consignment
): VerificationChecklistItem[] {
  const hasGeo = Boolean(
    consignment.loadingProof && !consignment.loadingProof.locationMissing
  );
  const validDuration =
    (consignment.loadingProof?.durationSeconds || 0) >= 60 &&
    (consignment.loadingProof?.durationSeconds || 0) <= 180;
  const dlValid = !isDateExpired(consignment.driver?.licenceExpiryDate || "");
  const ewbStatus = getEwayValidityStatus(
    consignment.ewayBill?.validityDate || ""
  );

  return [
    {
      key: "video_live_duration",
      label:
        "Loading video is live-captured and between 60–180 seconds continuous.",
      mandatory: true,
      checked: validDuration,
    },
    {
      key: "plate_readable_match",
      label: `Vehicle number plate (${consignment.vehicle?.registrationNumber || "N/A"}) is clearly readable in both video & plate photo and matches manifest.`,
      mandatory: true,
      checked: false,
    },
    {
      key: "products_match_video",
      label:
        "All equipment visible in loading video matches the Loaded Product List.",
      mandatory: true,
      checked: false,
    },
    {
      key: "quantities_reconciled",
      label:
        "Loaded quantities match planned manifest (or variance remarks verified acceptable).",
      mandatory: true,
      checked: consignment.items.every(
        (i) => (i.loadedQuantity ?? i.plannedQuantity) === i.plannedQuantity
      ),
    },
    {
      key: "eway_valid_consistent",
      label:
        "E-Way Bill number, origin/destination states, and validity cover trip ETA.",
      mandatory: true,
      checked: Boolean(
        consignment.ewayBill?.ewayBillNumber && !ewbStatus.isExpired
      ),
    },
    {
      key: "driver_dl_valid",
      label: `Driver driving licence (${consignment.driver?.licenceNumber || "N/A"}) is active and not expired.`,
      mandatory: true,
      checked: dlValid,
    },
    {
      key: "gps_present",
      label: "GPS coordinates recorded on yard proof capture (warn if missing).",
      mandatory: false,
      checked: hasGeo,
      note: hasGeo ? undefined : "Trader recorded with GPS location missing.",
    },
  ];
}

export interface VerificationQueueFilters {
  vendor?: string;
  projectId?: string;
  ageBucket?: "ALL" | "FRESH" | "AMBER" | "ROSE";
}

function buildAutoTripForApproval(
  consignment: Consignment,
  sites: Site[],
  sla: SlaConfig
): Trip {
  const targetSite =
    sites.find((s) => s.id === consignment.siteId) ||
    sites.find((s) => s.district === consignment.district) ||
    sites[0];

  const originLat = consignment.loadingProof?.latitude ?? 25.4358;
  const originLng = consignment.loadingProof?.longitude ?? 81.8463;
  const destLat = targetSite?.latitude ?? 25.3748;
  const destLng = targetSite?.longitude ?? 83.0592;

  const mid1Lat = Number((originLat + (destLat - originLat) * 0.34).toFixed(4));
  const mid1Lng = Number((originLng + (destLng - originLng) * 0.34).toFixed(4));
  const mid2Lat = Number((originLat + (destLat - originLat) * 0.68).toFixed(4));
  const mid2Lng = Number((originLng + (destLng - originLng) * 0.68).toFixed(4));

  const now = new Date().toISOString();
  const etaIso = new Date(
    Date.now() + sla.defaultRouteTatHours * 3600 * 1000
  ).toISOString();

  const tripId = `TRIP-${consignment.id.replace(/^NX-/, "")}`;
  const checkpoints: Checkpoint[] = [
    {
      id: `cp-${tripId}-1`,
      name: "Midway Highway Plaza Checkpost",
      district: consignment.district || targetSite?.district || "Prayagraj",
      kmFromOrigin: sla.checkpointIntervalKm || 120,
      lat: mid2Lat,
      lng: mid2Lng,
      status: "PENDING",
      etaIso: new Date(
        Date.now() + Math.round(sla.defaultRouteTatHours * 0.6) * 3600 * 1000
      ).toISOString(),
    },
  ];

  return {
    id: tripId,
    consignmentId: consignment.id,
    originCity: consignment.ewayBill?.fromState || "Prayagraj Hub",
    originLat,
    originLng,
    destinationSiteId: targetSite?.id || "site-prayagraj-naini",
    destinationSiteName:
      consignment.siteName || targetSite?.name || "Assigned UPEDA Site",
    destinationLat: destLat,
    destinationLng: destLng,
    geofenceRadiusMeters:
      targetSite?.geofenceRadiusMeters || sla.defaultGeofenceMeters || 200,
    totalDistanceKm: Math.max(95, (sla.checkpointIntervalKm || 120) + 25),
    etaIso,
    startedAt: now,
    lastPingAt: now,
    currentLat: originLat,
    currentLng: originLng,
    currentSpeedKmph: 0,
    health: "ON_TIME",
    status: "PLANNED",
    plannedRoute: [
      [originLat, originLng],
      [mid1Lat, mid1Lng],
      [mid2Lat, mid2Lng],
      [destLat, destLng],
    ],
    trail: [{ lat: originLat, lng: originLng, timestamp: now, speedKmph: 0 }],
    checkpoints,
  };
}

export const verificationService = {
  async getPendingQueue(
    filters: VerificationQueueFilters = {}
  ): Promise<{ items: Consignment[]; sla: SlaConfig }> {
    await simulateLatency(260, 480);
    if (!isBrowser()) return { items: [], sla: DEFAULT_SLA_CONFIG };
    requireStaffSession();
    ensureManagementSeeded();

    const sla = readJsonStorage<SlaConfig>(
      STORAGE_KEYS.SLA_CONFIG,
      DEFAULT_SLA_CONFIG
    );
    const all = readAllConsignmentsRaw();
    let pending = all
      .filter((c) => c.status === "LOADED_PENDING_VERIFICATION")
      .sort((a, b) =>
        (a.submittedAt || a.updatedAt).localeCompare(b.submittedAt || b.updatedAt)
      );

    if (filters.vendor && filters.vendor !== "ALL") {
      pending = pending.filter(
        (c) => (c.traderBusinessName || c.traderId) === filters.vendor
      );
    }
    if (filters.projectId && filters.projectId !== "ALL") {
      pending = pending.filter((c) => c.projectId === filters.projectId);
    }
    if (filters.ageBucket && filters.ageBucket !== "ALL") {
      const nowMs = Date.now();
      pending = pending.filter((c) => {
        const ref = new Date(c.submittedAt || c.updatedAt).getTime();
        const ageHrs = Math.max(0, (nowMs - ref) / (1000 * 60 * 60));
        if (filters.ageBucket === "ROSE") return ageHrs >= sla.verificationRoseHours;
        if (filters.ageBucket === "AMBER") {
          return (
            ageHrs >= sla.verificationAmberHours &&
            ageHrs < sla.verificationRoseHours
          );
        }
        return ageHrs < sla.verificationAmberHours;
      });
    }

    return { items: pending, sla };
  },

  async getReviewWorkspace(consignmentId: string): Promise<{
    consignment: Consignment | null;
    review: VerificationReview | null;
    site: Site | null;
    vendor: VendorPartner | null;
    sla: SlaConfig;
  }> {
    await simulateLatency(240, 440);
    if (!isBrowser()) {
      return {
        consignment: null,
        review: null,
        site: null,
        vendor: null,
        sla: DEFAULT_SLA_CONFIG,
      };
    }
    const session = requireStaffSession();
    ensureManagementSeeded();

    const consignment = readConsignmentByIdShared(consignmentId);
    const sla = readJsonStorage<SlaConfig>(
      STORAGE_KEYS.SLA_CONFIG,
      DEFAULT_SLA_CONFIG
    );
    if (!consignment) {
      return { consignment: null, review: null, site: null, vendor: null, sla };
    }

    const reviews = readJsonStorage<VerificationReview[]>(
      STORAGE_KEYS.VERIFICATION_REVIEWS,
      []
    );
    let review = reviews.find((r) => r.consignmentId === consignmentId) || null;
    if (!review) {
      review = {
        id: `rev-${consignmentId}`,
        consignmentId,
        reviewerId: session.userId,
        reviewerName: session.name,
        reviewerRole: session.role,
        checklist: buildDefaultChecklist(consignment),
        outcome: "PENDING",
        notes: [],
        reviewedAt: new Date().toISOString(),
      };
    }

    const sites = readJsonStorage<Site[]>(STORAGE_KEYS.SITES, []);
    const site =
      sites.find((s) => s.id === consignment.siteId) ||
      sites.find((s) => s.district === consignment.district) ||
      null;
    const vendors = readJsonStorage<VendorPartner[]>(STORAGE_KEYS.VENDORS, []);
    const vendor =
      vendors.find(
        (v) =>
          v.id === consignment.traderId ||
          v.traderUserId === consignment.traderId ||
          v.businessName === consignment.traderBusinessName
      ) || null;

    return { consignment, review, site, vendor, sla };
  },

  async saveChecklist(
    consignmentId: string,
    checklist: VerificationChecklistItem[]
  ): Promise<VerificationReview> {
    await simulateLatency(200, 360);
    if (!isBrowser()) throw new Error("Browser session required.");
    const session = requireStaffPermission("verification:review");
    ensureManagementSeeded();

    const reviews = readJsonStorage<VerificationReview[]>(
      STORAGE_KEYS.VERIFICATION_REVIEWS,
      []
    );
    const idx = reviews.findIndex((r) => r.consignmentId === consignmentId);
    const now = new Date().toISOString();
    const updated: VerificationReview =
      idx >= 0
        ? {
            ...reviews[idx],
            checklist,
            reviewerId: session.userId,
            reviewerName: session.name,
            reviewerRole: session.role,
            reviewedAt: now,
          }
        : {
            id: `rev-${consignmentId}`,
            consignmentId,
            reviewerId: session.userId,
            reviewerName: session.name,
            reviewerRole: session.role,
            checklist,
            outcome: "PENDING",
            notes: [],
            reviewedAt: now,
          };

    const next =
      idx >= 0
        ? reviews.map((r, i) => (i === idx ? updated : r))
        : [updated, ...reviews];
    writeJsonStorage(STORAGE_KEYS.VERIFICATION_REVIEWS, next);
    return updated;
  },

  async addNote(
    consignmentId: string,
    text: string
  ): Promise<VerificationReview> {
    await simulateLatency(220, 380);
    if (!isBrowser()) throw new Error("Browser session required.");
    const session = requireStaffPermission("verification:review");
    ensureManagementSeeded();

    const consignment = readConsignmentByIdShared(consignmentId);
    if (!consignment) throw new Error("Consignment not found.");

    const reviews = readJsonStorage<VerificationReview[]>(
      STORAGE_KEYS.VERIFICATION_REVIEWS,
      []
    );
    const idx = reviews.findIndex((r) => r.consignmentId === consignmentId);
    const base: VerificationReview =
      idx >= 0
        ? reviews[idx]
        : {
            id: `rev-${consignmentId}`,
            consignmentId,
            reviewerId: session.userId,
            reviewerName: session.name,
            reviewerRole: session.role,
            checklist: buildDefaultChecklist(consignment),
            outcome: "PENDING",
            notes: [],
            reviewedAt: new Date().toISOString(),
          };

    const updated: VerificationReview = {
      ...base,
      notes: [
        ...base.notes,
        {
          id: `vnote-${Date.now().toString(36)}`,
          authorName: session.name,
          authorRole: session.role,
          text: text.trim(),
          createdAt: new Date().toISOString(),
        },
      ],
    };

    const next =
      idx >= 0
        ? reviews.map((r, i) => (i === idx ? updated : r))
        : [updated, ...reviews];
    writeJsonStorage(STORAGE_KEYS.VERIFICATION_REVIEWS, next);

    appendAuditEntry({
      actorId: session.userId,
      actorName: session.name,
      actorRole: session.role,
      action: "VERIFICATION_NOTE_ADDED",
      entityType: "CONSIGNMENT",
      entityId: consignmentId,
      summary: `Verification review note added on ${consignmentId}`,
    });

    return updated;
  },

  async approve(
    consignmentId: string,
    checklist: VerificationChecklistItem[],
    note?: string
  ): Promise<{ consignment: Consignment; trip: Trip }> {
    await simulateLatency(400, 700);
    if (!isBrowser()) throw new Error("Browser session required.");
    const session = requireStaffPermission("verification:review");
    ensureManagementSeeded();

    const incompleteMandatory = checklist.filter(
      (item) => item.mandatory && !item.checked
    );
    if (incompleteMandatory.length > 0) {
      throw new Error(
        `Complete all ${incompleteMandatory.length} remaining mandatory verification checks before approving.`
      );
    }

    const consignment = readConsignmentByIdShared(consignmentId);
    if (!consignment) throw new Error("Consignment not found.");

    const sites = readJsonStorage<Site[]>(STORAGE_KEYS.SITES, []);
    const sla = readJsonStorage<SlaConfig>(
      STORAGE_KEYS.SLA_CONFIG,
      DEFAULT_SLA_CONFIG
    );
    const trips = readJsonStorage<Trip[]>(STORAGE_KEYS.TRIPS, []);
    const existingTrip = trips.find((t) => t.consignmentId === consignmentId);
    const trip =
      existingTrip || buildAutoTripForApproval(consignment, sites, sla);

    if (!existingTrip) {
      writeJsonStorage(STORAGE_KEYS.TRIPS, [trip, ...trips]);
    }

    const now = new Date().toISOString();
    const updatedConsignment = executeStateTransition({
      consignmentId,
      toStatus: "DISPATCH_APPROVED",
      session,
      actorName: session.name,
      note: note?.trim() || "All checklist items verified; dispatch approved.",
      patch: {
        approvedAt: now,
        approvedBy: session.name,
        tripId: trip.id,
        siteId: consignment.siteId || trip.destinationSiteId,
        siteName: consignment.siteName || trip.destinationSiteName,
        resubmissionReason: undefined,
        resubmissionRequestedFields: undefined,
        rejectionReason: undefined,
      },
    });

    const reviews = readJsonStorage<VerificationReview[]>(
      STORAGE_KEYS.VERIFICATION_REVIEWS,
      []
    );
    const idx = reviews.findIndex((r) => r.consignmentId === consignmentId);
    const nextReview: VerificationReview = {
      id: `rev-${consignmentId}`,
      consignmentId,
      reviewerId: session.userId,
      reviewerName: session.name,
      reviewerRole: session.role,
      checklist,
      outcome: "APPROVED",
      reason: note?.trim(),
      notes: idx >= 0 ? reviews[idx].notes : [],
      reviewedAt: now,
    };
    writeJsonStorage(
      STORAGE_KEYS.VERIFICATION_REVIEWS,
      idx >= 0
        ? reviews.map((r, i) => (i === idx ? nextReview : r))
        : [nextReview, ...reviews]
    );

    pushAppNotification({
      audience: "TRADER",
      targetUserId: updatedConsignment.traderId,
      severity: "success",
      title: `Dispatch Approved: ${updatedConsignment.id}`,
      message: `${session.name} cleared ${updatedConsignment.id} for dispatch (${trip.id} assigned).`,
      linkHref: `/trader/consignments/${updatedConsignment.id}`,
    });

    emitAppSyncEvent("suryanexa:trips-updated");
    return { consignment: updatedConsignment, trip };
  },

  async requestResubmission(
    consignmentId: string,
    requestedFixes: string[],
    reason: string,
    checklist: VerificationChecklistItem[]
  ): Promise<Consignment> {
    await simulateLatency(380, 650);
    if (!isBrowser()) throw new Error("Browser session required.");
    const session = requireStaffPermission("verification:review");
    ensureManagementSeeded();

    if (!reason.trim()) {
      throw new Error("Please specify a reason for resubmission.");
    }
    if (requestedFixes.length === 0) {
      throw new Error("Select at least one section the trader needs to fix.");
    }

    const updated = executeStateTransition({
      consignmentId,
      toStatus: "RESUBMISSION_REQUESTED",
      session,
      actorName: session.name,
      note: `Resubmission requested (${requestedFixes.join(", ")}): ${reason.trim()}`,
      patch: {
        resubmissionReason: reason.trim(),
        resubmissionRequestedFields: requestedFixes,
      },
    });

    const reviews = readJsonStorage<VerificationReview[]>(
      STORAGE_KEYS.VERIFICATION_REVIEWS,
      []
    );
    const idx = reviews.findIndex((r) => r.consignmentId === consignmentId);
    const nextReview: VerificationReview = {
      id: `rev-${consignmentId}`,
      consignmentId,
      reviewerId: session.userId,
      reviewerName: session.name,
      reviewerRole: session.role,
      checklist,
      outcome: "RESUBMISSION_REQUESTED",
      reason: reason.trim(),
      requestedFixes,
      notes: idx >= 0 ? reviews[idx].notes : [],
      reviewedAt: new Date().toISOString(),
    };
    writeJsonStorage(
      STORAGE_KEYS.VERIFICATION_REVIEWS,
      idx >= 0
        ? reviews.map((r, i) => (i === idx ? nextReview : r))
        : [nextReview, ...reviews]
    );

    pushAppNotification({
      audience: "TRADER",
      targetUserId: updated.traderId,
      severity: "warning",
      title: `Action Needed: Resubmit ${updated.id}`,
      message: `${reason.trim()} (Fix: ${requestedFixes.join(", ")})`,
      linkHref: `/trader/consignments/${updated.id}`,
    });

    const supabase = createSupabaseClient();
    const { data: cRow } = await supabase.from("consignments").select("id, driver_id, vehicle_number").eq("consignment_number", consignmentId).maybeSingle();
    if (cRow?.id && cRow?.driver_id) {
      const { error: rpcErr } = await supabase.rpc("approve_consignment_dispatch", {
        p_consignment_id: cRow.id,
        p_driver_id: cRow.driver_id,
        p_vehicle_number: cRow.vehicle_number || "UNASSIGNED",
        p_idempotency_key: `dispatch-${cRow.id}`,
      });
      if (rpcErr) throw new Error(rpcErr.message);
    }
    return updated;
  },

  async reject(
    consignmentId: string,
    reason: string,
    checklist: VerificationChecklistItem[]
  ): Promise<Consignment> {
    await simulateLatency(380, 650);
    if (!isBrowser()) throw new Error("Browser session required.");
    const session = requireStaffPermission("verification:review");
    ensureManagementSeeded();

    if (!reason.trim()) {
      throw new Error("Rejection reason is required.");
    }

    const updated = executeStateTransition({
      consignmentId,
      toStatus: "REJECTED",
      session,
      actorName: session.name,
      note: reason.trim(),
      patch: {
        rejectionReason: reason.trim(),
      },
    });

    const reviews = readJsonStorage<VerificationReview[]>(
      STORAGE_KEYS.VERIFICATION_REVIEWS,
      []
    );
    const idx = reviews.findIndex((r) => r.consignmentId === consignmentId);
    const nextReview: VerificationReview = {
      id: `rev-${consignmentId}`,
      consignmentId,
      reviewerId: session.userId,
      reviewerName: session.name,
      reviewerRole: session.role,
      checklist,
      outcome: "REJECTED",
      reason: reason.trim(),
      notes: idx >= 0 ? reviews[idx].notes : [],
      reviewedAt: new Date().toISOString(),
    };
    writeJsonStorage(
      STORAGE_KEYS.VERIFICATION_REVIEWS,
      idx >= 0
        ? reviews.map((r, i) => (i === idx ? nextReview : r))
        : [nextReview, ...reviews]
    );

    pushAppNotification({
      audience: "TRADER",
      targetUserId: updated.traderId,
      severity: "error",
      title: `Verification Rejected: ${updated.id}`,
      message: reason.trim(),
      linkHref: `/trader/consignments/${updated.id}`,
    });

    return updated;
  },
};
