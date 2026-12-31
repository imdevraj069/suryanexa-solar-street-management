import type {
  AgreementTemplate,
  PoChangeRequest,
  ProcurementUpdate,
  PurchaseOrder,
  SignedAgreement,
  VendorAccount,
  VendorNotification,
  WarrantyHandover,
} from "@/types";
import {
  isBrowser,
  readJsonStorage,
  STORAGE_KEYS,
  writeJsonStorage,
} from "../shared/localStore";

export const VENDOR_SEED_VERSION = "1";

export interface StoredVendorRecord extends VendorAccount {
  password: string;
}

function isoDaysOffset(days: number): string {
  return new Date(Date.now() + days * 24 * 3600 * 1000).toISOString();
}

export const SEED_VENDORS: StoredVendorRecord[] = [
  {
    id: "vnd-001",
    vendorCode: "VND-001",
    company: "Prayag Solar Components Pvt. Ltd.",
    contact: "Raghavendra Mishra",
    email: "vendor1@suryanexa-demo.com",
    phone: "9839200001",
    gstin: "09AAACP1234F1Z5",
    categoriesSupplied: ["Solar Panel", "LED Luminaire", "Controller"],
    regions: ["Prayagraj", "Kaushambi", "Pratapgarh", "Mirzapur"],
    status: "ACTIVE",
    onboardedAt: "2026-09-12T08:00:00.000Z",
    mustChangePassword: false,
    yardAddress: "Plot 42, UPSIDC Industrial Area, Naini",
    yardCity: "Prayagraj, Uttar Pradesh",
    bankAccountName: "Prayag Solar Components Pvt. Ltd.",
    bankAccountNumber: "50200087412398",
    bankIfsc: "HDFC0001423",
    bankName: "HDFC Bank, Civil Lines Prayagraj",
    documents: [
      {
        kind: "GST_CERT",
        assetId: "seed-vnd-gst-001",
        fileName: "GST_Certificate_09AAACP1234F1Z5.pdf",
        mimeType: "application/pdf",
        sizeBytes: 245120,
        status: "VERIFIED",
        uploadedAt: "2026-09-12T09:00:00.000Z",
      },
      {
        kind: "PAN_CARD",
        assetId: "seed-vnd-pan-001",
        fileName: "Company_PAN_AAACP1234F.pdf",
        mimeType: "application/pdf",
        sizeBytes: 128400,
        status: "VERIFIED",
        uploadedAt: "2026-09-12T09:05:00.000Z",
      },
    ],
    password: "Vendor@123",
    createdAt: "2026-09-12T08:00:00.000Z",
    updatedAt: "2026-11-10T10:00:00.000Z",
  },
  {
    id: "vnd-002",
    vendorCode: "VND-002",
    company: "Awadh Energy & Batteries LLP",
    contact: "Sushma Shukla",
    email: "vendor2@suryanexa-demo.com",
    phone: "9839200002",
    gstin: "09AABFA5678G1Z2",
    categoriesSupplied: ["Battery", "Controller", "Wiring/Accessories"],
    regions: ["Lucknow", "Barabanki", "Varanasi"],
    status: "ACTIVE",
    onboardedAt: "2026-10-01T08:00:00.000Z",
    mustChangePassword: false,
    yardAddress: "Khasra 19, Nadarganj Industrial Belt",
    yardCity: "Lucknow, Uttar Pradesh",
    bankAccountName: "Awadh Energy & Batteries LLP",
    bankAccountNumber: "00420501984410",
    bankIfsc: "ICIC0000042",
    bankName: "ICICI Bank, Hazratganj",
    documents: [
      {
        kind: "GST_CERT",
        assetId: "seed-vnd-gst-002",
        fileName: "Awadh_GST_Cert.pdf",
        mimeType: "application/pdf",
        sizeBytes: 210000,
        status: "SUBMITTED",
        uploadedAt: "2026-10-02T10:00:00.000Z",
      },
    ],
    password: "Vendor@123",
    createdAt: "2026-10-01T08:00:00.000Z",
    updatedAt: "2026-11-05T11:00:00.000Z",
  },
  {
    id: "vnd-003",
    vendorCode: "VND-003",
    company: "Kashi Galvanized Poles & Structures",
    contact: "Mahendra Tiwari",
    email: "vendor3@suryanexa-demo.com",
    phone: "9839200003",
    gstin: "09AACKP9876H1Z9",
    categoriesSupplied: ["Pole", "Wiring/Accessories"],
    regions: ["Varanasi", "Mirzapur", "Chandauli"],
    status: "ACTIVE",
    onboardedAt: "2026-10-15T08:00:00.000Z",
    mustChangePassword: false,
    yardAddress: "Industrial Estate Chandpur, Plot 7",
    yardCity: "Varanasi, Uttar Pradesh",
    bankAccountName: "Kashi Galvanized Poles",
    bankAccountNumber: "38120004561129",
    bankIfsc: "SBIN0001881",
    bankName: "SBI Main Branch, Varanasi",
    documents: [],
    password: "Vendor@123",
    createdAt: "2026-10-15T08:00:00.000Z",
    updatedAt: "2026-10-20T09:00:00.000Z",
  },
];

