import type {
  InstallationStageKey,
  ReceiptLineItem,
  Site,
  StageReport,
  Trip,
} from "@/types";
import { haversineDistanceMeters } from "@/lib/formatters";
import { ForbiddenError, requireStaffPermission } from "../shared/authShared";
import {
  appendAuditEntry,
  executeStateTransition,
  readConsignmentByIdShared,
} from "../shared/consignmentCore";
import {
  emitAppSyncEvent,
  readJsonStorage,
  simulateLatency,
  STORAGE_KEYS,
  writeJsonStorage,
} from "../shared/localStore";
import { alertService } from "./alertService";
import { installationService } from "./installationService";
import { receiptService } from "./receiptService";
import { ensureManagementSeeded } from "./seedData";
import { trackingService } from "./trackingService";

function assertSimulatorEnabled() {
  if (process.env.NODE_ENV === "production") {
    throw new ForbiddenError("Field Simulator is disabled in production builds.");
  }
  return requireStaffPermission("dev:simulator");
}

export const simulationService = {
  async stepTripRoute(tripId: string): Promise<Trip> {
    await simulateLatency(120, 220);
    assertSimulatorEnabled();
    ensureManagementSeeded();

    const trips = readJsonStorage<Trip[]>(STORAGE_KEYS.TRIPS, []);
    const trip = trips.find((t) => t.id === tripId);
    if (!trip) throw new Error("Trip not found.");

    const route = trip.plannedRoute;
    if (route.length === 0) return trip;

    const currentDist = haversineDistanceMeters(
      trip.currentLat,
      trip.currentLng,
      trip.destinationLat,
      trip.destinationLng
    );

    // Move ~25% closer to destination or jump along next planned route waypoint
    const nextTarget =
      route.find((pt) => {
        const dDest = haversineDistanceMeters(
          pt[0],
          pt[1],
          trip.destinationLat,
          trip.destinationLng
        );
        return dDest < currentDist - 500;
      }) || [trip.destinationLat, trip.destinationLng];

    const stepLat = Number(
      (trip.currentLat + (nextTarget[0] - trip.currentLat) * 0.65).toFixed(5)
    );
    const stepLng = Number(
      (trip.currentLng + (nextTarget[1] - trip.currentLng) * 0.65).toFixed(5)
    );

    // Ensure consignment moves DISPATCH_APPROVED -> IN_TRANSIT when driving begins
    const consignment = readConsignmentByIdShared(trip.consignmentId);
    const session = assertSimulatorEnabled();
    if (consignment && consignment.status === "DISPATCH_APPROVED") {
      executeStateTransition({
        consignmentId: consignment.id,
        toStatus: "IN_TRANSIT",
        session,
        actorName: "Field Simulator (Driver App)",
        note: "Trip initiated from Field Simulator",
      });
    }

    return trackingService.pushTrackingPoint(tripId, stepLat, stepLng, 56);
  },

  async injectLongHalt(tripId: string): Promise<Trip> {
    await simulateLatency(180, 320);
    assertSimulatorEnabled();
    ensureManagementSeeded();

    const trips = readJsonStorage<Trip[]>(STORAGE_KEYS.TRIPS, []);
    const idx = trips.findIndex((t) => t.id === tripId);
    if (idx === -1) throw new Error("Trip not found.");

    const updated: Trip = {
      ...trips[idx],
      status: "HALTED",
      health: "ALERT",
      currentSpeedKmph: 0,
      haltSimulatedSince: new Date(Date.now() - 48 * 60 * 1000).toISOString(),
      lastPingAt: new Date().toISOString(),
    };
    const next = [...trips];
    next[idx] = updated;
    writeJsonStorage(STORAGE_KEYS.TRIPS, next);
    emitAppSyncEvent("suryanexa:trips-updated");
    await alertService.evaluateTelemetryRules();
    return updated;
  },

  async injectRouteDeviation(tripId: string): Promise<Trip> {
    await simulateLatency(180, 320);
    assertSimulatorEnabled();
    ensureManagementSeeded();

    const trips = readJsonStorage<Trip[]>(STORAGE_KEYS.TRIPS, []);
    const idx = trips.findIndex((t) => t.id === tripId);
    if (idx === -1) throw new Error("Trip not found.");

    const shiftedLat = Number((trips[idx].currentLat + 0.085).toFixed(5));
    const shiftedLng = Number((trips[idx].currentLng + 0.065).toFixed(5));

    const updated: Trip = {
      ...trips[idx],
      currentLat: shiftedLat,
      currentLng: shiftedLng,
      health: "ALERT",
      deviationKm: 11.4,
      lastPingAt: new Date().toISOString(),
      trail: [
        ...trips[idx].trail,
        {
          lat: shiftedLat,
          lng: shiftedLng,
          timestamp: new Date().toISOString(),
          speedKmph: 38,
        },
      ],
    };
    const next = [...trips];
    next[idx] = updated;
    writeJsonStorage(STORAGE_KEYS.TRIPS, next);
    emitAppSyncEvent("suryanexa:trips-updated");
    await alertService.evaluateTelemetryRules();
    return updated;
  },

  async injectGpsLost(tripId: string): Promise<Trip> {
    await simulateLatency(180, 320);
    assertSimulatorEnabled();
    ensureManagementSeeded();

    const trips = readJsonStorage<Trip[]>(STORAGE_KEYS.TRIPS, []);
    const idx = trips.findIndex((t) => t.id === tripId);
    if (idx === -1) throw new Error("Trip not found.");

    const updated: Trip = {
      ...trips[idx],
      gpsLostSimulated: true,
      health: "ALERT",
      lastPingAt: new Date(Date.now() - 32 * 60 * 1000).toISOString(),
    };
    const next = [...trips];
    next[idx] = updated;
    writeJsonStorage(STORAGE_KEYS.TRIPS, next);
    emitAppSyncEvent("suryanexa:trips-updated");
    await alertService.evaluateTelemetryRules();
    return updated;
  },

  async markCheckpointReached(tripId: string): Promise<Trip> {
    await simulateLatency(180, 320);
    assertSimulatorEnabled();
    ensureManagementSeeded();

    const trips = readJsonStorage<Trip[]>(STORAGE_KEYS.TRIPS, []);
    const trip = trips.find((t) => t.id === tripId);
    if (!trip) throw new Error("Trip not found.");

    const pendingCp = trip.checkpoints.find((c) => c.status === "PENDING");
    if (!pendingCp) {
      throw new Error("All checkpoints on this route are already reached.");
    }
    return trackingService.pushTrackingPoint(
      tripId,
      pendingCp.lat,
      pendingCp.lng,
      48
    );
  },

  async simulateArrival(params: {
    tripId: string;
    insideGeofence: boolean;
    otpCode: string;
  }): Promise<Trip> {
    await simulateLatency(260, 480);
    const session = assertSimulatorEnabled();
    ensureManagementSeeded();

    const trips = readJsonStorage<Trip[]>(STORAGE_KEYS.TRIPS, []);
    const idx = trips.findIndex((t) => t.id === params.tripId);
    if (idx === -1) throw new Error("Trip not found.");

    const trip = trips[idx];
    const arrivalLat = params.insideGeofence
      ? trip.destinationLat
      : Number((trip.destinationLat + 0.0045).toFixed(5));
    const arrivalLng = params.insideGeofence
      ? trip.destinationLng
      : Number((trip.destinationLng + 0.0045).toFixed(5));
    const distanceMeters = haversineDistanceMeters(
      arrivalLat,
      arrivalLng,
      trip.destinationLat,
      trip.destinationLng
    );

    const now = new Date().toISOString();
    const updated: Trip = {
      ...trip,
      currentLat: arrivalLat,
      currentLng: arrivalLng,
      currentSpeedKmph: 0,
      lastPingAt: now,
      status: "ARRIVED_PENDING",
      arrivalInsideGeofence: params.insideGeofence,
      arrivalDistanceMeters: distanceMeters,
      arrivalOtp: params.otpCode.trim() || "4829",
      arrivalOtpVerified: Boolean(params.otpCode.trim()),
      trail: [
        ...trip.trail,
        { lat: arrivalLat, lng: arrivalLng, timestamp: now, speedKmph: 0 },
      ],
    };

    const next = [...trips];
    next[idx] = updated;
    writeJsonStorage(STORAGE_KEYS.TRIPS, next);

    const consignment = readConsignmentByIdShared(trip.consignmentId);
    if (
      consignment &&
      (consignment.status === "IN_TRANSIT" ||
        consignment.status === "DISPATCH_APPROVED")
    ) {
      if (consignment.status === "DISPATCH_APPROVED") {
        executeStateTransition({
          consignmentId: consignment.id,
          toStatus: "IN_TRANSIT",
          session,
          actorName: "Field Simulator",
          note: "Transit started prior to simulated arrival",
        });
      }
      executeStateTransition({
        consignmentId: consignment.id,
        toStatus: "ARRIVED",
        session,
        actorName: "Field Simulator (Installer OTP Check-in)",
        note: `Arrival ${
          params.insideGeofence ? "inside" : "outside"
        } geofence (${distanceMeters}m) · OTP ${updated.arrivalOtp}`,
        patch: { arrivalRecordedAt: now },
      });
    }

    appendAuditEntry({
      actorId: session.userId,
      actorName: session.name,
      actorRole: session.role,
      action: "SIMULATED_SITE_ARRIVAL",
      entityType: "TRIP",
      entityId: updated.id,
      summary: `Simulated arrival for ${updated.consignmentId} (${distanceMeters}m from geofence center)`,
    });
    emitAppSyncEvent("suryanexa:trips-updated");
    return updated;
  },

  async simulateUnloadingReceipt(input: {
    consignmentId: string;
    items: ReceiptLineItem[];
    unloadingVideoAssetId?: string;
    otpCode: string;
  }) {
    assertSimulatorEnabled();
    const consignment = readConsignmentByIdShared(input.consignmentId);
    if (!consignment) throw new Error("Consignment not found.");
    const sites = readJsonStorage<Site[]>(STORAGE_KEYS.SITES, []);
    const site =
      sites.find((s) => s.id === consignment.siteId) || sites[0];
    const trips = readJsonStorage<Trip[]>(STORAGE_KEYS.TRIPS, []);
    const trip = trips.find((t) => t.consignmentId === input.consignmentId);

    return receiptService.submitAndReconcile({
      consignmentId: consignment.id,
      siteId: site?.id || "site-prayagraj-naini",
      siteName: site?.name || consignment.siteName || "UPEDA Field Site",
      installerId: site?.installerId || "inst-sangam-01",
      installerName: site?.installerName || "Sangam Grid Engineers",
      arrivalTime: consignment.arrivalRecordedAt || new Date().toISOString(),
      distanceFromGeofenceMeters: trip?.arrivalDistanceMeters ?? 65,
      insideGeofence: trip?.arrivalInsideGeofence ?? true,
      otpCode: input.otpCode || trip?.arrivalOtp || "4829",
      otpVerified: true,
      unloadingVideoAssetId:
        input.unloadingVideoAssetId || "seed-unloading-sim",
      items: input.items,
      allowSimulatorBypass: true,
    });
  },

  async simulateStageReport(input: {
    siteId: string;
    stage: InstallationStageKey;
    summary: string;
    workersCount: number;
    polesCompletedToday: number;
  }): Promise<StageReport> {
    assertSimulatorEnabled();
    const sites = readJsonStorage<Site[]>(STORAGE_KEYS.SITES, []);
    const site = sites.find((s) => s.id === input.siteId);
    if (!site) throw new Error("Site not found.");

    return installationService.submitStageReport({
      siteId: site.id,
      stage: input.stage,
      installerId: site.installerId || "inst-sangam-01",
      installerName: site.installerName || "Sangam Grid Engineers",
      reportDate: new Date().toISOString().slice(0, 10),
      summary: input.summary,
      workersCount: input.workersCount,
      polesCompletedToday: input.polesCompletedToday,
      checklist: [
        { key: "field_spec", label: "Site work adheres to MNRE/UPEDA drawing", checked: true },
        { key: "safety_ppe", label: "Crew PPE & trench barricading verified", checked: true },
      ],
      mediaAssets: [
        {
          assetId: `seed-stage-sim-${Date.now().toString(36)}`,
          kind: "photo",
          caption: `Simulated field capture (${input.stage})`,
          capturedAt: new Date().toISOString(),
          latitude: site.latitude,
          longitude: site.longitude,
          distanceFromSiteMeters: 42,
          isSimulated: true,
        },
      ],
      allowSimulatorBypass: true,
    });
  },
};
