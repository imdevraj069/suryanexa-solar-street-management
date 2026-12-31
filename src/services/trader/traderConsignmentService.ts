import type {
  Consignment,
  ConsignmentDraft,
  ConsignmentItem,
  DashboardSummary,
} from "@/types";
import {
  DEMO_TRADER_USER_ID,
  ensureSeededTraders,
  requireTraderSession,
} from "../shared/authShared";
import {
  appendAuditEntry,
  executeStateTransition,
  pushAppNotification,
} from "../shared/consignmentCore";
import {
  aggregateConsignmentItemsFromShipments,
  getShipmentProgress,
  isSplitConsignment,
  normalizeShipmentsForSubmit,
  resolveShipmentDriver,
  resolveShipmentEWayBill,
  resolveShipmentVehicle,
} from "@/lib/shipments";
import {
  emitAppSyncEvent,
  isBrowser,
  readJsonStorage,
  simulateLatency,
  STORAGE_KEYS,
  writeJsonStorage,
} from "../shared/localStore";

interface CounterMeta {
  seededProductTraders?: string[];
  seededConsignmentTraders?: string[];
  consignmentSeq?: number;
}

type ActiveDraftMap = Record<string, string>;

function hoursAgoIso(hours: number): string {
  return new Date(Date.now() - hours * 60 * 60 * 1000).toISOString();
}

function daysAgoIso(days: number, hourOffset = 0): string {
  return new Date(
    Date.now() - (days * 24 + hourOffset) * 60 * 60 * 1000
  ).toISOString();
}

function daysAheadDate(days: number): string {
  return new Date(Date.now() + days * 24 * 60 * 60 * 1000)
    .toISOString()
    .slice(0, 10);
}

