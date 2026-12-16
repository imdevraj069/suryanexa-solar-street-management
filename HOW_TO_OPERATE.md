# Surya NEXA — Complete Operations & End-to-End Testing Guide

This guide explains how to operate both **strictly separated portals** of the **Surya NEXA Solar Street-Light Monitoring Platform** and run the full dispatch-to-handover operational loop in one browser.

---

## 1. Starting the Application

Run from `suryanexa Solar-street-management`:

```bash
npm install
npm run dev        # Development server (http://localhost:3000) — includes Dev Field Simulator
npm run typecheck  # TypeScript check
npm run lint       # ESLint + cross-portal boundary check
npm run build      # Production build
npm run start      # Production server (hides dev simulator & dev overrides)
```

---

## 2. Seeded Credentials & Portal Separation

Only one portal session runs cleanly per login guard (`middleware.ts` enforces zero cross-portal cookie access):

| Portal | Login URL | Account | Identifier / ID | Password | Role Capabilities |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **Trader** | `/login` | Demo Vendor | `trader@suryanexa.com` / `+91 9876543210` | `Password@123` | Catalogue, 5-step consignment wizard, 180s proof video, resubmit drafts |
| **Management** | `/management/login` | Admin | `SS-ADM-001` | `Admin@123` | All verification, tracking, receipts, installations, QC, partners, payments, audit, settings, dev simulator |
| **Management** | `/management/login` | POC Verifier | `SS-POC-001` | `Poc@12345` | Verification queue decisions, live tracking alerts, receipts, discrepancies, stage approvals, QC/handover |
| **Management** | `/management/login` | Viewer | `SS-VWR-001` | `View@12345` | Strictly read-only across operational views; write buttons hidden, Admin modules blocked |

- Signing in with a Staff ID (`SS-ADM-001`) or staff email on `/login` returns `"Use the staff login"` (`/management/login`).
- Signing in as Trader on `/management/login` returns `"Use the trader login"` (`/login`).
- When signed in as Trader, visiting any `/management/*` URL redirects to `/trader/dashboard`; Staff hitting `/trader/*` redirects to `/management/dashboard`.

---

## 3. End-to-End Operational Walkthrough (Single Browser Loop)

### Step A: Trader Submits a Consignment (`/login` -> `/trader/*`)
1. Open `http://localhost:3000/login`, click **Fill demo**, and sign in to `/trader/dashboard`.
2. Click **Start New Consignment** (`/trader/consignments/new`):
   - **Step 1 (Products)**: Pick catalog items (or click **Load 5 Sample Items** / **Add Custom Item**), set quantities, and enter/paste serial numbers.
   - **Step 2 (E-Way Bill)**: Upload a PDF/JPG/PNG (<= 10 MB), enter a 12-digit E-Way Bill number, valid future date/time, states, and invoice value.
   - **Step 3 (Driver)**: Fill driver name, 10-digit `+91` phone, DL number, future expiry, and optional photo.
   - **Step 4 (Vehicle)**: Enter registration plate (e.g. `UP70AB1234`), vehicle type, and attach a required vehicle plate photo.
   - **Step 5 (Loading Video + Loaded List)**: Record a live 60–180s camera clip (or in `npm run dev`, use the dev QA sample video button), confirm actual loaded quantities (add remarks for any variance), tick the declaration, and **Submit Consignment**.
3. Note the generated Consignment ID (e.g. `NX-C-100006`). Status is now **Loaded · Pending Verification**.
4. Log out from the bottom of **Profile & Settings** (`/trader/profile`).

### Step B: POC / Admin Reviews & Approves Dispatch (`/management/login` -> `/management/verification`)
1. Sign in at `http://localhost:3000/management/login` with your Surya Sangam ID as **POC Verifier** (`SS-POC-001`) or **Admin** (`SS-ADM-001`).
2. Open **Verification Queue** (`/management/verification`): items appear oldest-first with amber (`>4h`) / rose (`>8h`) SLA badges.
3. Open your submitted consignment (`/management/verification/[id]`):
   - Inspect the left-pane loading video player (`Timestamp`, GPS badge, mime/duration metadata), zoomable vehicle plate photo, E-Way Bill preview/download, and driver licence.
   - Tick all 7 verification checklist items on the right pane.
   - Choose:
     - **Request Resubmission** (select fields + reason) — logs out/switches to Trader -> Trader sees `"Edit and resubmit"` on `/trader/consignments/[id]` to reopen the wizard with data intact.
     - **Approve Dispatch** — confirms modal, transitions status to **Dispatch Approved**, writes an audit log entry, notifies the trader, and automatically generates a planned **Trip** with 120km checkpoints and site geofence.

