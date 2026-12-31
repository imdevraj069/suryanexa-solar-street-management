import type { AgentProjectAssignment, FieldAgent, Project } from "@/types";
import { requireStaffPermission, requireStaffSession } from "../shared/authShared";
import {
  readJsonStorage,
  simulateLatency,
  STORAGE_KEYS,
  writeJsonStorage,
} from "../shared/localStore";
import { ensureManagementSeeded } from "./seedData";

function daysAgo(days: number): string {
  return new Date(Date.now() - days * 86400 * 1000).toISOString();
}

const DEFAULT_AGENTS: FieldAgent[] = [
  {
    id: "agt-001",
    fullName: "Ramesh Kumar Verma",
    email: "ramesh.verma@suryanexa-field.in",
    phone: "9839011223",
    status: "active",
    surveysSubmitted: 42,
    activeAssignment: {
      projectId: "proj-up-east",
      projectName: "Prayagraj & Purvanchal Solar Street-Light Phase IV",
      projectCode: "UPEDA-SSL-2026-IV",
      assignedLatitude: 25.4358,
      assignedLongitude: 81.8463,
      geofenceRadiusKm: 8,
      assignedAt: daysAgo(18),
      status: "active",
    },
    createdAt: daysAgo(45),
    updatedAt: daysAgo(2),
  },
  {
    id: "agt-002",
    fullName: "Sunita Yadav",
    email: "sunita.yadav@suryanexa-field.in",
    phone: "9415233445",
    status: "active",
    surveysSubmitted: 31,
    activeAssignment: {
      projectId: "proj-up-east",
      projectName: "Prayagraj & Purvanchal Solar Street-Light Phase IV",
      projectCode: "UPEDA-SSL-2026-IV",
      assignedLatitude: 25.3176,
      assignedLongitude: 82.9739,
      geofenceRadiusKm: 6,
      assignedAt: daysAgo(12),
      status: "active",
    },
    createdAt: daysAgo(38),
    updatedAt: daysAgo(3),
  },
  {
    id: "agt-003",
    fullName: "Alok Mishra",
    email: "alok.mishra@suryanexa-field.in",
    phone: "9919455667",
    status: "active",
    surveysSubmitted: 19,
    activeAssignment: {
      projectId: "proj-awadh-cent",
      projectName: "Awadh & Bundelkhand Gramin Illumination Grid",
      projectCode: "UPEDA-SSL-2026-V",
      assignedLatitude: 26.8467,
      assignedLongitude: 80.9462,
      geofenceRadiusKm: 10,
      assignedAt: daysAgo(9),
      status: "active",
    },
    createdAt: daysAgo(25),
    updatedAt: daysAgo(1),
  },
  {
    id: "agt-004",
    fullName: "Deepak Tiwari",
    email: "deepak.tiwari@suryanexa-field.in",
    phone: "9794677889",
    status: "inactive",
    surveysSubmitted: 8,
    activeAssignment: null,
    createdAt: daysAgo(60),
    updatedAt: daysAgo(14),
  },
];

function loadAgents(): FieldAgent[] {
  const existing = readJsonStorage<FieldAgent[] | null>(STORAGE_KEYS.FIELD_AGENTS, null);
  if (existing && existing.length > 0) return existing;
  writeJsonStorage(STORAGE_KEYS.FIELD_AGENTS, DEFAULT_AGENTS);
  return DEFAULT_AGENTS;
}

function saveAgents(next: FieldAgent[]): void {
  writeJsonStorage(STORAGE_KEYS.FIELD_AGENTS, next);
}

