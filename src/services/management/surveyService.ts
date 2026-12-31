import type { SiteSurvey, SurveyReviewStatus } from "@/types";
import { requireStaffPermission, requireStaffSession } from "../shared/authShared";
import {
  readJsonStorage,
  simulateLatency,
  STORAGE_KEYS,
  writeJsonStorage,
} from "../shared/localStore";

function hrsAgo(hours: number): string {
  return new Date(Date.now() - hours * 3600 * 1000).toISOString();
}

const DEFAULT_SURVEYS: SiteSurvey[] = [
  {
    id: "srv-001",
    poleId: "PRY-NAI-014",
    siteName: "Naini Bazar Main Crossing",
    projectId: "proj-up-east",
    projectName: "Prayagraj & Purvanchal Solar Street-Light Phase IV",
    villageName: "Naini GP",
    agentId: "agt-001",
    agentName: "Ramesh Kumar Verma",
    latitude: 25.38851,
    longitude: 81.86245,
    recommendedWattage: "24W LED",
    shadingStatus: "Clear Sky (No Shade)",
    remarks: "Firm concrete shoulder, open south-facing exposure for panel.",
    reviewStatus: "submitted",
    photoLabel: "Pole spot · Naini Bazar (mock preview)",
    hasPhoto: true,
    submittedAt: hrsAgo(5),
  },
  {
    id: "srv-002",
    poleId: "VNS-CHI-027",
    siteName: "Chiraigaon Primary School Gate",
    projectId: "proj-up-east",
    projectName: "Prayagraj & Purvanchal Solar Street-Light Phase IV",
    villageName: "Chiraigaon",
    agentId: "agt-002",
    agentName: "Sunita Yadav",
    latitude: 25.37912,
    longitude: 83.04877,
    recommendedWattage: "30W LED",
    shadingStatus: "Partial Shade (Afternoon Tree)",
    remarks: "Neem tree 6m west; suggest shifting 4m north if approved.",
    reviewStatus: "under_review",
    photoLabel: "School gate approach (mock preview)",
    hasPhoto: true,
    submittedAt: hrsAgo(11),
  },
  {
    id: "srv-003",
    poleId: "LKO-MOH-008",
    siteName: "Mohanlalganj Panchayat Bhawan",
    projectId: "proj-awadh-cent",
    projectName: "Awadh & Bundelkhand Gramin Illumination Grid",
    villageName: "Mohanlalganj",
    agentId: "agt-003",
    agentName: "Alok Mishra",
    latitude: 26.68412,
    longitude: 80.98541,
    recommendedWattage: "24W LED",
    shadingStatus: "Clear Sky (No Shade)",
    remarks: "Verified with Gram Pradhan; high footfall junction.",
    reviewStatus: "approved",
    reviewReason: "Clear exposure and valid GPS accuracy.",
    photoLabel: "Panchayat Bhawan corner (mock preview)",
    hasPhoto: true,
    submittedAt: hrsAgo(36),
    reviewedAt: hrsAgo(20),
    reviewedBy: "SS-POC-001",
  },
  {
    id: "srv-004",
    poleId: "PRY-HAN-019",
    siteName: "Handia Canal Culvert",
    projectId: "proj-up-east",
    projectName: "Prayagraj & Purvanchal Solar Street-Light Phase IV",
    villageName: "Handia",
    agentId: "agt-001",
    agentName: "Ramesh Kumar Verma",
    latitude: 25.3679,
    longitude: 82.1893,
    recommendedWattage: "18W LED",
    shadingStatus: "Heavy Shade (Overhead Line)",
    remarks: "11kV line overhead within 2.5m safety buffer.",
    reviewStatus: "shifting_requested",
    reviewReason: "Move pole 12m east away from HT overhead conductor.",
    suggestedLatitude: 25.36802,
    suggestedLongitude: 82.18946,
    photoLabel: "Canal culvert HT line (mock preview)",
    hasPhoto: true,
    submittedAt: hrsAgo(48),
    reviewedAt: hrsAgo(28),
    reviewedBy: "SS-ADM-001",
  },
  {
    id: "srv-005",
    poleId: "MZP-PAH-003",
    siteName: "Pahari Old Well Path",
    projectId: "proj-up-east",
    projectName: "Prayagraj & Purvanchal Solar Street-Light Phase IV",
    villageName: "Pahari",
    agentId: "agt-004",
    agentName: "Deepak Tiwari",
    latitude: 25.1342,
    longitude: 82.5819,
    recommendedWattage: "18W LED",
    shadingStatus: "Heavy Shade",
    remarks: "Duplicate GPS point close to existing pole #002.",
    reviewStatus: "rejected",
    reviewReason: "Duplicate location within 15m of already sanctioned pole.",
    photoLabel: "Old well path (mock preview)",
    hasPhoto: false,
    submittedAt: hrsAgo(72),
    reviewedAt: hrsAgo(50),
    reviewedBy: "SS-POC-001",
  },
];

function loadSurveys(): SiteSurvey[] {
  const existing = readJsonStorage<SiteSurvey[] | null>(STORAGE_KEYS.SITE_SURVEYS, null);
  if (existing && existing.length > 0) return existing;
  writeJsonStorage(STORAGE_KEYS.SITE_SURVEYS, DEFAULT_SURVEYS);
  return DEFAULT_SURVEYS;
}

export const surveyService = {
  async list(): Promise<SiteSurvey[]> {
    await simulateLatency(180, 320);
    requireStaffSession();
    return loadSurveys();
  },

  async review(input: {
    surveyId: string;
    decision: Extract<SurveyReviewStatus, "approved" | "rejected" | "shifting_requested">;
    reason?: string;
    suggestedLatitude?: number | null;
    suggestedLongitude?: number | null;
  }): Promise<SiteSurvey> {
    await simulateLatency(200, 340);
    const session = requireStaffPermission("verification:review");
    const list = loadSurveys();
    const idx = list.findIndex((s) => s.id === input.surveyId);
    if (idx === -1) throw new Error("Survey not found.");

    const updated: SiteSurvey = {
      ...list[idx],
      reviewStatus: input.decision,
      reviewReason: input.reason?.trim() || undefined,
      suggestedLatitude:
        input.decision === "shifting_requested" ? (input.suggestedLatitude ?? null) : null,
      suggestedLongitude:
        input.decision === "shifting_requested" ? (input.suggestedLongitude ?? null) : null,
      reviewedAt: new Date().toISOString(),
      reviewedBy: session.sangamId,
    };

    const next = [...list];
    next[idx] = updated;
    writeJsonStorage(STORAGE_KEYS.SITE_SURVEYS, next);
    return updated;
  },

  async remove(surveyId: string): Promise<void> {
    await simulateLatency(160, 260);
    requireStaffPermission("settings.staff.manage");
    const list = loadSurveys();
    writeJsonStorage(
      STORAGE_KEYS.SITE_SURVEYS,
      list.filter((s) => s.id !== surveyId)
    );
  },
};
