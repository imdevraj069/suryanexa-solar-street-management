import type {
  AgreementTemplate,
  PaginatedResult,
  PoChangeRequest,
  ProcurementUpdate,
  ProductCategory,
  PurchaseOrder,
  PurchaseOrderLine,
  PurchaseOrderStatus,
  SignedAgreement,
  VendorAccount,
  WarrantyHandover,
} from "@/types";
import {
  readJsonStorage,
  simulateLatency,
  STORAGE_KEYS,
  writeJsonStorage,
} from "../shared/localStore";
import {
  requireStaffPermission,
  requireStaffSession,
  ValidationError,
} from "../shared/authShared";
import { appendAuditEntry } from "../shared/consignmentCore";
import {
  assertPoTransition,
  nextPoId,
  pushVendorNotification,
} from "../shared/poCore";

export interface StoredVendorAccount extends VendorAccount {
  password: string;
}

function toPublicVendor(v: StoredVendorAccount): VendorAccount {
  const { password: _pwd, ...rest } = v;
  return rest;
}

export interface CreatePoPayload {
  projectId: string;
  projectName: string;
  vendorId: string;
  requiredByDate: string;
  standardTermsTemplateId?: string;
  lines: Array<{
    productId: string;
    productName: string;
    category: ProductCategory;
    spec: string;
    brand: string;
    quantity: number;
    unit: string;
    unitPriceInr: number;
    deliverySiteId?: string;
    deliverySiteName: string;
    consignmentLabel: string;
    serialTracking?: boolean;
    warrantyMonths?: number;
  }>;
}

export interface OnboardVendorPayload {
  company: string;
  contact: string;
  email: string;
  phone: string;
  gstin: string;
  categoriesSupplied: ProductCategory[];
  regions: string[];
  yardCity?: string;
  yardAddress?: string;
}

function generateTempPassword(): string {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789";
  let out = "Vn@";
  for (let i = 0; i < 6; i++) {
    out += chars[Math.floor(Math.random() * chars.length)];
  }
  return out + "!";
}

