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
    const res = await fetch("/api/tracking/trips", { cache: "no-store" });
    const json = await res.json();
    if (!res.ok) {
      throw new Error(json.error || "Failed to load live trips from Supabase");
    }
    const rows = (json.trips ?? []) as Array<Record<string, unknown>>;
    return rows.map((r) => {
      const cons = (Array.isArray(r.consignments) ? r.consignments[0] : r.consignments) as Record<string, unknown> | undefined;
      const pts = (r.recent_points as Array<{ lat: number; lng: number; speed_kmph: number; recorded_at: string }>) ?? [];
      const latest = pts[pts.length - 1];
      const oLat = Number(r.origin_lat ?? 25.4358);
      const oLng = Number(r.origin_lng ?? 81.8463);
      const dLat = Number(r.destination_lat ?? 25.45);
      const dLng = Number(r.destination_lng ?? 81.86);
      const dbStatus = String(r.status ?? "assigned");
      const uiStatus: Trip["status"] =
        dbStatus === "completed"
          ? "COMPLETED"
          : dbStatus === "aborted"
          ? "HALTED"
          : "ACTIVE";

      const cps = ((r.driver_checkpoints as Array<Record<string, unknown>>) ?? []).map((cp) => ({
        id: String(cp.id),
        name: String(cp.name ?? "Checkpoint"),
        district: "",
        kmFromOrigin: 0,
        lat: Number(cp.latitude ?? oLat),
        lng: Number(cp.longitude ?? oLng),
        expectedOffsetKm: 0,
        status: (cp.is_crossed ? "REACHED" : "PENDING") as "REACHED" | "PENDING",
        reachedAt: cp.crossed_at ? String(cp.crossed_at) : undefined,
      }));

      return {
        id: String(r.id),
        consignmentId: String(cons?.consignment_number ?? r.consignment_id),
        originCity: String(r.origin_name ?? "Origin"),
        originLat: oLat,
        originLng: oLng,
        destinationSiteId: String(r.vehicle_label || r.vehicle_number || r.id),
        destinationSiteName: `${r.vehicle_label ? `${r.vehicle_label} · ` : ""}${r.vehicle_number ?? "Vehicle"} → ${r.destination_name ?? "Site"}`,
        destinationLat: dLat,
        destinationLng: dLng,
        geofenceRadiusMeters: 1000,
        totalDistanceKm: 0,
        etaIso: new Date().toISOString(),
        startedAt: String(r.started_at ?? r.created_at ?? new Date().toISOString()),
        completedAt: r.completed_at ? String(r.completed_at) : undefined,
        lastPingAt: String(latest?.recorded_at ?? r.updated_at ?? r.created_at ?? new Date().toISOString()),
        currentLat: latest?.lat ?? oLat,
        currentLng: latest?.lng ?? oLng,
        currentSpeedKmph: latest?.speed_kmph ?? 0,
        health: "ON_TIME",
        status: uiStatus,
        plannedRoute: [
          [oLat, oLng],
          [dLat, dLng],
        ],
        trail: pts.map((p) => ({
          lat: p.lat,
          lng: p.lng,
          speedKmph: p.speed_kmph,
          timestamp: p.recorded_at,
        })),
        checkpoints: cps,
      } satisfies Trip;
    });
  },

  async getTrip(id: string): Promise<{ trip: Trip | null; consignment: Consignment | null }> {
    const all = await this.listTrips();
    const trip = all.find((t) => t.id === id) || null;
    return { trip, consignment: null };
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