function buildDemoConsignments(traderId: string): Consignment[] {
  const sampleItemsPrimary: ConsignmentItem[] = [
    {
      productId: "prod-mo-001-1",
      productName: "Mono-PERC Solar PV Module 75Wp",
      category: "Solar Panel",
      brand: "Waaree Energies",
      modelSpec: "WS-75M · 12V ALMM Certified",
      unit: "Nos",
      serialTracking: true,
      plannedQuantity: 40,
      serialNumbers: [
        "WS75-26-0001",
        "WS75-26-0002",
        "WS75-26-0003",
        "WS75-26-0004",
      ],
      loadedQuantity: 40,
    },
    {
      productId: "prod-mo-001-2",
      productName: "LiFePO4 Solar Battery 12.8V 30Ah",
      category: "Battery",
      brand: "Luminous Solar",
      modelSpec: "LPFP-12.8-30 · IP65 Smart BMS",
      unit: "Nos",
      serialTracking: true,
      plannedQuantity: 40,
      serialNumbers: ["LUM-LFP-4401", "LUM-LFP-4402"],
      loadedQuantity: 40,
    },
    {
      productId: "prod-mo-001-3",
      productName: "IP66 LED Street-Light Luminaire 24W",
      category: "LED Luminaire",
      brand: "Havells Surya",
      modelSpec: "SL-24W · 3600lm 5700K Die-Cast",
      unit: "Nos",
      serialTracking: true,
      plannedQuantity: 40,
      serialNumbers: [],
      loadedQuantity: 40,
    },
  ];

  const t1 = hoursAgoIso(2);
  const t2 = hoursAgoIso(5);
  const t3 = daysAgoIso(1, 3);
  const t4 = daysAgoIso(3, 1);
  const t5 = daysAgoIso(5, 2);
  const tDraft = hoursAgoIso(1);

  return [
    {
      id: "DRAFT-DEMO-001",
      traderId,
      traderBusinessName: "SuryaGrid Infra & Solar Traders Pvt. Ltd.",
      status: "DRAFT",
      currentStep: 2,
      items: sampleItemsPrimary.slice(0, 2).map((i) => ({
        ...i,
        plannedQuantity: 20,
        loadedQuantity: undefined,
      })),
      ewayBill: {
        fromState: "Uttar Pradesh",
        toState: "Madhya Pradesh",
        invoiceValue: 285000,
      },
      declarationAccepted: false,
      timeline: [
        {
          status: "DRAFT",
          timestamp: tDraft,
          actor: "Rajeshwar Verma",
          actorRole: "trader",
          note: "Draft saved from yard tablet",
        },
      ],
      createdAt: tDraft,
      updatedAt: tDraft,
    },
    {
      id: "NX-C-100005",
      traderId,
      traderBusinessName: "SuryaGrid Infra & Solar Traders Pvt. Ltd.",
      poNumber: "PO-UPEDA-2026-841",
      projectId: "proj-up-east",
      siteId: "site-prayagraj-naini",
      siteName: "Naini GP Cluster Site #01",
      district: "Prayagraj",
      status: "LOADED_PENDING_VERIFICATION",
      currentStep: 6,
      items: sampleItemsPrimary,
      ewayBill: {
        ewayBillNumber: "441890231456",
        validityDate: daysAheadDate(3),
        fromState: "Uttar Pradesh",
        toState: "Uttar Pradesh",
        invoiceValue: 642000,
        fileAssetId: "seed-ewb-100005",
        fileName: "EWB_441890231456.svg",
        fileMimeType: "image/svg+xml",
        fileSize: 48200,
      },
      driver: {
        name: "Mahesh Kumar Yadav",
        phone: "9811456723",
        licenceNumber: "UP16 20140045123",
        licenceExpiryDate: daysAheadDate(900),
      },
      vehicle: {
        registrationNumber: "UP16AT4821",
        vehicleType: "Open Truck",
        capacityTons: 7.5,
        photoAssetId: "seed-veh-100005",
        photoFileName: "UP16AT4821_rear_plate.svg",
      },
      loadingProof: {
        videoAssetId: "seed-vid-100005",
        durationSeconds: 78,
        recordedAt: t1,
        latitude: 25.4358,
        longitude: 81.8463,
        locationMissing: false,
        isSimulated: true,
      },
      declarationAccepted: true,
      timeline: [
        {
          status: "DRAFT",
          timestamp: hoursAgoIso(3),
          actor: "Rajeshwar Verma",
          actorRole: "trader",
        },
        {
          status: "LOADED",
          timestamp: t1,
          actor: "Rajeshwar Verma",
          actorRole: "trader",
          note: "All 120 units loaded & counted",
        },
        {
          status: "LOADED_PENDING_VERIFICATION",
          timestamp: t1,
          actor: "Rajeshwar Verma",
          actorRole: "trader",
          note: "Submitted for Surya Sangam Ops review",
        },
      ],
      createdAt: hoursAgoIso(3),
      updatedAt: t1,
      submittedAt: t1,
    },
    {
      id: "NX-C-100004",
      traderId,
      traderBusinessName: "SuryaGrid Infra & Solar Traders Pvt. Ltd.",
      poNumber: "PO-UPEDA-2026-835",
      status: "LOADED",
      currentStep: 5,
      items: sampleItemsPrimary.slice(2),
      ewayBill: {
        ewayBillNumber: "781234098712",
        validityDate: daysAheadDate(2),
        fromState: "Uttar Pradesh",
        toState: "Uttarakhand",
        invoiceValue: 184000,
        fileAssetId: "seed-ewb-100004",
        fileName: "EWB_781234098712.svg",
        fileMimeType: "image/svg+xml",
        fileSize: 44100,
      },
      driver: {
        name: "Suresh Rawat",
        phone: "9760123498",
        licenceNumber: "UK07 20160089112",
        licenceExpiryDate: daysAheadDate(750),
      },
      vehicle: {
        registrationNumber: "UK07CA2910",
        vehicleType: "Mini Truck",
        capacityTons: 3.5,
        photoAssetId: "seed-veh-100004",
        photoFileName: "UK07CA2910_plate.svg",
      },
      loadingProof: {
        videoAssetId: "seed-vid-100004",
        durationSeconds: 65,
        recordedAt: t2,
        latitude: 25.4361,
        longitude: 81.8468,
        locationMissing: false,
        isSimulated: true,
      },
      declarationAccepted: false,
      timeline: [
        {
          status: "DRAFT",
          timestamp: hoursAgoIso(6),
          actor: "Rajeshwar Verma",
          actorRole: "trader",
        },
        {
          status: "LOADED",
          timestamp: t2,
          actor: "Rajeshwar Verma",
          actorRole: "trader",
          note: "Loaded at Bay 2",
        },
      ],
      createdAt: hoursAgoIso(6),
      updatedAt: t2,
    },
    {
      id: "NX-C-100003",
      traderId,
      traderBusinessName: "SuryaGrid Infra & Solar Traders Pvt. Ltd.",
      poNumber: "PO-UPEDA-2026-820",
      status: "DISPATCH_APPROVED",
      currentStep: 6,
      items: sampleItemsPrimary,
      ewayBill: {
        ewayBillNumber: "551092837465",
        validityDate: daysAheadDate(4),
        fromState: "Uttar Pradesh",
        toState: "Rajasthan",
        invoiceValue: 598000,
        fileAssetId: "seed-ewb-100003",
        fileName: "EWB_551092837465.svg",
        fileMimeType: "image/svg+xml",
        fileSize: 46800,
      },
      driver: {
        name: "Ramesh Gurjar",
        phone: "9829044112",
        licenceNumber: "RJ14 20130077210",
        licenceExpiryDate: daysAheadDate(1100),
      },
      vehicle: {
        registrationNumber: "RJ14GH7721",
        vehicleType: "Closed Container",
        capacityTons: 9,
        photoAssetId: "seed-veh-100003",
        photoFileName: "RJ14GH7721_container.svg",
      },
      loadingProof: {
        videoAssetId: "seed-vid-100003",
        durationSeconds: 92,
        recordedAt: t3,
        latitude: 25.4354,
        longitude: 81.8459,
        locationMissing: false,
        isSimulated: true,
      },
      declarationAccepted: true,
      approvedAt: t3,
      approvedBy: "Ananya Tripathi",
      timeline: [
        {
          status: "DRAFT",
          timestamp: daysAgoIso(1, 5),
          actor: "Rajeshwar Verma",
          actorRole: "trader",
        },
        {
          status: "LOADED",
          timestamp: daysAgoIso(1, 4),
          actor: "Rajeshwar Verma",
          actorRole: "trader",
        },
        {
          status: "LOADED_PENDING_VERIFICATION",
          timestamp: daysAgoIso(1, 4),
          actor: "Rajeshwar Verma",
          actorRole: "trader",
        },
        {
          status: "DISPATCH_APPROVED",
          timestamp: t3,
          actor: "Ananya Tripathi",
          actorRole: "poc",
          note: "Video proof & E-Way Bill verified",
        },
      ],
      createdAt: daysAgoIso(1, 5),
      updatedAt: t3,
      submittedAt: daysAgoIso(1, 4),
    },
    {
      id: "NX-C-100002",
      traderId,
      traderBusinessName: "SuryaGrid Infra & Solar Traders Pvt. Ltd.",
      poNumber: "PO-UPEDA-2026-811",
      status: "IN_TRANSIT",
      currentStep: 6,
      items: [
        {
          ...sampleItemsPrimary[0],
          plannedQuantity: 60,
          loadedQuantity: 58,
          mismatchRemark:
            "2 panels held back due to edge frame scuffing; replacement scheduled.",
        },
      ],
      ewayBill: {
        ewayBillNumber: "339012847561",
        validityDate: daysAheadDate(5),
        fromState: "Uttar Pradesh",
        toState: "Bihar",
        invoiceValue: 412000,
        fileAssetId: "seed-ewb-100002",
        fileName: "EWB_339012847561.svg",
        fileMimeType: "image/svg+xml",
        fileSize: 47200,
      },
      driver: {
        name: "Vinod Paswan",
        phone: "9431088776",
        licenceNumber: "BR01 20150034901",
        licenceExpiryDate: daysAheadDate(620),
      },
      vehicle: {
        registrationNumber: "UP14DK9034",
        vehicleType: "Open Truck",
        capacityTons: 10,
        photoAssetId: "seed-veh-100002",
        photoFileName: "UP14DK9034_plate.svg",
      },
      loadingProof: {
        videoAssetId: "seed-vid-100002",
        durationSeconds: 112,
        recordedAt: daysAgoIso(3, 4),
        locationMissing: true,
        isSimulated: true,
      },
      declarationAccepted: true,
      timeline: [
        {
          status: "DRAFT",
          timestamp: daysAgoIso(3, 5),
          actor: "Rajeshwar Verma",
          actorRole: "trader",
        },
        {
          status: "LOADED",
          timestamp: daysAgoIso(3, 4),
          actor: "Rajeshwar Verma",
          actorRole: "trader",
        },
        {
          status: "LOADED_PENDING_VERIFICATION",
          timestamp: daysAgoIso(3, 4),
          actor: "Rajeshwar Verma",
          actorRole: "trader",
        },
        {
          status: "DISPATCH_APPROVED",
          timestamp: daysAgoIso(3, 2),
          actor: "Ananya Tripathi",
          actorRole: "poc",
        },
        {
          status: "IN_TRANSIT",
          timestamp: t4,
          actor: "NEXA Gate Telemetry",
          note: "Departed Prayagraj Hub",
        },
      ],
      createdAt: daysAgoIso(3, 5),
      updatedAt: t4,
      submittedAt: daysAgoIso(3, 4),
    },
    {
      id: "NX-C-100001",
      traderId,
      traderBusinessName: "SuryaGrid Infra & Solar Traders Pvt. Ltd.",
      poNumber: "PO-UPEDA-2026-804",
      status: "REJECTED",
      currentStep: 6,
      items: sampleItemsPrimary.slice(0, 1),
      ewayBill: {
        ewayBillNumber: "198273645012",
        validityDate: daysAheadDate(1),
        fromState: "Uttar Pradesh",
        toState: "Haryana",
        invoiceValue: 215000,
        fileAssetId: "seed-ewb-100001",
        fileName: "EWB_198273645012.svg",
        fileMimeType: "image/svg+xml",
        fileSize: 43100,
      },
      driver: {
        name: "Arjun Singh",
        phone: "9812398123",
        licenceNumber: "HR26 20120055432",
        licenceExpiryDate: daysAheadDate(450),
      },
      vehicle: {
        registrationNumber: "HR55X3319",
        vehicleType: "Tractor-Trolley",
        photoAssetId: "seed-veh-100001",
        photoFileName: "HR55X3319_plate.svg",
      },
      loadingProof: {
        videoAssetId: "seed-vid-100001",
        durationSeconds: 61,
        recordedAt: daysAgoIso(5, 3),
        latitude: 25.435,
        longitude: 81.846,
        locationMissing: false,
        isSimulated: true,
      },
      declarationAccepted: true,
      rejectionReason:
        "Vehicle rear number plate was partially obscured in loading video. Please re-record clear plate view.",
      timeline: [
        {
          status: "DRAFT",
          timestamp: daysAgoIso(5, 4),
          actor: "Rajeshwar Verma",
          actorRole: "trader",
        },
        {
          status: "LOADED",
          timestamp: daysAgoIso(5, 3),
          actor: "Rajeshwar Verma",
          actorRole: "trader",
        },
        {
          status: "LOADED_PENDING_VERIFICATION",
          timestamp: daysAgoIso(5, 3),
          actor: "Rajeshwar Verma",
          actorRole: "trader",
        },
        {
          status: "REJECTED",
          timestamp: t5,
          actor: "Ananya Tripathi",
          actorRole: "poc",
          note: "Vehicle rear number plate obscured in proof video",
        },
      ],
      createdAt: daysAgoIso(5, 4),
      updatedAt: t5,
      submittedAt: daysAgoIso(5, 3),
    },
  ];
}