export const SEED_AGREEMENT_TEMPLATES: AgreementTemplate[] = [
  {
    id: "agr-tpl-v1",
    version: 1,
    title: "Surya Sangam Standard Supply Terms & Conditions (v1.0)",
    bodyText: `1. SCOPE OF SUPPLY
Vendor agrees to manufacture, test, pack, and supply solar street-light equipment conforming strictly to MNRE and UPNEDA technical specifications listed in the linked Purchase Order.

2. QUALITY, TESTING & FACTORY QC
Each batch must pass pre-dispatch factory QC checks (wattage, IP65 luminaire sealing, LiFePO4 battery cycle test report) prior to loading proof capture.

3. DELIVERY & LOADING VIDEO PROOF
All dispatches must be submitted via the Surya NEXA 5-step dispatch wizard with live 20–180s loading video proof, visible vehicle registration plate, valid E-Way Bill, and verified driver licence.

4. WARRANTY & DOCUMENTATION
Vendors must upload valid Warranty Cards, NABL/Factory Test Reports, and Datasheets linked to dispatched serial numbers within the SLA window after site delivery.

5. PAYMENT MILESTONES
Payments unlock strictly upon Delivery Verification with zero open discrepancies and accepted warranty handover documentation.`,
    effectiveFrom: "2026-09-01T00:00:00.000Z",
    createdBy: "Vikramaditya Joshi",
    createdAt: "2026-09-01T00:00:00.000Z",
  },
  {
    id: "agr-tpl-v2",
    version: 2,
    title: "Surya Sangam Master Supply & SLA Agreement (v2.0)",
    bodyText: `1. BINDING SUPPLY OBLIGATION
By signing this agreement electronically, the Vendor confirms capacity, raw-material readiness, and pricing validity for the entire duration of the Purchase Order.

2. MANDATORY PROCUREMENT TELEMETRY
Vendor shall submit append-only procurement progress updates (Materials Sourced → In Manufacturing → QC at Factory → Ready) at least once every 48 hours until dispatch.

3. PARTIAL DISPATCH & DISCREPANCY SLA
Partial dispatches are permitted against approved consignment labels (A/B/C). Any shortage, damage, or wrong-item discrepancy raised at site unloading places the payment milestone on hold until resolved by Surya Sangam.

4. WARRANTY & TRACEABILITY
Full serial numbers, warranty certificates (60 months for PV modules, 36–60 months for luminaires/batteries), test reports, and datasheets must be uploaded within 7 days of site delivery.

5. COMPLIANCE & DISPUTE RESOLUTION
All disputes are subject to jurisdiction in Prayagraj, Uttar Pradesh. Electronic acceptance logs timestamp, typed signatory name, and agreement template version.`,
    effectiveFrom: "2026-11-01T00:00:00.000Z",
    createdBy: "Vikramaditya Joshi",
    createdAt: "2026-11-01T00:00:00.000Z",
  },
];

