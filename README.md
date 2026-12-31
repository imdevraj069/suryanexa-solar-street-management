# Surya NEXA — Solar Street-Light Monitoring Platform (Trader Portal + Surya Sangam Management Console)

Frontend-only Next.js (App Router) + TypeScript web application hosting two **strictly separated portals** inside one Next.js codebase:

1. **Trader Portal (`/trader/*`)**: Solar street-light suppliers & OEM vendors manage equipment stock, enter E-Way Bill, driver & vehicle plate details, record continuous 60–180s loading yard proof videos into IndexedDB, submit consignments (`NX-C-XXXXXX`), and track clearance outcomes.
2. **Surya Sangam Management Console (`/management/*`)**: Operations staff (`admin`, `poc`, `viewer`) inspect loading proof videos, approve/reject/request resubmission, monitor live Leaflet GPS fleet telemetry & SLA alerts, reconcile unloading receipts, resolve discrepancies, approve site installation stages & QC checklists, export handover PDFs, and release vendor payment milestones.

> No real backend or database exists yet. All persistence flows through typed, async mock service layers (`300–800ms` latency) designed for drop-in REST replacement.

---

## Setup & Local Development

### Prerequisites
- **Node.js** `>= 20` (verified on `v26.13.1`)
- **npm** `>= 10` (verified on `11.20.0`)
- Internet access on initial `next build` / `next dev` run so `next/font/google` loads `Onest` and `Poppins` (OSM tiles & Leaflet run client-side).

### Run Locally
```bash
npm install
npm run dev
```

### Scripts
- `npm run dev` — Start development server (`http://localhost:3000`) — enables the hidden Admin-only Field Simulator route (`/management/dev/simulator`) & QA video stub
- `npm run typecheck` — Run `tsc --noEmit`
- `npm run lint` — Run `eslint .` (enforces React 19 rules + cross-portal import isolation)
- `npm run build` — Production build (`NODE_ENV=production` disables dev simulator controls)
- `npm run start` — Serve production build

---

## Seeded Demo Credentials

### Trader Portal (`/login` & `/signup`)
- **Email**: `trader@suryanexa.com`
- **Phone**: `+91 9876543210`
- **Password**: `Password@123`

### Management Console (`/management/login` — Surya Sangam ID)
- **Admin** (full permissions: verification, ops, partners, payments, audit, settings, dev simulator): `SS-ADM-001` / `Admin@123`
- **POC Verifier** (verification, live tracking, receipts, discrepancies, installations, QC): `SS-POC-001` / `Poc@12345`
- **Viewer** (strictly read-only observer): `SS-VWR-001` / `View@12345`

> Both login pages offer one-click demo auto-fill buttons and reject wrong-portal accounts cleanly (`"Use the staff login"` / `"Use the trader login"`).

### Accessing the Dev Field Simulator (`/management/dev/simulator`)
- No sidebar or navigation button links to the simulator in the Management Console UI.
- In non-production builds (`npm run dev`, i.e., `NODE_ENV !== 'production'`), signed-in **Admin** staff (`SS-ADM-001`) can open it directly by entering **`/management/dev/simulator`** in the browser address bar (e.g., `http://localhost:3000/management/dev/simulator`).
- Use it to step/auto-drive trips (`x1`/`x10`/`x60`), inject long halts/route deviations/GPS loss alerts, simulate geofence arrivals & OTP handshakes, submit unloading receipts, and post installer stage reports. Non-Admin roles and production builds receive a restricted access screen / `ForbiddenError`.

---

## Folder Structure & Strict Separation Architecture

