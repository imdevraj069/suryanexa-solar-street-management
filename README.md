# Surya NEXA — Trader Portal (Solar Street-Light Dispatch & Proof)

Frontend-only Next.js (App Router) + TypeScript web application for **Surya NEXA** traders and suppliers to manage solar street-light equipment catalogues, prepare consignment paperwork (E-Way Bill, Driver, Vehicle plate photo), record continuous 60–180s live loading yard proof videos, and track verification status.

---

## Setup & Local Development

### Prerequisites
- Node.js `>= 20` (verified on `v26.13.1`)
- npm `>= 10` (verified on `11.20.0`)

### Run Locally
```bash
npm install
npm run dev
```

Open `http://localhost:3000`.

### Scripts
- `npm run dev` — Start Next.js development server
- `npm run typecheck` — Run `tsc --noEmit`
- `npm run build` — Build optimized production bundle
- `npm run start` — Start production build locally

### Demo Trader Credentials
Use the compact **Fill demo** icon button on `/login` (or `/signup`), or sign in with:
- **Email**: `trader@suryanexa.com`
- **Phone**: `+91 9876543210`
- **Password**: `Password@123`

---

## Folder Structure

```text
src/
├── app/
│   ├── globals.css                    # Design tokens, fluid root scaling, press physics, noise overlay
│   ├── icon.png                       # App favicon
│   ├── layout.tsx                     # RootLayout with Onest & Poppins via next/font, Toaster, noise overlay
│   ├── page.tsx                       # Root redirect
│   ├── login/page.tsx                 # Email/Phone auto-detecting sign in + demo modal
│   ├── signup/page.tsx                # Trader onboarding with GSTIN & password strength meter
│   └── trader/
│       ├── layout.tsx                 # Protected shell: floating pill dock, mobile bottom nav, header
│       ├── dashboard/page.tsx         # Summary cards, Start New Consignment CTA, staggered recent list
│       ├── consignments/
│       │   ├── page.tsx               # Date-grouped consignment cards, search, sort & status filter
│       │   ├── new/page.tsx           # 5-step + review wizard with draft autosave & success modal
│       │   └── [id]/page.tsx          # Read-only status timeline + expandable evidence sections
│       └── profile/page.tsx           # Editable business & loading yard settings
├── components/
│   ├── ui/                            # Reusable primitives (Button, Input, Select, Modal, ConfirmModal, Badge, Toggle, Stepper, FileDropzone, Skeleton, Toaster)
│   ├── trader/                        # App shell & shared toolbar (FloatingPillSidebar, MobileBottomNav, TraderHeader, SearchSortBar)
│   └── features/                      # Domain modules (AuthLayout, ForgotPasswordModal, Wizard Steps 1-5, ReviewStep, SuccessModal)
├── hooks/
│   ├── useDraft.ts                    # Debounced draft autosave, resume/discard state
│   ├── useGeolocation.ts              # Browser GPS capture with permission-denied fallback
│   └── useMediaRecorder.ts            # Rear-camera MediaRecorder (60-180s), camera flip, fallbacks
├── lib/
│   ├── cn.ts                          # Tailwind class merge helper
│   ├── constants.ts                   # Motion curves, Indian states, vehicle types, status metadata
│   ├── formatters.ts                  # Phone normalization, INR, timers, date section labels, plate formatting
│   └── validators.ts                  # Zod schemas for Auth, Profile, Products, E-Way Bill, Driver, Vehicle
├── services/
│   ├── storage/localStore.ts          # Versioned localStorage wrapper, simulated latency, cookie helpers
│   ├── authService.ts                 # Mock multi-account auth & trader profile service
│   ├── productService.ts              # Trader-scoped product CRUD + undo restore + 5 demo products
│   ├── consignmentService.ts          # Drafts, NX-C-000001 ID generator, submit, list/get, devSimulateApproval
│   └── mediaService.ts                # IndexedDB blob persistence via idb-keyval + dev QA clip generator
├── types/index.ts                     # Domain TypeScript interfaces
└── middleware.ts                      # Cookie-based route guard for /trader/*, /login, /signup, /
```

---

## How the Mock Service Layer Works

1. **Strict Persistence Boundary**: UI components and hooks never call `localStorage`, `document.cookie`, or `IndexedDB` directly — every read/write goes through `/src/services/*`.
2. **Versioned `localStorage` Metadata**:
   - `suryanexa_trader_users_v1` — Registered mock accounts
   - `suryanexa_trader_session_v1` — Active session pointer
   - `suryanexa_trader_products_v1` — Per-trader product catalogue
   - `suryanexa_trader_consignments_v1` — Drafts & submitted consignments
   - `suryanexa_trader_active_draft_v1` — Active draft pointer per trader
   - `suryanexa_trader_counters_v1` — Incrementing consignment sequence (`NX-C-000001`) & seed flags