export const SEED_POS: PurchaseOrder[] = [
  {
    id: "NX-PO-000001",
    projectId: "proj-upneda-pry",
    projectName: "UPNEDA Solar Street-Light Phase III · Prayagraj",
    vendorId: "vnd-001",
    vendorCompany: "Prayag Solar Components Pvt. Ltd.",
    lines: [
      {
        lineId: "ln-1",
        productId: "prod-pv-75w",
        productName: "75Wp Mono-PERC Solar PV Module",
        category: "Solar Panel",
        spec: "75Wp 12V Mono-PERC, ALMM Approved",
        brand: "SuryaGrid",
        quantity: 60,
        unit: "Nos",
        unitPriceInr: 3200,
        deliverySiteId: "site-prayagraj-naini",
        deliverySiteName: "Naini Industrial Corridor",
        consignmentLabel: "A",
        readyQuantity: 0,
        dispatchedQuantity: 0,
        deliveredQuantity: 0,
        serialTracking: true,
        warrantyMonths: 60,
      },
      {
        lineId: "ln-2",
        productId: "prod-led-20w",
        productName: "20W IP65 LED Street-Light Luminaire",
        category: "LED Luminaire",
        spec: "20W 140 lm/W, Dusk-to-Dawn Sensor",
        brand: "SuryaGrid",
        quantity: 60,
        unit: "Nos",
        unitPriceInr: 1850,
        deliverySiteId: "site-prayagraj-naini",
        deliverySiteName: "Naini Industrial Corridor",
        consignmentLabel: "A",
        readyQuantity: 0,
        dispatchedQuantity: 0,
        deliveredQuantity: 0,
        serialTracking: true,
        warrantyMonths: 36,
      },
    ],
    subtotalInr: 303000,
    gstInr: 36360,
    totalInr: 339360,
    issueDate: isoDaysOffset(-3),
    requiredByDate: isoDaysOffset(14),
    standardTermsTemplateId: "agr-tpl-v2",
    standardTermsVersion: 2,
    status: "ISSUED",
    timeline: [
      {
        status: "ISSUED",
        timestamp: isoDaysOffset(-3),
        actor: "Vikramaditya Joshi",
        actorRole: "admin",
        note: "PO issued to Prayag Solar Components — awaiting acceptance.",
      },
    ],
    createdAt: isoDaysOffset(-3),
    updatedAt: isoDaysOffset(-3),
  },
  {
    id: "NX-PO-000002",
    projectId: "proj-upneda-pry",
    projectName: "UPNEDA Solar Street-Light Phase III · Prayagraj",
    vendorId: "vnd-001",
    vendorCompany: "Prayag Solar Components Pvt. Ltd.",
    lines: [
      {
        lineId: "ln-1",
        productId: "prod-led-24w",
        productName: "24W All-in-One Solar Luminaire",
        category: "LED Luminaire",
        spec: "24W Integrated MPPT + Sensor",
        brand: "SuryaGrid",
        quantity: 45,
        unit: "Nos",
        unitPriceInr: 5200,
        deliverySiteId: "site-prayagraj-soraon",
        deliverySiteName: "Soraon Block Market",
        consignmentLabel: "A",
        readyQuantity: 20,
        dispatchedQuantity: 0,
        deliveredQuantity: 0,
        serialTracking: true,
        warrantyMonths: 60,
      },
    ],
    subtotalInr: 234000,
    gstInr: 28080,
    totalInr: 262080,
    issueDate: isoDaysOffset(-14),
    requiredByDate: isoDaysOffset(3), // AT RISK (<= 5 days)
    standardTermsTemplateId: "agr-tpl-v2",
    standardTermsVersion: 2,
    status: "IN_PRODUCTION",
    signedAgreementId: "agr-signed-002",
    lastProcurementUpdateAt: isoDaysOffset(-3), // overdue (> 48h)
    timeline: [
      { status: "ISSUED", timestamp: isoDaysOffset(-14), actor: "Vikramaditya Joshi", actorRole: "admin" },
      { status: "ACCEPTED", timestamp: isoDaysOffset(-13), actor: "Raghavendra Mishra", actorRole: "vendor" },
      { status: "AGREEMENT_SIGNED", timestamp: isoDaysOffset(-12), actor: "Raghavendra Mishra", actorRole: "vendor" },
      { status: "IN_PRODUCTION", timestamp: isoDaysOffset(-3), actor: "Raghavendra Mishra", actorRole: "vendor", note: "Driver assembly 65% complete" },
    ],
    createdAt: isoDaysOffset(-14),
    updatedAt: isoDaysOffset(-3),
  },
  {
    id: "NX-PO-000003",
    projectId: "proj-upneda-pry",
    projectName: "UPNEDA Solar Street-Light Phase III · Prayagraj",
    vendorId: "vnd-001",
    vendorCompany: "Prayag Solar Components Pvt. Ltd.",
    lines: [
      {
        lineId: "ln-1",
        productId: "prod-ctrl-10a",
        productName: "10A MPPT Solar Charge Controller",
        category: "Controller",
        spec: "12V/24V Auto MPPT, IP65 Potted",
        brand: "SuryaGrid",
        quantity: 50,
        unit: "Nos",
        unitPriceInr: 1450,
        deliverySiteId: "site-prayagraj-naini",
        deliverySiteName: "Naini Industrial Corridor",
        consignmentLabel: "B",
        readyQuantity: 50,
        dispatchedQuantity: 0,
        deliveredQuantity: 0,
        serialTracking: true,
        warrantyMonths: 36,
      },
    ],
    subtotalInr: 72500,
    gstInr: 8700,
    totalInr: 81200,
    issueDate: isoDaysOffset(-18),
    requiredByDate: isoDaysOffset(6),
    standardTermsTemplateId: "agr-tpl-v2",
    standardTermsVersion: 2,
    status: "READY_FOR_DISPATCH",
    signedAgreementId: "agr-signed-003",
    lastProcurementUpdateAt: isoDaysOffset(-0.5),
    timeline: [
      { status: "ISSUED", timestamp: isoDaysOffset(-18), actor: "Vikramaditya Joshi", actorRole: "admin" },
      { status: "ACCEPTED", timestamp: isoDaysOffset(-17), actor: "Raghavendra Mishra", actorRole: "vendor" },
      { status: "AGREEMENT_SIGNED", timestamp: isoDaysOffset(-16), actor: "Raghavendra Mishra", actorRole: "vendor" },
      { status: "READY_FOR_DISPATCH", timestamp: isoDaysOffset(-0.5), actor: "Raghavendra Mishra", actorRole: "vendor", note: "All 50 controllers factory QC passed & packed." },
    ],
    createdAt: isoDaysOffset(-18),
    updatedAt: isoDaysOffset(-0.5),
  },
  {
    id: "NX-PO-000004",
    projectId: "proj-upneda-mzp",
    projectName: "Vindhya Rural Illumination Drive · Mirzapur",
    vendorId: "vnd-001",
    vendorCompany: "Prayag Solar Components Pvt. Ltd.",
    lines: [
      {
        lineId: "ln-1",
        productId: "prod-pv-100w",
        productName: "100Wp Solar Panel Kit",
        category: "Solar Panel",
        spec: "100Wp Poly-PERC with Bracket",
        brand: "SuryaGrid",
        quantity: 40,
        unit: "Sets",
        unitPriceInr: 4100,
        deliverySiteId: "site-mirzapur-chunar",
        deliverySiteName: "Chunar Town Main Road",
        consignmentLabel: "A",
        readyQuantity: 40,
        dispatchedQuantity: 25,
        deliveredQuantity: 25,
        serialTracking: true,
        warrantyMonths: 60,
      },
    ],
    subtotalInr: 164000,
    gstInr: 19680,
    totalInr: 183680,
    issueDate: isoDaysOffset(-25),
    requiredByDate: isoDaysOffset(9),
    standardTermsTemplateId: "agr-tpl-v1",
    standardTermsVersion: 1,
    status: "PARTIALLY_DELIVERED",
    signedAgreementId: "agr-signed-004",
    lastProcurementUpdateAt: isoDaysOffset(-4),
    timeline: [
      { status: "ISSUED", timestamp: isoDaysOffset(-25), actor: "Vikramaditya Joshi", actorRole: "admin" },
      { status: "PARTIALLY_DELIVERED", timestamp: isoDaysOffset(-4), actor: "Ananya Tripathi", actorRole: "poc", note: "Consignment A (25 sets) delivered; warranty docs pending." },
    ],
    createdAt: isoDaysOffset(-25),
    updatedAt: isoDaysOffset(-4),
  },
  {
    id: "NX-PO-000005",
    projectId: "proj-upneda-mzp",
    projectName: "Vindhya Rural Illumination Drive · Mirzapur",
    vendorId: "vnd-001",
    vendorCompany: "Prayag Solar Components Pvt. Ltd.",
    lines: [
      {
        lineId: "ln-1",
        productId: "prod-led-15w",
        productName: "15W Solar LED Luminaire",
        category: "LED Luminaire",
        spec: "15W IP65 Die-Cast Body",
        brand: "SuryaGrid",
        quantity: 80,
        unit: "Nos",
        unitPriceInr: 1600,
        deliverySiteName: "Lalganj Rural Cluster",
        consignmentLabel: "A",
        readyQuantity: 0,
        dispatchedQuantity: 0,
        deliveredQuantity: 0,
        serialTracking: true,
        warrantyMonths: 36,
      },
    ],
    subtotalInr: 128000,
    gstInr: 15360,
    totalInr: 143360,
    issueDate: isoDaysOffset(-5),
    requiredByDate: isoDaysOffset(11),
    standardTermsTemplateId: "agr-tpl-v2",
    standardTermsVersion: 2,
    status: "CHANGE_REQUESTED",
    timeline: [
      { status: "ISSUED", timestamp: isoDaysOffset(-5), actor: "Vikramaditya Joshi", actorRole: "admin" },
      { status: "CHANGE_REQUESTED", timestamp: isoDaysOffset(-2), actor: "Raghavendra Mishra", actorRole: "vendor", note: "Requested 7-day extension due to aluminium die-cast lead time." },
    ],
    createdAt: isoDaysOffset(-5),
    updatedAt: isoDaysOffset(-2),
  },
  {
    id: "NX-PO-000006",
    projectId: "proj-upneda-pry",
    projectName: "UPNEDA Solar Street-Light Phase III · Prayagraj",
    vendorId: "vnd-001",
    vendorCompany: "Prayag Solar Components Pvt. Ltd.",
    lines: [
      {
        lineId: "ln-1",
        productId: "prod-pv-75w",
        productName: "75Wp Mono-PERC Solar PV Module",
        category: "Solar Panel",
        spec: "75Wp 12V Mono-PERC",
        brand: "SuryaGrid",
        quantity: 30,
        unit: "Nos",
        unitPriceInr: 3150,
        deliverySiteId: "site-prayagraj-naini",
        deliverySiteName: "Naini Industrial Corridor",
        consignmentLabel: "C",
        readyQuantity: 30,
        dispatchedQuantity: 30,
        deliveredQuantity: 30,
        serialTracking: true,
        warrantyMonths: 60,
      },
    ],
    subtotalInr: 94500,
    gstInr: 11340,
    totalInr: 105840,
    issueDate: isoDaysOffset(-40),
    requiredByDate: isoDaysOffset(-15),
    standardTermsTemplateId: "agr-tpl-v1",
    standardTermsVersion: 1,
    status: "CLOSED",
    signedAgreementId: "agr-signed-006",
    lastProcurementUpdateAt: isoDaysOffset(-18),
    timeline: [
      { status: "ISSUED", timestamp: isoDaysOffset(-40), actor: "Vikramaditya Joshi", actorRole: "admin" },
      { status: "CLOSED", timestamp: isoDaysOffset(-14), actor: "Vikramaditya Joshi", actorRole: "admin", note: "Delivered, warranty accepted & milestone settled." },
    ],
    createdAt: isoDaysOffset(-40),
    updatedAt: isoDaysOffset(-14),
  },
];

