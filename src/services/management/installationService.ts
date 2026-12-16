import type {
  InstallationStageKey,
  Project,
  Site,
  StageChecklistItem,
  StageMediaItem,
  StageReport,
} from "@/types";
import { STAGE_INDEX_MAP } from "@/lib/constants";
import { requireStaffPermission, requireStaffSession } from "../shared/authShared";
import { appendAuditEntry } from "../shared/consignmentCore";
import {
  isBrowser,
  readJsonStorage,
  simulateLatency,
  STORAGE_KEYS,
  writeJsonStorage,
} from "../shared/localStore";
import { ensureManagementSeeded } from "./seedData";

export interface SiteFilterOptions {
  projectId?: string;
  stage?: "ALL" | InstallationStageKey;
  district?: string;
  installerId?: string;
}

export interface SubmitStageReportInput {
  siteId: string;
  stage: InstallationStageKey;
  installerId: string;
  installerName: string;
  reportDate: string;
  summary: string;
  workersCount: number;
  polesCompletedToday: number;
  checklist: StageChecklistItem[];
  mediaAssets: StageMediaItem[];
  allowSimulatorBypass?: boolean;
}

const STAGE_PROGRESS_PCT: Record<InstallationStageKey, number> = {
  SITE_MARKING: 15,
  EXCAVATION: 30,
  FOUNDATION_CONCRETE: 45,
  POLE_ERECTION: 62,
  EQUIPMENT_WIRING: 80,
  DUSK_DAWN_TESTING: 94,
  HANDOVER_COMPLETE: 100,
};