```text
src/
├── app/
│   ├── globals.css                           # #ECEFF0 canvas, #FAF8F3 warm cards, fluid 1080p–4K root fonts, press physics, 3.5% noise overlay
│   ├── layout.tsx                            # Root layout (Onest, Poppins, MotionProvider, Toaster)
│   ├── page.tsx                              # Root router: management -> /management/dashboard, trader -> /trader/dashboard, unauth -> /login
│   ├── login/page.tsx                        # Trader login ONLY
│   ├── signup/page.tsx                       # Trader registration ONLY
│   ├── (trader)/trader/                      # Trader App Router group + error/not-found boundaries
│   │   ├── layout.tsx                        # Floating #16232e pill dock, mobile bottom nav, TraderHeader
│   │   ├── dashboard/, consignments/, consignments/new/, consignments/[id]/, profile/
│   └── (management)/management/              # Management Console App Router group + error/not-found boundaries
│       ├── layout.tsx                        # StaffContext, #16232e dock, mobile drawer, ManagementHeader + global search + bell
│       ├── login/page.tsx                    # Staff login ONLY
│       ├── dashboard/                        # KPIs, Recharts pipeline funnel, sites by stage, alerts feed, mini Leaflet map
│       ├── verification/, verification/[id]/ # SLA-aged queue + split evidence/checklist verification workspace
│       ├── consignments/, consignments/[id]/ # Full register, CSV export, 10 lifecycle cards, role-gated transitions & Receipt Modal
│       ├── tracking/                         # Leaflet + OSM live fleet map, checkpoints, geofence, playback scrubber & alert engine
│       ├── discrepancies/, discrepancies/[id]/
│       ├── installations/, installations/[siteId]/
│       ├── qc/                               # QC checklists, warranty register, per-site & project handover PDF export (jspdf)
│       ├── partners/                         # Vendors & Recharts scorecards, installers, warehouses, transport freight rates
│       ├── payments/                         # Admin-only escrow milestones & UTR release
│       ├── reports/                          # 6 prebuilt MIS reports with CSV + landscape PDF export
│       ├── notifications/, audit/, settings/ # Operations inbox, Admin audit log, Admin SLA/Staff/Projects/CSV Sites/Demo Reset
│       └── dev/simulator/                    # Direct-URL-only (no sidebar/UI button), dev-only & Admin-only telemetry/field simulator
├── components/ui/                            # Shared primitives (Button, Input, Select, Modal, ConfirmModal, Badge, Toggle, Stepper, FileDropzone, VideoPlayer, SearchSortBar, ConsignmentStatusBadge, Skeleton)
├── features/
│   ├── trader/                               # Trader-only components & hooks (useDraft, useGeolocation, useMediaRecorder, Wizard steps)
│   └── management/                           # Management-only components (StaffContext, FleetLeafletMap, ReceiptReconciliationModal, pdfExport, docks/headers)
├── hooks/                                    # Shared pure hooks (useNow client clock, useDebouncedValue)
├── lib/                                      # constants.ts (Z_INDEX, EASE_OUT), permissions.ts (can/STAFF_ROLE_META), formatters.ts, validators.ts
├── services/
│   ├── shared/                               # localStore.ts, mediaService.ts (IndexedDB), authShared.ts (assertRole, Errors), consignmentCore.ts (state machine), apiClient.ts
│   ├── trader/                               # authService.ts, productService.ts, traderConsignmentService.ts
│   └── management/                           # 16 domain services + idempotent seedData.ts
├── types/index.ts                            # Canonical domain & API contract interfaces
└── middleware.ts                             # Dual-cookie Next.js route & cross-portal redirect guard
```

### Enforced Separation Rules
1. **Separate Cookies & Auth Stores**:
   - Trader cookie: `suryanexa_trader_session` (`usr-*`), Management cookie: `suryanexa_mgmt_session` (`mgmt:<role>:<id>`).
   - `src/middleware.ts` enforces strict isolation: anonymous requests go to each portal's own login page; trader cookies hitting `/management/*` redirect to `/trader/dashboard`; staff cookies hitting `/trader/*` redirect to `/management/dashboard`.
2. **ESLint Import Boundaries (`eslint.config.mjs`)**:
   - `no-restricted-imports` blocks files in `features/trader`, `services/trader`, `(trader)`, `/login`, and `/signup` from importing `@/features/management/*` or `@/services/management/*`.
   - `no-restricted-imports` blocks management files from importing `@/features/trader/*` or `@/services/trader/*`. Management reads shared consignment/product/media stores exclusively through `src/services/shared/*`.
3. **Storage Namespacing (`src/services/shared/localStore.ts`)**:
   - Trader keys use `suryanexa_trader_*_v1`; management keys use `suryanexa_mgmt_*_v1`; IndexedDB binary blobs use `suryanexa_trader_media_db_v1`. **"Reset Management Demo Data"** in `/management/settings` clears only `suryanexa_mgmt_*_v1` keys and preserves trader accounts and drafts.

---

## Domain Contracts for Backend Handover

### 1. Standard Error & Pagination Shapes (`src/types/index.ts`, `src/services/shared/apiClient.ts`)

```ts
export interface ApiErrorPayload {
  code: string;       // e.g. "FORBIDDEN", "UNAUTHORIZED", "VALIDATION_ERROR", "CONFLICT", "NOT_FOUND"
  message: string;    // Human-readable explanation rendered by UI toasts/alerts
  status: number;     // HTTP status (400, 401, 403, 404, 409, 422, 500)
  fieldErrors?: Record<string, string>; // Per-field validation messages mapped to inputs
  requestId?: string; // Echoed X-Request-Id for support/debugging
  details?: Record<string, unknown>;
}

export interface PaginatedResult<T> {
  items: T[];
  page: number;       // 1-indexed
  pageSize: number;   // 1..100
  total: number;      // Total matching records across pages
}
```

### Going Live (Switching From Mock to Real Backend)
1. Copy `.env.example` to `.env.local` and set:
   ```env
   NEXT_PUBLIC_DATA_SOURCE=api
   NEXT_PUBLIC_API_BASE_URL=https://api.suryanexa.in
   NEXT_PUBLIC_API_TIMEOUT_MS=15000
   NEXT_PUBLIC_WS_TRACKING_URL=wss://api.suryanexa.in/api/tracking/ws
   NEXT_PUBLIC_APP_ENV=production
   ```
2. Confirm **Settings → Data & Environment** shows **`Live REST API`** (`API`).
3. Backend contract requirements (full list in [`API_CONTRACT_CHECKLIST.md`](./API_CONTRACT_CHECKLIST.md)):
   - `httpOnly; Secure; SameSite=Lax` cookies + CORS with `Access-Control-Allow-Credentials: true`
   - Standard `ApiErrorPayload` (`code`, `message`, `status`, `fieldErrors`, `requestId`) & `PaginatedResult<T>`
   - Echo `X-Request-Id`, honor `Idempotency-Key` on mutations, enforce optimistic concurrency (`409 CONFLICT`)
   - Presigned uploads: `POST /api/{section}/media/presign` → direct `PUT` → `POST /confirm`, plus `GET /api/{section}/media/:assetId`
