import type {
  AgentGpsPoint,
  AgentShiftRecord,
  FieldAgent,
  SiteSurvey,
} from "@/types";
import { requireStaffSession } from "../shared/authShared";
import { agentService } from "./agentService";
import { surveyService } from "./surveyService";

export interface AgentProjectStat {
  projectId: string;
  name: string;
  total: number;
  approved: number;
  pending: number;
  rejected: number;
}

export interface AgentDetailPayload {
  agent: FieldAgent;
  selectedDate: string;
  availableDates: string[];
  dayDistanceKm: number;
  dayShifts: AgentShiftRecord[];
  points: AgentGpsPoint[];
  projectStats: AgentProjectStat[];
  surveys: SiteSurvey[];
}

function todayIsoDate(): string {
  return new Date().toISOString().slice(0, 10);
}

function buildMockTrail(
  baseLat: number,
  baseLng: number,
  dateStr: string
): AgentGpsPoint[] {
  const baseTime = new Date(`${dateStr}T09:15:00+05:30`).getTime();
  const offsets: Array<[number, number, number]> = [
    [0, 0, 0],
    [0.0022, 0.0018, 1.4],
    [0.0048, 0.0035, 2.1],
    [0.0061, 0.0064, 1.8],
    [0.0085, 0.0079, 0.6],
    [0.0112, 0.0092, 2.4],
    [0.0138, 0.0115, 1.2],
  ];
  return offsets.map(([dLat, dLng, speed], idx) => ({
    lat: Number((baseLat + dLat).toFixed(5)),
    lng: Number((baseLng + dLng).toFixed(5)),
    accuracyM: 6 + (idx % 4) * 2,
    speedMps: speed,
    recordedAt: new Date(baseTime + idx * 14 * 60 * 1000).toISOString(),
  }));
}

export const agentDetailService = {
  async load(agentId: string, requestedDate?: string): Promise<AgentDetailPayload | null> {
    requireStaffSession();
    const [{ agents }, allSurveys] = await Promise.all([
      agentService.list(),
      surveyService.list(),
    ]);

    const agent = agents.find((a) => a.id === agentId);
    if (!agent) return null;

    const surveys = allSurveys.filter((s) => s.agentId === agent.id);
    const today = todayIsoDate();
    const yesterday = new Date(Date.now() - 86400 * 1000).toISOString().slice(0, 10);
    const twoDaysAgo = new Date(Date.now() - 2 * 86400 * 1000).toISOString().slice(0, 10);
    const availableDates = [today, yesterday, twoDaysAgo];
    const selectedDate =
      requestedDate && availableDates.includes(requestedDate) ? requestedDate : today;

    const baseLat =
      agent.activeAssignment?.assignedLatitude ?? surveys[0]?.latitude ?? 25.4358;
    const baseLng =
      agent.activeAssignment?.assignedLongitude ?? surveys[0]?.longitude ?? 81.8463;

    const points =
      agent.status === "active"
        ? buildMockTrail(baseLat, baseLng, selectedDate)
        : [];

    const dayShifts: AgentShiftRecord[] =
      agent.status === "active"
        ? [
            {
              id: `sh-${agent.id}-${selectedDate}`,
              agentId: agent.id,
              status: selectedDate === today ? "active" : "completed",
              startedAt: `${selectedDate}T09:10:00+05:30`,
              endedAt: selectedDate === today ? null : `${selectedDate}T17:45:00+05:30`,
              totalDistanceKm: selectedDate === today ? 4.8 : 7.6,
            },
          ]
        : [];

    const projMap = new Map<string, AgentProjectStat>();
    for (const s of surveys) {
      const existing = projMap.get(s.projectId) ?? {
        projectId: s.projectId,
        name: s.projectName,
        total: 0,
        approved: 0,
        pending: 0,
        rejected: 0,
      };
      existing.total += 1;
      if (s.reviewStatus === "approved") existing.approved += 1;
      else if (s.reviewStatus === "rejected") existing.rejected += 1;
      else existing.pending += 1;
      projMap.set(s.projectId, existing);
    }

    return {
      agent,
      selectedDate,
      availableDates,
      dayDistanceKm: dayShifts.reduce((sum, sh) => sum + sh.totalDistanceKm, 0),
      dayShifts,
      points,
      projectStats: Array.from(projMap.values()),
      surveys,
    };
  },
};
