import type { AppNotification } from "@/types";
import { requireStaffSession } from "../shared/authShared";
import {
  emitAppSyncEvent,
  isBrowser,
  readJsonStorage,
  simulateLatency,
  STORAGE_KEYS,
  writeJsonStorage,
} from "../shared/localStore";
import { ensureManagementSeeded } from "./seedData";

export const notificationService = {
  async list(): Promise<AppNotification[]> {
    await simulateLatency(220, 420);
    if (!isBrowser()) return [];
    requireStaffSession();
    ensureManagementSeeded();
    const all = readJsonStorage<AppNotification[]>(
      STORAGE_KEYS.NOTIFICATIONS,
      []
    );
    return all
      .filter((n) => n.audience === "MANAGEMENT")
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  },

  async getUnreadCount(): Promise<number> {
    if (!isBrowser()) return 0;
    requireStaffSession();
    ensureManagementSeeded();
    const all = readJsonStorage<AppNotification[]>(
      STORAGE_KEYS.NOTIFICATIONS,
      []
    );
    return all.filter((n) => n.audience === "MANAGEMENT" && !n.read).length;
  },

  async markRead(notificationId: string): Promise<void> {
    await simulateLatency(180, 320);
    if (!isBrowser()) return;
    requireStaffSession();
    const all = readJsonStorage<AppNotification[]>(
      STORAGE_KEYS.NOTIFICATIONS,
      []
    );
    const next = all.map((n) =>
      n.id === notificationId ? { ...n, read: true } : n
    );
    writeJsonStorage(STORAGE_KEYS.NOTIFICATIONS, next);
    emitAppSyncEvent("suryanexa:notifications-updated");
  },

  async markAllRead(): Promise<void> {
    await simulateLatency(220, 380);
    if (!isBrowser()) return;
    requireStaffSession();
    const all = readJsonStorage<AppNotification[]>(
      STORAGE_KEYS.NOTIFICATIONS,
      []
    );
    const next = all.map((n) =>
      n.audience === "MANAGEMENT" ? { ...n, read: true } : n
    );
    writeJsonStorage(STORAGE_KEYS.NOTIFICATIONS, next);
    emitAppSyncEvent("suryanexa:notifications-updated");
  },
};