export const SEED_CHANGE_REQUESTS: PoChangeRequest[] = [
  {
    id: "pocr-001",
    poId: "NX-PO-000005",
    vendorId: "vnd-001",
    vendorCompany: "Prayag Solar Components Pvt. Ltd.",
    proposedChanges: [
      {
        field: "requiredByDate",
        label: "Required By Date",
        oldValue: isoDaysOffset(11).slice(0, 10),
        newValue: isoDaysOffset(18).slice(0, 10),
      },
      {
        lineId: "ln-1",
        field: "unitPriceInr",
        label: "15W Solar LED Luminaire Unit Price",
        oldValue: "₹1,600",
        newValue: "₹1,650",
      },
    ],
    reason:
      "Aluminium die-cast housing vendor raised raw material rates and needs 7 extra dispatch days.",
    status: "PENDING",
    createdAt: isoDaysOffset(-2),
  },
];

export const SEED_SIGNED_AGREEMENTS: SignedAgreement[] = [
  {
    id: "agr-signed-002",
    poId: "NX-PO-000002",
    vendorId: "vnd-001",
    vendorCompany: "Prayag Solar Components Pvt. Ltd.",
    templateId: "agr-tpl-v2",
    templateVersion: 2,
    typedSignatureName: "Raghavendra Mishra",
    acceptedAt: isoDaysOffset(-12),
    acceptedFromIp: "103.84.212.19 (simulated)",
    createdAt: isoDaysOffset(-12),
  },
  {
    id: "agr-signed-003",
    poId: "NX-PO-000003",
    vendorId: "vnd-001",
    vendorCompany: "Prayag Solar Components Pvt. Ltd.",
    templateId: "agr-tpl-v2",
    templateVersion: 2,
    typedSignatureName: "Raghavendra Mishra",
    acceptedAt: isoDaysOffset(-16),
    acceptedFromIp: "103.84.212.19 (simulated)",
    createdAt: isoDaysOffset(-16),
  },
];

