import type {
  AgreementTemplate,
  Consignment,
  ConsignmentDraft,
  ConsignmentStatus,
  Discrepancy,
  DispatchLink,
  PaginatedResult,
  PaymentMilestone,
  PoChangeRequest,
  ProcurementStage,
  ProcurementUpdate,
  PurchaseOrder,
  PurchaseOrderStatus,
  SignedAgreement,
  SlaConfig,
  Trip,
  VendorNotification,
  WarrantyHandover,
  WarrantyHandoverDoc,
} from "@/types";
import {
  readJsonStorage,
  simulateLatency,
  STORAGE_KEYS,
  writeJsonStorage,
} from "../shared/localStore";
import {
  ForbiddenError,
  requireVendorSession,
  ValidationError,
} from "../shared/authShared";
import {
  appendAuditEntry,
  findTransitionRule,
  pushAppNotification,
  readAllConsignmentsRaw,
  writeAllConsignmentsRaw,
} from "../shared/consignmentCore";
import {
  assertPoTransition,
  computePoTatHealth,
  isProcurementUpdateOverdue,
  nextPoId,
  type PoTatHealth,
} from "../shared/poCore";
import { mediaService } from "../shared/mediaService";
import {
  isConsignmentIncomplete,
  isConsignmentOngoing,
} from "@/lib/shipments";
import { ensureVendorSeeded } from "./vendorSeedData";

function readVendorSla(): {
  vendorResponseWindowHours: number;
  vendorUpdateIntervalHours: number;
  warrantyDocDueDays: number;
} {
  const sla = readJsonStorage<Partial<SlaConfig>>(STORAGE_KEYS.SLA_CONFIG, {});
  return {
    vendorResponseWindowHours: sla.vendorResponseWindowHours ?? 24,
    vendorUpdateIntervalHours: sla.vendorUpdateIntervalHours ?? 48,
    warrantyDocDueDays: sla.warrantyDocDueDays ?? 7,
  };
}

function assertVendorOwnership(vendorId: string, sessionVendorId: string): void {
  if (vendorId !== sessionVendorId) {
    throw new ForbiddenError(
      "You can only access records belonging to your own vendor account."
    );
  }
}

function isMyDiscrepancy(
  d: Discrepancy,
  myConsignmentIds: Set<string>,
  company: string
): boolean {
  return (
    myConsignmentIds.has(d.consignmentId) ||
    d.vendorName.toLowerCase() === company.toLowerCase()
  );
}

function nextConsignmentIdForVendor(): string {
  const counters = readJsonStorage<{ consignmentSeq?: number }>(
    STORAGE_KEYS.COUNTERS,
    { consignmentSeq: 120 }
  );
  const next = (counters.consignmentSeq ?? 120) + 1;
  writeJsonStorage(STORAGE_KEYS.COUNTERS, { ...counters, consignmentSeq: next });
  return `NX-C-${String(next).padStart(6, "0")}`;
}

export interface VendorDashboardSummary {
  newPosAwaitingResponse: number;
  inProduction: number;
  atRiskTat: number;
  readyForDispatch: number;
  openDiscrepancies: number;
  pendingWarrantyDocs: number;
  paymentEligibleInr: number;
  paymentReleasedInr: number;
  paymentLockedInr: number;
  incompleteOngoingConsignments: Consignment[];
  ongoingConsignments: Consignment[];
  needsAction: Array<{
    id: string;
    kind:
      | "PO_RESPONSE"
      | "SIGN_AGREEMENT"
      | "UPDATE_OVERDUE"
      | "WARRANTY_PENDING"
      | "DISCREPANCY_EXPLAIN";
    title: string;
    subtitle: string;
    dueLabel: string;
    severity: "amber" | "rose" | "emerald";
    href: string;
  }>;
  recentActivity: Array<{
    id: string;
    title: string;
    timestamp: string;
    href?: string;
  }>;
}

export interface VendorScorecard {
  onTimeDispatchPct: number;
  resubmissionRatePct: number;
  mismatchRatePct: number;
  avgResponseHours: number;
  totalPos: number;
  totalConsignments: number;
  trend: Array<{ month: string; onTimePct: number; dispatches: number }>;
}