4. **Chaos Mode (dev only):** In `npm run dev`, click the bottom-right **Chaos** pill to inject 3G/slow latency, 400–503 responses, timeouts, offline banner, 401 expiry, malformed JSON, and mid-upload drops. Excluded from `NODE_ENV=production` builds.
5. **Verification:** Run `npm run verify` (`typecheck` + `lint` + `build` + `check:prod-strings`). Run `node scripts/check-prod-strings.mjs --strict` for live API builds.

### Manual Test Script (Real Phone + Real Backend)
1. **Auth & Role Guards:** Log in across trader, staff (`admin`, `poc`, `viewer`), and vendor; confirm cross-portal redirects and cross-tab logout sync.
2. **Upload on Weak Signal:** Record a 60–180s video on throttled 3G (Android Chrome + iOS Safari); verify progress, retry after drop (draft intact), and remote playback.
3. **Offline Recovery:** Toggle Airplane mode; confirm amber offline banner appears, drafts stay saved, and app recovers online.
4. **Session Expiry:** Expire session cookie mid-wizard; confirm 401 redirects to login with `?next=` and draft resumes.
5. **Two-User Conflict (409):** Open one consignment in two staff tabs; approve in Tab 1 then Tab 2 → confirm `409` reload prompt.
6. **Tracking Feed Stale:** Stop GPS pings on `/track/[token]` & `/management/tracking`; confirm stale/reconnecting indicator and polling fallback.
7. **Accessibility & Zoom:** Keyboard-tab through login, wizard, modal, and dock; verify 200% zoom, 44px mobile touch targets, and reduced motion.

### 2. Auth & Role Permission Matrix (`src/lib/permissions.ts`, `src/services/shared/authShared.ts`)
Backend middleware must validate session tokens (`HttpOnly` cookie or `Authorization: Bearer`) and reject cross-portal access with `403 FORBIDDEN`. Every management service method calls `assertRole` / `requireStaffPermission`:

| Role | Scope | Allowed Actions (`can(role, action)`) |
| :--- | :--- | :--- |
| `trader` | Trader portal only | Submit/resubmit own consignments, manage own product catalogue & profile |
| `viewer` | Management (Read-only) | `management:view` only — all write actions return `ForbiddenError` (`403`) |
| `poc` | Management Operations | `management:view`, `verification:decide`, `consignment:transition`, `tracking:ack_alert`, `receipt:submit`, `discrepancy:manage`, `installation:review`, `qc:approve` |
| `admin` | Full Console Governance | All `poc` actions + `partners:write`, `payments:view`, `payments:release`, `audit:view`, `settings:write`, `dev:simulate` |

### 3. `ConsignmentStatus` State Machine (`src/services/shared/consignmentCore.ts`)

```text
DRAFT / LOADED ──(trader)──▶ LOADED_PENDING_VERIFICATION
  ├──(poc/admin: Request Resubmission)──▶ RESUBMISSION_REQUESTED ──(trader resubmit)──▶ LOADED_PENDING_VERIFICATION
  ├──(poc/admin: Reject)──▶ REJECTED
  └──(poc/admin: Approve)──▶ DISPATCH_APPROVED (auto-creates Trip)
                                └──(poc/admin)──▶ IN_TRANSIT
                                                    └──(poc/admin / geofence)──▶ ARRIVED
                                                                                  └──(poc/admin)──▶ UNLOADED
                                                                                                      ├──(all items matched)──▶ DELIVERY_VERIFIED ──▶ COMPLETED
                                                                                                      └──(shortage/damage)────▶ DISCREPANCY_RAISED ──▶ DISCREPANCY_RESOLVED ──▶ COMPLETED
```
*(Legacy alias `"DELIVERED"` is normalized via `normalizeConsignmentStatus` to `"DELIVERY_VERIFIED"`.)*

### 4. Presigned File & Video Upload Contract (`src/services/shared/mediaService.ts`)
Currently, media binaries (`Blob`) are stored in IndexedDB (`idb-keyval`) and streamed via `URL.createObjectURL` (revoked on unmount). In production:
1. Client calls `POST /api/trader/media/presign` (or `POST /api/management/media/presign`) with `{ kind, mimeType, fileName, sizeBytes, sha256? }`.
2. Backend validates MIME/size (`10 MB` docs/photos, `webm/mp4` up to 180s for loading video) and returns `{ assetId, uploadUrl, storageKey, expiresAt }`.
3. Client uploads binary directly to S3/GCS via HTTP `PUT uploadUrl`.
4. Metadata references (`MediaAsset` with `id`, `kind`, `fileName`, `mimeType`, `sizeBytes`, `durationSec`, GPS coordinates) are persisted in entity payloads; reads resolve signed CDN URLs via `GET /api/.../media/:assetId`.

---

## Complete Backend Integration Checklist

> Every async method across `src/services/trader/*`, `src/services/shared/*`, and `src/services/management/*` is listed below with its target endpoint (`API_ENDPOINTS` in `src/services/shared/apiClient.ts`) and required role.

### A. Trader Portal Services (`src/services/trader/*`)