export const installationService = {
  async listProjects(): Promise<Project[]> {
    await simulateLatency(200, 380);
    if (!isBrowser()) return [];
    requireStaffSession();
    ensureManagementSeeded();
    return readJsonStorage<Project[]>(STORAGE_KEYS.PROJECTS, []);
  },

  async listSites(filters: SiteFilterOptions = {}): Promise<Site[]> {
    await simulateLatency(240, 440);
    if (!isBrowser()) return [];
    requireStaffSession();
    ensureManagementSeeded();

    let sites = readJsonStorage<Site[]>(STORAGE_KEYS.SITES, []);
    if (filters.projectId && filters.projectId !== "ALL") {
      sites = sites.filter((s) => s.projectId === filters.projectId);
    }
    if (filters.stage && filters.stage !== "ALL") {
      sites = sites.filter((s) => s.stage === filters.stage);
    }
    if (filters.district && filters.district !== "ALL") {
      sites = sites.filter((s) => s.district === filters.district);
    }
    if (filters.installerId && filters.installerId !== "ALL") {
      sites = sites.filter((s) => s.installerId === filters.installerId);
    }

    return sites.sort((a, b) => b.lastUpdatedAt.localeCompare(a.lastUpdatedAt));
  },

  async getSiteDetail(siteId: string): Promise<{
    site: Site | null;
    project: Project | null;
    reports: StageReport[];
  }> {
    await simulateLatency(220, 420);
    if (!isBrowser()) return { site: null, project: null, reports: [] };
    requireStaffSession();
    ensureManagementSeeded();

    const sites = readJsonStorage<Site[]>(STORAGE_KEYS.SITES, []);
    const site = sites.find((s) => s.id === siteId) || null;
    if (!site) return { site: null, project: null, reports: [] };

    const projects = readJsonStorage<Project[]>(STORAGE_KEYS.PROJECTS, []);
    const project = projects.find((p) => p.id === site.projectId) || null;
    const reports = readJsonStorage<StageReport[]>(
      STORAGE_KEYS.STAGE_REPORTS,
      []
    )
      .filter((r) => r.siteId === siteId)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));

    return { site, project, reports };
  },

  async listDailyWorkReports(siteId?: string): Promise<StageReport[]> {
    await simulateLatency(200, 380);
    if (!isBrowser()) return [];
    requireStaffSession();
    ensureManagementSeeded();
    let list = readJsonStorage<StageReport[]>(STORAGE_KEYS.STAGE_REPORTS, []);
    if (siteId) {
      list = list.filter((r) => r.siteId === siteId);
    }
    return list.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  },

  async submitStageReport(input: SubmitStageReportInput): Promise<StageReport> {
    await simulateLatency(320, 560);
    if (!isBrowser()) throw new Error("Browser session required.");
    const session = input.allowSimulatorBypass
      ? requireStaffPermission("dev:simulator")
      : requireStaffPermission("installation:approve");
    ensureManagementSeeded();

    const sites = readJsonStorage<Site[]>(STORAGE_KEYS.SITES, []);
    const site = sites.find((s) => s.id === input.siteId);
    if (!site) throw new Error("Site not found.");

    const now = new Date().toISOString();
    const report: StageReport = {
      id: `STG-${Date.now().toString(36).toUpperCase()}`,
      siteId: site.id,
      projectId: site.projectId,
      stage: input.stage,
      installerId: input.installerId,
      installerName: input.installerName,
      status: "PENDING_REVIEW",
      reportDate: input.reportDate,
      summary: input.summary.trim(),
      workersCount: input.workersCount,
      polesCompletedToday: input.polesCompletedToday,
      checklist: input.checklist,
      mediaAssets: input.mediaAssets,
      createdAt: now,
    };

    const existing = readJsonStorage<StageReport[]>(
      STORAGE_KEYS.STAGE_REPORTS,
      []
    );
    writeJsonStorage(STORAGE_KEYS.STAGE_REPORTS, [report, ...existing]);

    appendAuditEntry({
      actorId: session.userId,
      actorName: input.installerName,
      actorRole: session.role,
      action: "STAGE_REPORT_SUBMITTED",
      entityType: "SITE",
      entityId: site.id,
      summary: `${input.installerName} submitted ${input.stage} report for ${site.code}`,
    });

    return report;
  },

  async reviewStageReport(
    reportId: string,
    decision: "APPROVED" | "REJECTED",
    rejectionReason?: string
  ): Promise<{ report: StageReport; site: Site }> {
    await simulateLatency(350, 620);
    if (!isBrowser()) throw new Error("Browser session required.");
    const session = requireStaffPermission("installation:approve");
    ensureManagementSeeded();

    const reports = readJsonStorage<StageReport[]>(
      STORAGE_KEYS.STAGE_REPORTS,
      []
    );
    const rIdx = reports.findIndex((r) => r.id === reportId);
    if (rIdx === -1) throw new Error("Stage report not found.");
    const report = reports[rIdx];

    const sites = readJsonStorage<Site[]>(STORAGE_KEYS.SITES, []);
    const sIdx = sites.findIndex((s) => s.id === report.siteId);
    if (sIdx === -1) throw new Error("Associated site not found.");
    const site = sites[sIdx];

    if (decision === "APPROVED") {
      const currentIdx = STAGE_INDEX_MAP[site.stage];
      const targetIdx = STAGE_INDEX_MAP[report.stage];
      if (targetIdx > currentIdx + 1) {
        throw new Error(
          `Stage "${report.stage}" is locked until the previous stage is approved.`
        );
      }
    } else if (!rejectionReason?.trim()) {
      throw new Error("Please provide a rejection reason.");
    }

    const now = new Date().toISOString();
    const updatedReport: StageReport = {
      ...report,
      status: decision,
      reviewedBy: session.name,
      reviewedAt: now,
      rejectionReason: decision === "REJECTED" ? rejectionReason?.trim() : undefined,
    };

    const nextReports = [...reports];
    nextReports[rIdx] = updatedReport;
    writeJsonStorage(STORAGE_KEYS.STAGE_REPORTS, nextReports);

    let updatedSite = site;
    if (decision === "APPROVED") {
      const nextStageIdx = Math.max(
        STAGE_INDEX_MAP[site.stage],
        STAGE_INDEX_MAP[report.stage]
      );
      const nextStage = (Object.keys(STAGE_INDEX_MAP) as InstallationStageKey[]).find(
        (k) => STAGE_INDEX_MAP[k] === nextStageIdx
      ) || site.stage;

      const updatedPoles = Math.min(
        site.plannedPoles,
        Math.max(
          site.installedPoles,
          report.polesCompletedToday > 0
            ? site.installedPoles + report.polesCompletedToday
            : site.installedPoles
        )
      );

      updatedSite = {
        ...site,
        stage: nextStage,
        progressPercent: Math.max(
          site.progressPercent,
          STAGE_PROGRESS_PCT[nextStage]
        ),
        installedPoles:
          nextStageIdx >= STAGE_INDEX_MAP.POLE_ERECTION
            ? Math.max(updatedPoles, Math.round(site.plannedPoles * 0.7))
            : site.installedPoles,
        lastUpdatedAt: now,
      };

      const nextSites = [...sites];
      nextSites[sIdx] = updatedSite;
      writeJsonStorage(STORAGE_KEYS.SITES, nextSites);
    }

    appendAuditEntry({
      actorId: session.userId,
      actorName: session.name,
      actorRole: session.role,
      action:
        decision === "APPROVED"
          ? "INSTALLATION_STAGE_APPROVED"
          : "INSTALLATION_STAGE_REJECTED",
      entityType: "SITE",
      entityId: site.id,
      summary: `${decision} ${report.stage} report on ${site.code}`,
    });

    return { report: updatedReport, site: updatedSite };
  },
};
