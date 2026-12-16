import type { AuditLogEntry } from "@/types";
import { requireStaffPermission, requireStaffSession } from "../shared/authShared";
import {
  isBrowser,
  readJsonStorage,
  simulateLatency,
  STORAGE_KEYS,
} from "../shared/localStore";
import { ensureManagementSeeded } from "./seedData";

export interface AuditFilterOptions {
  actor?: string;
  entityType?: string;
  action?: string;
  fromDate?: string;
  toDate?: string;
}

export const auditService = {
  async list(filters: AuditFilterOptions = {}): Promise<AuditLogEntry[]> {
    await simulateLatency(280, 480);
    if (!isBrowser()) return [];
    requireStaffPermission("audit:view");
    ensureManagementSeeded();

    let logs = readJsonStorage<AuditLogEntry[]>(STORAGE_KEYS.AUDIT_LOG, []);
    if (filters.actor?.trim()) {
      const q = filters.actor.trim().toLowerCase();
      logs = logs.filter(
        (l) =>
          l.actorName.toLowerCase().includes(q) ||
          l.actorId.toLowerCase().includes(q)
      );
    }
    if (filters.entityType && filters.entityType !== "ALL") {
      logs = logs.filter((l) => l.entityType === filters.entityType);
    }
    if (filters.action && filters.action !== "ALL") {
      logs = logs.filter((l) => l.action.includes(filters.action!));
    }
    if (filters.fromDate) {
      logs = logs.filter((l) => l.timestamp.slice(0, 10) >= filters.fromDate!);
    }
    if (filters.toDate) {
      logs = logs.filter((l) => l.timestamp.slice(0, 10) <= filters.toDate!);
    }

    return logs.sort((a, b) => b.timestamp.localeCompare(a.timestamp));
  },

  async listByEntity(entityId: string): Promise<AuditLogEntry[]> {
    await simulateLatency(220, 380);
    if (!isBrowser()) return [];
    requireStaffSession();
    ensureManagementSeeded();
    const logs = readJsonStorage<AuditLogEntry[]>(STORAGE_KEYS.AUDIT_LOG, []);
    return logs
      .filter((l) => l.entityId === entityId)
      .sort((a, b) => b.timestamp.localeCompare(a.timestamp));
  },
};
