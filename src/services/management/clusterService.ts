import type { LocationCluster, Project, SiteSurvey } from "@/types";
import { requireStaffPermission, requireStaffSession } from "../shared/authShared";
import {
  readJsonStorage,
  simulateLatency,
  STORAGE_KEYS,
  writeJsonStorage,
} from "../shared/localStore";
import { ensureManagementSeeded } from "./seedData";
import { surveyService } from "./surveyService";

function daysAgo(days: number): string {
  return new Date(Date.now() - days * 86400 * 1000).toISOString();
}

export const CLUSTER_HEATMAP_COLORS = [
  { value: "#059669", label: "Emerald" },
  { value: "#2563eb", label: "Blue" },
  { value: "#d97706", label: "Amber" },
  { value: "#7c3aed", label: "Violet" },
  { value: "#e11d48", label: "Rose" },
  { value: "#0891b2", label: "Cyan" },
] as const;

const DEFAULT_CLUSTERS: LocationCluster[] = [
  {
    id: "cl-001",
    projectId: "proj-up-east",
    name: "Prayagraj North Batch 1",
    code: "PRY-N1",
    status: "finalized",
    heatmapColor: "#059669",
    warehouseName: "Prayagraj Central Warehouse",
    dropLocationName: "Naini Block Yard",
    dropLatitude: 25.3892,
    dropLongitude: 81.864,
    surveyIds: ["srv-001", "srv-002"],
    createdAt: daysAgo(12),
    updatedAt: daysAgo(4),
  },
  {
    id: "cl-002",
    projectId: "proj-awadh-cent",
    name: "Mohanlalganj Cluster A",
    code: "LKO-A1",
    status: "draft",
    heatmapColor: "#2563eb",
    warehouseName: "Lucknow Regional Depot",
    dropLocationName: "Mohanlalganj Panchayat Chowk",
    dropLatitude: 26.6845,
    dropLongitude: 80.986,
    surveyIds: ["srv-003"],
    createdAt: daysAgo(6),
    updatedAt: daysAgo(2),
  },
];

function loadClusters(): LocationCluster[] {
  const existing = readJsonStorage<LocationCluster[] | null>(
    STORAGE_KEYS.LOCATION_CLUSTERS,
    null
  );
  if (existing && existing.length > 0) return existing;
  writeJsonStorage(STORAGE_KEYS.LOCATION_CLUSTERS, DEFAULT_CLUSTERS);
  return DEFAULT_CLUSTERS;
}

export const clusterService = {
  async loadAll(): Promise<{
    clusters: LocationCluster[];
    projects: Project[];
    surveys: SiteSurvey[];
  }> {
    await simulateLatency(160, 260);
    requireStaffSession();
    ensureManagementSeeded();
    const surveys = await surveyService.list();
    return {
      clusters: loadClusters(),
      projects: readJsonStorage<Project[]>(STORAGE_KEYS.PROJECTS, []),
      surveys,
    };
  },

  async create(input: {
    projectId: string;
    name: string;
    code?: string;
    heatmapColor: string;
    warehouseName?: string;
    dropLocationName?: string;
    dropLatitude?: number | null;
    dropLongitude?: number | null;
    surveyIds: string[];
  }): Promise<LocationCluster> {
    await simulateLatency(180, 280);
    requireStaffPermission("partners:write");
    const list = loadClusters();
    const now = new Date().toISOString();
    const cluster: LocationCluster = {
      id: `cl-${Date.now().toString(36)}`,
      projectId: input.projectId,
      name: input.name.trim(),
      code: input.code?.trim().toUpperCase() || undefined,
      status: "draft",
      heatmapColor: input.heatmapColor || "#059669",
      warehouseName: input.warehouseName?.trim() || undefined,
      dropLocationName: input.dropLocationName?.trim() || undefined,
      dropLatitude: input.dropLatitude ?? null,
      dropLongitude: input.dropLongitude ?? null,
      surveyIds: input.surveyIds,
      createdAt: now,
      updatedAt: now,
    };
    writeJsonStorage(STORAGE_KEYS.LOCATION_CLUSTERS, [cluster, ...list]);
    return cluster;
  },

  async update(
    id: string,
    input: {
      name: string;
      code?: string;
      heatmapColor: string;
      warehouseName?: string;
      dropLocationName?: string;
      dropLatitude?: number | null;
      dropLongitude?: number | null;
      surveyIds: string[];
    }
  ): Promise<LocationCluster> {
    await simulateLatency(160, 260);
    requireStaffPermission("partners:write");
    const list = loadClusters();
    const idx = list.findIndex((c) => c.id === id);
    if (idx === -1) throw new Error("Cluster not found.");
    const updated: LocationCluster = {
      ...list[idx],
      name: input.name.trim(),
      code: input.code?.trim().toUpperCase() || undefined,
      heatmapColor: input.heatmapColor || list[idx].heatmapColor,
      warehouseName: input.warehouseName?.trim() || undefined,
      dropLocationName: input.dropLocationName?.trim() || undefined,
      dropLatitude: input.dropLatitude ?? null,
      dropLongitude: input.dropLongitude ?? null,
      surveyIds: input.surveyIds,
      updatedAt: new Date().toISOString(),
    };
    const next = [...list];
    next[idx] = updated;
    writeJsonStorage(STORAGE_KEYS.LOCATION_CLUSTERS, next);
    return updated;
  },

  async finalize(id: string): Promise<LocationCluster> {
    await simulateLatency(140, 240);
    requireStaffPermission("partners:write");
    const list = loadClusters();
    const idx = list.findIndex((c) => c.id === id);
    if (idx === -1) throw new Error("Cluster not found.");
    const updated: LocationCluster = {
      ...list[idx],
      status: "finalized",
      updatedAt: new Date().toISOString(),
    };
    const next = [...list];
    next[idx] = updated;
    writeJsonStorage(STORAGE_KEYS.LOCATION_CLUSTERS, next);
    return updated;
  },

  async remove(id: string): Promise<void> {
    await simulateLatency(140, 220);
    requireStaffPermission("settings.staff.manage");
    const next = loadClusters().filter((c) => c.id !== id);
    writeJsonStorage(STORAGE_KEYS.LOCATION_CLUSTERS, next);
  },
};