export const agentService = {
  async list(): Promise<{ agents: FieldAgent[]; projects: Project[] }> {
    await simulateLatency(180, 320);
    requireStaffSession();
    ensureManagementSeeded();
    const projects = readJsonStorage<Project[]>(STORAGE_KEYS.PROJECTS, []);
    return {
      agents: loadAgents(),
      projects,
    };
  },

  async create(input: {
    fullName: string;
    email: string;
    phone?: string;
    password: string;
    projectId: string;
  }): Promise<FieldAgent> {
    await simulateLatency(220, 380);
    requireStaffPermission("partners:write");
    const projects = readJsonStorage<Project[]>(STORAGE_KEYS.PROJECTS, []);
    const proj = projects.find((p) => p.id === input.projectId);
    const now = new Date().toISOString();
    const list = loadAgents();
    const normalizedEmail = input.email.trim().toLowerCase();
    if (list.some((a) => a.email.toLowerCase() === normalizedEmail)) {
      throw new Error("An agent with this email already exists.");
    }

    const agent: FieldAgent = {
      id: `agt-${Date.now().toString(36)}`,
      fullName: input.fullName.trim(),
      email: normalizedEmail,
      phone: input.phone?.trim() || undefined,
      status: "active",
      surveysSubmitted: 0,
      activeAssignment: proj
        ? {
            projectId: proj.id,
            projectName: proj.name,
            projectCode: proj.code,
            assignedAt: now,
            status: "active",
          }
        : null,
      createdAt: now,
      updatedAt: now,
    };
    saveAgents([agent, ...list]);
    return agent;
  },

  async update(id: string, input: { fullName: string; phone?: string }): Promise<FieldAgent> {
    await simulateLatency(180, 300);
    requireStaffPermission("partners:write");
    const list = loadAgents();
    const idx = list.findIndex((a) => a.id === id);
    if (idx === -1) throw new Error("Agent not found.");
    const updated: FieldAgent = {
      ...list[idx],
      fullName: input.fullName.trim(),
      phone: input.phone?.trim() || undefined,
      updatedAt: new Date().toISOString(),
    };
    const next = [...list];
    next[idx] = updated;
    saveAgents(next);
    return updated;
  },

  async toggleStatus(id: string): Promise<FieldAgent> {
    await simulateLatency(160, 260);
    requireStaffPermission("partners:write");
    const list = loadAgents();
    const idx = list.findIndex((a) => a.id === id);
    if (idx === -1) throw new Error("Agent not found.");
    const updated: FieldAgent = {
      ...list[idx],
      status: list[idx].status === "active" ? "inactive" : "active",
      updatedAt: new Date().toISOString(),
    };
    const next = [...list];
    next[idx] = updated;
    saveAgents(next);
    return updated;
  },

  async assignProject(
    agentId: string,
    projectId: string,
    geofence: {
      assignedLatitude?: number | null;
      assignedLongitude?: number | null;
      geofenceRadiusKm?: number | null;
    }
  ): Promise<FieldAgent> {
    await simulateLatency(200, 340);
    requireStaffPermission("partners:write");
    const projects = readJsonStorage<Project[]>(STORAGE_KEYS.PROJECTS, []);
    const proj = projects.find((p) => p.id === projectId);
    if (!proj) throw new Error("Selected project not found.");
    const list = loadAgents();
    const idx = list.findIndex((a) => a.id === agentId);
    if (idx === -1) throw new Error("Agent not found.");

    const assignment: AgentProjectAssignment = {
      projectId: proj.id,
      projectName: proj.name,
      projectCode: proj.code,
      assignedLatitude: geofence.assignedLatitude ?? null,
      assignedLongitude: geofence.assignedLongitude ?? null,
      geofenceRadiusKm: geofence.geofenceRadiusKm ?? null,
      assignedAt: new Date().toISOString(),
      status: "active",
    };
    const updated: FieldAgent = {
      ...list[idx],
      activeAssignment: assignment,
      updatedAt: new Date().toISOString(),
    };
    const next = [...list];
    next[idx] = updated;
    saveAgents(next);
    return updated;
  },

  async unassignProject(agentId: string): Promise<FieldAgent> {
    await simulateLatency(160, 260);
    requireStaffPermission("partners:write");
    const list = loadAgents();
    const idx = list.findIndex((a) => a.id === agentId);
    if (idx === -1) throw new Error("Agent not found.");
    const updated: FieldAgent = {
      ...list[idx],
      activeAssignment: null,
      updatedAt: new Date().toISOString(),
    };
    const next = [...list];
    next[idx] = updated;
    saveAgents(next);
    return updated;
  },

  async resetPassword(agentId: string, newPassword: string): Promise<void> {
    await simulateLatency(180, 280);
    requireStaffPermission("partners:write");
    if (newPassword.trim().length < 6) {
      throw new Error("Password must be at least 6 characters.");
    }
    const list = loadAgents();
    if (!list.some((a) => a.id === agentId)) throw new Error("Agent not found.");
  },

  async remove(agentId: string): Promise<void> {
    await simulateLatency(180, 280);
    requireStaffPermission("settings.staff.manage");
    const list = loadAgents();
    saveAgents(list.filter((a) => a.id !== agentId));
  },
};