export const poAdminService = {
  // ---------------- PURCHASE ORDERS ----------------
  async listPurchaseOrders(params?: {
    search?: string;
    status?: PurchaseOrderStatus | "ALL";
    vendorId?: string;
    page?: number;
    pageSize?: number;
  }): Promise<PaginatedResult<PurchaseOrder>> {
    await simulateLatency(240, 440);
    requireStaffSession();

    let rows = readJsonStorage<PurchaseOrder[]>(
      STORAGE_KEYS.PURCHASE_ORDERS,
      []
    );
    if (params?.status && params.status !== "ALL") {
      rows = rows.filter((p) => p.status === params.status);
    }
    if (params?.vendorId && params.vendorId !== "ALL") {
      rows = rows.filter((p) => p.vendorId === params.vendorId);
    }
    if (params?.search?.trim()) {
      const q = params.search.trim().toLowerCase();
      rows = rows.filter(
        (p) =>
          p.id.toLowerCase().includes(q) ||
          p.projectName.toLowerCase().includes(q) ||
          p.vendorCompany.toLowerCase().includes(q)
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
    warranties: WarrantyHandover[];
  }> {
    await simulateLatency(220, 400);
    requireStaffSession();

    const po = readJsonStorage<PurchaseOrder[]>(
      STORAGE_KEYS.PURCHASE_ORDERS,
      []
    ).find((p) => p.id === poId);
    if (!po) throw new Error(`PO ${poId} not found.`);

    const changeRequests = readJsonStorage<PoChangeRequest[]>(
      STORAGE_KEYS.PO_CHANGE_REQUESTS,
      []
    )
      .filter((c) => c.poId === poId)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));

    const templates = readJsonStorage<AgreementTemplate[]>(
      STORAGE_KEYS.AGREEMENT_TEMPLATES,
      []
    );
    const agreementTemplate =
      templates.find((t) => t.id === po.standardTermsTemplateId) ??
      templates[0] ??
      null;

    const signedAgreement =
      readJsonStorage<SignedAgreement[]>(
        STORAGE_KEYS.SIGNED_AGREEMENTS,
        []
      ).find((a) => a.poId === poId) ?? null;

    const procurementUpdates = readJsonStorage<ProcurementUpdate[]>(
      STORAGE_KEYS.PROCUREMENT_UPDATES,
      []
    )
      .filter((u) => u.poId === poId)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));

    const warranties = readJsonStorage<WarrantyHandover[]>(
      STORAGE_KEYS.WARRANTY_HANDOVERS,
      []
    ).filter((w) => w.poId === poId);

    return {
      po,
      changeRequests,
      agreementTemplate,
      signedAgreement,
      procurementUpdates,
      warranties,
    };
  },

  async createAndIssuePo(payload: CreatePoPayload): Promise<PurchaseOrder> {
    await simulateLatency(360, 620);
    const session = requireStaffPermission("po.create");

    if (payload.lines.length === 0) {
      throw new ValidationError("Add at least one line item to the PO.");
    }

    const vendors = readJsonStorage<StoredVendorAccount[]>(
      STORAGE_KEYS.VENDOR_ACCOUNTS,
      []
    );
    const vendor = vendors.find((v) => v.id === payload.vendorId);
    if (!vendor) throw new Error("Selected vendor not found.");
    if (vendor.status === "SUSPENDED") {
      throw new ValidationError(
        `Cannot issue PO to suspended vendor "${vendor.company}".`
      );
    }

    const templates = readJsonStorage<AgreementTemplate[]>(
      STORAGE_KEYS.AGREEMENT_TEMPLATES,
      []
    ).sort((a, b) => b.version - a.version);
    const tpl =
      templates.find((t) => t.id === payload.standardTermsTemplateId) ??
      templates[0];

    const lines: PurchaseOrderLine[] = payload.lines.map((l, idx) => ({
      ...l,
      lineId: `ln-${Date.now().toString(36)}-${idx + 1}`,
      readyQuantity: 0,
      dispatchedQuantity: 0,
      deliveredQuantity: 0,
    }));

    const subtotalInr = lines.reduce(
      (acc, l) => acc + l.quantity * l.unitPriceInr,
      0
    );
    const gstInr = Math.round(subtotalInr * 0.12);
    const totalInr = subtotalInr + gstInr;

    const now = new Date().toISOString();
    const id = nextPoId();
    const po: PurchaseOrder = {
      id,
      projectId: payload.projectId,
      projectName: payload.projectName,
      vendorId: vendor.id,
      vendorCompany: vendor.company,
      lines,
      subtotalInr,
      gstInr,
      totalInr,
      issueDate: now,
      requiredByDate: payload.requiredByDate,
      standardTermsTemplateId: tpl?.id ?? "tpl-v2",
      standardTermsVersion: tpl?.version ?? 2,
      status: "ISSUED",
      timeline: [
        {
          status: "ISSUED",
          timestamp: now,
          actor: session.name,
          actorRole: session.role,
          note: `Issued PO worth ₹${totalInr.toLocaleString("en-IN")} to ${vendor.company}.`,
        },
      ],
      createdAt: now,
      updatedAt: now,
    };

    const existing = readJsonStorage<PurchaseOrder[]>(
      STORAGE_KEYS.PURCHASE_ORDERS,
      []
    );
    writeJsonStorage(STORAGE_KEYS.PURCHASE_ORDERS, [po, ...existing]);

    appendAuditEntry({
      actorId: session.userId,
      actorName: session.name,
      actorRole: session.role,
      action: "PO_ISSUED",
      entityType: "PURCHASE_ORDER",
      entityId: po.id,
      summary: `Issued ${po.id} to ${vendor.company} (₹${totalInr.toLocaleString("en-IN")})`,
    });

    pushVendorNotification({
      vendorId: vendor.id,
      severity: "info",
      title: `New PO Issued · ${po.id}`,
      message: `Surya Sangam issued a PO worth ₹${totalInr.toLocaleString("en-IN")} for ${po.projectName}.`,
      linkHref: `/vendor/purchase-orders/${po.id}`,
    });

    return po;
  },

  async cancelPo(poId: string, reason: string): Promise<PurchaseOrder> {
    await simulateLatency(300, 520);
    const session = requireStaffPermission("po.cancel");
    if (!reason.trim()) {
      throw new ValidationError("Cancellation reason is required.");
    }

    const pos = readJsonStorage<PurchaseOrder[]>(
      STORAGE_KEYS.PURCHASE_ORDERS,
      []
    );
    const idx = pos.findIndex((p) => p.id === poId);
    if (idx === -1) throw new Error(`PO ${poId} not found.`);
    const po = pos[idx];
    assertPoTransition(po.status, "CANCELLED", session.role);

    const now = new Date().toISOString();
    const updated: PurchaseOrder = {
      ...po,
      status: "CANCELLED",
      cancelReason: reason.trim(),
      timeline: [
        ...po.timeline,
        {
          status: "CANCELLED",
          timestamp: now,
          actor: session.name,
          actorRole: session.role,
          note: reason.trim(),
        },
      ],
      updatedAt: now,
    };
    const next = [...pos];
    next[idx] = updated;
    writeJsonStorage(STORAGE_KEYS.PURCHASE_ORDERS, next);

    appendAuditEntry({
      actorId: session.userId,
      actorName: session.name,
      actorRole: session.role,
      action: "PO_CANCELLED",
      entityType: "PURCHASE_ORDER",
      entityId: po.id,
      summary: `Cancelled ${po.id}: ${reason.trim()}`,
    });

    pushVendorNotification({
      vendorId: po.vendorId,
      severity: "error",
      title: `PO Cancelled · ${po.id}`,
      message: `Reason: ${reason.trim()}`,
      linkHref: `/vendor/purchase-orders/${po.id}`,
    });

    return updated;
  },

  async reviewChangeRequest(payload: {
    requestId: string;
    decision: "ACCEPTED" | "REJECTED";
    reply: string;
  }): Promise<{ request: PoChangeRequest; po: PurchaseOrder }> {
    await simulateLatency(320, 560);
    const session = requireStaffPermission("po.change.review");

    const reqs = readJsonStorage<PoChangeRequest[]>(
      STORAGE_KEYS.PO_CHANGE_REQUESTS,
      []
    );
    const rIdx = reqs.findIndex((r) => r.id === payload.requestId);
    if (rIdx === -1) throw new Error("Change request not found.");
    const req = reqs[rIdx];

    const pos = readJsonStorage<PurchaseOrder[]>(
      STORAGE_KEYS.PURCHASE_ORDERS,
      []
    );
    const pIdx = pos.findIndex((p) => p.id === req.poId);
    if (pIdx === -1) throw new Error("Linked PO not found.");
    const po = pos[pIdx];

    const now = new Date().toISOString();
    const updatedReq: PoChangeRequest = {
      ...req,
      status: payload.decision,
      managementReply: payload.reply.trim() || undefined,
      reviewedBy: session.name,
      reviewedAt: now,
    };
    const nextReqs = [...reqs];
    nextReqs[rIdx] = updatedReq;
    writeJsonStorage(STORAGE_KEYS.PO_CHANGE_REQUESTS, nextReqs);

    const nextStatus: PurchaseOrderStatus =
      payload.decision === "ACCEPTED" ? "AGREEMENT_PENDING" : "ISSUED";

    const updatedPo: PurchaseOrder = {
      ...po,
      status: nextStatus,
      timeline: [
        ...po.timeline,
        {
          status: nextStatus,
          timestamp: now,
          actor: session.name,
          actorRole: session.role,
          note: `Change request ${payload.decision.toLowerCase()}: ${payload.reply.trim()}`,
        },
      ],
      updatedAt: now,
    };
    const nextPos = [...pos];
    nextPos[pIdx] = updatedPo;
    writeJsonStorage(STORAGE_KEYS.PURCHASE_ORDERS, nextPos);

    appendAuditEntry({
      actorId: session.userId,
      actorName: session.name,
      actorRole: session.role,
      action: `PO_CHANGE_${payload.decision}`,
      entityType: "PURCHASE_ORDER",
      entityId: po.id,
      summary: `${session.name} ${payload.decision.toLowerCase()} change request on ${po.id}`,
    });

    pushVendorNotification({
      vendorId: po.vendorId,
      severity: payload.decision === "ACCEPTED" ? "success" : "warning",
      title: `Change Request ${payload.decision === "ACCEPTED" ? "Accepted" : "Rejected"} · ${po.id}`,
      message: payload.reply.trim() || `Management reviewed your change request.`,
      linkHref: `/vendor/purchase-orders/${po.id}`,
    });

    return { request: updatedReq, po: updatedPo };
  },

  // ---------------- WARRANTY REVIEW ----------------
  async reviewWarrantyHandover(payload: {
    handoverId: string;
    decision: "ACCEPTED" | "REJECTED";
    rejectionReason?: string;
  }): Promise<WarrantyHandover> {
    await simulateLatency(300, 520);
    const session = requireStaffPermission("warranty.review");
    if (payload.decision === "REJECTED" && !payload.rejectionReason?.trim()) {
      throw new ValidationError("Provide a rejection reason.");
    }

    const list = readJsonStorage<WarrantyHandover[]>(
      STORAGE_KEYS.WARRANTY_HANDOVERS,
      []
    );
    const idx = list.findIndex((w) => w.id === payload.handoverId);
    if (idx === -1) throw new Error("Warranty handover not found.");

    const now = new Date().toISOString();
    const updated: WarrantyHandover = {
      ...list[idx],
      status: payload.decision,
      rejectionReason:
        payload.decision === "REJECTED"
          ? payload.rejectionReason?.trim()
          : undefined,
      reviewedBy: session.name,
      reviewedAt: now,
      updatedAt: now,
    };
    const next = [...list];
    next[idx] = updated;
    writeJsonStorage(STORAGE_KEYS.WARRANTY_HANDOVERS, next);

    appendAuditEntry({
      actorId: session.userId,
      actorName: session.name,
      actorRole: session.role,
      action: `WARRANTY_${payload.decision}`,
      entityType: "WARRANTY",
      entityId: updated.id,
      summary: `${session.name} ${payload.decision.toLowerCase()} warranty docs for ${updated.productName}`,
    });

    pushVendorNotification({
      vendorId: updated.vendorId,
      severity: payload.decision === "ACCEPTED" ? "success" : "error",
      title: `Warranty Docs ${payload.decision === "ACCEPTED" ? "Accepted" : "Rejected"} · ${updated.consignmentId}`,
      message:
        payload.decision === "REJECTED"
          ? updated.rejectionReason || "Please re-upload corrected documents."
          : `Warranty package for ${updated.productName} verified.`,
      linkHref: "/vendor/documents",
    });

    return updated;
  },

  // ---------------- AGREEMENT TEMPLATES ----------------
  async listAgreementTemplates(): Promise<AgreementTemplate[]> {
    await simulateLatency(180, 320);
    requireStaffSession();
    return readJsonStorage<AgreementTemplate[]>(
      STORAGE_KEYS.AGREEMENT_TEMPLATES,
      []
    ).sort((a, b) => b.version - a.version);
  },

  async createAgreementTemplate(payload: {
    title: string;
    bodyText: string;
  }): Promise<AgreementTemplate> {
    await simulateLatency(300, 520);
    const session = requireStaffPermission("po.create");
    const existing = readJsonStorage<AgreementTemplate[]>(
      STORAGE_KEYS.AGREEMENT_TEMPLATES,
      []
    );
    const maxVersion = existing.reduce((m, t) => Math.max(m, t.version), 0);
    const now = new Date().toISOString();
    const tpl: AgreementTemplate = {
      id: `tpl-v${maxVersion + 1}`,
      version: maxVersion + 1,
      title: payload.title.trim(),
      bodyText: payload.bodyText.trim(),
      effectiveFrom: now,
      createdBy: session.name,
      createdAt: now,
    };
    writeJsonStorage(STORAGE_KEYS.AGREEMENT_TEMPLATES, [tpl, ...existing]);

    appendAuditEntry({
      actorId: session.userId,
      actorName: session.name,
      actorRole: session.role,
      action: "AGREEMENT_TEMPLATE_CREATED",
      entityType: "PURCHASE_ORDER",
      entityId: tpl.id,
      summary: `Published agreement template v${tpl.version}: ${tpl.title}`,
    });

    return tpl;
  },

  // ---------------- VENDOR ACCOUNTS (ONBOARD / SUSPEND / VERIFY) ----------------
  async listVendorAccounts(): Promise<VendorAccount[]> {
    await simulateLatency(220, 380);
    requireStaffSession();
    return readJsonStorage<StoredVendorAccount[]>(
      STORAGE_KEYS.VENDOR_ACCOUNTS,
      []
    ).map(toPublicVendor);
  },

  async onboardVendor(
    payload: OnboardVendorPayload
  ): Promise<{ vendor: VendorAccount; tempPassword: string }> {
    await simulateLatency(380, 620);
    const session = requireStaffPermission("vendor.manage");

    const existing = readJsonStorage<StoredVendorAccount[]>(
      STORAGE_KEYS.VENDOR_ACCOUNTS,
      []
    );
    if (
      existing.some(
        (v) => v.email.toLowerCase() === payload.email.trim().toLowerCase()
      )
    ) {
      throw new ValidationError("A vendor with this email already exists.");
    }

    const seq = existing.length + 1;
    const vendorCode = `VND-${String(seq).padStart(3, "0")}`;
    const tempPassword = generateTempPassword();
    const now = new Date().toISOString();

    const record: StoredVendorAccount = {
      id: `vnd-${Date.now().toString(36)}`,
      vendorCode,
      company: payload.company.trim(),
      contact: payload.contact.trim(),
      email: payload.email.trim().toLowerCase(),
      phone: payload.phone.trim(),
      gstin: payload.gstin.trim().toUpperCase(),
      categoriesSupplied: payload.categoriesSupplied,
      regions: payload.regions,
      yardCity: payload.yardCity?.trim() || undefined,
      yardAddress: payload.yardAddress?.trim() || undefined,
      status: "ACTIVE",
      onboardedAt: now,
      mustChangePassword: true,
      documents: [],
      password: tempPassword,
      createdAt: now,
      updatedAt: now,
    };

    writeJsonStorage(STORAGE_KEYS.VENDOR_ACCOUNTS, [...existing, record]);

    appendAuditEntry({
      actorId: session.userId,
      actorName: session.name,
      actorRole: session.role,
      action: "VENDOR_ONBOARDED",
      entityType: "VENDOR",
      entityId: record.id,
      summary: `Onboarded vendor ${record.company} (${vendorCode})`,
    });

    return { vendor: toPublicVendor(record), tempPassword };
  },

  async setVendorStatus(
    vendorId: string,
    status: "ACTIVE" | "SUSPENDED"
  ): Promise<VendorAccount> {
    await simulateLatency(280, 480);
    const session = requireStaffPermission("vendor.manage");

    const list = readJsonStorage<StoredVendorAccount[]>(
      STORAGE_KEYS.VENDOR_ACCOUNTS,
      []
    );
    const idx = list.findIndex((v) => v.id === vendorId);
    if (idx === -1) throw new Error("Vendor account not found.");

    const updated: StoredVendorAccount = {
      ...list[idx],
      status,
      updatedAt: new Date().toISOString(),
    };
    const next = [...list];
    next[idx] = updated;
    writeJsonStorage(STORAGE_KEYS.VENDOR_ACCOUNTS, next);

    appendAuditEntry({
      actorId: session.userId,
      actorName: session.name,
      actorRole: session.role,
      action: status === "SUSPENDED" ? "VENDOR_SUSPENDED" : "VENDOR_REACTIVATED",
      entityType: "VENDOR",
      entityId: updated.id,
      summary: `${session.name} set ${updated.company} status to ${status}`,
    });

    return toPublicVendor(updated);
  },

  async verifyVendorDocument(payload: {
    vendorId: string;
    kind: "GST_CERT" | "PAN_CARD";
    status: "VERIFIED" | "REJECTED";
    rejectionReason?: string;
  }): Promise<VendorAccount> {
    await simulateLatency(260, 460);
    const session = requireStaffPermission("vendor.manage");

    const list = readJsonStorage<StoredVendorAccount[]>(
      STORAGE_KEYS.VENDOR_ACCOUNTS,
      []
    );
    const idx = list.findIndex((v) => v.id === payload.vendorId);
    if (idx === -1) throw new Error("Vendor account not found.");

    const nextDocs = list[idx].documents.map((d) =>
      d.kind === payload.kind
        ? {
            ...d,
            status: payload.status,
            rejectionReason:
              payload.status === "REJECTED"
                ? payload.rejectionReason
                : undefined,
          }
        : d
    );
    const updated: StoredVendorAccount = {
      ...list[idx],
      documents: nextDocs,
      updatedAt: new Date().toISOString(),
    };
    const next = [...list];
    next[idx] = updated;
    writeJsonStorage(STORAGE_KEYS.VENDOR_ACCOUNTS, next);

    appendAuditEntry({
      actorId: session.userId,
      actorName: session.name,
      actorRole: session.role,
      action: "VENDOR_DOCUMENT_REVIEWED",
      entityType: "VENDOR",
      entityId: updated.id,
      summary: `${session.name} marked ${payload.kind} as ${payload.status} for ${updated.company}`,
    });

    return toPublicVendor(updated);
  },

  // ---------------- DASHBOARD ATTENTION HELPER ----------------
  async getPoAttentionSummary(): Promise<{
    awaitingResponseCount: number;
    overdueUpdatesCount: number;
    atRiskCount: number;
    openChangeRequestsCount: number;
  }> {
    await simulateLatency(160, 300);
    requireStaffSession();

    const pos = readJsonStorage<PurchaseOrder[]>(
      STORAGE_KEYS.PURCHASE_ORDERS,
      []
    );
    const reqs = readJsonStorage<PoChangeRequest[]>(
      STORAGE_KEYS.PO_CHANGE_REQUESTS,
      []
    );
    const now = Date.now();
    const awaiting = pos.filter((p) => p.status === "ISSUED").length;
    const overdue = pos.filter((p) => {
      if (
        !["AGREEMENT_SIGNED", "IN_PRODUCTION", "PARTIALLY_READY"].includes(
          p.status
        )
      ) {
        return false;
      }
      const ref = p.lastProcurementUpdateAt || p.updatedAt;
      return (now - new Date(ref).getTime()) / (3600 * 1000) > 48;
    }).length;
    const atRisk = pos.filter((p) => {
      if (["CLOSED", "CANCELLED", "DECLINED"].includes(p.status)) return false;
      const days = Math.ceil(
        (new Date(p.requiredByDate).getTime() - now) / (24 * 3600 * 1000)
      );
      return days <= 5;
    }).length;
    const openCr = reqs.filter((r) => r.status === "PENDING").length;

    return {
      awaitingResponseCount: awaiting,
      overdueUpdatesCount: overdue,
      atRiskCount: atRisk,
      openChangeRequestsCount: openCr,
    };
  },
};