| Service & Method | REST Endpoint | HTTP | Role | Notes / Request & Response |
| :--- | :--- | :--- | :--- | :--- |
| `authService.login(payload)` | `/api/trader/auth/login` | `POST` | Public | `{ identifier, password }` -> sets `suryanexa_trader_session`, rejects staff accounts, returns `User` |
| `authService.signup(payload)` | `/api/trader/auth/signup` | `POST` | Public | Business profile + credentials -> returns `User` |
| `authService.logout()` | `/api/trader/auth/logout` | `POST` | `trader` | Clears trader session cookie |
| `authService.getCurrentUser()` | `/api/trader/auth/me` | `GET` | `trader` | Returns active `User \| null` |
| `authService.updateProfile(payload)` | `/api/trader/profile` | `PUT` | `trader` | Updates business/loading-yard profile -> `User` |
| `productService.list(traderId)` | `/api/trader/products` | `GET` | `trader` | Lists trader's solar equipment catalogue (`Product[]`) |
| `productService.get(traderId, productId)` | `/api/trader/products/:id` | `GET` | `trader` | Fetches single `Product \| null` |
| `productService.create(traderId, input)` | `/api/trader/products` | `POST` | `trader` | Creates catalogue product -> `Product` |
| `productService.update(traderId, id, input)` | `/api/trader/products/:id` | `PUT` | `trader` | Updates product -> `Product` |
| `productService.delete(traderId, id)` | `/api/trader/products/:id` | `DELETE` | `trader` | Soft-deletes product -> `Product` |
| `productService.restore(traderId, product)` | `/api/trader/products/:id/restore` | `POST` | `trader` | Undo soft-delete -> `Product` |
| `productService.seedStarterProducts(traderId)` | *Demo-only helper* | — | — | Server handles starter defaults on seed; omit in production |
| `traderConsignmentService.generateId()` | *Server sequence on submit* | — | — | Backend generates `NX-C-XXXXXX` atomically on draft/submit |
| `traderConsignmentService.list(traderId)` | `/api/trader/consignments` | `GET` | `trader` | Returns `Consignment[]` owned by authenticated trader |
| `traderConsignmentService.get(traderId, id)` | `/api/trader/consignments/:id` | `GET` | `trader` | Returns `Consignment \| null` including management outcomes & remarks |
| `traderConsignmentService.loadDraft(traderId, draftId?)` | `/api/trader/consignments/draft` | `GET` | `trader` | Loads active draft or specific draft (`?draftId=`) |
| `traderConsignmentService.saveDraft(traderId, draft)` | `/api/trader/consignments/draft` | `PUT` | `trader` | Autosaves 5-step wizard draft payload -> `ConsignmentDraft` |
| `traderConsignmentService.clearDraft(traderId, draftId?)` | `/api/trader/consignments/draft/:id` | `DELETE` | `trader` | Deletes active draft / `DRAFT` consignment |
| `traderConsignmentService.submit(traderId, draft)` | `/api/trader/consignments/submit` | `POST` | `trader` | Validates loading video + EWB + items, transitions `DRAFT`/`RESUBMISSION_REQUESTED` -> `LOADED_PENDING_VERIFICATION` |
| `traderConsignmentService.devSimulateApproval(traderId, id)` | *Dev-only (`NODE_ENV !== 'production'`)* | — | — | Calls shared transition engine as dev override; disable in production |
| `traderConsignmentService.getDashboardSummary(traderId)` | `/api/trader/dashboard` | `GET` | `trader` | Returns KPI counts (`draftCount`, `loadedCount`, `pendingApprovalCount`, `approvedOrTransitCount`) + `recentConsignments` |

### B. Shared Media Service (`src/services/shared/mediaService.ts`)

| Service & Method | REST Endpoint | HTTP | Role | Notes |
| :--- | :--- | :--- | :--- | :--- |
| `mediaService.saveBlob(blob, input)` | `/api/trader/media/presign` (+ S3 `PUT`) | `POST` | Authenticated | Requests presigned URL, uploads binary, registers `MediaAsset` |
| `mediaService.getBlob(id, ownerId?)` | `/api/trader/media/:assetId` | `GET` | Authenticated | Fetches object stream / signed URL; validates ownership or staff scope |
| `mediaService.getObjectUrl(id)` | `/api/trader/media/:assetId` | `GET` | Authenticated | Returns signed URL directly in prod instead of Blob object URL |
| `mediaService.deleteBlob(id)` | `/api/trader/media/:assetId` | `DELETE` | Authenticated | Deletes unattached draft attachment |
| `mediaService.generateDevSampleVideo()` | *Dev QA helper* | — | — | Client Canvas capture helper for headless/camera-less testing |

### C. Management Console Services (`src/services/management/*`)

