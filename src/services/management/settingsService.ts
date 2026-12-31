import type {
  AlertTypeKey,
  AuditLogEntry,
  CsvSitePreviewRow,
  CsvSiteValidationPreview,
  MockStaffSessionRecord,
  PaginatedResult,
  Project,
  RouteTatOverride,
  SecurityPolicyConfig,
  SettingsBundleExport,
  Site,
  SlaConfig,
  StaffRole,
  StaffUser,
  StageReport,
  UserDisplayPrefs,
  UserNotificationPrefs,
  UserSettingsPrefs,
} from "@/types";
import { normalizeIndianPhone } from "@/lib/formatters";
import {
  ensureSeededStaff,
  ForbiddenError,
  generateNextSangamId,
  requireStaffPermission,
  requireStaffSession,
  ValidationError,
  type StoredStaffRecord,
} from "../shared/authShared";
import { appendAuditEntry } from "../shared/consignmentCore";
import {
  emitAppSyncEvent,
  isBrowser,
  MANAGEMENT_STORAGE_KEYS,
  readJsonStorage,
  simulateLatency,
  STORAGE_KEYS,
  writeJsonStorage,
} from "../shared/localStore";
import { alertService } from "./alertService";
import {
  DEFAULT_SLA_CONFIG,
  ensureManagementSeeded,
  MGMT_SEED_VERSION,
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

export interface SlaDiffItem {
  field: keyof SlaConfig;
  label: string;
  oldValue: number;
  newValue: number;
}

const SLA_FIELD_LABELS: Record<keyof SlaConfig, string> = {
  verificationAmberHours: "Verify Amber Age (hrs)",
  verificationRoseHours: "Verify Rose Age (hrs)",
  defaultRouteTatHours: "Default Route TAT (hrs)",
  haltThresholdMinutes: "Long Halt Threshold (mins)",
  routeDeviationKm: "Route Deviation (km)",
  gpsLostMinutes: "GPS Lost Timeout (mins)",
  checkpointIntervalKm: "Checkpoint Interval (km)",
  defaultGeofenceMeters: "Default Site Geofence (m)",
  ewayExpiringWarningHours: "E-Way Expiry Warning (hrs)",
  vendorResponseWindowHours: "Vendor PO Response Window (hrs)",
  vendorUpdateIntervalHours: "Vendor Update Interval (hrs)",
  warrantyDocDueDays: "Warranty Doc Due (days)",
};

const DEFAULT_ROUTE_OVERRIDES: RouteTatOverride[] = [
  {
    id: "rt-ov-pry-koraon",
    origin: "Prayagraj Naini Depot",
    destination: "Koraon Block Cluster",
    tatHours: 14,
    updatedAt: "2026-11-18T10:00:00.000Z",
  },
  {
    id: "rt-ov-lko-mzp",
    origin: "Lucknow Central Hub",
    destination: "Mirzapur Vindhya Corridor",
    tatHours: 22,
    updatedAt: "2026-11-20T09:30:00.000Z",
  },
];

export const DEFAULT_DISPLAY_PREFS: UserDisplayPrefs = {
  defaultLandingPage: "/management/dashboard",
  tableDensity: "comfortable",
  clockFormat: "12h",
  dateFormat: "DD MMM YYYY",
  reducedMotion: "system",
};

export const DEFAULT_SECURITY_POLICY: SecurityPolicyConfig = {
  sessionTimeoutMinutes: 60,
  requireStrongPasswords: true,
  updatedAt: "2026-11-01T08:00:00.000Z",
};

const ALL_ALERT_TYPES: AlertTypeKey[] = [
  "LONG_HALT",
  "ROUTE_DEVIATION",
  "GPS_LOST",
  "DELAY_TAT",
  "EWAY_EXPIRING",
  "OVERDUE_VERIFICATION",
  "DISCREPANCY",
];

export function createDefaultNotificationPrefs(): UserNotificationPrefs {
  const channels = {} as UserNotificationPrefs["channels"];
  for (const t of ALL_ALERT_TYPES) {
    channels[t] = {
      inApp: true,
      email: t === "DISCREPANCY" || t === "OVERDUE_VERIFICATION",
      sms: false,
      whatsapp: t === "LONG_HALT" || t === "ROUTE_DEVIATION",
    };
  }
  return {
    channels,
    minSeverity: "LOW",
    quietHoursEnabled: false,
    quietStartIst: "22:00",
    quietEndIst: "07:00",
    dailyDigestEnabled: true,
  };
}

function normalizeSla(raw: Partial<SlaConfig>): SlaConfig {
  return {
    ...DEFAULT_SLA_CONFIG,
    ...raw,
    ewayExpiringWarningHours:
      raw.ewayExpiringWarningHours ?? DEFAULT_SLA_CONFIG.ewayExpiringWarningHours ?? 24,
  };
}

function validateSla(cfg: SlaConfig): void {
  if (cfg.verificationAmberHours <= 0) {
    throw new ValidationError("Verify Amber age must be greater than 0 hours.");
  }
  if (cfg.verificationRoseHours <= cfg.verificationAmberHours) {
    throw new ValidationError(
      "Verify Rose age must be strictly greater than Verify Amber age."
    );
  }
  if (cfg.defaultRouteTatHours < 1 || cfg.defaultRouteTatHours > 240) {
    throw new ValidationError("Default route TAT must be between 1 and 240 hours.");
  }
  if (cfg.haltThresholdMinutes < 5 || cfg.haltThresholdMinutes > 720) {
    throw new ValidationError("Long halt threshold must be between 5 and 720 mins.");
  }
  if (cfg.gpsLostMinutes < 5 || cfg.gpsLostMinutes > 720) {
    throw new ValidationError("GPS lost timeout must be between 5 and 720 mins.");
  }
  if (cfg.routeDeviationKm < 0.5 || cfg.routeDeviationKm > 100) {
    throw new ValidationError("Route deviation must be between 0.5 and 100 km.");
  }
  if (cfg.checkpointIntervalKm < 10 || cfg.checkpointIntervalKm > 500) {
    throw new ValidationError("Checkpoint interval must be between 10 and 500 km.");
  }
  if (cfg.defaultGeofenceMeters < 50 || cfg.defaultGeofenceMeters > 5000) {
    throw new ValidationError("Geofence radius must be between 50 and 5000 m.");
  }
  const ewbHours = cfg.ewayExpiringWarningHours ?? 24;
  if (ewbHours < 1 || ewbHours > 168) {
    throw new ValidationError("E-Way expiry warning window must be 1–168 hours.");
  }
}

function computeSlaDiffs(prev: SlaConfig, next: SlaConfig): SlaDiffItem[] {
  const diffs: SlaDiffItem[] = [];
  (Object.keys(SLA_FIELD_LABELS) as Array<keyof SlaConfig>).forEach((field) => {
    const oldValue = Number(prev[field] ?? 0);
    const newValue = Number(next[field] ?? 0);
    if (oldValue !== newValue) {
      diffs.push({
        field,
        label: SLA_FIELD_LABELS[field],
        oldValue,
        newValue,
      });
    }
  });
  return diffs;
}

function parseCsvLine(line: string): string[] {
  const out: string[] = [];
  let cur = "";
  let inQuotes = false;
  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        cur += '"';
        i += 1;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === "," && !inQuotes) {
      out.push(cur.trim());
      cur = "";
    } else {
      cur += ch;
    }
  }
  out.push(cur.trim());
  return out;
}

