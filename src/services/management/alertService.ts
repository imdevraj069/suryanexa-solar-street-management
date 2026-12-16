import type {
  Alert,
  SlaConfig,
  Trip,
} from "@/types";
import { getEwayValidityStatus } from "@/lib/validators";
import { requireStaffPermission, requireStaffSession } from "../shared/authShared";
import {
  appendAuditEntry,
  pushAppNotification,
  readAllConsignmentsRaw,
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

export const alertService = {
  async list(): Promise<Alert[]> {
    await simulateLatency(220, 400);
    if (!isBrowser()) return [];
    requireStaffSession();
    ensureManagementSeeded();
    const alerts = readJsonStorage<Alert[]>(STORAGE_KEYS.ALERTS, []);
    return alerts.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  },

  async acknowledge(alertId: string, note?: string): Promise<Alert> {
    await simulateLatency(260, 460);
    if (!isBrowser()) throw new Error("Browser session required.");
    const session = requireStaffPermission("tracking:manage_alerts");
    ensureManagementSeeded();

    const alerts = readJsonStorage<Alert[]>(STORAGE_KEYS.ALERTS, []);
    const idx = alerts.findIndex((a) => a.id === alertId);
    if (idx === -1) throw new Error("Alert not found.");

    const now = new Date().toISOString();
    const updated: Alert = {
      ...alerts[idx],
      status: "ACKNOWLEDGED",
      acknowledgedBy: session.name,
      acknowledgedAt: now,
      note: note?.trim() || alerts[idx].note,
      updatedAt: now,
    };
    const next = [...alerts];
    next[idx] = updated;
    writeJsonStorage(STORAGE_KEYS.ALERTS, next);
    emitAppSyncEvent("suryanexa:alerts-updated");

    appendAuditEntry({
      actorId: session.userId,
      actorName: session.name,
      actorRole: session.role,
      action: "ALERT_ACKNOWLEDGED",
      entityType: updated.entityType,
      entityId: updated.entityId,
      summary: `Acknowledged ${updated.type} alert (${updated.title})`,
    });

    return updated;
  },

  async resolve(alertId: string, note?: string): Promise<Alert> {
    await simulateLatency(260, 460);
    if (!isBrowser()) throw new Error("Browser session required.");
    const session = requireStaffPermission("tracking:manage_alerts");
    ensureManagementSeeded();

    const alerts = readJsonStorage<Alert[]>(STORAGE_KEYS.ALERTS, []);
    const idx = alerts.findIndex((a) => a.id === alertId);
    if (idx === -1) throw new Error("Alert not found.");

    const now = new Date().toISOString();
    const updated: Alert = {
      ...alerts[idx],
      status: "RESOLVED",
      resolvedBy: session.name,
      resolvedAt: now,
      note: note?.trim() || alerts[idx].note,
      updatedAt: now,
    };
    const next = [...alerts];
    next[idx] = updated;
    writeJsonStorage(STORAGE_KEYS.ALERTS, next);
    emitAppSyncEvent("suryanexa:alerts-updated");

    appendAuditEntry({
      actorId: session.userId,
      actorName: session.name,
      actorRole: session.role,
      action: "ALERT_RESOLVED",
      entityType: updated.entityType,
      entityId: updated.entityId,
      summary: `Resolved ${updated.type} alert (${updated.title})`,
    });

    return updated;
  },

  /**
   * Evaluates active trips & queue consignments against SLA rules, deduplicating open alerts.
   */
  async evaluateTelemetryRules(): Promise<Alert[]> {
    if (!isBrowser()) return [];
    ensureManagementSeeded();

    const sla = readJsonStorage<SlaConfig>(
      STORAGE_KEYS.SLA_CONFIG,
      DEFAULT_SLA_CONFIG
    );
    const alerts = readJsonStorage<Alert[]>(STORAGE_KEYS.ALERTS, []);
    const trips = readJsonStorage<Trip[]>(STORAGE_KEYS.TRIPS, []);
    const consignments = readAllConsignmentsRaw();

    const now = Date.now();
    const nowIso = new Date(now).toISOString();
    const added: Alert[] = [];

    const hasOpenOrAck = (type: Alert["type"], entityId: string) =>
      alerts.some(
        (a) =>
          a.type === type &&
          a.entityId === entityId &&
          a.status !== "RESOLVED"
      ) || added.some((a) => a.type === type && a.entityId === entityId);

    for (const trip of trips) {
      if (trip.status === "COMPLETED") continue;

      if (trip.haltSimulatedSince) {
        const haltMins =
          (now - new Date(trip.haltSimulatedSince).getTime()) / 60000;
        if (
          haltMins >= sla.haltThresholdMinutes &&
          !hasOpenOrAck("LONG_HALT", trip.id)
        ) {
          added.push({
            id: `alrt-${Date.now().toString(36)}-${Math.random()
              .toString(36)
              .slice(2, 5)}`,
            type: "LONG_HALT",
            severity: "HIGH",
            status: "OPEN",
            title: `Long Halt (${Math.round(haltMins)}m)`,
            message: `${trip.consignmentId} halted longer than ${sla.haltThresholdMinutes}m threshold.`,
            entityType: "TRIP",
            entityId: trip.id,
            createdAt: nowIso,
            updatedAt: nowIso,
          });
        }
      }

      if (
        (trip.deviationKm || 0) >= sla.routeDeviationKm &&
        !hasOpenOrAck("ROUTE_DEVIATION", trip.id)
      ) {
        added.push({
          id: `alrt-${Date.now().toString(36)}-${Math.random()
            .toString(36)
            .slice(2, 5)}`,
          type: "ROUTE_DEVIATION",
          severity: "CRITICAL",
          status: "OPEN",
          title: `Route Deviation (${trip.deviationKm?.toFixed(1)} km)`,
          message: `${trip.consignmentId} off planned corridor by ${trip.deviationKm?.toFixed(
            1
          )} km (max ${sla.routeDeviationKm} km).`,
          entityType: "TRIP",
          entityId: trip.id,
          createdAt: nowIso,
          updatedAt: nowIso,
        });
      }

      const pingAgeMins = (now - new Date(trip.lastPingAt).getTime()) / 60000;
      if (
        (trip.gpsLostSimulated || pingAgeMins >= sla.gpsLostMinutes) &&
        !hasOpenOrAck("GPS_LOST", trip.id)
      ) {
        added.push({
          id: `alrt-${Date.now().toString(36)}-${Math.random()
            .toString(36)
            .slice(2, 5)}`,
          type: "GPS_LOST",
          severity: "MEDIUM",
          status: "OPEN",
          title: "GPS Telemetry Lost",
          message: `No GPS heartbeat received on ${trip.consignmentId} for >${sla.gpsLostMinutes}m.`,
          entityType: "TRIP",
          entityId: trip.id,
          createdAt: nowIso,
          updatedAt: nowIso,
        });
      }

      if (
        now > new Date(trip.etaIso).getTime() &&
        trip.status === "ACTIVE" &&
        !hasOpenOrAck("DELAY_TAT", trip.id)
      ) {
        added.push({
          id: `alrt-${Date.now().toString(36)}-${Math.random()
            .toString(36)
            .slice(2, 5)}`,
          type: "DELAY_TAT",
          severity: "HIGH",
          status: "OPEN",
          title: "TAT / ETA Delay",
          message: `${trip.consignmentId} exceeded scheduled ETA (${trip.destinationSiteName}).`,
          entityType: "TRIP",
          entityId: trip.id,
          createdAt: nowIso,
          updatedAt: nowIso,
        });
      }
    }

    for (const c of consignments) {
      if (
        c.status === "LOADED_PENDING_VERIFICATION" &&
        c.submittedAt &&
        (now - new Date(c.submittedAt).getTime()) / 3600000 >=
          sla.verificationRoseHours &&
        !hasOpenOrAck("OVERDUE_VERIFICATION", c.id)
      ) {
        added.push({
          id: `alrt-${Date.now().toString(36)}-${Math.random()
            .toString(36)
            .slice(2, 5)}`,
          type: "OVERDUE_VERIFICATION",
          severity: "CRITICAL",
          status: "OPEN",
          title: `Overdue Verification (>${sla.verificationRoseHours}h)`,
          message: `${c.id} has breached verification SLA.`,
          entityType: "CONSIGNMENT",
          entityId: c.id,
          createdAt: nowIso,
          updatedAt: nowIso,
        });
      }

      if (
        (c.status === "LOADED_PENDING_VERIFICATION" ||
          c.status === "DISPATCH_APPROVED" ||
          c.status === "IN_TRANSIT") &&
        c.ewayBill?.validityDate
      ) {
        const ewb = getEwayValidityStatus(c.ewayBill.validityDate);
        const ewbWindowHours = sla.ewayExpiringWarningHours ?? 24;
        const withinWarningWindow =
          ewb.isExpired ||
          (typeof ewb.hoursRemaining === "number" &&
            ewb.hoursRemaining <= ewbWindowHours);
        if (withinWarningWindow && !hasOpenOrAck("EWAY_EXPIRING", c.id)) {
          added.push({
            id: `alrt-${Date.now().toString(36)}-${Math.random()
              .toString(36)
              .slice(2, 5)}`,
            type: "EWAY_EXPIRING",
            severity: ewb.isExpired ? "CRITICAL" : "HIGH",
            status: "OPEN",
            title: ewb.isExpired
              ? "E-Way Bill Expired"
              : `E-Way Expiring <${ewbWindowHours}h`,
            message: `${c.id} EWB #${c.ewayBill.ewayBillNumber || "N/A"} requires immediate clearance.`,
            entityType: "CONSIGNMENT",
            entityId: c.id,
            createdAt: nowIso,
            updatedAt: nowIso,
          });
        }
      }
    }

    if (added.length > 0) {
      const merged = [...added, ...alerts];
      writeJsonStorage(STORAGE_KEYS.ALERTS, merged);
      emitAppSyncEvent("suryanexa:alerts-updated");
      added.forEach((alrt) => {
        pushAppNotification({
          audience: "MANAGEMENT",
          severity: alrt.severity === "CRITICAL" ? "error" : "warning",
          title: alrt.title,
          message: alrt.message,
          linkHref:
            alrt.entityType === "TRIP"
              ? "/management/tracking"
              : `/management/consignments/${alrt.entityId}`,
        });
      });
      return merged;
    }

    return alerts;
  },
};