export const vendorPortalService = {
  // ---------------- DASHBOARD ----------------
  async getDashboard(): Promise<VendorDashboardSummary> {
    await simulateLatency(260, 480);
    const session = requireVendorSession();
    ensureVendorSeeded();
    const sla = readVendorSla();

    const pos = readJsonStorage<PurchaseOrder[]>(
      STORAGE_KEYS.PURCHASE_ORDERS,
      []
    ).filter((p) => p.vendorId === session.vendorId);

    const consignments = readAllConsignmentsRaw().filter(
      (c) => c.vendorId === session.vendorId
    );
    const myConsignmentIds = new Set(consignments.map((c) => c.id));

    const discrepancies = readJsonStorage<Discrepancy[]>(
      STORAGE_KEYS.DISCREPANCIES,
      []
    ).filter((d) => isMyDiscrepancy(d, myConsignmentIds, session.company));

    const warranties = readJsonStorage<WarrantyHandover[]>(
      STORAGE_KEYS.WARRANTY_HANDOVERS,
      []
    ).filter((w) => w.vendorId === session.vendorId);

    const payments = readJsonStorage<PaymentMilestone[]>(
      STORAGE_KEYS.PAYMENTS,
      []
    ).filter((m) => myConsignmentIds.has(m.consignmentId));

    const nowMs = Date.now();
    const newPos = pos.filter((p) => p.status === "ISSUED");
    const inProd = pos.filter((p) =>
      ["IN_PRODUCTION", "PARTIALLY_READY"].includes(p.status)
    );
    const atRisk = pos.filter((p) => {
      const { health }: { health: PoTatHealth } = computePoTatHealth(p, nowMs);
      return health === "AT_RISK" || health === "DELAYED";
    });
    const ready = pos.filter((p) =>
      ["READY_FOR_DISPATCH", "PARTIALLY_READY"].includes(p.status)
    );
    const openDisc = discrepancies.filter((d) => d.status !== "RESOLVED");
    const pendingWar = warranties.filter(
      (w) => w.status === "PENDING" || w.status === "REJECTED"
    );

    const needsAction: VendorDashboardSummary["needsAction"] = [];
    for (const po of newPos) {
      needsAction.push({
        id: `po-resp-${po.id}`,
        kind: "PO_RESPONSE",
        title: `Respond to ${po.id}`,
        subtitle: `${po.projectName} · ₹${po.totalInr.toLocaleString("en-IN")}`,
        dueLabel: `${sla.vendorResponseWindowHours}h SLA`,
        severity: "amber",
        href: `/vendor/purchase-orders/${po.id}`,
      });
    }
    for (const po of pos.filter(
      (p) => p.status === "ACCEPTED" || p.status === "AGREEMENT_PENDING"
    )) {
      needsAction.push({
        id: `po-agr-${po.id}`,
        kind: "SIGN_AGREEMENT",
        title: `Sign Agreement · ${po.id}`,
        subtitle: `T&C Template v${po.standardTermsVersion} awaiting signature`,
        dueLabel: "Required before dispatch",
        severity: "amber",
        href: `/vendor/purchase-orders/${po.id}`,
      });
    }
    for (const po of inProd) {
      if (isProcurementUpdateOverdue(po, sla.vendorUpdateIntervalHours)) {
        needsAction.push({
          id: `po-upd-${po.id}`,
          kind: "UPDATE_OVERDUE",
          title: `Overdue Update · ${po.id}`,
          subtitle: `No progress logged in ${sla.vendorUpdateIntervalHours}h`,
          dueLabel: "Overdue",
          severity: "rose",
          href: `/vendor/purchase-orders/${po.id}`,
        });
      }
    }
    for (const w of pendingWar) {
      needsAction.push({
        id: `war-${w.id}`,
        kind: "WARRANTY_PENDING",
        title:
          w.status === "REJECTED"
            ? `Re-upload Docs · ${w.productName}`
            : `Upload Warranty Docs · ${w.productName}`,
        subtitle:
          w.status === "REJECTED"
            ? w.rejectionReason || "Rejected by Surya Sangam"
            : `Consignment ${w.consignmentId} · ${w.quantity} units`,
        dueLabel: `Due in ${sla.warrantyDocDueDays}d`,
        severity: w.status === "REJECTED" ? "rose" : "amber",
        href: "/vendor/documents",
      });
    }
    for (const d of openDisc) {
      needsAction.push({
        id: `disc-${d.id}`,
        kind: "DISCREPANCY_EXPLAIN",
        title: `Discrepancy · ${d.id}`,
        subtitle: `${d.type} on ${d.consignmentId} (${d.severity})`,
        dueLabel: "Explanation requested",
        severity: d.severity === "HIGH" ? "rose" : "amber",
        href: `/vendor/discrepancies/${d.id}`,
      });
    }

    const notifications = readJsonStorage<VendorNotification[]>(
      STORAGE_KEYS.VENDOR_NOTIFICATIONS,
      []
    )
      .filter((n) => n.vendorId === session.vendorId)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .slice(0, 6);

    return {
      newPosAwaitingResponse: newPos.length,
      inProduction: inProd.length,
      atRiskTat: atRisk.length,
      readyForDispatch: ready.length,
      openDiscrepancies: openDisc.length,
      pendingWarrantyDocs: pendingWar.length,
      paymentEligibleInr: payments
        .filter((m) => m.status === "ELIGIBLE")
        .reduce((acc, m) => acc + m.amountInr, 0),
      paymentReleasedInr: payments
        .filter((m) => m.status === "RELEASED")
        .reduce((acc, m) => acc + m.amountInr, 0),
      paymentLockedInr: payments
        .filter((m) => m.status === "LOCKED")
        .reduce((acc, m) => acc + m.amountInr, 0),
      incompleteOngoingConsignments: consignments.filter(
        isConsignmentIncomplete
      ),
      ongoingConsignments: consignments.filter(isConsignmentOngoing),
      needsAction,
      recentActivity: notifications.map((n) => ({
        id: n.id,
        title: n.title,
        timestamp: n.createdAt,
        href: n.linkHref,
      })),
    };
  },

  // ---------------- PURCHASE ORDERS ----------------
  async listPurchaseOrders(params?: {
    search?: string;
    status?: PurchaseOrderStatus | "ALL";
    projectId?: string;
    page?: number;
    pageSize?: number;
  }): Promise<PaginatedResult<PurchaseOrder>> {
    await simulateLatency(260, 460);
    const session = requireVendorSession();
    ensureVendorSeeded();

    let rows = readJsonStorage<PurchaseOrder[]>(
      STORAGE_KEYS.PURCHASE_ORDERS,
      []
    ).filter((p) => p.vendorId === session.vendorId);

    if (params?.status && params.status !== "ALL") {
      rows = rows.filter((p) => p.status === params.status);
    }
    if (params?.projectId && params.projectId !== "ALL") {
      rows = rows.filter((p) => p.projectId === params.projectId);
    }
    if (params?.search?.trim()) {
      const q = params.search.trim().toLowerCase();
      rows = rows.filter(
        (p) =>
          p.id.toLowerCase().includes(q) ||
          p.projectName.toLowerCase().includes(q) ||
          p.lines.some((l) => l.productName.toLowerCase().includes(q))
      );
    }

    rows.sort((a, b) => b.issueDate.localeCompare(a.issueDate));

    const page = params?.page ?? 1;
    const pageSize = params?.pageSize ?? 25;
    const start = (page - 1) * pageSize;
    return {
      items: rows.slice(start, start + pageSize),
      page,
      pageSize,
      total: rows.length,
    };
  },

  async getPurchaseOrderDetail(poId: string): Promise<{
    po: PurchaseOrder;
    changeRequests: PoChangeRequest[];
    agreementTemplate: AgreementTemplate | null;
    signedAgreement: SignedAgreement | null;
    procurementUpdates: ProcurementUpdate[];
    dispatchLinks: DispatchLink[];
    warranties: WarrantyHandover[];
    discrepancies: Discrepancy[];
    payments: PaymentMilestone[];
    slaUpdateIntervalHours: number;
    isUpdateOverdue: boolean;
  }> {
    await simulateLatency(240, 440);
    const session = requireVendorSession();
    ensureVendorSeeded();
    const sla = readVendorSla();

    const pos = readJsonStorage<PurchaseOrder[]>(
      STORAGE_KEYS.PURCHASE_ORDERS,
      []
    );
    const po = pos.find((p) => p.id === poId);
    if (!po) {
      throw new Error(`Purchase Order ${poId} not found.`);
    }
    assertVendorOwnership(po.vendorId, session.vendorId);

    const changeRequests = readJsonStorage<PoChangeRequest[]>(
      STORAGE_KEYS.PO_CHANGE_REQUESTS,
      []
    )
      .filter((c) => c.poId === po.id && c.vendorId === session.vendorId)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));

    const templates = readJsonStorage<AgreementTemplate[]>(
      STORAGE_KEYS.AGREEMENT_TEMPLATES,
      []
    );
    const agreementTemplate =
      templates.find((t) => t.id === po.standardTermsTemplateId) ??
      templates.sort((a, b) => b.version - a.version)[0] ??
      null;

    const signedAgreements = readJsonStorage<SignedAgreement[]>(
      STORAGE_KEYS.SIGNED_AGREEMENTS,
      []
    );
    const signedAgreement =
      signedAgreements.find((a) => a.poId === po.id) ?? null;

    const procurementUpdates = readJsonStorage<ProcurementUpdate[]>(
      STORAGE_KEYS.PROCUREMENT_UPDATES,
      []
    )
      .filter((u) => u.poId === po.id && u.vendorId === session.vendorId)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));

    const dispatchLinks = readJsonStorage<DispatchLink[]>(
      STORAGE_KEYS.DISPATCH_LINKS,
      []
    ).filter((d) => d.poId === po.id && d.vendorId === session.vendorId);

    const linkedConsignmentIds = new Set(
      dispatchLinks.map((d) => d.consignmentId)
    );
    const warranties = readJsonStorage<WarrantyHandover[]>(
      STORAGE_KEYS.WARRANTY_HANDOVERS,
      []
    ).filter(
      (w) =>
        w.vendorId === session.vendorId &&
        (w.poId === po.id || linkedConsignmentIds.has(w.consignmentId))
    );

    const discrepancies = readJsonStorage<Discrepancy[]>(
      STORAGE_KEYS.DISCREPANCIES,
      []
    ).filter((d) =>
      isMyDiscrepancy(d, linkedConsignmentIds, session.company)
    );

    const payments = readJsonStorage<PaymentMilestone[]>(
      STORAGE_KEYS.PAYMENTS,
      []
    ).filter((m) => linkedConsignmentIds.has(m.consignmentId));

    return {
      po,
      changeRequests,
      agreementTemplate,
      signedAgreement,
      procurementUpdates,
      dispatchLinks,
      warranties,
      discrepancies,
      payments,
      slaUpdateIntervalHours: sla.vendorUpdateIntervalHours,
      isUpdateOverdue: isProcurementUpdateOverdue(
        po,
        sla.vendorUpdateIntervalHours
      ),
    };
  },

  async acceptPurchaseOrder(poId: string): Promise<PurchaseOrder> {
    await simulateLatency(320, 560);
    const session = requireVendorSession();
    ensureVendorSeeded();

    const pos = readJsonStorage<PurchaseOrder[]>(
      STORAGE_KEYS.PURCHASE_ORDERS,
      []
    );
    const idx = pos.findIndex((p) => p.id === poId);
    if (idx === -1) throw new Error(`PO ${poId} not found.`);
    const po = pos[idx];
    assertVendorOwnership(po.vendorId, session.vendorId);

    assertPoTransition(po.status, "ACCEPTED", "vendor");

    const now = new Date().toISOString();
    const updated: PurchaseOrder = {
      ...po,
      status: "AGREEMENT_PENDING",
      timeline: [
        ...po.timeline,
        {
          status: "ACCEPTED",
          timestamp: now,
          actor: session.company,
          actorRole: "vendor",
          note: "Purchase order accepted by vendor.",
        },
        {
          status: "AGREEMENT_PENDING",
          timestamp: now,
          actor: "Surya NEXA System",
          actorRole: "system",
          note: `Awaiting T&C agreement signature (Template v${po.standardTermsVersion}).`,
        },
      ],
      updatedAt: now,
    };
    const next = [...pos];
    next[idx] = updated;
    writeJsonStorage(STORAGE_KEYS.PURCHASE_ORDERS, next);

    appendAuditEntry({
      actorId: session.vendorId,
      actorName: session.company,
      actorRole: "vendor",
      action: "PO_ACCEPTED",
      entityType: "PURCHASE_ORDER",
      entityId: po.id,
      summary: `${session.company} accepted ${po.id}; awaiting agreement signature.`,
    });

    pushAppNotification({
      audience: "MANAGEMENT",
      severity: "info",
      title: `PO Accepted · ${po.id}`,
      message: `${session.company} accepted ${po.id}. Agreement signing pending.`,
      linkHref: `/management/purchase-orders/${po.id}`,
    });

    return updated;
  },

  async declinePurchaseOrder(
    poId: string,
    reason: string
  ): Promise<PurchaseOrder> {
    await simulateLatency(320, 560);
    const session = requireVendorSession();
    if (!reason.trim()) {
      throw new ValidationError("Please provide a reason for declining.");
    }
    ensureVendorSeeded();

    const pos = readJsonStorage<PurchaseOrder[]>(
      STORAGE_KEYS.PURCHASE_ORDERS,
      []
    );
    const idx = pos.findIndex((p) => p.id === poId);
    if (idx === -1) throw new Error(`PO ${poId} not found.`);
    const po = pos[idx];
    assertVendorOwnership(po.vendorId, session.vendorId);

    assertPoTransition(po.status, "DECLINED", "vendor");

    const now = new Date().toISOString();
    const updated: PurchaseOrder = {
      ...po,
      status: "DECLINED",
      declineReason: reason.trim(),
      timeline: [
        ...po.timeline,
        {
          status: "DECLINED",
          timestamp: now,
          actor: session.company,
          actorRole: "vendor",
          note: reason.trim(),
        },
      ],
      updatedAt: now,
    };
    const next = [...pos];
    next[idx] = updated;
    writeJsonStorage(STORAGE_KEYS.PURCHASE_ORDERS, next);

    appendAuditEntry({
      actorId: session.vendorId,
      actorName: session.company,
      actorRole: "vendor",
      action: "PO_DECLINED",
      entityType: "PURCHASE_ORDER",
      entityId: po.id,
      summary: `${session.company} declined ${po.id}: ${reason.trim()}`,
    });

    pushAppNotification({
      audience: "MANAGEMENT",
      severity: "warning",
      title: `PO Declined · ${po.id}`,
      message: `${session.company} declined ${po.id}: ${reason.trim()}`,
      linkHref: `/management/purchase-orders/${po.id}`,
    });

    return updated;
  },

  async requestPoChange(payload: {
    poId: string;
    proposedChanges: PoChangeRequest["proposedChanges"];
    reason: string;
  }): Promise<PoChangeRequest> {
    await simulateLatency(350, 600);
    const session = requireVendorSession();
    if (!payload.reason.trim()) {
      throw new ValidationError("A reason is required for a change request.");
    }
    if (payload.proposedChanges.length === 0) {
      throw new ValidationError("Specify at least one proposed change.");
    }
    ensureVendorSeeded();

    const pos = readJsonStorage<PurchaseOrder[]>(
      STORAGE_KEYS.PURCHASE_ORDERS,
      []
    );
    const idx = pos.findIndex((p) => p.id === payload.poId);
    if (idx === -1) throw new Error(`PO ${payload.poId} not found.`);
    const po = pos[idx];
    assertVendorOwnership(po.vendorId, session.vendorId);

    assertPoTransition(po.status, "CHANGE_REQUESTED", "vendor");

    const now = new Date().toISOString();
    const request: PoChangeRequest = {
      id: `cr-${Date.now().toString(36)}`,
      poId: po.id,
      vendorId: session.vendorId,
      vendorCompany: session.company,
      proposedChanges: payload.proposedChanges,
      reason: payload.reason.trim(),
      status: "PENDING",
      createdAt: now,
    };

    const existingReqs = readJsonStorage<PoChangeRequest[]>(
      STORAGE_KEYS.PO_CHANGE_REQUESTS,
      []
    );
    writeJsonStorage(STORAGE_KEYS.PO_CHANGE_REQUESTS, [
      request,
      ...existingReqs,
    ]);

    const updated: PurchaseOrder = {
      ...po,
      status: "CHANGE_REQUESTED",
      timeline: [
        ...po.timeline,
        {
          status: "CHANGE_REQUESTED",
          timestamp: now,
          actor: session.company,
          actorRole: "vendor",
          note: payload.reason.trim(),
        },
      ],
      updatedAt: now,
    };
    const next = [...pos];
    next[idx] = updated;
    writeJsonStorage(STORAGE_KEYS.PURCHASE_ORDERS, next);

    appendAuditEntry({
      actorId: session.vendorId,
      actorName: session.company,
      actorRole: "vendor",
      action: "PO_CHANGE_REQUESTED",
      entityType: "PURCHASE_ORDER",
      entityId: po.id,
      summary: `${session.company} requested changes on ${po.id}: ${payload.reason.trim()}`,
    });

    pushAppNotification({
      audience: "MANAGEMENT",
      severity: "warning",
      title: `Change Request · ${po.id}`,
      message: `${session.company} proposed changes to ${po.id}.`,
      linkHref: `/management/purchase-orders/${po.id}`,
    });

    return request;
  },

  // ---------------- AGREEMENT SIGNING ----------------
  async signAgreement(payload: {
    poId: string;
    templateId: string;
    typedSignatureName: string;
  }): Promise<{ po: PurchaseOrder; signedAgreement: SignedAgreement }> {
    await simulateLatency(380, 650);
    const session = requireVendorSession();
    if (payload.typedSignatureName.trim().length < 3) {
      throw new ValidationError(
        "Type your full legal name to sign the agreement."
      );
    }
    ensureVendorSeeded();

    const pos = readJsonStorage<PurchaseOrder[]>(
      STORAGE_KEYS.PURCHASE_ORDERS,
      []
    );
    const idx = pos.findIndex((p) => p.id === payload.poId);
    if (idx === -1) throw new Error(`PO ${payload.poId} not found.`);
    const po = pos[idx];
    assertVendorOwnership(po.vendorId, session.vendorId);

    assertPoTransition(po.status, "AGREEMENT_SIGNED", "vendor");

    const templates = readJsonStorage<AgreementTemplate[]>(
      STORAGE_KEYS.AGREEMENT_TEMPLATES,
      []
    );
    const tpl =
      templates.find((t) => t.id === payload.templateId) ?? templates[0];
    if (!tpl) {
      throw new Error("Agreement template not found.");
    }

    const now = new Date().toISOString();
    const signedAgreement: SignedAgreement = {
      id: `agr-${Date.now().toString(36)}`,
      poId: po.id,
      vendorId: session.vendorId,
      vendorCompany: session.company,
      templateId: tpl.id,
      templateVersion: tpl.version,
      typedSignatureName: payload.typedSignatureName.trim(),
      acceptedAt: now,
      acceptedFromIp: "103.21.58.14 (mock)",
      createdAt: now,
    };

    const existingAgr = readJsonStorage<SignedAgreement[]>(
      STORAGE_KEYS.SIGNED_AGREEMENTS,
      []
    );
    writeJsonStorage(STORAGE_KEYS.SIGNED_AGREEMENTS, [
      signedAgreement,
      ...existingAgr,
    ]);

    const updated: PurchaseOrder = {
      ...po,
      status: "AGREEMENT_SIGNED",
      signedAgreementId: signedAgreement.id,
      timeline: [
        ...po.timeline,
        {
          status: "AGREEMENT_SIGNED",
          timestamp: now,
          actor: payload.typedSignatureName.trim(),
          actorRole: "vendor",
          note: `Signed ${tpl.title} (v${tpl.version}).`,
        },
      ],
      updatedAt: now,
    };
    const next = [...pos];
    next[idx] = updated;
    writeJsonStorage(STORAGE_KEYS.PURCHASE_ORDERS, next);

    appendAuditEntry({
      actorId: session.vendorId,
      actorName: session.company,
      actorRole: "vendor",
      action: "AGREEMENT_SIGNED",
      entityType: "PURCHASE_ORDER",
      entityId: po.id,
      summary: `${payload.typedSignatureName.trim()} signed agreement v${tpl.version} for ${po.id}`,
    });

    pushAppNotification({
      audience: "MANAGEMENT",
      severity: "success",
      title: `Agreement Signed · ${po.id}`,
      message: `${session.company} signed v${tpl.version} for ${po.id}.`,
      linkHref: `/management/purchase-orders/${po.id}`,
    });

    return { po: updated, signedAgreement };
  },

  // ---------------- PROCUREMENT UPDATES ----------------
  async postProcurementUpdate(payload: {
    poId: string;
    lineId?: string;
    stage: ProcurementStage;
    percentComplete: number;
    expectedReadyDate: string;
    note: string;
    photos?: File[];
  }): Promise<{ update: ProcurementUpdate; po: PurchaseOrder }> {
    await simulateLatency(380, 680);
    const session = requireVendorSession();
    ensureVendorSeeded();

    const pos = readJsonStorage<PurchaseOrder[]>(
      STORAGE_KEYS.PURCHASE_ORDERS,
      []
    );
    const idx = pos.findIndex((p) => p.id === payload.poId);
    if (idx === -1) throw new Error(`PO ${payload.poId} not found.`);
    const po = pos[idx];
    assertVendorOwnership(po.vendorId, session.vendorId);

    const photos = payload.photos ?? [];
    if (photos.length > 5) {
      throw new ValidationError("Maximum 5 photos per procurement update.");
    }

    const photoAssetIds: string[] = [];
    for (const file of photos) {
      if (!file.type.startsWith("image/")) {
        throw new ValidationError("Only image files are allowed for photos.");
      }
      const asset = await mediaService.saveBlob(file, {
        kind: "vehicle_photo",
        fileName: file.name,
      });
      photoAssetIds.push(asset.id);
    }

    const now = new Date().toISOString();
    const update: ProcurementUpdate = {
      id: `pupd-${Date.now().toString(36)}`,
      poId: po.id,
      vendorId: session.vendorId,
      lineId: payload.lineId,
      stage: payload.stage,
      percentComplete: Math.max(0, Math.min(100, payload.percentComplete)),
      expectedReadyDate: payload.expectedReadyDate,
      note: payload.note.trim(),
      photoAssetIds,
      createdAt: now,
      createdBy: session.name,
    };

    const existing = readJsonStorage<ProcurementUpdate[]>(
      STORAGE_KEYS.PROCUREMENT_UPDATES,
      []
    );
    writeJsonStorage(STORAGE_KEYS.PROCUREMENT_UPDATES, [update, ...existing]);

    const nextLines = po.lines.map((l) => {
      if (payload.stage === "READY") {
        if (!payload.lineId || l.lineId === payload.lineId) {
          return { ...l, readyQuantity: Math.max(l.readyQuantity, l.quantity) };
        }
      }
      return l;
    });

    const allReady = nextLines.every(
      (l) => l.readyQuantity >= l.quantity || l.dispatchedQuantity >= l.quantity
    );
    const anyReady = nextLines.some((l) => l.readyQuantity > 0);
    let nextStatus: PurchaseOrderStatus = po.status;
    if (
      ["AGREEMENT_SIGNED", "IN_PRODUCTION", "PARTIALLY_READY"].includes(
        po.status
      )
    ) {
      if (allReady) nextStatus = "READY_FOR_DISPATCH";
      else if (anyReady) nextStatus = "PARTIALLY_READY";
      else nextStatus = "IN_PRODUCTION";
    }

    const updatedPo: PurchaseOrder = {
      ...po,
      lines: nextLines,
      status: nextStatus,
      lastProcurementUpdateAt: now,
      timeline:
        nextStatus !== po.status
          ? [
              ...po.timeline,
              {
                status: nextStatus,
                timestamp: now,
                actor: session.company,
                actorRole: "vendor",
                note: `Procurement stage: ${payload.stage} (${update.percentComplete}%)`,
              },
            ]
          : po.timeline,
      updatedAt: now,
    };

    const nextPos = [...pos];
    nextPos[idx] = updatedPo;
    writeJsonStorage(STORAGE_KEYS.PURCHASE_ORDERS, nextPos);

    appendAuditEntry({
      actorId: session.vendorId,
      actorName: session.company,
      actorRole: "vendor",
      action: "PROCUREMENT_UPDATE_POSTED",
      entityType: "PURCHASE_ORDER",
      entityId: po.id,
      summary: `${session.company} logged ${payload.stage} (${update.percentComplete}%) on ${po.id}`,
    });

    return { update, po: updatedPo };
  },

  async markLineReady(poId: string, lineId: string): Promise<PurchaseOrder> {
    await simulateLatency(300, 520);
    const session = requireVendorSession();
    ensureVendorSeeded();

    const pos = readJsonStorage<PurchaseOrder[]>(
      STORAGE_KEYS.PURCHASE_ORDERS,
      []
    );
    const idx = pos.findIndex((p) => p.id === poId);
    if (idx === -1) throw new Error(`PO ${poId} not found.`);
    const po = pos[idx];
    assertVendorOwnership(po.vendorId, session.vendorId);

    const nextLines = po.lines.map((l) =>
      l.lineId === lineId ? { ...l, readyQuantity: l.quantity } : l
    );
    const allReady = nextLines.every((l) => l.readyQuantity >= l.quantity);
    const nextStatus: PurchaseOrderStatus = allReady
      ? "READY_FOR_DISPATCH"
      : "PARTIALLY_READY";
    const now = new Date().toISOString();
    const updated: PurchaseOrder = {
      ...po,
      lines: nextLines,
      status: nextStatus,
      lastProcurementUpdateAt: now,
      timeline: [
        ...po.timeline,
        {
          status: nextStatus,
          timestamp: now,
          actor: session.company,
          actorRole: "vendor",
          note: `Marked line ${lineId} ready for dispatch.`,
        },
      ],
      updatedAt: now,
    };
    const next = [...pos];
    next[idx] = updated;
    writeJsonStorage(STORAGE_KEYS.PURCHASE_ORDERS, next);

    appendAuditEntry({
      actorId: session.vendorId,
      actorName: session.company,
      actorRole: "vendor",
      action: "PO_LINE_MARKED_READY",
      entityType: "PURCHASE_ORDER",
      entityId: po.id,
      summary: `${session.company} marked line ${lineId} ready on ${po.id}`,
    });

    return updated;
  },

  // ---------------- DISPATCH & CONSIGNMENTS ----------------
  async submitPoDispatch(payload: {
    poId: string;
    draft: ConsignmentDraft;
  }): Promise<{ consignment: Consignment; dispatchLink: DispatchLink }> {
    await simulateLatency(480, 820);
    const session = requireVendorSession();
    ensureVendorSeeded();

    const pos = readJsonStorage<PurchaseOrder[]>(
      STORAGE_KEYS.PURCHASE_ORDERS,
      []
    );
    const poIdx = pos.findIndex((p) => p.id === payload.poId);
    if (poIdx === -1) throw new Error(`PO ${payload.poId} not found.`);
    const po = pos[poIdx];
    assertVendorOwnership(po.vendorId, session.vendorId);

    const allowedStates: PurchaseOrderStatus[] = [
      "AGREEMENT_SIGNED",
      "IN_PRODUCTION",
      "PARTIALLY_READY",
      "READY_FOR_DISPATCH",
      "DISPATCHED",
      "PARTIALLY_DELIVERED",
    ];
    if (!allowedStates.includes(po.status)) {
      throw new ValidationError(
        `PO ${po.id} is in status ${po.status} and cannot be dispatched yet.`
      );
    }

    const { draft } = payload;
    if (!draft.ewayBill || !draft.driver || !draft.vehicle || !draft.loadingProof) {
      throw new ValidationError("All 5 dispatch steps must be completed.");
    }

    const rule = findTransitionRule("DRAFT", "LOADED_PENDING_VERIFICATION");
    if (!rule || !rule.allowedRoles.includes("vendor")) {
      throw new ForbiddenError("Vendor role is not allowed to submit dispatches.");
    }

    const now = new Date().toISOString();
    const id = nextConsignmentIdForVendor();

    const consignment: Consignment = {
      id,
      traderId: session.vendorId,
      traderBusinessName: session.company,
      vendorId: session.vendorId,
      poId: po.id,
      consignmentLabel: po.lines[0]?.consignmentLabel ?? "A",
      projectId: po.projectId,
      siteId: po.lines[0]?.deliverySiteId,
      status: "LOADED_PENDING_VERIFICATION",
      currentStep: 6,
      items: draft.items,
      ewayBill: draft.ewayBill,
      driver: draft.driver,
      vehicle: draft.vehicle,
      loadingProof: draft.loadingProof,
      declarationAccepted: true,
      submittedAt: now,
      createdAt: draft.createdAt || now,
      updatedAt: now,
      timeline: [
        {
          status: "DRAFT",
          timestamp: draft.createdAt || now,
          actor: session.company,
          actorRole: "vendor",
          note: `Prepared dispatch against ${po.id}.`,
        },
        {
          status: "LOADED_PENDING_VERIFICATION",
          timestamp: now,
          actor: session.company,
          actorRole: "vendor",
          note: `Dispatched against ${po.id} with loading proof video & e-way bill.`,
        },
      ],
    };

    const existingConsignments = readAllConsignmentsRaw();
    writeAllConsignmentsRaw([consignment, ...existingConsignments]);

    const linkLines: DispatchLink["lines"] = draft.items.map((item) => {
      const matchedLine =
        po.lines.find((l) => l.productId === item.productId) ?? po.lines[0];
      return {
        lineId: matchedLine?.lineId ?? item.productId,
        productId: item.productId,
        productName: item.productName,
        dispatchedQty: item.loadedQuantity ?? item.plannedQuantity,
      };
    });

    const dispatchLink: DispatchLink = {
      id: `dl-${Date.now().toString(36)}`,
      poId: po.id,
      vendorId: session.vendorId,
      consignmentId: id,
      lines: linkLines,
      createdAt: now,
    };
    const existingLinks = readJsonStorage<DispatchLink[]>(
      STORAGE_KEYS.DISPATCH_LINKS,
      []
    );
    writeJsonStorage(STORAGE_KEYS.DISPATCH_LINKS, [
      dispatchLink,
      ...existingLinks,
    ]);

    const nextLines = po.lines.map((l) => {
      const dispatched = linkLines
        .filter((ll) => ll.lineId === l.lineId)
        .reduce((acc, ll) => acc + ll.dispatchedQty, 0);
      return {
        ...l,
        dispatchedQuantity: Math.min(l.quantity, l.dispatchedQuantity + dispatched),
      };
    });

    const updatedPo: PurchaseOrder = {
      ...po,
      lines: nextLines,
      status: "DISPATCHED",
      timeline: [
        ...po.timeline,
        {
          status: "DISPATCHED",
          timestamp: now,
          actor: session.company,
          actorRole: "vendor",
          note: `Consignment ${id} submitted for Surya Sangam verification.`,
        },
      ],
      updatedAt: now,
    };
    const nextPos = [...pos];
    nextPos[poIdx] = updatedPo;
    writeJsonStorage(STORAGE_KEYS.PURCHASE_ORDERS, nextPos);

    appendAuditEntry({
      actorId: session.vendorId,
      actorName: session.company,
      actorRole: "vendor",
      action: "VENDOR_DISPATCH_SUBMITTED",
      entityType: "CONSIGNMENT",
      entityId: id,
      summary: `${session.company} submitted ${id} against ${po.id}`,
    });

    pushAppNotification({
      audience: "MANAGEMENT",
      severity: "info",
      title: `New Vendor Dispatch · ${id}`,
      message: `${session.company} dispatched ${id} for ${po.id}. Pending verification.`,
      linkHref: `/management/verification/${id}`,
    });

    return { consignment, dispatchLink };
  },

  async listConsignments(params?: {
    search?: string;
    status?: ConsignmentStatus | "ALL";
    page?: number;
    pageSize?: number;
  }): Promise<PaginatedResult<Consignment>> {
    await simulateLatency(240, 440);
    const session = requireVendorSession();
    ensureVendorSeeded();

    let rows = readAllConsignmentsRaw().filter(
      (c) => c.vendorId === session.vendorId
    );
    if (params?.status && params.status !== "ALL") {
      rows = rows.filter((c) => c.status === params.status);
    }
    if (params?.search?.trim()) {
      const q = params.search.trim().toLowerCase();
      rows = rows.filter(
        (c) =>
          c.id.toLowerCase().includes(q) ||
          (c.poId || "").toLowerCase().includes(q) ||
          (c.vehicle?.registrationNumber || "").toLowerCase().includes(q)
      );
    }
    rows.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));

    const page = params?.page ?? 1;
    const pageSize = params?.pageSize ?? 25;
    const start = (page - 1) * pageSize;
    return {
      items: rows.slice(start, start + pageSize),
      page,
      pageSize,
      total: rows.length,
    };
  },

  async getConsignmentDetail(id: string): Promise<{
    consignment: Consignment;
    trip: Trip | null;
    discrepancies: Discrepancy[];
    warranties: WarrantyHandover[];
  }> {
    await simulateLatency(240, 420);
    const session = requireVendorSession();
    const consignment = readAllConsignmentsRaw().find((c) => c.id === id);
    if (!consignment) throw new Error(`Consignment ${id} not found.`);
    assertVendorOwnership(consignment.vendorId || "", session.vendorId);

    const trip =
      readJsonStorage<Trip[]>(STORAGE_KEYS.TRIPS, []).find(
        (t) => t.consignmentId === id
      ) ?? null;

    const myIds = new Set([id]);
    const discrepancies = readJsonStorage<Discrepancy[]>(
      STORAGE_KEYS.DISCREPANCIES,
      []
    ).filter((d) => isMyDiscrepancy(d, myIds, session.company));

    const warranties = readJsonStorage<WarrantyHandover[]>(
      STORAGE_KEYS.WARRANTY_HANDOVERS,
      []
    ).filter((w) => w.consignmentId === id && w.vendorId === session.vendorId);

    return { consignment, trip, discrepancies, warranties };
  },

  // ---------------- DISCREPANCIES ----------------
  async listDiscrepancies(): Promise<Discrepancy[]> {
    await simulateLatency(240, 420);
    const session = requireVendorSession();
    const myIds = new Set(
      readAllConsignmentsRaw()
        .filter((c) => c.vendorId === session.vendorId)
        .map((c) => c.id)
    );
    return readJsonStorage<Discrepancy[]>(STORAGE_KEYS.DISCREPANCIES, [])
      .filter((d) => isMyDiscrepancy(d, myIds, session.company))
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  },

  async getDiscrepancy(id: string): Promise<Discrepancy> {
    await simulateLatency(200, 380);
    const session = requireVendorSession();
    const myIds = new Set(
      readAllConsignmentsRaw()
        .filter((c) => c.vendorId === session.vendorId)
        .map((c) => c.id)
    );
    const d = readJsonStorage<Discrepancy[]>(
      STORAGE_KEYS.DISCREPANCIES,
      []
    ).find((x) => x.id === id);
    if (!d) throw new Error(`Discrepancy ${id} not found.`);
    if (!isMyDiscrepancy(d, myIds, session.company)) {
      throw new ForbiddenError("You can only access your own discrepancies.");
    }
    return d;
  },

  async submitDiscrepancyExplanation(payload: {
    discrepancyId: string;
    message: string;
    actionType?: "EXPLANATION" | "ACCEPT_SHORTAGE" | "PROPOSE_REPLACEMENT";
    attachments?: File[];
  }): Promise<Discrepancy> {
    await simulateLatency(350, 620);
    const session = requireVendorSession();
    if (!payload.message.trim()) {
      throw new ValidationError("Please enter an explanation or response.");
    }

    const myIds = new Set(
      readAllConsignmentsRaw()
        .filter((c) => c.vendorId === session.vendorId)
        .map((c) => c.id)
    );
    const list = readJsonStorage<Discrepancy[]>(STORAGE_KEYS.DISCREPANCIES, []);
    const idx = list.findIndex((d) => d.id === payload.discrepancyId);
    if (idx === -1) throw new Error("Discrepancy not found.");
    const disc = list[idx];
    if (!isMyDiscrepancy(disc, myIds, session.company)) {
      throw new ForbiddenError("You can only respond to your own discrepancies.");
    }

    const attachmentAssetIds: string[] = [];
    for (const file of payload.attachments ?? []) {
      const asset = await mediaService.saveBlob(file, {
        kind: "discrepancy_evidence",
        fileName: file.name,
      });
      attachmentAssetIds.push(asset.id);
    }

    const now = new Date().toISOString();
    const prefix =
      payload.actionType === "ACCEPT_SHORTAGE"
        ? "[Accepted Shortage] "
        : payload.actionType === "PROPOSE_REPLACEMENT"
          ? "[Proposed Replacement Dispatch] "
          : "";

    const updated: Discrepancy = {
      ...disc,
      status:
        disc.status === "RESOLVED"
          ? "RESOLVED"
          : "VENDOR_EXPLANATION_REQUESTED",
      thread: [
        ...disc.thread,
        {
          id: `msg-${Date.now().toString(36)}`,
          authorName: session.company,
          authorRole: "vendor",
          message: `${prefix}${payload.message.trim()}`,
          attachmentAssetIds:
            attachmentAssetIds.length > 0 ? attachmentAssetIds : undefined,
          createdAt: now,
        },
      ],
      updatedAt: now,
    };

    const next = [...list];
    next[idx] = updated;
    writeJsonStorage(STORAGE_KEYS.DISCREPANCIES, next);

    appendAuditEntry({
      actorId: session.vendorId,
      actorName: session.company,
      actorRole: "vendor",
      action: "VENDOR_DISCREPANCY_RESPONSE",
      entityType: "DISCREPANCY",
      entityId: disc.id,
      summary: `${session.company} responded on ${disc.id}: ${prefix}${payload.message.trim().slice(0, 80)}`,
    });

    pushAppNotification({
      audience: "MANAGEMENT",
      severity: "info",
      title: `Vendor Response · ${disc.id}`,
      message: `${session.company} submitted an explanation for ${disc.consignmentId}.`,
      linkHref: `/management/discrepancies/${disc.id}`,
    });

    return updated;
  },

  // ---------------- WARRANTY & DOCUMENTS ----------------
  async listWarrantyHandovers(): Promise<WarrantyHandover[]> {
    await simulateLatency(240, 420);
    const session = requireVendorSession();
    ensureVendorSeeded();
    return readJsonStorage<WarrantyHandover[]>(
      STORAGE_KEYS.WARRANTY_HANDOVERS,
      []
    )
      .filter((w) => w.vendorId === session.vendorId)
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  },

  async submitWarrantyHandover(payload: {
    handoverId: string;
    serialNumbers: string[];
    warrantyMonths: number;
    files?: Array<{ kind: WarrantyHandoverDoc["kind"]; file: File }>;
  }): Promise<WarrantyHandover> {
    await simulateLatency(380, 680);
    const session = requireVendorSession();
    ensureVendorSeeded();

    const list = readJsonStorage<WarrantyHandover[]>(
      STORAGE_KEYS.WARRANTY_HANDOVERS,
      []
    );
    const idx = list.findIndex((w) => w.id === payload.handoverId);
    if (idx === -1) throw new Error("Warranty handover record not found.");
    const current = list[idx];
    assertVendorOwnership(current.vendorId, session.vendorId);

    const newDocs: WarrantyHandoverDoc[] = [...current.documents];
    for (const item of payload.files ?? []) {
      const allowed = ["application/pdf", "image/jpeg", "image/png"];
      if (!allowed.includes(item.file.type)) {
        throw new ValidationError(
          `Unsupported file type for ${item.file.name}. Use PDF, JPG, or PNG.`
        );
      }
      if (item.file.size > 10 * 1024 * 1024) {
        throw new ValidationError(`${item.file.name} exceeds 10 MB limit.`);
      }
      const asset = await mediaService.saveBlob(item.file, {
        kind: "eway_bill",
        fileName: item.file.name,
      });
      const existingIdx = newDocs.findIndex((d) => d.kind === item.kind);
      const doc: WarrantyHandoverDoc = {
        kind: item.kind,
        assetId: asset.id,
        fileName: item.file.name,
        mimeType: item.file.type,
        sizeBytes: item.file.size,
        uploadedAt: new Date().toISOString(),
      };
      if (existingIdx >= 0) newDocs[existingIdx] = doc;
      else newDocs.push(doc);
    }

    const now = new Date().toISOString();
    const updated: WarrantyHandover = {
      ...current,
      serialNumbers: payload.serialNumbers
        .map((s) => s.trim())
        .filter(Boolean),
      warrantyMonths: payload.warrantyMonths,
      documents: newDocs,
      status: "SUBMITTED",
      rejectionReason: undefined,
      updatedAt: now,
    };

    const next = [...list];
    next[idx] = updated;
    writeJsonStorage(STORAGE_KEYS.WARRANTY_HANDOVERS, next);

    appendAuditEntry({
      actorId: session.vendorId,
      actorName: session.company,
      actorRole: "vendor",
      action: "WARRANTY_HANDOVER_SUBMITTED",
      entityType: "WARRANTY",
      entityId: updated.id,
      summary: `${session.company} submitted warranty docs & ${updated.serialNumbers.length} serials for ${updated.productName}`,
    });

    pushAppNotification({
      audience: "MANAGEMENT",
      severity: "info",
      title: `Warranty Submitted · ${updated.consignmentId}`,
      message: `${session.company} uploaded warranty documents for ${updated.productName}.`,
      linkHref: updated.poId
        ? `/management/purchase-orders/${updated.poId}`
        : "/management/qc-warranty",
    });

    return updated;
  },

  // ---------------- PAYMENTS & SCORECARD ----------------
  async listPayments(): Promise<{
    milestones: PaymentMilestone[];
    scorecard: VendorScorecard;
  }> {
    await simulateLatency(260, 460);
    const session = requireVendorSession();
    ensureVendorSeeded();

    const myConsignments = readAllConsignmentsRaw().filter(
      (c) => c.vendorId === session.vendorId
    );
    const ids = new Set(myConsignments.map((c) => c.id));
    const milestones = readJsonStorage<PaymentMilestone[]>(
      STORAGE_KEYS.PAYMENTS,
      []
    ).filter((m) => ids.has(m.consignmentId));

    const pos = readJsonStorage<PurchaseOrder[]>(
      STORAGE_KEYS.PURCHASE_ORDERS,
      []
    ).filter((p) => p.vendorId === session.vendorId);

    const discrepancies = readJsonStorage<Discrepancy[]>(
      STORAGE_KEYS.DISCREPANCIES,
      []
    ).filter((d) => isMyDiscrepancy(d, ids, session.company));

    const resubmittedCount = myConsignments.filter((c) =>
      c.timeline.some((t) => t.status === "RESUBMISSION_REQUESTED")
    ).length;

    const scorecard: VendorScorecard = {
      onTimeDispatchPct: 92,
      resubmissionRatePct:
        myConsignments.length > 0
          ? Math.round((resubmittedCount / myConsignments.length) * 100)
          : 4,
      mismatchRatePct:
        myConsignments.length > 0
          ? Math.round((discrepancies.length / myConsignments.length) * 100)
          : 2,
      avgResponseHours: 6.4,
      totalPos: pos.length,
      totalConsignments: myConsignments.length,
      trend: [
        { month: "Jul", onTimePct: 86, dispatches: 3 },
        { month: "Aug", onTimePct: 89, dispatches: 5 },
        { month: "Sep", onTimePct: 91, dispatches: 4 },
        { month: "Oct", onTimePct: 88, dispatches: 6 },
        { month: "Nov", onTimePct: 94, dispatches: 5 },
        { month: "Dec", onTimePct: 92, dispatches: Math.max(2, myConsignments.length) },
      ],
    };

    return { milestones, scorecard };
  },

  // ---------------- NOTIFICATIONS ----------------
  async listNotifications(): Promise<VendorNotification[]> {
    await simulateLatency(180, 320);
    const session = requireVendorSession();
    ensureVendorSeeded();
    return readJsonStorage<VendorNotification[]>(
      STORAGE_KEYS.VENDOR_NOTIFICATIONS,
      []
    )
      .filter((n) => n.vendorId === session.vendorId)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  },

  async markNotificationRead(id: string): Promise<void> {
    await simulateLatency(140, 240);
    const session = requireVendorSession();
    const list = readJsonStorage<VendorNotification[]>(
      STORAGE_KEYS.VENDOR_NOTIFICATIONS,
      []
    );
    const next = list.map((n) =>
      n.id === id && n.vendorId === session.vendorId ? { ...n, read: true } : n
    );
    writeJsonStorage(STORAGE_KEYS.VENDOR_NOTIFICATIONS, next);
  },

  async markAllNotificationsRead(): Promise<void> {
    await simulateLatency(160, 280);
    const session = requireVendorSession();
    const list = readJsonStorage<VendorNotification[]>(
      STORAGE_KEYS.VENDOR_NOTIFICATIONS,
      []
    );
    const next = list.map((n) =>
      n.vendorId === session.vendorId ? { ...n, read: true } : n
    );
    writeJsonStorage(STORAGE_KEYS.VENDOR_NOTIFICATIONS, next);
  },

  // Keep export referenced for shared PO creation consistency
  _nextPoId: nextPoId,
};
