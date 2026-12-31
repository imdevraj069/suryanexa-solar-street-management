import type { DriverCheckpoint, DriverCheckpointType, TruckDriver } from "@/types";
import { requireStaffPermission, requireStaffSession } from "../shared/authShared";
import {
  readJsonStorage,
  simulateLatency,
  STORAGE_KEYS,
  writeJsonStorage,
} from "../shared/localStore";

function minsAgo(mins: number): string {
  return new Date(Date.now() - mins * 60 * 1000).toISOString();
}

function daysAgo(days: number): string {
  return new Date(Date.now() - days * 86400 * 1000).toISOString();
}

const DEFAULT_DRIVERS: TruckDriver[] = [
  {
    id: "drv-001",
    fullName: "Mahesh Patel",
    email: "mahesh.patel@suryanexa-fleet.in",
    phone: "9838112201",
    vehicleNumber: "UP70AB4821",
    trackingToken: "trk-up70-4821-demo",
    isActive: true,
    tempPassword: "Driver@4821",
    lastLatitude: 25.4484,
    lastLongitude: 81.8333,
    lastUpdatedAt: minsAgo(4),
    createdAt: daysAgo(30),
    updatedAt: minsAgo(4),
  },
  {
    id: "drv-002",
    fullName: "Suresh Nishad",
    email: "suresh.nishad@suryanexa-fleet.in",
    phone: "9450223344",
    vehicleNumber: "UP65CT9014",
    trackingToken: "trk-up65-9014-demo",
    isActive: true,
    tempPassword: "Driver@9014",
    lastLatitude: 25.3356,
    lastLongitude: 82.9901,
    lastUpdatedAt: minsAgo(11),
    createdAt: daysAgo(24),
    updatedAt: minsAgo(11),
  },
  {
    id: "drv-003",
    fullName: "Vikram Singh",
    email: "vikram.singh@suryanexa-fleet.in",
    phone: "9935778899",
    vehicleNumber: "UP32KL2270",
    trackingToken: "trk-up32-2270-demo",
    isActive: false,
    tempPassword: "Driver@2270",
    lastLatitude: 26.8124,
    lastLongitude: 80.9122,
    lastUpdatedAt: minsAgo(140),
    createdAt: daysAgo(40),
    updatedAt: minsAgo(140),
  },
  {
    id: "drv-004",
    fullName: "Raju Bind",
    email: "raju.bind@suryanexa-fleet.in",
    phone: "9792445512",
    vehicleNumber: "UP63MN5508",
    trackingToken: "trk-up63-5508-demo",
    isActive: true,
    tempPassword: "Driver@5508",
    lastLatitude: null,
    lastLongitude: null,
    lastUpdatedAt: null,
    createdAt: daysAgo(5),
    updatedAt: daysAgo(5),
  },
];

const DEFAULT_CHECKPOINTS: DriverCheckpoint[] = [
  {
    id: "cp-101",
    driverId: "drv-001",
    name: "Prayagraj Central Warehouse",
    type: "origin",
    latitude: 25.4358,
    longitude: 81.8463,
    sequenceOrder: 1,
    isCrossed: true,
    createdAt: daysAgo(2),
  },
  {
    id: "cp-102",
    driverId: "drv-001",
    name: "Handia Toll Plaza",
    type: "checkpoint",
    latitude: 25.3742,
    longitude: 82.1846,
    sequenceOrder: 2,
    isCrossed: false,
    createdAt: daysAgo(2),
  },
  {
    id: "cp-103",
    driverId: "drv-001",
    name: "Mirzapur Depot Site",
    type: "destination",
    latitude: 25.146,
    longitude: 82.569,
    sequenceOrder: 3,
    isCrossed: false,
    createdAt: daysAgo(2),
  },
  {
    id: "cp-201",
    driverId: "drv-002",
    name: "Varanasi Yard",
    type: "origin",
    latitude: 25.3176,
    longitude: 82.9739,
    sequenceOrder: 1,
    isCrossed: true,
    createdAt: daysAgo(1),
  },
  {
    id: "cp-202",
    driverId: "drv-002",
    name: "Chiraigaon Block HQ",
    type: "destination",
    latitude: 25.3891,
    longitude: 83.0412,
    sequenceOrder: 2,
    isCrossed: false,
    createdAt: daysAgo(1),
  },
];

function loadDrivers(): TruckDriver[] {
  const existing = readJsonStorage<TruckDriver[] | null>(STORAGE_KEYS.TRUCK_DRIVERS, null);
  if (existing && existing.length > 0) return existing;
  writeJsonStorage(STORAGE_KEYS.TRUCK_DRIVERS, DEFAULT_DRIVERS);
  return DEFAULT_DRIVERS;
}

function loadCheckpoints(): DriverCheckpoint[] {
  const existing = readJsonStorage<DriverCheckpoint[] | null>(
    STORAGE_KEYS.DRIVER_CHECKPOINTS,
    null
  );
  if (existing && existing.length > 0) return existing;
  writeJsonStorage(STORAGE_KEYS.DRIVER_CHECKPOINTS, DEFAULT_CHECKPOINTS);
  return DEFAULT_CHECKPOINTS;
}