| Service & Method | REST Endpoint | HTTP | Min Role | Notes / Payload |
| :--- | :--- | :--- | :--- | :--- |
| `staffAuthService.login(payload)` | `/api/management/auth/login` | `POST` | Public | `{ sangamId, password }` — rejects trader accounts; sets `suryanexa_mgmt_session` (`mgmt:<role>:<id>`) |
| `staffAuthService.logout()` | `/api/management/auth/logout` | `POST` | `viewer` | Clears management session cookie |
| `staffAuthService.getCurrentStaff()` | `/api/management/auth/me` | `GET` | `viewer` | Returns `StaffUser \| null` |
| `staffAuthService.getCurrentSession()` | `/api/management/auth/me` | `GET` | `viewer` | Returns `StaffSession \| null` |
| `verificationService.getPendingQueue(filters)` | `/api/management/verification/queue` | `GET` | `viewer` | Filters (`vendor`, `projectId`, `ageBucket`); oldest-first with SLA hours elapsed |
| `verificationService.getReviewWorkspace(consignmentId)` | `/api/management/verification/:consignmentId` | `GET` | `viewer` | Returns consignment, checklist, notes, project, matched vendor |
| `verificationService.saveChecklist(consignmentId, checklist)` | `/api/management/verification/:consignmentId` | `PUT` | `poc` | Persists 7-point checklist ticks and reviewer remarks |
| `verificationService.addNote(consignmentId, message)` | `/api/management/verification/:consignmentId/notes` | `POST` | `poc` | Appends staff review note to consignment thread |
| `verificationService.approve(consignmentId, params)` | `/api/management/verification/:consignmentId/approve` | `POST` | `poc` | Requires mandatory checklist ticks; moves to `DISPATCH_APPROVED` & auto-creates `Trip` |
| `verificationService.requestResubmission(consignmentId, params)` | `/api/management/verification/:consignmentId/request-resubmission` | `POST` | `poc` | Requires fix fields + reason; notifies trader for editing |
| `verificationService.reject(consignmentId, reason)` | `/api/management/verification/:consignmentId/reject` | `POST` | `poc` | Requires rejection reason; locks consignment as `REJECTED` |
| `consignmentAdminService.list(filters)` | `/api/management/consignments` | `GET` | `viewer` | Supports multi-status, vendor, date range, sort, pagination (`PaginatedResult<Consignment>`) |
| `consignmentAdminService.listAllForExport(filters)` | `/api/management/consignments?export=csv` | `GET` | `viewer` | Unpaginated export query |
| `consignmentAdminService.globalSearch(query)` | `/api/management/consignments?q=...` | `GET` | `viewer` | Matches ID, EWB, plate, PO, trader, destination |
| `consignmentAdminService.getDetail(id)` | `/api/management/consignments/:id` | `GET` | `viewer` | Returns consignment + trip + receipt + discrepancies + milestone + audit trail |
| `consignmentAdminService.transitionStatus(id, toStatus, remark)` | `/api/management/consignments/:id/transition` | `POST` | `poc` | Validates `CONSIGNMENT_TRANSITION_RULES`; records actor & timestamp |
| `trackingService.listTrips()` | `/api/management/tracking/trips` | `GET` | `viewer` | Active & completed fleet trips ordered by alert severity |
| `trackingService.getTrip(id)` | `/api/management/tracking/trips/:id` | `GET` | `viewer` | Returns `{ trip, consignment }` |
| `trackingService.pushTrackingPoint(tripId, point)` | `/api/management/tracking/trips/:id/points` | `POST` | `poc` | Appends GPS ping, runs geofence arrival check & telemetry alert engine |
| `alertService.list()` | `/api/management/alerts` | `GET` | `viewer` | All transit, SLA, EWB expiry, and discrepancy alerts |
| `alertService.acknowledge(alertId, note?)` | `/api/management/alerts/:id/acknowledge` | `POST` | `poc` | Marks `ACKNOWLEDGED` with optional operator note |
| `alertService.resolve(alertId, note?)` | `/api/management/alerts/:id/resolve` | `POST` | `poc` | Resolves alert with audit log |
| `alertService.evaluateTelemetryRules()` | *Server cron / worker* | — | — | Runs `LONG_HALT`, `ROUTE_DEVIATION`, `GPS_LOST`, `DELAY_TAT`, `EWAY_EXPIRING` |
| `receiptService.list()` | `/api/management/receipts` | `GET` | `viewer` | Lists unloading receipts |
| `receiptService.getByConsignmentId(consignmentId)` | `/api/management/receipts/by-consignment/:consignmentId` | `GET` | `viewer` | Returns `ReceiptRecord \| null` |
| `receiptService.submitAndReconcile(input)` | `/api/management/receipts` | `POST` | `poc` | Auto-reconciles received/damaged vs loaded -> `DELIVERY_VERIFIED` (+ milestone `ELIGIBLE`) or opens `Discrepancy` (`DISCREPANCY_RAISED`) |
| `discrepancyService.list(filters)` | `/api/management/discrepancies` | `GET` | `viewer` | Filters by status, type (`SHORTAGE`/`DAMAGE`/`WRONG_ITEM`), severity, query |
| `discrepancyService.get(id)` | `/api/management/discrepancies/:id` | `GET` | `viewer` | Returns `Discrepancy \| null` |
| `discrepancyService.addThreadMessage(id, message, opts)` | `/api/management/discrepancies/:id/thread` | `POST` | `poc` | Appends Surya Sangam / Vendor / Installer message + optional media attachments |
| `discrepancyService.requestVendorExplanation(id, note)` | `/api/management/discrepancies/:id/request-explanation` | `POST` | `poc` | Sets status `VENDOR_EXPLANATION_REQUESTED` & notifies trader |
| `discrepancyService.resolve(id, resolutionType, notes)` | `/api/management/discrepancies/:id/resolve` | `POST` | `poc` | Supports `ACCEPTED_ADJUSTED`, `REPLACEMENT_ORDERED`, `CLOSED_WITH_NOTES`; unlocks milestone to `ELIGIBLE` |
| `installationService.listProjects()` | `/api/management/installations/projects` | `GET` | `viewer` | Lists EPC projects |
| `installationService.listSites(filters)` | `/api/management/installations/sites` | `GET` | `viewer` | Filters by `projectId`, `stage`, `district`, `installerId` |
| `installationService.getSiteDetail(siteId)` | `/api/management/installations/sites/:siteId` | `GET` | `viewer` | Returns site, project, stage reports, warranties, QC result |
| `installationService.listDailyWorkReports(siteId?)` | `/api/management/installations/reports` | `GET` | `viewer` | Daily installer submissions |
| `installationService.submitStageReport(input)` | `/api/management/installations/reports` | `POST` | `poc` | Submits stage checklist & geo-tagged photos/video |
| `installationService.reviewStageReport(reportId, decision, note)` | `/api/management/installations/reports/:reportId/decision` | `POST` | `poc` | Sequential unlock: `APPROVED` advances site to next stage |
| `qcService.listQcSites()` | `/api/management/qc/sites` | `GET` | `viewer` | Returns `{ sites, qcResults, warranties, projects }` |
| `qcService.saveQcChecklist(siteId, items, inspectorNotes)` | `/api/management/qc/sites/:siteId` | `PUT` | `poc` | Saves final QC checks (`qcApproved` when all passed) |
| `qcService.completeHandover(siteId)` | `/api/management/qc/sites/:siteId/handover` | `POST` | `poc` | Marks site `HANDOVER_COMPLETE` (requires approved QC & warranties) |
| `qcService.listWarrantyRegister(projectId?)` | `/api/management/qc/warranties` | `GET` | `viewer` | Serial numbers + warranty expiry matrix |
| `partnerService.listVendors()` | `/api/management/partners/vendors` | `GET` | `viewer` | Listed traders/vendors |
| `partnerService.saveVendor(input)` | `/api/management/partners/vendors` | `POST` | `admin` | Create or update empanelled vendor |
| `partnerService.toggleVendorActive(vendorId)` | `/api/management/partners/vendors/:id/toggle` | `PATCH` | `admin` | Activate / deactivate vendor |
| `partnerService.listVendorScorecards()` | `/api/management/partners/scorecards` | `GET` | `viewer` | Computed SLA & mismatch performance trends |
| `partnerService.listInstallers()` / `saveInstaller(input)` | `/api/management/partners/installers` | `GET`/`POST` | `viewer`/`admin` | Installer directory & write |
| `partnerService.listWarehouses()` / `saveWarehouse(input)` | `/api/management/partners/warehouses` | `GET`/`POST` | `viewer`/`admin` | Regional depot capacity directory |
| `partnerService.listRates()` / `saveRate(input)` | `/api/management/partners/rates` | `GET`/`POST` | `viewer`/`admin` | Regional transport freight matrix |
| `paymentService.list()` | `/api/management/payments/milestones` | `GET` | `admin` | Strictly Admin-only; throws `ForbiddenError` for `poc`/`viewer` |
| `paymentService.releaseMilestone(id, referenceNumber)` | `/api/management/payments/milestones/:id/release` | `POST` | `admin` | Records UTR (`status = "RELEASED"`); requires `ELIGIBLE` & 0 open discrepancies |
| `reportService.getDashboardSnapshot()` | `/api/management/dashboard` | `GET` | `viewer` | Live KPIs, funnel buckets, overdue verifications, alerts, active trips |
| `reportService.generateReport(reportType, filters)` | `/api/management/reports/:reportType` | `GET` | `viewer` | Returns tabular `{ title, headers, rows }` for CSV/PDF |
| `notificationService.list()` / `getUnreadCount()` | `/api/management/notifications` | `GET` | `viewer` | Management bell & inbox notifications |
| `notificationService.markRead(id)` / `markAllRead()` | `/api/management/notifications/...` | `POST` | `viewer` | Marks notifications read |
| `auditService.list(filters)` / `listByEntity(entityId)` | `/api/management/audit` | `GET` | `admin`/`viewer` | Immutable actor/entity audit stream (`list` Admin-only; entity panel scoped) |
| `settingsService.getSla()` / `updateSla(next)` / `resetSlaGroup(group)` | `/api/management/settings/sla` | `GET`/`PUT`/`POST` | `viewer` (read) / `admin` (write) | Validates cross-field SLA rules, writes diff audit, emits live sync |
| `settingsService.listRouteOverrides()` / `saveRouteOverride` / `deleteRouteOverride` | `/api/management/settings/route-overrides` | `GET`/`POST`/`DELETE` | `viewer` / `admin` | Corridor TAT overrides with duplicate corridor validation |
| `settingsService.listStaffUsers()` / `inviteStaff` / `updateStaffRole` / `toggleStaffActive` / `resetStaffPassword` | `/api/management/settings/staff` | `GET`/`POST`/`PATCH` | `admin` | Staff RBAC provisioning, role diff audit, self/last-admin guards |
| `settingsService.createProject` / `updateProject` / `listProjectSites` / `updateSite` / `deleteSite` | `/api/management/settings/projects` | `POST`/`PATCH`/`GET`/`DELETE` | `admin` | Project lifecycle, archive/restore, paginated site management |
| `settingsService.validateSiteCsv` / `importValidSites` / `undoImportedSites` | `/api/management/settings/sites/validate-csv` & `/bulk` | `POST` | `admin` | 3-step CSV parser/validator (India bounds, dupes) + atomic import |
| `settingsService.getPrefs()` / `updatePrefs(patch)` | `/api/management/settings/prefs` | `GET`/`PUT` | `viewer` (self) | Per-user notification channel matrix & display density/clock/motion |
| `settingsService.getSecurityPolicy()` / `updateSecurityPolicy` / `changeOwnPassword` / `listMockActiveSessions` / `signOutOtherSessions` | `/api/management/settings/security` | `GET`/`PUT`/`POST` | `viewer` (self) / `admin` (policy) | Idle session timeout, password policy & active sessions |
| `settingsService.exportSettingsBundle` / `importSettingsBundle` / `reseedMissingDemoData` / `resetDemoData` | `/api/management/settings/data/*` | `GET`/`POST` | `admin` | JSON bundle backup/restore & scoped management sandbox reset |
| `settingsService.listSettingsHistory` / `revertHistoryEntry` | `/api/management/settings/history` | `GET`/`POST` | `admin` | Filtered settings audit diff log & SLA/override revert |
| `simulationService.*` (8 methods) | *Dev-only (`NODE_ENV !== 'production'`)* | — | `admin` | Driver/Installer app simulator (`stepTripRoute`, `injectLongHalt`, `injectRouteDeviation`, `injectGpsLost`, `markCheckpointReached`, `simulateArrival`, `simulateUnloadingReceipt`, `simulateStageReport`) |