function ensureDemoConsignmentsSeeded(traderId: string): Consignment[] {
  const all = readJsonStorage<Consignment[]>(STORAGE_KEYS.CONSIGNMENTS, []);
  if (traderId !== DEMO_TRADER_USER_ID) {
    return all;
  }

  const meta = readJsonStorage<CounterMeta>(STORAGE_KEYS.COUNTERS, {});
  const seeded = meta.seededConsignmentTraders || [];
  if (seeded.includes(traderId)) {
    return all;
  }

  const hasAny = all.some((c) => c.traderId === traderId);
  const next = hasAny ? all : [...buildDemoConsignments(traderId), ...all];
  if (!hasAny) {
    writeJsonStorage(STORAGE_KEYS.CONSIGNMENTS, next);
    const activeDrafts = readJsonStorage<ActiveDraftMap>(
      STORAGE_KEYS.ACTIVE_DRAFT,
      {}
    );
    if (!activeDrafts[traderId]) {
      writeJsonStorage<ActiveDraftMap>(STORAGE_KEYS.ACTIVE_DRAFT, {
        ...activeDrafts,
        [traderId]: "DRAFT-DEMO-001",
      });
    }
  }

  writeJsonStorage<CounterMeta>(STORAGE_KEYS.COUNTERS, {
    ...meta,
    seededConsignmentTraders: [...seeded, traderId],
  });

  return next;
}