export const SEED_PROCUREMENT_UPDATES: ProcurementUpdate[] = [
  {
    id: "pu-001",
    poId: "NX-PO-000002",
    vendorId: "vnd-001",
    lineId: "ln-1",
    stage: "MATERIALS_SOURCED",
    percentComplete: 25,
    expectedReadyDate: isoDaysOffset(2),
    note: "LM80 LED chips and MPPT PCBs received at Naini factory.",
    photoAssetIds: [],
    createdAt: isoDaysOffset(-9),
    createdBy: "Raghavendra Mishra",
  },
  {
    id: "pu-002",
    poId: "NX-PO-000002",
    vendorId: "vnd-001",
    lineId: "ln-1",
    stage: "IN_MANUFACTURING",
    percentComplete: 65,
    expectedReadyDate: isoDaysOffset(2),
    note: "30 of 45 luminaire housings assembled; potting cure in progress.",
    photoAssetIds: [],
    createdAt: isoDaysOffset(-3),
    createdBy: "Raghavendra Mishra",
  },
  {
    id: "pu-003",
    poId: "NX-PO-000003",
    vendorId: "vnd-001",
    lineId: "ln-1",
    stage: "READY",
    percentComplete: 100,
    expectedReadyDate: isoDaysOffset(0),
    note: "All 50 MPPT controllers passed burn-in QC and palletized for loading.",
    photoAssetIds: [],
    createdAt: isoDaysOffset(-0.5),
    createdBy: "Raghavendra Mishra",
  },
];