---

## Vendor Portal (`/vendor/*`)

Strictly isolated third portal for OEMs & suppliers who fulfil Purchase Orders issued by Surya Sangam.

- **Separate Auth & Cookie**: `suryanexa_vendor_session` (`role: "vendor"`). No self-signup — vendors are onboarded by Surya Sangam admins with a one-time temporary password and forced password rotation on first login (`/vendor/change-password`).
- **3-Way ESLint Isolation**: `eslint.config.mjs` enforces `no-restricted-imports` preventing any cross-imports between `trader`, `management`, and `vendor`.
- **Vendor Scoping**: Every `vendorPortalService` method enforces `assertRole(session, ["vendor"])` and `record.vendorId === session.vendorId`.
- **Shared Dispatch Wizard**: Wizard step components were moved to `src/components/wizard/` and reused by both `/trader/consignments/new` and `/vendor/dispatch/new?po=...`.

### Vendor Demo Credentials (`/vendor/login`)
- `vendor1@suryanexa-demo.com` / `Vendor@123` (Prayag Solar Components Pvt. Ltd.)
- `vendor2@suryanexa-demo.com` / `Vendor@123` (Awadh Energy & Batteries LLP)
- `vendor3@suryanexa-demo.com` / `Vendor@123` (Kashi Galvanized Poles & Structures)