function toDraft(c: Consignment): ConsignmentDraft {
  return {
    id: c.id,
    traderId: c.traderId,
    currentStep: c.currentStep || 1,
    maxReachedStep: Math.max(c.currentStep || 1, 1),
    items: c.items || [],
    ewayBill: c.ewayBill,
    driver: c.driver,
    vehicle: c.vehicle,
    loadingProof: c.loadingProof,
    isSplitShipment: c.isSplitShipment,
    shipments: c.shipments,
    declarationAccepted: Boolean(c.declarationAccepted),
    resubmissionReason: c.resubmissionReason,
    resubmissionRequestedFields: c.resubmissionRequestedFields,
    createdAt: c.createdAt,
    updatedAt: c.updatedAt,
  };
}

function getNextCounterId(existingConsignments: Consignment[]): string {
  const meta = readJsonStorage<CounterMeta>(STORAGE_KEYS.COUNTERS, {});
  let seq = (meta.consignmentSeq || 0) + 1;
  let candidate = `NX-C-${String(seq).padStart(6, "0")}`;
  const used = new Set(existingConsignments.map((c) => c.id));
  while (used.has(candidate)) {
    seq += 1;
    candidate = `NX-C-${String(seq).padStart(6, "0")}`;
  }
  writeJsonStorage<CounterMeta>(STORAGE_KEYS.COUNTERS, {
    ...meta,
    consignmentSeq: seq,
  });
  return candidate;
}

