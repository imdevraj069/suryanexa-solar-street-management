import type {
  Alert,
  AuditLogEntry,
  Consignment,
  Discrepancy,
  InstallationStageKey,
  Project,
  Site,
  SlaConfig,
  Trip,
} from "@/types";
import { requireStaffSession } from "../shared/authShared";
import { readAllConsignmentsRaw } from "../shared/consignmentCore";
import {
  isBrowser,
  readJsonStorage,
  simulateLatency,
  STORAGE_KEYS,
} from "../shared/localStore";
import { partnerService, type VendorScorecard } from "./partnerService";
import { DEFAULT_SLA_CONFIG, ensureManagementSeeded } from "./seedData";

export interface ManagementDashboardSnapshot {
  kpis: {
    awaitingVerification: number;
    inTransit: number;
    arrivingToday: number;
    openDiscrepancies: number;
    delayedPastTat: number;
    totalSites: number;
    handoverCompleteSites: number;
  };
  pipelineFunnel: Array<{
    stage: string;
    count: number;
    color: string;
  }>;
  sitesByStage: Array<{
    stage: InstallationStageKey;
    label: string;
    count: number;
  }>;
  recentAlerts: Alert[];
  overdueVerifications: Consignment[];
  expiringEwayConsignments: Consignment[];
  haltedTrips: Trip[];
  activeTrips: Trip[];
  projects: Project[];
  sla: SlaConfig;
}

export type PrebuiltReportType =
  | "CONSIGNMENT_REGISTER"
  | "DELAYED_SHIPMENTS"
  | "DISCREPANCY_SUMMARY"
  | "VENDOR_SCORECARDS"
  | "INSTALLATION_PROGRESS"
  | "AUDIT_LOG";

export interface ReportFilterOptions {
  projectId?: string;
  fromDate?: string;
  toDate?: string;
}