### Backend Integration Checklist — Vendor & PO Endpoints

| Service Method | REST Endpoint | Method | Role | Notes |
| --- | --- | --- | --- | --- |
| `vendorAuthService.login(payload)` | `/api/vendor/auth/login` | `POST` | Public | Email/phone + password; rejects staff/trader & suspended vendors |
| `vendorAuthService.logout()` | `/api/vendor/auth/logout` | `POST` | `vendor` | Clears `suryanexa_vendor_session` |
| `vendorAuthService.getCurrentVendor()` | `/api/vendor/auth/me` | `GET` | `vendor` | Current vendor account profile |
| `vendorAuthService.changePassword(payload)` | `/api/vendor/auth/change-password` | `POST` | `vendor` | Clears `mustChangePassword` flag |
| `vendorAuthService.updateProfile(payload)` | `/api/vendor/profile` | `PATCH` | `vendor` | Contact, yard address, bank details (masked on read) |
| `vendorAuthService.uploadDocument(kind, file)` | `/api/vendor/profile/documents` | `POST` | `vendor` | Presigned upload for GST cert / PAN card |
| `vendorPortalService.getDashboard()` | `/api/vendor/dashboard` | `GET` | `vendor` | KPIs, needs-action items, recent activity |
| `vendorPortalService.listPurchaseOrders(params)` | `/api/vendor/purchase-orders` | `GET` | `vendor` | Paginated `{items,page,pageSize,total}` scoped by `vendorId` |
| `vendorPortalService.getPurchaseOrderDetail(poId)` | `/api/vendor/purchase-orders/:poId` | `GET` | `vendor` | PO + change requests + agreement + updates + dispatches + warranties |
| `vendorPortalService.acceptPurchaseOrder(poId)` | `/api/vendor/purchase-orders/:poId/accept` | `POST` | `vendor` | Transitions `ISSUED → AGREEMENT_PENDING` |
| `vendorPortalService.declinePurchaseOrder(poId, reason)` | `/api/vendor/purchase-orders/:poId/decline` | `POST` | `vendor` | Transitions `ISSUED → DECLINED` |
| `vendorPortalService.requestPoChange(payload)` | `/api/vendor/purchase-orders/:poId/change-requests` | `POST` | `vendor` | Creates `PoChangeRequest` |
| `vendorPortalService.signAgreement(payload)` | `/api/vendor/purchase-orders/:poId/agreement/sign` | `POST` | `vendor` | Records typed signature + template version |
| `vendorPortalService.postProcurementUpdate(payload)` | `/api/vendor/purchase-orders/:poId/procurement-updates` | `POST` | `vendor` | Append-only factory update + up to 5 photos |
| `vendorPortalService.markLineReady(poId, lineId)` | `/api/vendor/purchase-orders/:poId/lines/:lineId/ready` | `POST` | `vendor` | Updates line ready quantity |
| `vendorPortalService.submitPoDispatch(payload)` | `/api/vendor/dispatches` | `POST` | `vendor` | Creates consignment with `poId` + `DispatchLink` |
| `vendorPortalService.listConsignments(params)` | `/api/vendor/consignments` | `GET` | `vendor` | Scoped paginated consignments |
| `vendorPortalService.getConsignmentDetail(id)` | `/api/vendor/consignments/:id` | `GET` | `vendor` | Consignment + trip summary + discrepancies + warranties |
| `vendorPortalService.listDiscrepancies()` / `getDiscrepancy(id)` | `/api/vendor/discrepancies` | `GET` | `vendor` | Scoped discrepancies |
| `vendorPortalService.submitDiscrepancyExplanation(payload)` | `/api/vendor/discrepancies/:id/responses` | `POST` | `vendor` | Vendor explanation / shortage acceptance / replacement proposal |
| `vendorPortalService.listWarrantyHandovers()` / `submitWarrantyHandover(payload)` | `/api/vendor/warranties` | `GET`/`POST` | `vendor` | Serial numbers + warranty card / test report / datasheet |
| `vendorPortalService.listPayments()` | `/api/vendor/payments` | `GET` | `vendor` | Read-only payment milestones + scorecard trend |
| `vendorPortalService.listNotifications()` / `markNotificationRead` / `markAllNotificationsRead` | `/api/vendor/notifications` | `GET`/`POST` | `vendor` | Vendor alert inbox |
| `poAdminService.listPurchaseOrders` / `getPurchaseOrderDetail` | `/api/management/purchase-orders` | `GET` | `viewer` | Staff view of all POs |
| `poAdminService.createAndIssuePo(payload)` | `/api/management/purchase-orders` | `POST` | `admin`/`poc` | Issues new PO (`po.create`) |
| `poAdminService.cancelPo(poId, reason)` | `/api/management/purchase-orders/:poId/cancel` | `POST` | `admin` | Cancels PO (`po.cancel`) |
| `poAdminService.reviewChangeRequest(payload)` | `/api/management/purchase-orders/change-requests/:id/decision` | `POST` | `admin`/`poc` | Accepts/rejects vendor change request (`po.change.review`) |
| `poAdminService.reviewWarrantyHandover(payload)` | `/api/management/warranties/:id/decision` | `POST` | `admin`/`poc` | Accepts/rejects warranty handover (`warranty.review`) |
| `poAdminService.listAgreementTemplates` / `createAgreementTemplate` | `/api/management/agreement-templates` | `GET`/`POST` | `viewer`/`admin` | Versioned T&C templates |
| `poAdminService.listVendorAccounts` / `onboardVendor` / `setVendorStatus` / `verifyVendorDocument` | `/api/management/vendors` | `GET`/`POST`/`PATCH` | `admin`/`poc` | Onboard with one-time password, verify GST/PAN, suspend/reactivate (`vendor.manage`) |