3. **IndexedDB Blob Storage (`idb-keyval`)**:
   - E-Way Bill PDFs/images, driver photos, vehicle plate photos, and 60–180s loading proof videos are stored as binary `Blob` objects with metadata in `suryanexa_trader_media_db_v1` (`media_assets` store).
4. **Simulated Network Latency**: Every service method awaits `simulateLatency(minMs, maxMs)` (300–800ms range for mutations/queries) and returns typed Promises.

---

## Backend Integration Checklist

Replace each mock method in `src/services/*` with an HTTP client call (`fetch` / `axios`) pointing to your Surya NEXA REST API without modifying UI components:

| Service & Method | Target Endpoint | Method | Request / Notes |
| :--- | :--- | :--- | :--- |
| `authService.login(payload)` | `/api/v1/trader/auth/login` | `POST` | `{ identifier, password }` → sets HttpOnly session/JWT + returns `User` |
| `authService.signup(payload)` | `/api/v1/trader/auth/signup` | `POST` | `{ businessName, contactPerson, email, phone, gstin?, password }` → `User` |
| `authService.logout()` | `/api/v1/trader/auth/logout` | `POST` | Clears server session/cookie |
| `authService.getCurrentUser()` | `/api/v1/trader/auth/me` | `GET` | Returns `User \| null` |
| `authService.updateProfile(payload)` | `/api/v1/trader/profile` | `PATCH` | Updates business & loading yard details → `User` |
| `productService.list(traderId)` | `/api/v1/trader/products` | `GET` | Returns `Product[]` for authenticated trader |
| `productService.get(traderId, id)` | `/api/v1/trader/products/:id` | `GET` | Returns `Product \| null` |
| `productService.create(traderId, input)` | `/api/v1/trader/products` | `POST` | Creates product → `Product` |
| `productService.update(traderId, id, input)` | `/api/v1/trader/products/:id` | `PUT` | Updates product → `Product` |
| `productService.delete(traderId, id)` | `/api/v1/trader/products/:id` | `DELETE` | Soft-delete (supports `restore`) |
| `productService.restore(traderId, product)` | `/api/v1/trader/products/:id/restore` | `POST` | Restores soft-deleted product for Undo |
| `mediaService.saveBlob(blob, meta)` | `/api/v1/media/presign` + S3/GCS `PUT` | `POST` / `PUT` | Upload binary file/video; return `MediaAsset` with storage key/ID |
| `mediaService.getBlob(id)` / `getObjectUrl(id)` | `/api/v1/media/:id/signed-url` | `GET` | Return signed CDN/object URL for preview/playback |
| `mediaService.deleteBlob(id)` | `/api/v1/media/:id` | `DELETE` | Deletes unattached or replaced draft asset |
| `consignmentService.loadDraft(traderId, draftId?)` | `/api/v1/trader/consignments/drafts/active` | `GET` | Returns latest `ConsignmentDraft` or specific draft by `?draftId=` |
| `consignmentService.saveDraft(traderId, draft)` | `/api/v1/trader/consignments/drafts/:id` | `PUT` | Upserts autosaved draft state |
| `consignmentService.clearDraft(traderId, draftId?)` | `/api/v1/trader/consignments/drafts/:id` | `DELETE` | Discards draft |
| `consignmentService.submit(traderId, draft)` | `/api/v1/trader/consignments` | `POST` | Finalizes draft, generates `NX-C-XXXXXX`, sets `LOADED_PENDING_VERIFICATION` |
| `consignmentService.list(traderId)` | `/api/v1/trader/consignments` | `GET` | Returns `Consignment[]` |
| `consignmentService.get(traderId, id)` | `/api/v1/trader/consignments/:id` | `GET` | Returns `Consignment \| null` |
| `consignmentService.getDashboardSummary(traderId)` | `/api/v1/trader/dashboard/summary` | `GET` | Returns counts (`draftCount`, `loadedCount`, `pendingApprovalCount`, `approvedOrTransitCount`) & recent items |
| `consignmentService.devSimulateApproval(traderId, id)` | *Dev-only* (remove in prod) | — | Replaced by Surya Sangam Ops approval webhooks/events |