export const SEED_WARRANTY_HANDOVERS: WarrantyHandover[] = [
  {
    id: "wh-001",
    poId: "NX-PO-000004",
    consignmentId: "NX-M-200004",
    vendorId: "vnd-001",
    productId: "prod-pv-100w",
    productName: "100Wp Solar Panel Kit",
    quantity: 25,
    serialNumbers: ["SG-PV-1001", "SG-PV-1002", "SG-PV-1003"],
    warrantyMonths: 60,
    documents: [],
    status: "PENDING",
    createdAt: isoDaysOffset(-4),
    updatedAt: isoDaysOffset(-4),
  },
];

export const SEED_VENDOR_NOTIFICATIONS: VendorNotification[] = [
  {
    id: "vnotif-001",
    vendorId: "vnd-001",
    severity: "info",
    title: "New PO Issued · NX-PO-000001",
    message: "Surya Sangam issued a new PO worth ₹3,39,360. Review and respond within SLA.",
    linkHref: "/vendor/purchase-orders/NX-PO-000001",
    read: false,
    createdAt: isoDaysOffset(-3),
  },
  {
    id: "vnotif-002",
    vendorId: "vnd-001",
    severity: "warning",
    title: "Procurement Update Overdue · NX-PO-000002",
    message: "No factory progress update logged in the last 48 hours.",
    linkHref: "/vendor/purchase-orders/NX-PO-000002",
    read: false,
    createdAt: isoDaysOffset(-1),
  },
  {
    id: "vnotif-003",
    vendorId: "vnd-001",
    severity: "warning",
    title: "Warranty Documents Pending · NX-PO-000004",
    message: "Upload warranty cards, test reports & serial numbers for 25 solar panel kits.",
    linkHref: "/vendor/documents",
    read: false,
    createdAt: isoDaysOffset(-0.5),
  },
];