export const traderConsignmentService = {
  async generateId(): Promise<string> {
    await simulateLatency(180, 320);
    if (!isBrowser()) return "NX-C-000001";
    const all = readJsonStorage<Consignment[]>(STORAGE_KEYS.CONSIGNMENTS, []);
    return getNextCounterId(all);
  },

  async list(traderId: string): Promise<Consignment[]> {
    await simulateLatency(300, 620);
    if (!isBrowser()) return [];
    requireTraderSession();
    const all = ensureDemoConsignmentsSeeded(traderId);
    return all
      .filter((c) => c.traderId === traderId)
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  },

  async get(traderId: string, id: string): Promise<Consignment | null> {
    await simulateLatency(260, 500);
    if (!isBrowser()) return null;
    requireTraderSession();
    const all = ensureDemoConsignmentsSeeded(traderId);
    return all.find((c) => c.traderId === traderId && c.id === id) || null;
  },

  async loadDraft(
    traderId: string,
    draftId?: string
  ): Promise<ConsignmentDraft | null> {
    await simulateLatency(220, 420);
    if (!isBrowser()) return null;
    requireTraderSession();
    const all = ensureDemoConsignmentsSeeded(traderId);

    if (draftId) {
      const explicit = all.find(
        (c) =>
          c.traderId === traderId &&
          c.id === draftId &&
          (c.status === "DRAFT" ||
            c.status === "RESUBMISSION_REQUESTED" ||
            (isSplitConsignment(c) && getShipmentProgress(c).pending > 0))
      );
      return explicit ? toDraft(explicit) : null;
    }

    const activeMap = readJsonStorage<ActiveDraftMap>(
      STORAGE_KEYS.ACTIVE_DRAFT,
      {}
    );
    const activeId = activeMap[traderId];
    if (activeId) {
      const matched = all.find(
        (c) =>
          c.traderId === traderId && c.id === activeId && c.status === "DRAFT"
      );
      if (matched) return toDraft(matched);
    }

    const latestDraft = all
      .filter((c) => c.traderId === traderId && c.status === "DRAFT")
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))[0];
    return latestDraft ? toDraft(latestDraft) : null;
  },

  async saveDraft(
    traderId: string,
    draft: Partial<ConsignmentDraft> & { id?: string }
  ): Promise<ConsignmentDraft> {
    await simulateLatency(260, 450);
    if (!isBrowser()) {
      throw new Error("Draft save requires a browser session.");
    }
    requireTraderSession();
    const all = ensureDemoConsignmentsSeeded(traderId);
    const now = new Date().toISOString();
    const draftId =
      draft.id ||
      `DRAFT-${Date.now().toString(36).toUpperCase()}-${Math.random()
        .toString(36)
        .slice(2, 5)
        .toUpperCase()}`;

    const existingIdx = all.findIndex(
      (c) => c.traderId === traderId && c.id === draftId
    );
    const existing = existingIdx >= 0 ? all[existingIdx] : null;
    const preservedStatus =
      existing &&
      (existing.status === "RESUBMISSION_REQUESTED" ||
        (isSplitConsignment(existing) &&
          getShipmentProgress(existing).submitted > 0))
        ? existing.status
        : "DRAFT";

    const traderUser = ensureSeededTraders().find((u) => u.id === traderId);

    const record: Consignment = {
      id: draftId,
      traderId,
      traderBusinessName:
        existing?.traderBusinessName || traderUser?.businessName,
      poNumber: existing?.poNumber,
      projectId: existing?.projectId,
      siteId: existing?.siteId,
      siteName: existing?.siteName,
      district: existing?.district,
      resubmissionReason: existing?.resubmissionReason,
      resubmissionRequestedFields: existing?.resubmissionRequestedFields,
      status: preservedStatus,
      currentStep: draft.currentStep ?? existing?.currentStep ?? 1,
      items: draft.items ?? existing?.items ?? [],
      ewayBill: draft.ewayBill ?? existing?.ewayBill,
      driver: draft.driver ?? existing?.driver,
      vehicle: draft.vehicle ?? existing?.vehicle,
      loadingProof: draft.loadingProof ?? existing?.loadingProof,
      isSplitShipment: draft.isSplitShipment ?? existing?.isSplitShipment,
      shipments: draft.shipments ?? existing?.shipments,
      declarationAccepted:
        draft.declarationAccepted ?? existing?.declarationAccepted ?? false,
      timeline: existing?.timeline?.length
        ? existing.timeline
        : [
            {
              status: "DRAFT",
              timestamp: now,
              actor: "Trader Yard Draft",
              actorRole: "trader",
              note: "Draft initialized",
            },
          ],
      createdAt: existing?.createdAt || draft.createdAt || now,
      updatedAt: now,
    };

    const nextAll =
      existingIdx >= 0
        ? all.map((c, idx) => (idx === existingIdx ? record : c))
        : [record, ...all];

    writeJsonStorage(STORAGE_KEYS.CONSIGNMENTS, nextAll);
    emitAppSyncEvent("suryanexa:consignments-updated");

    const activeMap = readJsonStorage<ActiveDraftMap>(
      STORAGE_KEYS.ACTIVE_DRAFT,
      {}
    );
    writeJsonStorage<ActiveDraftMap>(STORAGE_KEYS.ACTIVE_DRAFT, {
      ...activeMap,
      [traderId]: draftId,
    });

    return {
      ...toDraft(record),
      maxReachedStep: Math.max(
        draft.maxReachedStep ?? 1,
        record.currentStep
      ),
    };
  },

  async clearDraft(traderId: string, draftId?: string): Promise<void> {
    await simulateLatency(240, 420);
    if (!isBrowser()) return;
    requireTraderSession();
    const all = ensureDemoConsignmentsSeeded(traderId);
    const activeMap = readJsonStorage<ActiveDraftMap>(
      STORAGE_KEYS.ACTIVE_DRAFT,
      {}
    );
    const targetId = draftId || activeMap[traderId];

    if (targetId) {
      const next = all.filter(
        (c) =>
          !(
            c.traderId === traderId &&
            c.id === targetId &&
            c.status === "DRAFT"
          )
      );
      writeJsonStorage(STORAGE_KEYS.CONSIGNMENTS, next);
      emitAppSyncEvent("suryanexa:consignments-updated");
    }

    if (!draftId || activeMap[traderId] === draftId) {
      const nextActive = { ...activeMap };
      delete nextActive[traderId];
      writeJsonStorage(STORAGE_KEYS.ACTIVE_DRAFT, nextActive);
    }
  },

  async submit(
    traderId: string,
    draft: ConsignmentDraft,
    actorName = "Trader"
  ): Promise<Consignment> {
    await simulateLatency(500, 800);
    if (!isBrowser()) {
      throw new Error("Submission requires a browser session.");
    }
    const session = requireTraderSession();
    const all = ensureDemoConsignmentsSeeded(traderId);
    const existingRecord = all.find(
      (c) => c.traderId === traderId && c.id === draft.id
    );

    const isSplit = isSplitConsignment(draft);
    const normalizedShipments =
      isSplit && draft.shipments
        ? normalizeShipmentsForSubmit(draft.shipments)
        : undefined;
    const primaryShipment = normalizedShipments?.[0];
    const finalItems =
      normalizedShipments && normalizedShipments.length > 1
        ? aggregateConsignmentItemsFromShipments(draft.items, normalizedShipments)
        : draft.items;
    const finalEwayBill = primaryShipment?.ewayBill ?? draft.ewayBill;
    const finalDriver = primaryShipment?.driver ?? draft.driver;
    const finalVehicle = primaryShipment?.vehicle ?? draft.vehicle;
    const finalLoadingProof =
      primaryShipment?.loadingProof ?? draft.loadingProof;

    if (existingRecord && existingRecord.status === "RESUBMISSION_REQUESTED") {
      const updated = executeStateTransition({
        consignmentId: existingRecord.id,
        toStatus: "LOADED_PENDING_VERIFICATION",
        session,
        actorName,
        note: normalizedShipments
          ? `Updated & resubmitted across ${normalizedShipments.length} shipments`
          : "Updated & resubmitted by trader for verification",
        patch: {
          currentStep: 6,
          items: finalItems,
          ewayBill: finalEwayBill,
          driver: finalDriver,
          vehicle: finalVehicle,
          loadingProof: finalLoadingProof,
          isSplitShipment: isSplit || undefined,
          shipments: normalizedShipments,
          declarationAccepted: true,
          submittedAt: new Date().toISOString(),
        },
      });
      pushAppNotification({
        audience: "MANAGEMENT",
        severity: "info",
        title: `Consignment ${updated.id} resubmitted`,
        message: `${updated.traderBusinessName || actorName} uploaded updated dispatch proof${
          normalizedShipments ? ` (${normalizedShipments.length} shipments)` : ""
        } for review.`,
        linkHref: `/management/verification/${updated.id}`,
      });
      return updated;
    }

    const officialId = draft.id.startsWith("NX-C-")
      ? draft.id
      : getNextCounterId(all);
    const now = new Date().toISOString();
    const traderUser = ensureSeededTraders().find((u) => u.id === traderId);

    const submitted: Consignment = {
      id: officialId,
      traderId,
      traderBusinessName: traderUser?.businessName || actorName,
      poNumber:
        existingRecord?.poNumber ||
        `PO-UPEDA-2026-${String(Math.floor(850 + Math.random() * 140))}`,
      projectId: existingRecord?.projectId || "proj-up-east",
      status: "LOADED_PENDING_VERIFICATION",
      currentStep: 6,
      items: finalItems,
      ewayBill: finalEwayBill,
      driver: finalDriver,
      vehicle: finalVehicle,
      loadingProof: finalLoadingProof,
      isSplitShipment: isSplit || undefined,
      shipments: normalizedShipments,
      declarationAccepted: true,
      timeline: [
        {
          status: "DRAFT",
          timestamp: draft.createdAt || now,
          actor: actorName,
          actorRole: "trader",
          note: "Consignment draft created",
        },
        {
          status: "LOADED",
          timestamp: finalLoadingProof?.recordedAt || now,
          actor: actorName,
          actorRole: "trader",
          note: normalizedShipments
            ? `${normalizedShipments.length} shipments loaded & video proof captured`
            : "Vehicle loaded & loading video captured",
        },
        {
          status: "LOADED_PENDING_VERIFICATION",
          timestamp: now,
          actor: actorName,
          actorRole: "trader",
          actorId: traderId,
          note: normalizedShipments
            ? `Submitted with ${normalizedShipments.length} shipments for Surya Sangam verification`
            : "Submitted for Surya Sangam verification",
        },
      ],
      createdAt: draft.createdAt || now,
      updatedAt: now,
      submittedAt: now,
    };

    const withoutOldDraft = all.filter(
      (c) => !(c.traderId === traderId && c.id === draft.id)
    );
    writeJsonStorage(STORAGE_KEYS.CONSIGNMENTS, [submitted, ...withoutOldDraft]);
    emitAppSyncEvent("suryanexa:consignments-updated");

    appendAuditEntry({
      actorId: traderId,
      actorName,
      actorRole: "trader",
      action: "CONSIGNMENT_SUBMITTED",
      entityType: "CONSIGNMENT",
      entityId: submitted.id,
      summary: `${submitted.id} submitted by ${submitted.traderBusinessName} for Surya Sangam verification`,
    });

    pushAppNotification({
      audience: "MANAGEMENT",
      severity: "info",
      title: `New verification request: ${submitted.id}`,
      message: `${submitted.traderBusinessName || actorName} submitted ${submitted.items.length} line items${
        normalizedShipments
          ? ` across ${normalizedShipments.length} shipments`
          : ` (${submitted.vehicle?.registrationNumber || "Vehicle pending"})`
      }.`,
      linkHref: `/management/verification/${submitted.id}`,
    });

    const activeMap = readJsonStorage<ActiveDraftMap>(
      STORAGE_KEYS.ACTIVE_DRAFT,
      {}
    );
    if (activeMap[traderId] === draft.id) {
      const nextActive = { ...activeMap };
      delete nextActive[traderId];
      writeJsonStorage(STORAGE_KEYS.ACTIVE_DRAFT, nextActive);
    }

    return submitted;
  },

  async submitSingleShipment(
    traderId: string,
    draft: ConsignmentDraft,
    shipmentId: string,
    actorName = "Trader"
  ): Promise<Consignment> {
    await simulateLatency(400, 700);
    if (!isBrowser()) {
      throw new Error("Submission requires a browser session.");
    }
    requireTraderSession();
    if (!draft.shipments || draft.shipments.length < 2) {
      throw new Error("Single-shipment submission requires a split consignment.");
    }

    const target = draft.shipments.find((s) => s.id === shipmentId);
    if (!target) {
      throw new Error("Shipment not found.");
    }
    if (!target.loadingProof?.videoAssetId) {
      throw new Error(
        `Record a live loading video for ${target.label} before submitting.`
      );
    }

    const all = ensureDemoConsignmentsSeeded(traderId);
    const existingRecord = all.find(
      (c) => c.traderId === traderId && c.id === draft.id
    );
    const officialId = draft.id.startsWith("NX-C-")
      ? draft.id
      : getNextCounterId(all);
    const now = new Date().toISOString();
    const traderUser = ensureSeededTraders().find((u) => u.id === traderId);

    const updatedShipments = draft.shipments.map((shp) => {
      if (shp.id !== shipmentId) return shp;
      const resolvedEwb = resolveShipmentEWayBill(shp, draft.shipments!);
      const resolvedDrv = resolveShipmentDriver(shp, draft.shipments!);
      const resolvedVeh = resolveShipmentVehicle(shp, draft.shipments!);
      return {
        ...shp,
        items: shp.items
          .filter((i) => i.plannedQuantity > 0)
          .map((i) => ({
            ...i,
            loadedQuantity: i.loadedQuantity ?? i.plannedQuantity,
          })),
        ewayBill: resolvedEwb ? { ...resolvedEwb } : undefined,
        driver: resolvedDrv ? { ...resolvedDrv } : undefined,
        vehicle: resolvedVeh ? { ...resolvedVeh } : undefined,
        loadingProof: shp.loadingProof ? { ...shp.loadingProof } : undefined,
        status: "LOADED_PENDING_VERIFICATION" as const,
        submittedAt: now,
        updatedAt: now,
      };
    });

    const primary =
      updatedShipments.find((s) => s.id === shipmentId) || updatedShipments[0];
    const progress = getShipmentProgress({
      isSplitShipment: true,
      shipments: updatedShipments,
    });
    const aggregatedItems = aggregateConsignmentItemsFromShipments(
      draft.items,
      updatedShipments
    );

    const prevTimeline = existingRecord?.timeline?.length
      ? existingRecord.timeline
      : [
          {
            status: "DRAFT" as const,
            timestamp: draft.createdAt || now,
            actor: actorName,
            actorRole: "trader" as const,
            note: "Consignment draft created",
          },
        ];

    const record: Consignment = {
      id: officialId,
      traderId,
      traderBusinessName:
        existingRecord?.traderBusinessName ||
        traderUser?.businessName ||
        actorName,
      poNumber:
        existingRecord?.poNumber ||
        `PO-UPEDA-2026-${String(Math.floor(850 + Math.random() * 140))}`,
      projectId: existingRecord?.projectId || "proj-up-east",
      siteId: existingRecord?.siteId,
      siteName: existingRecord?.siteName,
      district: existingRecord?.district,
      status: "LOADED_PENDING_VERIFICATION",
      currentStep: draft.currentStep || 5,
      items: aggregatedItems,
      ewayBill: existingRecord?.ewayBill || primary.ewayBill,
      driver: existingRecord?.driver || primary.driver,
      vehicle: existingRecord?.vehicle || primary.vehicle,
      loadingProof: existingRecord?.loadingProof || primary.loadingProof,
      isSplitShipment: true,
      shipments: updatedShipments,
      declarationAccepted: Boolean(draft.declarationAccepted),
      timeline: [
        ...prevTimeline,
        {
          status: "LOADED_PENDING_VERIFICATION",
          timestamp: now,
          actor: actorName,
          actorRole: "trader",
          actorId: traderId,
          note: `${target.label} sent for Surya Sangam verification (${progress.submitted}/${progress.total} shipments submitted)`,
        },
      ],
      createdAt: existingRecord?.createdAt || draft.createdAt || now,
      updatedAt: now,
      submittedAt: existingRecord?.submittedAt || now,
    };

    const withoutOld = all.filter(
      (c) => !(c.traderId === traderId && c.id === draft.id)
    );
    writeJsonStorage(STORAGE_KEYS.CONSIGNMENTS, [record, ...withoutOld]);
    emitAppSyncEvent("suryanexa:consignments-updated");

    appendAuditEntry({
      actorId: traderId,
      actorName,
      actorRole: "trader",
      action: "CONSIGNMENT_SHIPMENT_SUBMITTED",
      entityType: "CONSIGNMENT",
      entityId: record.id,
      summary: `${record.id} · ${target.label} submitted (${progress.submitted}/${progress.total} shipments)`,
    });

    pushAppNotification({
      audience: "MANAGEMENT",
      severity: "info",
      title: `${target.label} ready for review: ${record.id}`,
      message: `${record.traderBusinessName || actorName} submitted ${target.label} (${progress.submitted}/${progress.total} shipments).`,
      linkHref: `/management/verification/${record.id}`,
    });

    const activeMap = readJsonStorage<ActiveDraftMap>(
      STORAGE_KEYS.ACTIVE_DRAFT,
      {}
    );
    if (progress.allSubmitted) {
      if (activeMap[traderId] === draft.id || activeMap[traderId] === officialId) {
        const nextActive = { ...activeMap };
        delete nextActive[traderId];
        writeJsonStorage(STORAGE_KEYS.ACTIVE_DRAFT, nextActive);
      }
    } else {
      writeJsonStorage<ActiveDraftMap>(STORAGE_KEYS.ACTIVE_DRAFT, {
        ...activeMap,
        [traderId]: officialId,
      });
    }

    return record;
  },

  async getDashboardSummary(traderId: string): Promise<DashboardSummary> {
    const consignments = await this.list(traderId);

    return {
      draftCount: consignments.filter((c) => c.status === "DRAFT").length,
      loadedCount: consignments.filter((c) => c.status === "LOADED").length,
      pendingApprovalCount: consignments.filter(
        (c) =>
          c.status === "LOADED_PENDING_VERIFICATION" ||
          c.status === "RESUBMISSION_REQUESTED"
      ).length,
      approvedOrTransitCount: consignments.filter(
        (c) =>
          c.status === "DISPATCH_APPROVED" ||
          c.status === "IN_TRANSIT" ||
          c.status === "ARRIVED" ||
          c.status === "UNLOADED" ||
          c.status === "DELIVERY_VERIFIED" ||
          c.status === "DELIVERED" ||
          c.status === "COMPLETED"
      ).length,
      recentConsignments: consignments.slice(0, 20),
    };
  },
};

export const consignmentService = traderConsignmentService;