export const reportService = {
  async getDashboardSnapshot(): Promise<ManagementDashboardSnapshot> {
    await simulateLatency(240, 420);
    if (!isBrowser()) {
      return {
        kpis: {
          awaitingVerification: 0,
          inTransit: 0,
          arrivingToday: 0,
          openDiscrepancies: 0,
          delayedPastTat: 0,
          totalSites: 0,
          handoverCompleteSites: 0,
        },
        pipelineFunnel: [],
        sitesByStage: [],
        recentAlerts: [],
        overdueVerifications: [],
        expiringEwayConsignments: [],
        haltedTrips: [],
        activeTrips: [],
        projects: [],
        sla: DEFAULT_SLA_CONFIG,
      };
    }

    requireStaffSession();
    ensureManagementSeeded();

    const sla = readJsonStorage<SlaConfig>(
      STORAGE_KEYS.SLA_CONFIG,
      DEFAULT_SLA_CONFIG
    );
    const consignments = readAllConsignmentsRaw().filter(
      (c) => c.status !== "DRAFT"
    );
    const trips = readJsonStorage<Trip[]>(STORAGE_KEYS.TRIPS, []);
    const alerts = readJsonStorage<Alert[]>(STORAGE_KEYS.ALERTS, []);
    const discrepancies = readJsonStorage<Discrepancy[]>(
      STORAGE_KEYS.DISCREPANCIES,
      []
    );
    const sites = readJsonStorage<Site[]>(STORAGE_KEYS.SITES, []);
    const projects = readJsonStorage<Project[]>(STORAGE_KEYS.PROJECTS, []);

    const nowMs = Date.now();
    const todayPrefix = new Date(nowMs).toISOString().slice(0, 10);

    const awaitingVerification = consignments.filter(
      (c) => c.status === "LOADED_PENDING_VERIFICATION"
    );
    const inTransitTrips = trips.filter(
      (t) => t.status === "ACTIVE" || t.status === "HALTED"
    );
    const arrivingToday = trips.filter(
      (t) =>
        t.status !== "COMPLETED" && t.etaIso.slice(0, 10) === todayPrefix
    );
    const openDiscrepancies = discrepancies.filter(
      (d) => d.status !== "RESOLVED"
    );
    const delayedTrips = trips.filter(
      (t) =>
        t.status !== "COMPLETED" &&
        (t.health === "DELAYED" ||
          t.health === "ALERT" ||
          new Date(t.etaIso).getTime() < nowMs)
    );

    const overdueVerifications = awaitingVerification.filter((c) => {
      const ref = new Date(c.submittedAt || c.updatedAt).getTime();
      return (nowMs - ref) / 3600000 >= sla.verificationAmberHours;
    });

    const expiringEwayConsignments = consignments.filter((c) => {
      if (
        !c.ewayBill?.validityDate ||
        c.status === "COMPLETED" ||
        c.status === "REJECTED"
      ) {
        return false;
      }
      const exp = new Date(c.ewayBill.validityDate).getTime();
      return exp - nowMs < 24 * 3600 * 1000;
    });

    const stageBuckets: Array<{
      stage: InstallationStageKey;
      label: string;
    }> = [
      { stage: "SITE_MARKING", label: "Site Marking" },
      { stage: "EXCAVATION", label: "Excavation" },
      { stage: "FOUNDATION_CONCRETE", label: "Foundation" },
      { stage: "POLE_ERECTION", label: "Pole Erection" },
      { stage: "EQUIPMENT_WIRING", label: "Solar & Wiring" },
      { stage: "DUSK_DAWN_TESTING", label: "Testing" },
      { stage: "HANDOVER_COMPLETE", label: "Handover" },
    ];

    return {
      kpis: {
        awaitingVerification: awaitingVerification.length,
        inTransit: inTransitTrips.length,
        arrivingToday: arrivingToday.length || inTransitTrips.length,
        openDiscrepancies: openDiscrepancies.length,
        delayedPastTat: delayedTrips.length,
        totalSites: sites.length,
        handoverCompleteSites: sites.filter((s) => s.handoverComplete).length,
      },
      pipelineFunnel: [
        {
          stage: "Pending Review",
          count: awaitingVerification.length,
          color: "#F59E0B",
        },
        {
          stage: "Approved",
          count: consignments.filter((c) => c.status === "DISPATCH_APPROVED")
            .length,
          color: "#10B981",
        },
        {
          stage: "In Transit",
          count: consignments.filter((c) => c.status === "IN_TRANSIT").length,
          color: "#059669",
        },
        {
          stage: "Arrived / Unloaded",
          count: consignments.filter(
            (c) => c.status === "ARRIVED" || c.status === "UNLOADED"
          ).length,
          color: "#16232e",
        },
        {
          stage: "Verified / Done",
          count: consignments.filter(
            (c) =>
              c.status === "DELIVERY_VERIFIED" ||
              c.status === "DELIVERED" ||
              c.status === "COMPLETED"
          ).length,
          color: "#137333",
        },
        {
          stage: "Discrepancy",
          count: consignments.filter(
            (c) => c.status === "DISCREPANCY_RAISED"
          ).length,
          color: "#F43F5E",
        },
      ],
      sitesByStage: stageBuckets.map((b) => ({
        ...b,
        count: sites.filter((s) => s.stage === b.stage).length,
      })),
      recentAlerts: alerts
        .slice()
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
        .slice(0, 10),
      overdueVerifications,
      expiringEwayConsignments,
      haltedTrips: trips.filter(
        (t) => t.status === "HALTED" || t.health === "ALERT"
      ),
      activeTrips: trips.filter((t) => t.status !== "COMPLETED"),
      projects,
      sla,
    };
  },

  async generateReport(
    reportType: PrebuiltReportType,
    filters: ReportFilterOptions = {}
  ): Promise<{
    title: string;
    headers: string[];
    rows: Array<Array<string | number>>;
  }> {
    await simulateLatency(260, 480);
    if (!isBrowser()) return { title: "", headers: [], rows: [] };
    requireStaffSession();
    ensureManagementSeeded();

    const filterByProjectAndDate = <
      T extends { projectId?: string; createdAt?: string; updatedAt?: string }
    >(
      list: T[]
    ) =>
      list.filter((item) => {
        if (
          filters.projectId &&
          filters.projectId !== "ALL" &&
          item.projectId !== filters.projectId
        ) {
          return false;
        }
        const dateVal = (item.updatedAt || item.createdAt || "").slice(0, 10);
        if (filters.fromDate && dateVal && dateVal < filters.fromDate) {
          return false;
        }
        if (filters.toDate && dateVal && dateVal > filters.toDate) {
          return false;
        }
        return true;
      });

    if (reportType === "CONSIGNMENT_REGISTER") {
      const consignments = filterByProjectAndDate(
        readAllConsignmentsRaw().filter((c) => c.status !== "DRAFT")
      );
      return {
        title: "Consignment Register",
        headers: [
          "Consignment ID",
          "PO Number",
          "Vendor",
          "Site",
          "Vehicle",
          "Value (INR)",
          "Status",
        ],
        rows: consignments.map((c) => [
          c.id,
          c.poNumber || "—",
          c.traderBusinessName || c.traderId,
          c.siteName || c.district || "—",
          c.vehicle?.registrationNumber || "—",
          c.ewayBill?.invoiceValue || 0,
          c.status,
        ]),
      };
    }

    if (reportType === "DELAYED_SHIPMENTS") {
      const trips = readJsonStorage<Trip[]>(STORAGE_KEYS.TRIPS, []).filter(
        (t) =>
          t.status === "HALTED" ||
          t.health === "ALERT" ||
          t.health === "DELAYED" ||
          (t.status !== "COMPLETED" &&
            new Date(t.etaIso).getTime() < Date.now())
      );
      return {
        title: "Delayed & Halted Shipments",
        headers: [
          "Trip ID",
          "Consignment",
          "Origin",
          "Destination Site",
          "Health",
          "Speed (km/h)",
          "Last Ping",
        ],
        rows: trips.map((t) => [
          t.id,
          t.consignmentId,
          t.originCity,
          t.destinationSiteName,
          t.health,
          t.currentSpeedKmph,
          t.lastPingAt.slice(0, 16).replace("T", " "),
        ]),
      };
    }

    if (reportType === "DISCREPANCY_SUMMARY") {
      const discs = filterByProjectAndDate(
        readJsonStorage<Discrepancy[]>(STORAGE_KEYS.DISCREPANCIES, [])
      );
      return {
        title: "Discrepancy & Reconciliation Summary",
        headers: [
          "Discrepancy ID",
          "Consignment",
          "Vendor",
          "Site",
          "Type",
          "Severity",
          "Status",
        ],
        rows: discs.map((d) => [
          d.id,
          d.consignmentId,
          d.vendorName,
          d.siteName,
          d.type,
          d.severity,
          d.status,
        ]),
      };
    }

    if (reportType === "VENDOR_SCORECARDS") {
      const cards: VendorScorecard[] =
        await partnerService.listVendorScorecards();
      return {
        title: "Vendor Performance Scorecards",
        headers: [
          "Vendor",
          "Dispatches",
          "On-Time %",
          "Resubmission %",
          "Mismatch %",
          "Avg Verif (hrs)",
          "Disc / 100 Items",
        ],
        rows: cards.map((v) => [
          v.vendorName,
          v.totalConsignments,
          `${v.onTimeDispatchPct}%`,
          `${v.resubmissionRatePct}%`,
          `${v.mismatchRatePct}%`,
          v.avgVerificationHours,
          v.discrepanciesPer100Items,
        ]),
      };
    }

    if (reportType === "INSTALLATION_PROGRESS") {
      const sites = readJsonStorage<Site[]>(STORAGE_KEYS.SITES, []).filter(
        (s) =>
          !filters.projectId ||
          filters.projectId === "ALL" ||
          s.projectId === filters.projectId
      );
      return {
        title: "Installation Stage Progress",
        headers: [
          "Site Code",
          "Site Name",
          "District",
          "Installer",
          "Current Stage",
          "Progress %",
          "Poles Installed",
        ],
        rows: sites.map((s) => [
          s.code,
          s.name,
          s.district,
          s.installerName || "Unassigned",
          s.stage,
          `${s.progressPercent}%`,
          `${s.installedPoles}/${s.plannedPoles}`,
        ]),
      };
    }

    const logs = readJsonStorage<AuditLogEntry[]>(
      STORAGE_KEYS.AUDIT_LOG,
      []
    ).filter((l) => {
      const d = l.timestamp.slice(0, 10);
      if (filters.fromDate && d < filters.fromDate) return false;
      if (filters.toDate && d > filters.toDate) return false;
      return true;
    });
    return {
      title: "System Audit Trail",
      headers: ["Timestamp", "Actor", "Role", "Action", "Entity", "Summary"],
      rows: logs.map((l) => [
        l.timestamp.slice(0, 19).replace("T", " "),
        l.actorName,
        l.actorRole,
        l.action,
        l.entityId,
        l.summary,
      ]),
    };
  },
};