export function ensureVendorSeeded(): void {
  if (!isBrowser()) return;
  const ver = readJsonStorage<string | null>(STORAGE_KEYS.VENDOR_SEED_VERSION, null);
  if (ver === VENDOR_SEED_VERSION) return;

  if (readJsonStorage<StoredVendorRecord[]>(STORAGE_KEYS.VENDOR_ACCOUNTS, []).length === 0) {
    writeJsonStorage(STORAGE_KEYS.VENDOR_ACCOUNTS, SEED_VENDORS);
  }
  if (readJsonStorage<AgreementTemplate[]>(STORAGE_KEYS.AGREEMENT_TEMPLATES, []).length === 0) {
    writeJsonStorage(STORAGE_KEYS.AGREEMENT_TEMPLATES, SEED_AGREEMENT_TEMPLATES);
  }
  if (readJsonStorage<PurchaseOrder[]>(STORAGE_KEYS.PURCHASE_ORDERS, []).length === 0) {
    writeJsonStorage(STORAGE_KEYS.PURCHASE_ORDERS, SEED_POS);
  }
  if (readJsonStorage<PoChangeRequest[]>(STORAGE_KEYS.PO_CHANGE_REQUESTS, []).length === 0) {
    writeJsonStorage(STORAGE_KEYS.PO_CHANGE_REQUESTS, SEED_CHANGE_REQUESTS);
  }
  if (readJsonStorage<SignedAgreement[]>(STORAGE_KEYS.SIGNED_AGREEMENTS, []).length === 0) {
    writeJsonStorage(STORAGE_KEYS.SIGNED_AGREEMENTS, SEED_SIGNED_AGREEMENTS);
  }
  if (readJsonStorage<ProcurementUpdate[]>(STORAGE_KEYS.PROCUREMENT_UPDATES, []).length === 0) {
    writeJsonStorage(STORAGE_KEYS.PROCUREMENT_UPDATES, SEED_PROCUREMENT_UPDATES);
  }
  if (readJsonStorage<WarrantyHandover[]>(STORAGE_KEYS.WARRANTY_HANDOVERS, []).length === 0) {
    writeJsonStorage(STORAGE_KEYS.WARRANTY_HANDOVERS, SEED_WARRANTY_HANDOVERS);
  }
  if (readJsonStorage<VendorNotification[]>(STORAGE_KEYS.VENDOR_NOTIFICATIONS, []).length === 0) {
    writeJsonStorage(STORAGE_KEYS.VENDOR_NOTIFICATIONS, SEED_VENDOR_NOTIFICATIONS);
  }
  writeJsonStorage(STORAGE_KEYS.VENDOR_SEED_VERSION, VENDOR_SEED_VERSION);
}

export function ensureSeededVendors(): StoredVendorRecord[] {
  if (!isBrowser()) return SEED_VENDORS;
  ensureVendorSeeded();
  return readJsonStorage<StoredVendorRecord[]>(
    STORAGE_KEYS.VENDOR_ACCOUNTS,
    SEED_VENDORS
  );
}
