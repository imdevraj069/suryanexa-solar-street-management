# Surya NEXA Trader Portal — Operations & Functioning Guide

This document explains how to run, operate, and understand the internal functioning of the **Surya NEXA Trader-Side Web Application** (a frontend-only solar street-light consignment monitoring and loading-proof platform).

All 5 delivery phases are complete and active:
- **Authentication & Profile**: `/login`, `/signup`, `/trader/profile`, cookie + `localStorage` session guard (`middleware.ts` + `TraderLayout`).
- **5-Step Consignment Wizard + Review**: `/trader/consignments/new` with debounced draft autosave, inline item selection & custom item addition, E-Way Bill PDF/image persistence, Driver & Vehicle verification, live 60–180s video recording into IndexedDB, Loaded Product List reconciliation, and final submission (`NX-C-000001`).
- **Dashboard & Consignment Tracking**: `/trader/dashboard`, `/trader/consignments`, and `/trader/consignments/[id]`.

---

## 1. Running the Application Locally

### Prerequisites
- **Node.js** (`v20+`, verified on `v26.13.1`) and **npm** (`v10+`, verified on `11.20.0`).
- **Internet access** on initial dev/build run so `next/font/google` can download `Onest` and `Poppins`.

### Commands
Run from `suryanexa Solar-street-management`:

```bash
npm install
npm run dev        # Start development server at http://localhost:3000
npm run typecheck  # TypeScript check (tsc --noEmit)
npm run build      # Production build
npm run start      # Run production build
```

---

## 2. How to Operate the Application

### 2.1. Sign In (`/login`) & Sign Up (`/signup`)
- **Single Identifier Sign In**: Enter either your **email** or **10-digit `+91` mobile number** (starts `6–9`). The input detects type live (`Email` / `+91 Phone` badge).
- **Demo Account**:
  - Email: `trader@suryanexa.com`
  - Phone: `+91 9876543210`
  - Password: `Password@123`
  - Click the compact **`Fill demo`** icon button on `/login` (or `/signup`) to populate demo credentials immediately.
- **Forgot Password**: Opens a demo explanation modal reminding you of the seeded account.
- **New Signups (`/signup`)**: Enter Business Name, Contact Person, Email, `+91` Phone, optional 15-char GSTIN, Password (with live 4-segment strength meter), and Confirm Password. New accounts start with an empty consignment and item list so you can test the full workflow from scratch (or add custom items / click **`Load 5 Sample Items`** inside Step 1 of the wizard).

### 2.2. Navigating the Trader Portal (`/trader/*`)
- **Desktop (`>= 1024px`)**: Use the left floating `#16232e` pill dock (`Dashboard`, `Consignments`, `New Consignment`, divider, `Profile & Settings`).
- **Mobile (`< 1024px`, `360px+`)**: Use the fixed floating `#16232e` bottom navigation pill bar (`Dashboard`, `Consignments`, `New`, `Settings`) with emerald active pill highlight.
- **Sign Out**: Scroll to the bottom of **Profile & Settings** (`/trader/profile`) and click **Logout**.

### 2.3. Creating a Consignment (`/trader/consignments/new`)
Progress is auto-saved as a draft in `consignmentService`. Refreshing the browser preserves your progress and prompts **`Resume your unfinished draft?`** on return.

1. **Step 1 — Products**: Select items from your saved solar equipment or click **`Add Custom Item`** inline, adjust quantities, and optionally type or paste multi-line serial numbers for tracked items (displays live `entered / planned` badge and unit running total).
2. **Step 2 — E-Way Bill**: Upload a PDF/JPG/PNG (max 10 MB), enter the 12-digit E-Way Bill number, validity date/time (expired bills are blocked; `< 24h` shows an amber warning), From/To states, and Invoice Value (INR).
3. **Step 3 — Driver**: Enter driver name, `+91` phone, Indian DL number, licence expiry date (expired licences are blocked), and optional driver photo.
4. **Step 4 — Vehicle**: Enter vehicle registration plate (auto-uppercased; supports standard and BH-series plates), vehicle type, optional tonnage capacity, and attach a **required** photo showing the number plate clearly (`Take photo` or `Upload`).
5. **Step 5 — Loading Video & Loaded Product List**:
   - Record a live **60–180 second** rear-camera video (auto-stops at 180s; gallery uploads disabled; camera flip & denied/no-camera fallbacks included).
   - GPS coordinates and recorded timestamp appear in the UI (if GPS is denied, a `location missing` warning is flagged without blocking).
   - Confirm actual loaded quantities below the video (any difference from Step 1 highlights the row in amber and requires a remark).
   - *Dev QA Note*: When running `npm run dev` (`NODE_ENV=development`), subtle Dev QA controls allow simulating a 64s clip or bypassing the 60s wait on camera-less desktops.
6. **Review & Submit**: Inspect all 5 steps (use `Edit` links to jump back), tick the accuracy declaration checkbox, and click **`Submit Consignment`**. A simulated progress bar runs and displays the generated Consignment ID (`NX-C-000001`) with status **`Loaded, Pending Surya Sangam Verification`**.

### 2.4. Dashboard & Consignment Detail (`/trader/dashboard`, `/trader/consignments`, `/trader/consignments/[id]`)
- **Dashboard**: Launch **`Start New Consignment`** and monitor **`Ongoing Consignments`** in a unified table (Consignment ID, Products & Quantity, Delivery Location, Partner & Vehicle No., Date, Amount, Status, and quick Track/Resume action).
- **Consignments List**: Search by ID/plate/driver/EWB/product, filter by status, and inspect date-grouped sections (`Today`, `Yesterday`, formatted date).
- **Consignment Detail**: View the read-only 5-stage verification timeline (`Dispatch Approved` and `In Transit` are locked as NEXA-controlled states), expand any section to preview/download the E-Way Bill, view vehicle/driver photos, or play the recorded loading video from IndexedDB. In development mode, click **`Simulate approval`** to advance status for demo testing.

---

## 3. Architecture & Storage Reset

- All persistence runs exclusively through `src/services/*` (`authService`, `productService`, `consignmentService`, `mediaService`).
- Metadata uses versioned `localStorage` keys (`suryanexa_trader_*_v1`) and binary files/videos use `IndexedDB` (`suryanexa_trader_media_db_v1` via `idb-keyval`).
- To reset local demo state in your browser: clear `suryanexa_trader_*` keys in **DevTools → Application → Local Storage**, delete the `suryanexa_trader_session` cookie, and delete `suryanexa_trader_media_db_v1` in **IndexedDB**.
