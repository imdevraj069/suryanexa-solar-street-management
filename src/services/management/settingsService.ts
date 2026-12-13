import type {
  Project,
  Site,
  SlaConfig,
  StaffRole,
  StaffUser,
} from "@/types";
import { normalizeIndianPhone } from "@/lib/formatters";
import {
  ensureSeededStaff,
  generateNextSangamId,
  requireStaffPermission,
  requireStaffSession,
  type StoredStaffRecord,
} from "../shared/authShared";
import { appendAuditEntry } from "../shared/consignmentCore";
import {
  isBrowser,
  readJsonStorage,
  simulateLatency,
  STORAGE_KEYS,
  writeJsonStorage,
} from "../shared/localStore";
import {
  DEFAULT_SLA_CONFIG,
  ensureManagementSeeded,
  resetManagementDemoData,
} from "./seedData";

export interface CreateStaffInput {
  sangamId?: string;
  name: string;
  email: string;
  phone: string;
  role: StaffRole;
  designation: string;
  password: string;
}

export interface CreateProjectInput {
  code: string;
  name: string;
  clientName: string;
  state: string;
  districts: string[];
  totalSitesTarget: number;
  startDate: string;
  targetDate: string;
}

export const settingsService = {
  async getSlaConfig(): Promise<SlaConfig> {
    await simulateLatency(200, 380);
    if (!isBrowser()) return DEFAULT_SLA_CONFIG;
    requireStaffSession();
    ensureManagementSeeded();
    return readJsonStorage<SlaConfig>(
      STORAGE_KEYS.SLA_CONFIG,
      DEFAULT_SLA_CONFIG
    );
  },

  async updateSlaConfig(next: SlaConfig): Promise<SlaConfig> {
    await simulateLatency(320, 560);
    if (!isBrowser()) throw new Error("Browser session required.");
    const session = requireStaffPermission("settings:write");
    writeJsonStorage(STORAGE_KEYS.SLA_CONFIG, next);
    appendAuditEntry({
      actorId: session.userId,
      actorName: session.name,
      actorRole: session.role,
      action: "SLA_CONFIG_UPDATED",
      entityType: "SLA_CONFIG",
      entityId: "default",
      summary: `Updated SLA thresholds (Amber ${next.verificationAmberHours}h, Rose ${next.verificationRoseHours}h, Halt ${next.haltThresholdMinutes}m)`,
    });
    return next;
  },

  async listStaffUsers(): Promise<StaffUser[]> {
    await simulateLatency(240, 420);
    if (!isBrowser()) return [];
    requireStaffPermission("settings:write");
    const staff = ensureSeededStaff();
    return staff.map(({ password: _p, ...u }) => u);
  },

  async createStaffUser(input: CreateStaffInput): Promise<StaffUser> {
    await simulateLatency(350, 620);
    if (!isBrowser()) throw new Error("Browser session required.");
    const session = requireStaffPermission("settings:write");
    const staff = ensureSeededStaff();
    const email = input.email.trim().toLowerCase();
    const phone = normalizeIndianPhone(input.phone);
    const sangamId = input.sangamId?.trim()
      ? input.sangamId.trim().toUpperCase()
      : generateNextSangamId(input.role, staff);

    if (staff.some((s) => s.sangamId.toUpperCase() === sangamId)) {
      throw new Error(`Surya Sangam ID ${sangamId} is already assigned.`);
    }

    if (staff.some((s) => s.email.toLowerCase() === email)) {
      throw new Error("A staff account with this email already exists.");
    }

    const now = new Date().toISOString();
    const created: StoredStaffRecord = {
      id: `staff-${Date.now().toString(36)}`,
      sangamId,
      name: input.name.trim(),
      email,
      phone,
      role: input.role,
      designation: input.designation.trim(),
      active: true,
      password: input.password,
      createdAt: now,
      updatedAt: now,
    };
    writeJsonStorage(STORAGE_KEYS.STAFF_USERS, [...staff, created]);
    appendAuditEntry({
      actorId: session.userId,
      actorName: session.name,
      actorRole: session.role,
      action: "STAFF_USER_CREATED",
      entityType: "STAFF_USER",
      entityId: created.id,
      summary: `Created staff account ${created.name} [${created.sangamId}] (${created.role})`,
    });
    const { password: _p, ...pub } = created;
    return pub;
  },

  async updateStaffRole(staffId: string, role: StaffRole): Promise<StaffUser> {
    await simulateLatency(280, 480);
    if (!isBrowser()) throw new Error("Browser session required.");
    const session = requireStaffPermission("settings:write");
    if (staffId === session.userId && role !== "admin") {
      throw new Error("You cannot demote your own active Admin account.");
    }
    const staff = ensureSeededStaff();
    const idx = staff.findIndex((s) => s.id === staffId);
    if (idx === -1) throw new Error("Staff user not found.");
    const updated: StoredStaffRecord = {
      ...staff[idx],
      role,
      updatedAt: new Date().toISOString(),
    };
    const next = [...staff];
    next[idx] = updated;
    writeJsonStorage(STORAGE_KEYS.STAFF_USERS, next);
    appendAuditEntry({
      actorId: session.userId,
      actorName: session.name,
      actorRole: session.role,
      action: "STAFF_ROLE_UPDATED",
      entityType: "STAFF_USER",
      entityId: staffId,
      summary: `Changed ${updated.name} role to ${role}`,
    });
    const { password: _p, ...pub } = updated;
    return pub;
  },

  async toggleStaffActive(staffId: string): Promise<StaffUser> {
    await simulateLatency(280, 480);
    if (!isBrowser()) throw new Error("Browser session required.");
    const session = requireStaffPermission("settings:write");
    if (staffId === session.userId) {
      throw new Error("You cannot disable your own active session.");
    }
    const staff = ensureSeededStaff();
    const idx = staff.findIndex((s) => s.id === staffId);
    if (idx === -1) throw new Error("Staff user not found.");
    const updated: StoredStaffRecord = {
      ...staff[idx],
      active: !staff[idx].active,
      updatedAt: new Date().toISOString(),
    };
    const next = [...staff];
    next[idx] = updated;
    writeJsonStorage(STORAGE_KEYS.STAFF_USERS, next);
    appendAuditEntry({
      actorId: session.userId,
      actorName: session.name,
      actorRole: session.role,
      action: updated.active ? "STAFF_ENABLED" : "STAFF_DISABLED",
      entityType: "STAFF_USER",
      entityId: staffId,
      summary: `${updated.active ? "Enabled" : "Disabled"} staff user ${updated.name}`,
    });
    const { password: _p, ...pub } = updated;
    return pub;
  },

  async createProject(input: CreateProjectInput): Promise<Project> {
    await simulateLatency(320, 560);
    if (!isBrowser()) throw new Error("Browser session required.");
    const session = requireStaffPermission("settings:write");
    ensureManagementSeeded();
    const projects = readJsonStorage<Project[]>(STORAGE_KEYS.PROJECTS, []);
    const now = new Date().toISOString();
    const created: Project = {
      id: `proj-${Date.now().toString(36)}`,
      code: input.code.trim().toUpperCase(),
      name: input.name.trim(),
      clientName: input.clientName.trim(),
      state: input.state.trim(),
      districts: input.districts,
      totalSitesTarget: Number(input.totalSitesTarget) || 10,
      status: "ACTIVE",
      startDate: input.startDate,
      targetDate: input.targetDate,
      createdAt: now,
      updatedAt: now,
    };
    writeJsonStorage(STORAGE_KEYS.PROJECTS, [created, ...projects]);
    appendAuditEntry({
      actorId: session.userId,
      actorName: session.name,
      actorRole: session.role,
      action: "PROJECT_CREATED",
      entityType: "PROJECT",
      entityId: created.id,
      summary: `Added project ${created.code} (${created.name})`,
    });
    return created;
  },

  async bulkImportSitesCsv(
    projectId: string,
    csvText: string
  ): Promise<{ inserted: Site[]; errors: string[] }> {
    await simulateLatency(380, 680);
    if (!isBrowser()) throw new Error("Browser session required.");
    const session = requireStaffPermission("settings:write");
    ensureManagementSeeded();

    const lines = csvText
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);
    if (lines.length === 0) {
      throw new Error("CSV input is empty.");
    }

    const existingSites = readJsonStorage<Site[]>(STORAGE_KEYS.SITES, []);
    const existingCodes = new Set(existingSites.map((s) => s.code));
    const inserted: Site[] = [];
    const errors: string[] = [];

    lines.forEach((line, index) => {
      if (index === 0 && line.toLowerCase().startsWith("code,")) {
        return; // skip header row
      }
      const cols = line.split(",").map((c) => c.trim());
      if (cols.length < 6) {
        errors.push(`Line ${index + 1}: expected code,name,block,district,lat,lng[,plannedPoles]`);
        return;
      }
      const [code, name, block, district, latStr, lngStr, polesStr] = cols;
      const lat = Number(latStr);
      const lng = Number(lngStr);
      if (!code || !name || !district || !Number.isFinite(lat) || !Number.isFinite(lng)) {
        errors.push(`Line ${index + 1}: invalid site fields or lat/lng`);
        return;
      }
      if (existingCodes.has(code)) {
        errors.push(`Line ${index + 1}: duplicate site code ${code}`);
        return;
      }
      existingCodes.add(code);
      inserted.push({
        id: `site-${Date.now().toString(36)}-${index}`,
        projectId,
        code: code.toUpperCase(),
        name,
        block: block || district,
        district,
        state: "Uttar Pradesh",
        latitude: lat,
        longitude: lng,
        geofenceRadiusMeters: 200,
        installerId: "inst-sangam-01",
        installerName: "Sangam Grid Engineers",
        stage: "SITE_MARKING",
        progressPercent: 10,
        plannedPoles: Number(polesStr) > 0 ? Number(polesStr) : 30,
        installedPoles: 0,
        qcApproved: false,
        handoverComplete: false,
        assignedConsignmentIds: [],
        lastUpdatedAt: new Date().toISOString(),
      });
    });

    if (inserted.length > 0) {
      writeJsonStorage(STORAGE_KEYS.SITES, [...existingSites, ...inserted]);
      appendAuditEntry({
        actorId: session.userId,
        actorName: session.name,
        actorRole: session.role,
        action: "SITES_BULK_IMPORTED",
        entityType: "PROJECT",
        entityId: projectId,
        summary: `Bulk imported ${inserted.length} sites via CSV`,
      });
    }

    return { inserted, errors };
  },

  async resetDemoData(): Promise<void> {
    await simulateLatency(350, 620);
    if (!isBrowser()) return;
    const session = requireStaffPermission("settings:write");
    resetManagementDemoData(true);
    appendAuditEntry({
      actorId: session.userId,
      actorName: session.name,
      actorRole: session.role,
      action: "MGMT_DEMO_RESET",
      entityType: "SYSTEM",
      entityId: "suryanexa_mgmt_v1",
      summary: "Reset management demo stores to initial seed state (trader data preserved)",
    });
  },
};