### Step C: Field Simulator Drives the Truck & Triggers Alerts (`/management/dev/simulator` — Dev & Admin Direct URL)
1. Logged in as **Admin** (`SS-ADM-001`) while running `npm run dev`, navigate directly to **`/management/dev/simulator`** in your browser address bar (there is intentionally no sidebar or UI button for this dev tool).
2. Under **1. Fleet Telemetry & Route Driver**:
   - Select the active Trip and set speed (`x1`, `x10`, `x60`) or click **Auto-Drive** to stream live GPS coordinates.
   - Click **Inject Long Halt**, **Inject Route Deviation**, **Inject GPS Loss**, or **Reached Checkpoint** to watch live markers and `HIGH`/`CRITICAL` alerts fire in real time on **Live Tracking** (`/management/tracking`).
   - Open `/management/tracking` (or open two tabs side by side to observe cross-tab `storage` sync), click a trip card in the sidebar to focus the Leaflet map, inspect checkpoint timelines, acknowledge/resolve alerts, or replay completed route playback.

### Step D: Arrival, Unloading Receipt & Discrepancy Reconciliation (`/management/consignments/[id]` & `/management/discrepancies`)
1. On **Field Simulator** (`/management/dev/simulator`), use **Simulate Arrival** (`Inside Geofence` + OTP verified) to mark the consignment `ARRIVED`.
2. Submit unloading quantities via **Field Simulator** OR directly on `/management/consignments/[id]` using **Submit Unloading Receipt**:
   - **Matched Path**: Set `Received = Loaded`, `Damaged = 0` -> Consignment automatically advances to **Delivery Verified** and unlocks its **Payment Milestone** (`ELIGIBLE`).
   - **Mismatch Path**: Report shortage or damaged units -> Consignment moves to **Discrepancy Raised**, auto-creating a Discrepancy ticket (`SHORTAGE` / `DAMAGE`) while holding payment escrow (`LOCKED`).
3. Open `/management/discrepancies/[id]` to review items sent vs received, attach evidence photos, post messages across **Surya Sangam / Vendor / Installer**, request vendor explanation, or **Resolve** (`Accept & Adjust` / `Order Replacement` / `Close with Notes`) -> releases payment milestone to `ELIGIBLE`.

### Step E: Installation Stages, QC & Handover PDF (`/management/installations` & `/management/qc`)
1. Open **Installations** (`/management/installations`) to inspect the district-wise site map, stage filter, and progress table across UPNEDA projects.
2. Click into any site (`/management/installations/[siteId]`):
   - Submit a daily work report via **Field Simulator** (under **3. Installation Stage Report**), or review seeded stage submissions.
   - Stages unlock strictly in order: `Site Marking` -> `Excavation` -> `Foundation Concrete` -> `Pole Erection` -> `Solar/Battery/LED Wiring` -> `Testing (Dusk + Dawn)`. Approving a stage unlocks the next.
3. Open **QC & Handover** (`/management/qc`):
   - Inspect **Site QC** checklists (foundation integrity, pole plumb alignment, autonomous dusk-to-dawn luminaire test) and save approval.
   - Switch to **Warranty & Serials Register** to track product warranty months & expiry dates mapped from delivered consignments.
   - Click **Complete Handover** + **Download Site Handover PDF** (or **Project Summary PDF**) to export formatted PDF packs (`jspdf`) and advance the site to **Handover Complete**.

### Step F: Partners, Reports, Audit & Payment Release (Admin)
1. **Partners** (`/management/partners`): View Vendor Scorecards (On-time %, Resubmit %, Mismatch %, Avg Verification hrs, Recharts 4-month trend) alongside Installers, Warehouses, and Transport Rate lanes.
2. **Payments** (`/management/payments`, Admin only): View Locked/Eligible/Released escrow totals, click **Release Payment** on an `ELIGIBLE` consignment, enter bank UTR (e.g. `SBINR2202612120091`), and mark **Released**.
3. **Reports & Audit** (`/management/reports`, `/management/audit`): Filter and download CSV/PDF registers (`CONSIGNMENT_REGISTER`, `DELAYED_SHIPMENTS`, `DISCREPANCY_SUMMARY`, `VENDOR_SCORECARDS`, `INSTALLATION_PROGRESS`, `AUDIT_LOG`).
4. **Settings** (`/management/settings`, Admin only): Tune SLA alert thresholds, provision staff roles, create projects or bulk-import sites via CSV paste, or run **Reset Management Demo Data** (preserves all Trader data).