export const driverService = {
  async list(): Promise<{ drivers: TruckDriver[]; checkpoints: DriverCheckpoint[] }> {
    await simulateLatency(180, 320);
    requireStaffSession();
    return {
      drivers: loadDrivers(),
      checkpoints: loadCheckpoints(),
    };
  },

  async create(input: {
    fullName: string;
    email: string;
    phone?: string;
    vehicleNumber?: string;
    password: string;
  }): Promise<TruckDriver> {
    await simulateLatency(220, 360);
    requireStaffPermission("partners:write");
    const list = loadDrivers();
    const normalizedEmail = input.email.trim().toLowerCase();
    if (list.some((d) => d.email.toLowerCase() === normalizedEmail)) {
      throw new Error("A driver with this email already exists.");
    }
    const now = new Date().toISOString();
    const rand = Math.random().toString(36).slice(2, 6);
    const driver: TruckDriver = {
      id: `drv-${Date.now().toString(36)}`,
      fullName: input.fullName.trim(),
      email: normalizedEmail,
      phone: input.phone?.trim() || undefined,
      vehicleNumber: input.vehicleNumber?.trim().toUpperCase() || undefined,
      trackingToken: `trk-${Date.now().toString(36)}-${rand}`,
      isActive: true,
      tempPassword: input.password,
      lastLatitude: null,
      lastLongitude: null,
      lastUpdatedAt: null,
      createdAt: now,
      updatedAt: now,
    };
    writeJsonStorage(STORAGE_KEYS.TRUCK_DRIVERS, [driver, ...list]);
    return driver;
  },

  async toggleTracking(driverId: string): Promise<TruckDriver> {
    await simulateLatency(160, 260);
    requireStaffPermission("partners:write");
    const list = loadDrivers();
    const idx = list.findIndex((d) => d.id === driverId);
    if (idx === -1) throw new Error("Driver not found.");
    const updated: TruckDriver = {
      ...list[idx],
      isActive: !list[idx].isActive,
      updatedAt: new Date().toISOString(),
    };
    const next = [...list];
    next[idx] = updated;
    writeJsonStorage(STORAGE_KEYS.TRUCK_DRIVERS, next);
    return updated;
  },

  async resetPassword(driverId: string, nextPassword: string): Promise<TruckDriver> {
    await simulateLatency(160, 260);
    requireStaffPermission("partners:write");
    if (nextPassword.trim().length < 6) {
      throw new Error("Password must be at least 6 characters.");
    }
    const list = loadDrivers();
    const idx = list.findIndex((d) => d.id === driverId);
    if (idx === -1) throw new Error("Driver not found.");
    const updated: TruckDriver = {
      ...list[idx],
      tempPassword: nextPassword.trim(),
      updatedAt: new Date().toISOString(),
    };
    const next = [...list];
    next[idx] = updated;
    writeJsonStorage(STORAGE_KEYS.TRUCK_DRIVERS, next);
    return updated;
  },

  async addCheckpoint(input: {
    driverId: string;
    name: string;
    type: DriverCheckpointType;
    latitude: number;
    longitude: number;
    sequenceOrder: number;
  }): Promise<DriverCheckpoint> {
    await simulateLatency(160, 280);
    requireStaffPermission("partners:write");
    const list = loadCheckpoints();
    const cp: DriverCheckpoint = {
      id: `cp-${Date.now().toString(36)}`,
      driverId: input.driverId,
      name: input.name.trim(),
      type: input.type,
      latitude: input.latitude,
      longitude: input.longitude,
      sequenceOrder: input.sequenceOrder || 1,
      isCrossed: false,
      createdAt: new Date().toISOString(),
    };
    writeJsonStorage(STORAGE_KEYS.DRIVER_CHECKPOINTS, [...list, cp]);
    return cp;
  },

  async updateCheckpoint(
    id: string,
    input: {
      name: string;
      type: DriverCheckpointType;
      latitude: number;
      longitude: number;
      sequenceOrder: number;
    }
  ): Promise<DriverCheckpoint> {
    await simulateLatency(160, 280);
    requireStaffPermission("partners:write");
    const list = loadCheckpoints();
    const idx = list.findIndex((c) => c.id === id);
    if (idx === -1) throw new Error("Checkpoint not found.");
    const updated: DriverCheckpoint = {
      ...list[idx],
      name: input.name.trim(),
      type: input.type,
      latitude: input.latitude,
      longitude: input.longitude,
      sequenceOrder: input.sequenceOrder || 1,
    };
    const next = [...list];
    next[idx] = updated;
    writeJsonStorage(STORAGE_KEYS.DRIVER_CHECKPOINTS, next);
    return updated;
  },

  async deleteCheckpoint(id: string): Promise<void> {
    await simulateLatency(140, 240);
    requireStaffPermission("partners:write");
    const list = loadCheckpoints();
    writeJsonStorage(
      STORAGE_KEYS.DRIVER_CHECKPOINTS,
      list.filter((c) => c.id !== id)
    );
  },
};