function ensureRouteOverridesSeeded(): RouteTatOverride[] {
  const existing = readJsonStorage<RouteTatOverride[] | null>(
    STORAGE_KEYS.ROUTE_TAT_OVERRIDES,
    null
  );
  if (existing) return existing;
  writeJsonStorage(STORAGE_KEYS.ROUTE_TAT_OVERRIDES, DEFAULT_ROUTE_OVERRIDES);
  return DEFAULT_ROUTE_OVERRIDES;
}

function readAllPrefsMap(): Record<string, UserSettingsPrefs> {
  return readJsonStorage<Record<string, UserSettingsPrefs>>(
    STORAGE_KEYS.USER_PREFS,
    {}
  );
}

function generateTempPassword(role: StaffRole): string {
  const prefix = role === "admin" ? "Adm" : role === "poc" ? "Poc" : "Vwr";
  const rand = Math.floor(1000 + Math.random() * 9000);
  return `Nexa@${prefix}${rand}`;
}

export const settingsService = {
  async getSlaConfig(): Promise<SlaConfig> {
    await simulateLatency(200, 380);
    if (!isBrowser()) return DEFAULT_SLA_CONFIG;
    requireStaffSession();
    ensureManagementSeeded();
    return normalizeSla(
      readJsonStorage<Partial<SlaConfig>>(
        STORAGE_KEYS.SLA_CONFIG,
        DEFAULT_SLA_CONFIG
      )
    );
  },

  async getSla(): Promise<SlaConfig> {
    return this.getSlaConfig();
  },

  async updateSla(
    nextRaw: SlaConfig
  ): Promise<{ sla: SlaConfig; previous: SlaConfig; diffs: SlaDiffItem[] }> {
    await simulateLatency(320, 560);
    if (!isBrowser()) throw new Error("Browser session required.");
    const session = requireStaffPermission("settings.sla.edit");
    ensureManagementSeeded();

    const prev = normalizeSla(
      readJsonStorage<Partial<SlaConfig>>(
        STORAGE_KEYS.SLA_CONFIG,
        DEFAULT_SLA_CONFIG
      )
    );
    const next = normalizeSla(nextRaw);
    validateSla(next);

    const diffs = computeSlaDiffs(prev, next);
    writeJsonStorage(STORAGE_KEYS.SLA_CONFIG, next);

    if (diffs.length > 0) {
      appendAuditEntry({
        actorId: session.userId,
        actorName: session.name,
        actorRole: session.role,
        action: "SLA_CONFIG_UPDATED",
        entityType: "SLA_CONFIG",
        entityId: "default",
        summary: `Updated ${diffs.length} SLA rule(s): ${diffs
          .map((d) => `${d.label} ${d.oldValue}→${d.newValue}`)
          .join(", ")}`,
        metadata: {
          section: "alerts-sla",
          diffs,
          before: prev,
          after: next,
        },
      });
    }

    await alertService.evaluateTelemetryRules();
    emitAppSyncEvent("suryanexa:sla-updated");
    emitAppSyncEvent("suryanexa:alerts-updated");

    return { sla: next, previous: prev, diffs };
  },

  async updateSlaConfig(next: SlaConfig): Promise<SlaConfig> {
    const res = await this.updateSla(next);
    return res.sla;
  },

  async resetSlaGroup(
    group: "verification" | "transit" | "geofence" | "documents"
  ): Promise<{ sla: SlaConfig; previous: SlaConfig; diffs: SlaDiffItem[] }> {
    await simulateLatency(260, 440);
    if (!isBrowser()) throw new Error("Browser session required.");
    const session = requireStaffPermission("settings.sla.edit");
    ensureManagementSeeded();

    const prev = normalizeSla(
      readJsonStorage<Partial<SlaConfig>>(
        STORAGE_KEYS.SLA_CONFIG,
        DEFAULT_SLA_CONFIG
      )
    );
    const next: SlaConfig = { ...prev };

    if (group === "verification") {
      next.verificationAmberHours = DEFAULT_SLA_CONFIG.verificationAmberHours;
      next.verificationRoseHours = DEFAULT_SLA_CONFIG.verificationRoseHours;
    } else if (group === "transit") {
      next.defaultRouteTatHours = DEFAULT_SLA_CONFIG.defaultRouteTatHours;
      next.haltThresholdMinutes = DEFAULT_SLA_CONFIG.haltThresholdMinutes;
      next.gpsLostMinutes = DEFAULT_SLA_CONFIG.gpsLostMinutes;
      next.routeDeviationKm = DEFAULT_SLA_CONFIG.routeDeviationKm;
      next.checkpointIntervalKm = DEFAULT_SLA_CONFIG.checkpointIntervalKm;
    } else if (group === "geofence") {
      next.defaultGeofenceMeters = DEFAULT_SLA_CONFIG.defaultGeofenceMeters;
    } else if (group === "documents") {
      next.ewayExpiringWarningHours =
        DEFAULT_SLA_CONFIG.ewayExpiringWarningHours ?? 24;
    }

    const diffs = computeSlaDiffs(prev, next);
    writeJsonStorage(STORAGE_KEYS.SLA_CONFIG, next);

    if (diffs.length > 0) {
      appendAuditEntry({
        actorId: session.userId,
        actorName: session.name,
        actorRole: session.role,
        action: "SLA_GROUP_RESET",
        entityType: "SLA_CONFIG",
        entityId: group,
        summary: `Reset ${group} SLA thresholds to defaults`,
        metadata: {
          section: "alerts-sla",
          diffs,
          before: prev,
          after: next,
        },
      });
    }

    await alertService.evaluateTelemetryRules();
    emitAppSyncEvent("suryanexa:sla-updated");
    emitAppSyncEvent("suryanexa:alerts-updated");

    return { sla: next, previous: prev, diffs };
  },

  async listRouteOverrides(): Promise<RouteTatOverride[]> {
    await simulateLatency(180, 340);
    if (!isBrowser()) return DEFAULT_ROUTE_OVERRIDES;
    requireStaffSession();
    ensureManagementSeeded();
    return ensureRouteOverridesSeeded();
  },

  async saveRouteOverride(input: {
    id?: string;
    origin: string;
    destination: string;
    tatHours: number;
  }): Promise<RouteTatOverride> {
    await simulateLatency(280, 480);
    if (!isBrowser()) throw new Error("Browser session required.");
    const session = requireStaffPermission("settings.sla.edit");
    const list = ensureRouteOverridesSeeded();

    const origin = input.origin.trim();
    const destination = input.destination.trim();
    const tatHours = Number(input.tatHours);
    if (!origin || !destination) {
      throw new ValidationError("Origin and destination corridors are required.");
    }
    if (!Number.isFinite(tatHours) || tatHours < 1 || tatHours > 240) {
      throw new ValidationError("Override TAT must be between 1 and 240 hours.");
    }

    const dup = list.find(
      (r) =>
        r.id !== input.id &&
        r.origin.toLowerCase() === origin.toLowerCase() &&
        r.destination.toLowerCase() === destination.toLowerCase()
    );
    if (dup) {
      throw new ValidationError(
        `A route override already exists for ${origin} → ${destination}.`
      );
    }

    const now = new Date().toISOString();
    const before = list.map((r) => ({ ...r }));
    let saved: RouteTatOverride;
    let next: RouteTatOverride[];

    if (input.id) {
      const idx = list.findIndex((r) => r.id === input.id);
      if (idx === -1) throw new Error("Route override not found.");
      saved = { ...list[idx], origin, destination, tatHours, updatedAt: now };
      next = [...list];
      next[idx] = saved;
    } else {
      saved = {
        id: `rt-ov-${Date.now().toString(36)}`,
        origin,
        destination,
        tatHours,
        updatedAt: now,
      };
      next = [saved, ...list];
    }

    writeJsonStorage(STORAGE_KEYS.ROUTE_TAT_OVERRIDES, next);
    appendAuditEntry({
      actorId: session.userId,
      actorName: session.name,
      actorRole: session.role,
      action: "ROUTE_OVERRIDE_SAVED",
      entityType: "ROUTE_OVERRIDE",
      entityId: saved.id,
      summary: `${input.id ? "Updated" : "Added"} route TAT override ${origin} → ${destination} (${tatHours}h)`,
      metadata: {
        section: "alerts-sla",
        diffs: [
          {
            field: `${origin} → ${destination}`,
            label: `${origin} → ${destination}`,
            oldValue: input.id
              ? `${before.find((b) => b.id === input.id)?.tatHours ?? "—"}h`
              : "None",
            newValue: `${tatHours}h`,
          },
        ],
        before,
        after: next,
      },
    });
    emitAppSyncEvent("suryanexa:sla-updated");
    return saved;
  },

  async deleteRouteOverride(id: string): Promise<RouteTatOverride> {
    await simulateLatency(240, 420);
    if (!isBrowser()) throw new Error("Browser session required.");
    const session = requireStaffPermission("settings.sla.edit");
    const list = ensureRouteOverridesSeeded();
    const target = list.find((r) => r.id === id);
    if (!target) throw new Error("Route override not found.");

    const next = list.filter((r) => r.id !== id);
    writeJsonStorage(STORAGE_KEYS.ROUTE_TAT_OVERRIDES, next);
    appendAuditEntry({
      actorId: session.userId,
      actorName: session.name,
      actorRole: session.role,
      action: "ROUTE_OVERRIDE_DELETED",
      entityType: "ROUTE_OVERRIDE",
      entityId: id,
      summary: `Removed route TAT override ${target.origin} → ${target.destination}`,
      metadata: {
        section: "alerts-sla",
        diffs: [
          {
            field: target.id,
            label: `${target.origin} → ${target.destination}`,
            oldValue: `${target.tatHours}h`,
            newValue: "Removed",
          },
        ],
        before: list,
        after: next,
      },
    });
    emitAppSyncEvent("suryanexa:sla-updated");
    return target;
  },

  async listStaffUsers(): Promise<StaffUser[]> {
    await simulateLatency(240, 420);
    if (!isBrowser()) return [];
    requireStaffPermission("settings.staff.manage");
    const staff = ensureSeededStaff();
    return staff.map(({ password: _p, ...u }) => u);
  },

  async inviteStaff(input: {
    sangamId?: string;
    name: string;
    email: string;
    phone: string;
    role: StaffRole;
    designation: string;
    password?: string;
  }): Promise<{ user: StaffUser; tempPassword: string }> {
    await simulateLatency(350, 620);
    if (!isBrowser()) throw new Error("Browser session required.");
    const session = requireStaffPermission("settings.staff.manage");
    const staff = ensureSeededStaff();
    const email = input.email.trim().toLowerCase();
    const phone = normalizeIndianPhone(input.phone);
    const sangamId = input.sangamId?.trim()
      ? input.sangamId.trim().toUpperCase()
      : generateNextSangamId(input.role, staff);

    if (staff.some((s) => s.sangamId.toUpperCase() === sangamId)) {
      throw new ValidationError(`Surya Sangam ID ${sangamId} is already assigned.`);
    }
    if (staff.some((s) => s.email.toLowerCase() === email)) {
      throw new ValidationError("A staff account with this email already exists.");
    }

    const tempPassword = input.password?.trim() || generateTempPassword(input.role);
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
      password: tempPassword,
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
      summary: `Invited staff account ${created.name} [${created.sangamId}] (${created.role})`,
      metadata: {
        section: "staff",
        diffs: [
          {
            field: created.sangamId,
            label: `${created.name} (${created.sangamId})`,
            oldValue: "Not invited",
            newValue: created.role.toUpperCase(),
          },
        ],
      },
    });
    const { password: _p, ...pub } = created;
    return { user: pub, tempPassword };
  },

  async createStaffUser(input: CreateStaffInput): Promise<StaffUser> {
    const res = await this.inviteStaff(input);
    return res.user;
  },

  async updateStaffRole(staffId: string, role: StaffRole): Promise<StaffUser> {
    await simulateLatency(280, 480);
    if (!isBrowser()) throw new Error("Browser session required.");
    const session = requireStaffPermission("settings.staff.manage");
    if (staffId === session.userId && role !== "admin") {
      throw new ValidationError("You cannot demote your own active Admin account.");
    }
    const staff = ensureSeededStaff();
    const idx = staff.findIndex((s) => s.id === staffId);
    if (idx === -1) throw new Error("Staff user not found.");

    const prevRole = staff[idx].role;
    if (prevRole === "admin" && role !== "admin") {
      const remainingAdmins = staff.filter(
        (s) => s.id !== staffId && s.role === "admin" && s.active
      );
      if (remainingAdmins.length === 0) {
        throw new ValidationError(
          "Cannot demote the last active Admin account."
        );
      }
    }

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
      summary: `Changed ${updated.name} role from ${prevRole} to ${role}`,
      metadata: {
        section: "staff",
        diffs: [
          {
            field: "role",
            label: `${updated.name} Role`,
            oldValue: prevRole.toUpperCase(),
            newValue: role.toUpperCase(),
          },
        ],
      },
    });
    const { password: _p, ...pub } = updated;
    return pub;
  },

  async toggleStaffActive(staffId: string): Promise<StaffUser> {
    await simulateLatency(280, 480);
    if (!isBrowser()) throw new Error("Browser session required.");
    const session = requireStaffPermission("settings.staff.manage");
    if (staffId === session.userId) {
      throw new ValidationError("You cannot disable your own active session.");
    }
    const staff = ensureSeededStaff();
    const idx = staff.findIndex((s) => s.id === staffId);
    if (idx === -1) throw new Error("Staff user not found.");

    const nextActive = !staff[idx].active;
    if (!nextActive && staff[idx].role === "admin") {
      const remainingAdmins = staff.filter(
        (s) => s.id !== staffId && s.role === "admin" && s.active
      );
      if (remainingAdmins.length === 0) {
        throw new ValidationError(
          "Cannot disable the last active Admin account."
        );
      }
    }

    const updated: StoredStaffRecord = {
      ...staff[idx],
      active: nextActive,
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
      metadata: {
        section: "staff",
        diffs: [
          {
            field: "active",
            label: `${updated.name} Status`,
            oldValue: nextActive ? "Disabled" : "Active",
            newValue: nextActive ? "Active" : "Disabled",
          },
        ],
      },
    });
    const { password: _p, ...pub } = updated;
    return pub;
  },

  async resetStaffPassword(
    staffId: string
  ): Promise<{ user: StaffUser; tempPassword: string }> {
    await simulateLatency(280, 480);
    if (!isBrowser()) throw new Error("Browser session required.");
    const session = requireStaffPermission("settings.staff.manage");
    const staff = ensureSeededStaff();
    const idx = staff.findIndex((s) => s.id === staffId);
    if (idx === -1) throw new Error("Staff user not found.");

    const tempPassword = generateTempPassword(staff[idx].role);
    const updated: StoredStaffRecord = {
      ...staff[idx],
      password: tempPassword,
      updatedAt: new Date().toISOString(),
    };
    const next = [...staff];
    next[idx] = updated;
    writeJsonStorage(STORAGE_KEYS.STAFF_USERS, next);
    appendAuditEntry({
      actorId: session.userId,
      actorName: session.name,
      actorRole: session.role,
      action: "STAFF_PASSWORD_RESET",
      entityType: "STAFF_USER",
      entityId: staffId,
      summary: `Issued temporary password reset for ${updated.name} [${updated.sangamId}]`,
      metadata: { section: "staff" },
    });
    const { password: _p, ...pub } = updated;
    return { user: pub, tempPassword };
  },

  async createProject(input: CreateProjectInput): Promise<Project> {
    await simulateLatency(320, 560);
    if (!isBrowser()) throw new Error("Browser session required.");
    const session = requireStaffPermission("settings.projects.manage");
    ensureManagementSeeded();
    const projects = readJsonStorage<Project[]>(STORAGE_KEYS.PROJECTS, []);
    const code = input.code.trim().toUpperCase();
    if (projects.some((p) => p.code.toUpperCase() === code)) {
      throw new ValidationError(`Project code ${code} already exists.`);
    }
    const now = new Date().toISOString();
    const created: Project = {
      id: `proj-${Date.now().toString(36)}`,
      code,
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
      metadata: { section: "projects" },
    });
    return created;
  },

  async updateProject(
    projectId: string,
    patch: Partial<CreateProjectInput> & { status?: Project["status"] }
  ): Promise<Project> {
    await simulateLatency(280, 480);
    if (!isBrowser()) throw new Error("Browser session required.");
    const session = requireStaffPermission("settings.projects.manage");
    ensureManagementSeeded();
    const projects = readJsonStorage<Project[]>(STORAGE_KEYS.PROJECTS, []);
    const idx = projects.findIndex((p) => p.id === projectId);
    if (idx === -1) throw new Error("Project not found.");

    const updated: Project = {
      ...projects[idx],
      ...(patch.code !== undefined ? { code: patch.code.trim().toUpperCase() } : {}),
      ...(patch.name !== undefined ? { name: patch.name.trim() } : {}),
      ...(patch.clientName !== undefined
        ? { clientName: patch.clientName.trim() }
        : {}),
      ...(patch.state !== undefined ? { state: patch.state.trim() } : {}),
      ...(patch.districts !== undefined ? { districts: patch.districts } : {}),
      ...(patch.totalSitesTarget !== undefined
        ? { totalSitesTarget: Math.max(1, Number(patch.totalSitesTarget) || 1) }
        : {}),
      ...(patch.startDate !== undefined ? { startDate: patch.startDate } : {}),
      ...(patch.targetDate !== undefined ? { targetDate: patch.targetDate } : {}),
      ...(patch.status !== undefined ? { status: patch.status } : {}),
      updatedAt: new Date().toISOString(),
    };
    const next = [...projects];
    next[idx] = updated;
    writeJsonStorage(STORAGE_KEYS.PROJECTS, next);
    appendAuditEntry({
      actorId: session.userId,
      actorName: session.name,
      actorRole: session.role,
      action: "PROJECT_UPDATED",
      entityType: "PROJECT",
      entityId: projectId,
      summary: `Updated project ${updated.code} (${updated.status})`,
      metadata: { section: "projects" },
    });
    return updated;
  },

  async listProjectSites(
    projectId: string,
    filters: {
      search?: string;
      district?: string;
      page?: number;
      pageSize?: number;
    } = {}
  ): Promise<PaginatedResult<Site>> {
    await simulateLatency(180, 320);
    if (!isBrowser()) return { items: [], page: 1, pageSize: 25, total: 0 };
    requireStaffPermission("settings.projects.manage");
    ensureManagementSeeded();
    let list = readJsonStorage<Site[]>(STORAGE_KEYS.SITES, []).filter(
      (s) => s.projectId === projectId
    );
    if (filters.district && filters.district !== "ALL") {
      list = list.filter((s) => s.district === filters.district);
    }
    if (filters.search?.trim()) {
      const q = filters.search.trim().toLowerCase();
      list = list.filter(
        (s) =>
          s.code.toLowerCase().includes(q) ||
          s.name.toLowerCase().includes(q) ||
          s.district.toLowerCase().includes(q) ||
          s.block.toLowerCase().includes(q)
      );
    }
    const page = Math.max(1, filters.page ?? 1);
    const pageSize = Math.max(1, filters.pageSize ?? 25);
    const start = (page - 1) * pageSize;
    return {
      items: list.slice(start, start + pageSize),
      page,
      pageSize,
      total: list.length,
    };
  },

  async updateSite(
    siteId: string,
    patch: {
      name: string;
      block: string;
      district: string;
      latitude: number;
      longitude: number;
      plannedPoles: number;
      geofenceRadiusMeters: number;
    }
  ): Promise<Site> {
    await simulateLatency(260, 440);
    if (!isBrowser()) throw new Error("Browser session required.");
    const session = requireStaffPermission("settings.projects.manage");
    ensureManagementSeeded();

    if (
      patch.latitude < 6 ||
      patch.latitude > 37 ||
      patch.longitude < 68 ||
      patch.longitude > 98
    ) {
      throw new ValidationError(
        "Latitude must be 6–37°N and longitude 68–98°E (India bounds)."
      );
    }
    const sites = readJsonStorage<Site[]>(STORAGE_KEYS.SITES, []);
    const idx = sites.findIndex((s) => s.id === siteId);
    if (idx === -1) throw new Error("Site not found.");

    const updated: Site = {
      ...sites[idx],
      name: patch.name.trim(),
      block: patch.block.trim(),
      district: patch.district.trim(),
      latitude: Number(patch.latitude),
      longitude: Number(patch.longitude),
      plannedPoles: Math.max(1, Math.round(patch.plannedPoles)),
      geofenceRadiusMeters: Math.max(50, Math.round(patch.geofenceRadiusMeters)),
      lastUpdatedAt: new Date().toISOString(),
    };
    const next = [...sites];
    next[idx] = updated;
    writeJsonStorage(STORAGE_KEYS.SITES, next);
    appendAuditEntry({
      actorId: session.userId,
      actorName: session.name,
      actorRole: session.role,
      action: "SITE_UPDATED",
      entityType: "SITE",
      entityId: siteId,
      summary: `Updated site ${updated.code} (${updated.name})`,
      metadata: { section: "projects" },
    });
    return updated;
  },

  async deleteSite(siteId: string): Promise<Site> {
    await simulateLatency(260, 440);
    if (!isBrowser()) throw new Error("Browser session required.");
    const session = requireStaffPermission("settings.projects.manage");
    ensureManagementSeeded();

    const sites = readJsonStorage<Site[]>(STORAGE_KEYS.SITES, []);
    const target = sites.find((s) => s.id === siteId);
    if (!target) throw new Error("Site not found.");

    const reports = readJsonStorage<StageReport[]>(STORAGE_KEYS.STAGE_REPORTS, []);
    const hasReports = reports.some((r) => r.siteId === siteId);
    if (target.assignedConsignmentIds.length > 0 || hasReports) {
      throw new ValidationError(
        `Cannot delete ${target.code}: site has ${target.assignedConsignmentIds.length} consignment(s) or field stage reports.`
      );
    }

    writeJsonStorage(
      STORAGE_KEYS.SITES,
      sites.filter((s) => s.id !== siteId)
    );
    appendAuditEntry({
      actorId: session.userId,
      actorName: session.name,
      actorRole: session.role,
      action: "SITE_DELETED",
      entityType: "SITE",
      entityId: siteId,
      summary: `Deleted site ${target.code} (${target.name})`,
      metadata: { section: "projects" },
    });
    return target;
  },

  async validateSiteCsv(
    projectId: string,
    csvText: string
  ): Promise<CsvSiteValidationPreview> {
    await simulateLatency(220, 380);
    if (!isBrowser()) {
      return {
        projectId,
        totalRows: 0,
        validCount: 0,
        duplicateCount: 0,
        invalidCount: 0,
        warningCount: 0,
        rows: [],
      };
    }
    requireStaffPermission("settings.projects.manage");
    ensureManagementSeeded();

    const cleaned = csvText.replace(/^\uFEFF/, "");
    const rawLines = cleaned
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);

    const existingCodes = new Set(
      readJsonStorage<Site[]>(STORAGE_KEYS.SITES, []).map((s) =>
        s.code.trim().toUpperCase()
      )
    );
    const seenInFile = new Set<string>();
    const rows: CsvSitePreviewRow[] = [];

    rawLines.forEach((line, idx) => {
      const cols = parseCsvLine(line);
      if (
        idx === 0 &&
        cols[0]?.toLowerCase() === "code" &&
        cols[1]?.toLowerCase().includes("name")
      ) {
        return; // skip header row
      }

      const [
        rawCode = "",
        rawName = "",
        rawBlock = "",
        rawDistrict = "",
        rawLat = "",
        rawLng = "",
        rawPoles = "",
      ] = cols;

      const code = rawCode.trim().toUpperCase();
      const name = rawName.trim();
      const block = rawBlock.trim() || rawDistrict.trim();
      const district = rawDistrict.trim();
      const lat = rawLat === "" ? null : Number(rawLat);
      const lng = rawLng === "" ? null : Number(rawLng);
      const poles = rawPoles === "" ? null : Number(rawPoles);

      const errors: string[] = [];
      const warnings: string[] = [];

      if (cols.length < 7) {
        errors.push("Expected 7 columns: code,name,block,district,lat,lng,plannedPoles");
      }
      if (!code) errors.push("Site code is required.");
      if (!name) errors.push("Site name is required.");
      if (!district) errors.push("District is required.");

      if (lat === null || !Number.isFinite(lat) || lat < 6 || lat > 37) {
        errors.push("Latitude must be within India bounds (6–37°N).");
      } else if (lat < 23.8 || lat > 30.5) {
        warnings.push("Latitude appears outside Uttar Pradesh.");
      }

      if (lng === null || !Number.isFinite(lng) || lng < 68 || lng > 98) {
        errors.push("Longitude must be within India bounds (68–98°E).");
      } else if (lng < 77 || lng > 84.7) {
        warnings.push("Longitude appears outside Uttar Pradesh.");
      }

      if (poles === null || !Number.isInteger(poles) || poles <= 0) {
        errors.push("plannedPoles must be a whole number > 0.");
      }

      let isDuplicate = false;
      if (code) {
        if (existingCodes.has(code)) {
          isDuplicate = true;
          errors.push(`Code "${code}" already exists in a project.`);
        } else if (seenInFile.has(code)) {
          isDuplicate = true;
          errors.push(`Code "${code}" is duplicated in this CSV.`);
        }
        seenInFile.add(code);
      }

      const status: CsvSitePreviewRow["status"] = isDuplicate
        ? "DUPLICATE"
        : errors.length > 0
        ? "INVALID"
        : "VALID";

      rows.push({
        rowNumber: idx + 1,
        status,
        code,
        name,
        block,
        district,
        lat,
        lng,
        plannedPoles: poles,
        errors,
        warnings,
      });
    });

    return {
      projectId,
      totalRows: rows.length,
      validCount: rows.filter((r) => r.status === "VALID").length,
      duplicateCount: rows.filter((r) => r.status === "DUPLICATE").length,
      invalidCount: rows.filter((r) => r.status === "INVALID").length,
      warningCount: rows.filter((r) => r.warnings.length > 0).length,
      rows,
    };
  },

  async importValidSites(
    projectId: string,
    rows: CsvSitePreviewRow[]
  ): Promise<{ inserted: Site[] }> {
    await simulateLatency(350, 620);
    if (!isBrowser()) throw new Error("Browser session required.");
    const session = requireStaffPermission("settings.projects.manage");
    ensureManagementSeeded();

    const validRows = rows.filter((r) => r.status === "VALID");
    if (validRows.length === 0) {
      throw new ValidationError("No valid site rows selected for import.");
    }

    const existingSites = readJsonStorage<Site[]>(STORAGE_KEYS.SITES, []);
    const existingCodes = new Set(existingSites.map((s) => s.code.toUpperCase()));
    const sla = normalizeSla(
      readJsonStorage<Partial<SlaConfig>>(
        STORAGE_KEYS.SLA_CONFIG,
        DEFAULT_SLA_CONFIG
      )
    );
    const now = new Date().toISOString();

    const inserted: Site[] = [];
    validRows.forEach((r, idx) => {
      if (existingCodes.has(r.code.toUpperCase())) return;
      existingCodes.add(r.code.toUpperCase());
      inserted.push({
        id: `site-${Date.now().toString(36)}-${idx}`,
        projectId,
        code: r.code.toUpperCase(),
        name: r.name,
        block: r.block || r.district,
        district: r.district,
        state: "Uttar Pradesh",
        latitude: r.lat ?? 25.4358,
        longitude: r.lng ?? 81.8463,
        geofenceRadiusMeters: sla.defaultGeofenceMeters || 200,
        installerId: "inst-sangam-01",
        installerName: "Sangam Grid Engineers",
        stage: "SITE_MARKING",
        progressPercent: 10,
        plannedPoles: r.plannedPoles ?? 30,
        installedPoles: 0,
        qcApproved: false,
        handoverComplete: false,
        assignedConsignmentIds: [],
        lastUpdatedAt: now,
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
        summary: `Imported ${inserted.length} validated site(s) via CSV`,
        metadata: {
          section: "projects",
          siteIds: inserted.map((s) => s.id),
        },
      });
    }

    return { inserted };
  },

  async undoImportedSites(siteIds: string[]): Promise<number> {
    await simulateLatency(240, 400);
    if (!isBrowser()) return 0;
    const session = requireStaffPermission("settings.projects.manage");
    const idSet = new Set(siteIds);
    const sites = readJsonStorage<Site[]>(STORAGE_KEYS.SITES, []);
    const remaining = sites.filter((s) => !idSet.has(s.id));
    const removedCount = sites.length - remaining.length;
    writeJsonStorage(STORAGE_KEYS.SITES, remaining);
    if (removedCount > 0) {
      appendAuditEntry({
        actorId: session.userId,
        actorName: session.name,
        actorRole: session.role,
        action: "SITES_IMPORT_UNDONE",
        entityType: "SITE",
        entityId: "bulk",
        summary: `Undid bulk CSV import of ${removedCount} site(s)`,
        metadata: { section: "projects" },
      });
    }
    return removedCount;
  },

  async bulkImportSitesCsv(
    projectId: string,
    csvText: string
  ): Promise<{ inserted: Site[]; errors: string[] }> {
    const preview = await this.validateSiteCsv(projectId, csvText);
    const errors = preview.rows
      .filter((r) => r.status !== "VALID")
      .map((r) => `Line ${r.rowNumber}: ${r.errors.join("; ")}`);
    if (preview.validCount === 0) {
      return { inserted: [], errors };
    }
    const { inserted } = await this.importValidSites(projectId, preview.rows);
    return { inserted, errors };
  },

  async getPrefs(): Promise<UserSettingsPrefs> {
    await simulateLatency(180, 320);
    if (!isBrowser()) {
      return {
        userId: "ssr",
        notifications: createDefaultNotificationPrefs(),
        display: DEFAULT_DISPLAY_PREFS,
        updatedAt: new Date(0).toISOString(),
      };
    }
    const session = requireStaffPermission("prefs.edit.self");
    const map = readAllPrefsMap();
    const existing = map[session.userId];
    if (existing) return existing;
    return {
      userId: session.userId,
      notifications: createDefaultNotificationPrefs(),
      display: DEFAULT_DISPLAY_PREFS,
      updatedAt: new Date().toISOString(),
    };
  },

  async updatePrefs(patch: {
    notifications?: UserNotificationPrefs;
    display?: UserDisplayPrefs;
  }): Promise<UserSettingsPrefs> {
    await simulateLatency(240, 420);
    if (!isBrowser()) throw new Error("Browser session required.");
    const session = requireStaffPermission("prefs.edit.self");
    const map = readAllPrefsMap();
    const current = map[session.userId] ?? {
      userId: session.userId,
      notifications: createDefaultNotificationPrefs(),
      display: DEFAULT_DISPLAY_PREFS,
      updatedAt: new Date().toISOString(),
    };

    const updated: UserSettingsPrefs = {
      userId: session.userId,
      notifications: patch.notifications ?? current.notifications,
      display: patch.display ?? current.display,
      updatedAt: new Date().toISOString(),
    };
    writeJsonStorage(STORAGE_KEYS.USER_PREFS, {
      ...map,
      [session.userId]: updated,
    });
    emitAppSyncEvent("suryanexa:prefs-updated");
    return updated;
  },

  async getSecurityPolicy(): Promise<SecurityPolicyConfig> {
    await simulateLatency(180, 320);
    if (!isBrowser()) return DEFAULT_SECURITY_POLICY;
    requireStaffSession();
    return readJsonStorage<SecurityPolicyConfig>(
      STORAGE_KEYS.SECURITY_POLICY,
      DEFAULT_SECURITY_POLICY
    );
  },

  async updateSecurityPolicy(input: {
    sessionTimeoutMinutes: number;
    requireStrongPasswords: boolean;
  }): Promise<SecurityPolicyConfig> {
    await simulateLatency(280, 480);
    if (!isBrowser()) throw new Error("Browser session required.");
    const session = requireStaffPermission("settings.security.manage");
    const mins = Number(input.sessionTimeoutMinutes);
    if (!Number.isFinite(mins) || mins < 5 || mins > 480) {
      throw new ValidationError("Session timeout must be between 5 and 480 minutes.");
    }
    const prev = readJsonStorage<SecurityPolicyConfig>(
      STORAGE_KEYS.SECURITY_POLICY,
      DEFAULT_SECURITY_POLICY
    );
    const updated: SecurityPolicyConfig = {
      sessionTimeoutMinutes: Math.round(mins),
      requireStrongPasswords: input.requireStrongPasswords,
      updatedAt: new Date().toISOString(),
    };
    writeJsonStorage(STORAGE_KEYS.SECURITY_POLICY, updated);
    appendAuditEntry({
      actorId: session.userId,
      actorName: session.name,
      actorRole: session.role,
      action: "SECURITY_POLICY_UPDATED",
      entityType: "SECURITY_POLICY",
      entityId: "default",
      summary: `Updated idle timeout to ${updated.sessionTimeoutMinutes}m, strong passwords ${updated.requireStrongPasswords ? "ON" : "OFF"}`,
      metadata: {
        section: "security",
        diffs: [
          ...(prev.sessionTimeoutMinutes !== updated.sessionTimeoutMinutes
            ? [
                {
                  field: "sessionTimeoutMinutes",
                  label: "Idle Session Timeout",
                  oldValue: `${prev.sessionTimeoutMinutes}m`,
                  newValue: `${updated.sessionTimeoutMinutes}m`,
                },
              ]
            : []),
          ...(prev.requireStrongPasswords !== updated.requireStrongPasswords
            ? [
                {
                  field: "requireStrongPasswords",
                  label: "Require Strong Passwords",
                  oldValue: String(prev.requireStrongPasswords),
                  newValue: String(updated.requireStrongPasswords),
                },
              ]
            : []),
        ],
      },
    });
    emitAppSyncEvent("suryanexa:security-updated");
    return updated;
  },

  async changeOwnPassword(
    currentPassword: string,
    newPassword: string
  ): Promise<void> {
    await simulateLatency(300, 500);
    if (!isBrowser()) throw new Error("Browser session required.");
    const session = requireStaffPermission("prefs.edit.self");
    const staff = ensureSeededStaff();
    const idx = staff.findIndex((s) => s.id === session.userId);
    if (idx === -1) throw new Error("Staff account not found.");
    if (staff[idx].password !== currentPassword) {
      throw new ValidationError("Current password is incorrect.");
    }
    const policy = readJsonStorage<SecurityPolicyConfig>(
      STORAGE_KEYS.SECURITY_POLICY,
      DEFAULT_SECURITY_POLICY
    );
    if (policy.requireStrongPasswords) {
      const strong =
        newPassword.length >= 8 &&
        /[A-Z]/.test(newPassword) &&
        /[0-9]/.test(newPassword);
      if (!strong) {
        throw new ValidationError(
          "Strong password policy is enabled: use at least 8 chars, 1 uppercase letter, and 1 number."
        );
      }
    } else if (newPassword.length < 6) {
      throw new ValidationError("New password must be at least 6 characters.");
    }
    const next = [...staff];
    next[idx] = {
      ...staff[idx],
      password: newPassword,
      updatedAt: new Date().toISOString(),
    };
    writeJsonStorage(STORAGE_KEYS.STAFF_USERS, next);
    appendAuditEntry({
      actorId: session.userId,
      actorName: session.name,
      actorRole: session.role,
      action: "SELF_PASSWORD_CHANGED",
      entityType: "STAFF_USER",
      entityId: session.userId,
      summary: `${session.name} updated their account password`,
      metadata: { section: "security" },
    });
  },

  async listMockActiveSessions(): Promise<MockStaffSessionRecord[]> {
    await simulateLatency(180, 300);
    if (!isBrowser()) return [];
    requireStaffPermission("prefs.edit.self");
    const now = Date.now();
    return [
      {
        id: "sess-current",
        deviceLabel: "This Browser · Surya Sangam Console",
        location: "Prayagraj, UP",
        lastActiveAt: new Date(now).toISOString(),
        isCurrent: true,
      },
      {
        id: "sess-tablet-02",
        deviceLabel: "Field Tablet · Chrome Android",
        location: "Lucknow Hub, UP",
        lastActiveAt: new Date(now - 2 * 3600 * 1000).toISOString(),
        isCurrent: false,
      },
    ];
  },

  async signOutOtherSessions(): Promise<MockStaffSessionRecord[]> {
    await simulateLatency(260, 420);
    if (!isBrowser()) return [];
    const session = requireStaffPermission("prefs.edit.self");
    appendAuditEntry({
      actorId: session.userId,
      actorName: session.name,
      actorRole: session.role,
      action: "OTHER_SESSIONS_REVOKED",
      entityType: "STAFF_USER",
      entityId: session.userId,
      summary: `Revoked other active sessions for ${session.name}`,
      metadata: { section: "security" },
    });
    return [
      {
        id: "sess-current",
        deviceLabel: "This Browser · Surya Sangam Console",
        location: "Prayagraj, UP",
        lastActiveAt: new Date().toISOString(),
        isCurrent: true,
      },
    ];
  },

  async exportSettingsBundle(): Promise<SettingsBundleExport> {
    await simulateLatency(220, 380);
    if (!isBrowser()) {
      throw new Error("Browser session required.");
    }
    requireStaffPermission("settings.data.manage");
    ensureManagementSeeded();
    const sla = normalizeSla(
      readJsonStorage<Partial<SlaConfig>>(
        STORAGE_KEYS.SLA_CONFIG,
        DEFAULT_SLA_CONFIG
      )
    );
    const routeOverrides = ensureRouteOverridesSeeded();
    const prefs = await this.getPrefs();
    return {
      schemaVersion: 1,
      exportedAt: new Date().toISOString(),
      sla,
      routeOverrides,
      displayDefaults: prefs.display,
    };
  },

  async importSettingsBundle(bundle: unknown): Promise<{
    sla: SlaConfig;
    routeOverrides: RouteTatOverride[];
    displayDefaults: UserDisplayPrefs;
  }> {
    await simulateLatency(320, 560);
    if (!isBrowser()) throw new Error("Browser session required.");
    const session = requireStaffPermission("settings.data.manage");
    if (!bundle || typeof bundle !== "object") {
      throw new ValidationError("Invalid settings JSON object.");
    }
    const raw = bundle as Partial<SettingsBundleExport>;
    if (!raw.sla || typeof raw.sla !== "object") {
      throw new ValidationError("Settings JSON missing required 'sla' object.");
    }
    const nextSla = normalizeSla(raw.sla);
    validateSla(nextSla);
    const nextOverrides = Array.isArray(raw.routeOverrides)
      ? raw.routeOverrides
      : ensureRouteOverridesSeeded();
    const nextDisplay = raw.displayDefaults
      ? { ...DEFAULT_DISPLAY_PREFS, ...raw.displayDefaults }
      : DEFAULT_DISPLAY_PREFS;

    writeJsonStorage(STORAGE_KEYS.SLA_CONFIG, nextSla);
    writeJsonStorage(STORAGE_KEYS.ROUTE_TAT_OVERRIDES, nextOverrides);
    const map = readAllPrefsMap();
    const current = map[session.userId];
    writeJsonStorage(STORAGE_KEYS.USER_PREFS, {
      ...map,
      [session.userId]: {
        userId: session.userId,
        notifications:
          current?.notifications ?? createDefaultNotificationPrefs(),
        display: nextDisplay,
        updatedAt: new Date().toISOString(),
      },
    });
    appendAuditEntry({
      actorId: session.userId,
      actorName: session.name,
      actorRole: session.role,
      action: "SETTINGS_BUNDLE_IMPORTED",
      entityType: "SYSTEM",
      entityId: "settings_bundle",
      summary: `Imported settings JSON (SLA + ${nextOverrides.length} route override(s))`,
      metadata: { section: "data" },
    });
    emitAppSyncEvent("suryanexa:sla-updated");
    emitAppSyncEvent("suryanexa:prefs-updated");
    return {
      sla: nextSla,
      routeOverrides: nextOverrides,
      displayDefaults: nextDisplay,
    };
  },

  async getEnvironmentSummary(): Promise<{
    lastResetAt: string | null;
    mgmtKeyCount: number;
    traderKeyCount: number;
    seedVersion: string;
  }> {
    await simulateLatency(150, 260);
    if (!isBrowser()) {
      return {
        lastResetAt: null,
        mgmtKeyCount: 0,
        traderKeyCount: 0,
        seedVersion: MGMT_SEED_VERSION,
      };
    }
    requireStaffPermission("settings.data.manage");
    let mgmtKeyCount = 0;
    let traderKeyCount = 0;
    for (let i = 0; i < window.localStorage.length; i += 1) {
      const k = window.localStorage.key(i) || "";
      if (k.startsWith("suryanexa_mgmt_")) mgmtKeyCount += 1;
      else if (k.startsWith("suryanexa_trader_")) traderKeyCount += 1;
    }
    return {
      lastResetAt: readJsonStorage<string | null>(STORAGE_KEYS.LAST_RESET_AT, null),
      mgmtKeyCount,
      traderKeyCount,
      seedVersion: MGMT_SEED_VERSION,
    };
  },

  async reseedMissingDemoData(): Promise<{ restoredCount: number }> {
    await simulateLatency(300, 520);
    if (!isBrowser()) return { restoredCount: 0 };
    const session = requireStaffPermission("settings.data.manage");
    let missing = 0;
    for (const k of MANAGEMENT_STORAGE_KEYS) {
      if (!window.localStorage.getItem(k)) missing += 1;
    }
    ensureManagementSeeded();
    ensureRouteOverridesSeeded();
    appendAuditEntry({
      actorId: session.userId,
      actorName: session.name,
      actorRole: session.role,
      action: "MGMT_DEMO_RESEEDED",
      entityType: "SYSTEM",
      entityId: "suryanexa_mgmt_v1",
      summary: `Non-destructive demo re-seed (${missing} missing key(s) initialized)`,
      metadata: { section: "data" },
    });
    return { restoredCount: missing };
  },

  async resetDemoData(): Promise<void> {
    await simulateLatency(350, 620);
    if (!isBrowser()) return;
    const session = requireStaffPermission("settings.data.manage");
    resetManagementDemoData(true);
    const now = new Date().toISOString();
    writeJsonStorage(STORAGE_KEYS.LAST_RESET_AT, now);
    appendAuditEntry({
      actorId: session.userId,
      actorName: session.name,
      actorRole: session.role,
      action: "MGMT_DEMO_RESET",
      entityType: "SYSTEM",
      entityId: "suryanexa_mgmt_v1",
      summary: "Reset management demo stores to initial seed state (trader data preserved)",
      metadata: { section: "data" },
    });
    emitAppSyncEvent("suryanexa:sla-updated");
    emitAppSyncEvent("suryanexa:alerts-updated");
    emitAppSyncEvent("suryanexa:consignments-updated");
  },

  async listSettingsHistory(filters: {
    section?: string;
    actor?: string;
    fromDate?: string;
    toDate?: string;
    page?: number;
    pageSize?: number;
  } = {}): Promise<PaginatedResult<AuditLogEntry>> {
    await simulateLatency(200, 360);
    if (!isBrowser()) return { items: [], page: 1, pageSize: 20, total: 0 };
    requireStaffPermission("audit:view");
    ensureManagementSeeded();

    const SETTINGS_ENTITY_TYPES = new Set([
      "SLA_CONFIG",
      "ROUTE_OVERRIDE",
      "STAFF_USER",
      "PROJECT",
      "SITE",
      "SECURITY_POLICY",
      "SYSTEM",
    ]);

    let logs = readJsonStorage<AuditLogEntry[]>(STORAGE_KEYS.AUDIT_LOG, []).filter(
      (l) => SETTINGS_ENTITY_TYPES.has(l.entityType)
    );

    if (filters.section && filters.section !== "ALL") {
      logs = logs.filter(
        (l) => l.metadata?.section === filters.section
      );
    }
    if (filters.actor?.trim()) {
      const q = filters.actor.trim().toLowerCase();
      logs = logs.filter(
        (l) =>
          l.actorName.toLowerCase().includes(q) ||
          l.actorId.toLowerCase().includes(q) ||
          l.summary.toLowerCase().includes(q)
      );
    }
    if (filters.fromDate) {
      logs = logs.filter((l) => l.timestamp.slice(0, 10) >= filters.fromDate!);
    }
    if (filters.toDate) {
      logs = logs.filter((l) => l.timestamp.slice(0, 10) <= filters.toDate!);
    }

    const sorted = logs.sort((a, b) => b.timestamp.localeCompare(a.timestamp));
    const page = Math.max(1, filters.page ?? 1);
    const pageSize = Math.max(1, filters.pageSize ?? 15);
    const start = (page - 1) * pageSize;

    return {
      items: sorted.slice(start, start + pageSize),
      page,
      pageSize,
      total: sorted.length,
    };
  },

  async revertHistoryEntry(auditId: string): Promise<AuditLogEntry> {
    await simulateLatency(300, 500);
    if (!isBrowser()) throw new Error("Browser session required.");
    const session = requireStaffPermission("settings.sla.edit");
    const logs = readJsonStorage<AuditLogEntry[]>(STORAGE_KEYS.AUDIT_LOG, []);
    const target = logs.find((l) => l.id === auditId);
    if (!target) throw new Error("Audit entry not found.");

    if (target.entityType === "SLA_CONFIG" && target.metadata?.before) {
      const current = normalizeSla(
        readJsonStorage<Partial<SlaConfig>>(
          STORAGE_KEYS.SLA_CONFIG,
          DEFAULT_SLA_CONFIG
        )
      );
      const beforeSla = normalizeSla(target.metadata.before as Partial<SlaConfig>);
      validateSla(beforeSla);
      const diffs = computeSlaDiffs(current, beforeSla);
      writeJsonStorage(STORAGE_KEYS.SLA_CONFIG, beforeSla);
      const entry = appendAuditEntry({
        actorId: session.userId,
        actorName: session.name,
        actorRole: session.role,
        action: "SLA_CONFIG_REVERTED",
        entityType: "SLA_CONFIG",
        entityId: "default",
        summary: `Reverted SLA configuration to state prior to ${target.action}`,
        metadata: {
          section: "alerts-sla",
          revertedFromAuditId: auditId,
          diffs,
          before: current,
          after: beforeSla,
        },
      });
      await alertService.evaluateTelemetryRules();
      emitAppSyncEvent("suryanexa:sla-updated");
      emitAppSyncEvent("suryanexa:alerts-updated");
      return entry;
    }

    if (target.entityType === "ROUTE_OVERRIDE" && Array.isArray(target.metadata?.before)) {
      const current = ensureRouteOverridesSeeded();
      const beforeList = target.metadata.before as RouteTatOverride[];
      writeJsonStorage(STORAGE_KEYS.ROUTE_TAT_OVERRIDES, beforeList);
      const entry = appendAuditEntry({
        actorId: session.userId,
        actorName: session.name,
        actorRole: session.role,
        action: "ROUTE_OVERRIDE_REVERTED",
        entityType: "ROUTE_OVERRIDE",
        entityId: target.entityId,
        summary: `Reverted route TAT overrides to state prior to ${target.action}`,
        metadata: {
          section: "alerts-sla",
          revertedFromAuditId: auditId,
          before: current,
          after: beforeList,
        },
      });
      emitAppSyncEvent("suryanexa:sla-updated");
      return entry;
    }

    throw new ForbiddenError(
      "Only SLA threshold and Route TAT override changes can be reverted."
    );
  },
};
