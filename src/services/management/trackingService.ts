import type { Consignment, Trip } from "@/types";
import { haversineDistanceMeters } from "@/lib/formatters";
import { requireStaffSession } from "../shared/authShared";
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
import { alertService } from "./alertService";

export const trackingService = {
  async listTrips(): Promise<Trip[]> {
    await simulateLatency(240, 420);
    if (!isBrowser()) return [];
    requireStaffSession();
    ensureManagementSeeded();
    const trips = readJsonStorage<Trip[]>(STORAGE_KEYS.TRIPS, []);
    return trips.sort((a, b) => b.lastPingAt.localeCompare(a.lastPingAt));
  },

  async getTrip(id: string): Promise<{ trip: Trip | null; consignment: Consignment | null }> {
    await simulateLatency(200, 380);
    if (!isBrowser()) return { trip: null, consignment: null };
    requireStaffSession();
    ensureManagementSeeded();
    const trips = readJsonStorage<Trip[]>(STORAGE_KEYS.TRIPS, []);
    const trip = trips.find((t) => t.id === id) || null;
    const consignment = trip
      ? readConsignmentByIdShared(trip.consignmentId)
      : null;
    return { trip, consignment };
  },

  async pushTrackingPoint(
    tripId: string,
    lat: number,
    lng: number,
    speedKmph: number
  ): Promise<Trip> {
    await simulateLatency(180, 320);
    if (!isBrowser()) throw new Error("Browser session required.");
    const session = requireStaffSession();
    ensureManagementSeeded();

    const trips = readJsonStorage<Trip[]>(STORAGE_KEYS.TRIPS, []);
    const idx = trips.findIndex((t) => t.id === tripId);
    if (idx === -1) throw new Error("Trip not found.");

    const current = trips[idx];
    const now = new Date().toISOString();
    const distMeters = haversineDistanceMeters(
      lat,
      lng,
      current.destinationLat,
      current.destinationLng
    );
    const enteredGeofence = distMeters <= current.geofenceRadiusMeters;

    const updatedCheckpoints = current.checkpoints.map((cp) => {
      if (cp.status === "REACHED") return cp;
      const cpDist = haversineDistanceMeters(lat, lng, cp.lat, cp.lng);
      if (cpDist <= 5000) {
        return { ...cp, status: "REACHED" as const, reachedAt: now };
      }
      return cp;
    });

    const nextTrip: Trip = {
      ...current,
      currentLat: lat,
      currentLng: lng,
      currentSpeedKmph: enteredGeofence ? 0 : speedKmph,
      lastPingAt: now,
      gpsLostSimulated: false,
      haltSimulatedSince: speedKmph > 2 ? undefined : current.haltSimulatedSince,
      status: enteredGeofence
        ? "ARRIVED_PENDING"
        : speedKmph <= 1
        ? "HALTED"
        : "ACTIVE",
      health: enteredGeofence ? "ON_TIME" : current.health,
      arrivalDistanceMeters: distMeters,
      arrivalInsideGeofence: enteredGeofence,
      trail: [
        ...current.trail,
        { lat, lng, timestamp: now, speedKmph },
      ].slice(-60),
      checkpoints: updatedCheckpoints,
    };

    const nextTrips = [...trips];
    nextTrips[idx] = nextTrip;
    writeJsonStorage(STORAGE_KEYS.TRIPS, nextTrips);
    emitAppSyncEvent("suryanexa:trips-updated", { tripId });

    if (enteredGeofence && current.status !== "ARRIVED_PENDING") {
      const consignment = readConsignmentByIdShared(current.consignmentId);
      if (consignment && consignment.status === "IN_TRANSIT") {
        executeStateTransition({
          consignmentId: consignment.id,
          toStatus: "ARRIVED",
          session: {
            userId: session.userId,
            role: session.role === "viewer" ? "poc" : session.role,
            name: "NEXA Geofence Engine",
          },
          actorName: "NEXA Geofence Engine",
          note: `Entered ${current.destinationSiteName} geofence (${distMeters}m)`,
          patch: { arrivalRecordedAt: now },
        });
      }
      pushAppNotification({
        audience: "MANAGEMENT",
        severity: "success",
        title: `Vehicle Arrived at Geofence: ${current.consignmentId}`,
        message: `${current.destinationSiteName} (${distMeters}m from center) awaiting unloading verification.`,
        linkHref: `/management/consignments/${current.consignmentId}`,
      });
      appendAuditEntry({
        actorId: "system-geofence",
        actorName: "NEXA Geofence Engine",
        actorRole: "system",
        action: "TRIP_GEOFENCE_ARRIVED",
        entityType: "TRIP",
        entityId: tripId,
        summary: `Vehicle entered destination geofence (${distMeters}m) at ${current.destinationSiteName}`,
      });
    }

    await alertService.evaluateTelemetryRules();
    return nextTrip;
  },
};