---

## Design System

The unified visual language shared by the **Trader Portal**, **Management Console**, and **Vendor Portal** is documented from the live codebase:

- **[frontend.md](./frontend.md)** — Canonical design system source of truth (color tokens, typography, spacing/elevation, motion, shell layout, component catalogue, accessibility, section theming, and the "How to apply to a new section" checklist).
- **[STYLE_AUDIT.md](./STYLE_AUDIT.md)** — Full audit comparing `frontend.legacy.md`, hand-tuned Trader/Management code, and Vendor alignment fixes.
- **[STYLE_PARITY.md](./STYLE_PARITY.md)** — Cross-portal parity verification matrix and automated grep audit results.

---

## Known Limitations (Frontend-Only Build)
- **Same-Browser Persistence**: Trader and Management state live in browser `localStorage` + `IndexedDB`; cross-device sync awaits the real REST backend + WebSockets/SSE.
- **Map Tiles & Browser APIs**: Live maps pull OpenStreetMap tiles via Leaflet (`leaflet` + `react-leaflet`, loaded client-side with `ssr: false`). Camera/MediaRecorder (`video/webm` or `mp4`) and GPS depend on browser permissions in Step 5 of the Trader Wizard.
- **Payments & Exports**: Payment Milestone Release logs bank UTR strings for tracking without live payment-gateway disbursement. PDFs (`jspdf`) and CSVs are generated cleanly client-side.
- **Chrome DevTools Verification Note**: Live automated browser verification could not attach in this environment because Chrome remote debugging was not active (`DevToolsActivePort` missing); static production `typecheck`, `lint`, `next build`, and server HTTP checks across all 27 routes passed cleanly.
