# Surya NEXA — Engineering Lessons & Architecture Rules

Derived from the Step Zero codebase audit (`src/`, `frontend.md`, `git log` commit `d89a951`, and post-generation refinements on the Trader portal) plus cross-cutting rules enforced across the **Surya Sangam Management Console** (`/management/*`).

---

## 1. Hydration, Browser APIs & Rendering Safety
- **Rule:** Never read `localStorage`, `IndexedDB`, `document.cookie`, or `window` during SSR or initial React render.
- **Pattern in repo:** `src/components/ui/Modal.tsx` uses a `mounted` state (`useEffect(() => setMounted(true), [])`) before calling `createPortal(..., document.body)`. Services guard browser access with `isBrowser()` (`src/services/storage/localStore.ts`).
- **Management rule:** Every page/feature that reads mock stores or browser APIs (including Leaflet/OpenStreetMap, Recharts responsive containers, timers) must run in `"use client"` components with `mounted` checks and render crisp `Skeleton` / `CardSkeleton` fallbacks while hydrating. Load `leaflet` / `react-leaflet` via `next/dynamic(..., { ssr: false })`.
- **Clock safety:** Never call `Date.now()` or `new Date()` in render paths that execute during SSR or initial hydration. Compute live SLA/TAT durations and queue age from stored ISO UTC timestamps using a client-only clock hook (`useNow` inside `useEffect`).

---

## 2. Binary Media, IndexedDB & Object URL Lifecycle
- **Rule:** Binary blobs (E-Way bills, driver/vehicle photos, 60–180s loading videos, unloading proof videos, discrepancy evidence, stage photos) belong exclusively in IndexedDB (`idb-keyval`), never `localStorage` and never base64 strings.
- **Pattern in repo:** `src/services/mediaService.ts` stores `{ blob, meta }` in `idb-keyval` and exposes `getObjectUrl` + `revokeObjectUrl`. Preview consumers (`ReviewStep.tsx`, `Step2EWayBill.tsx`, `Step3Driver.tsx`, `Step4Vehicle.tsx`, `Step5LoadingVideo.tsx`, `trader/consignments/[id]/page.tsx`) track every created object URL and call `mediaService.revokeObjectUrl(url)` in `useEffect` cleanup.
- **Management rule:** Always revoke object URLs on unmount or media swap, stream videos via object URLs with `<video playsInline controls>`, and attach an `onError` handler that displays a `"Cannot play this video format in this browser"` fallback alongside a direct download link for the raw blob (handling Safari `.mp4` vs Chrome/Android `.webm`).

---

## 3. React 19 Strict Mode & Persistence Timing
- **Rule:** Persist state mutations inside explicit user event handlers or service methods—never inside mount-sensitive `useEffect` hooks that run twice in React Strict Mode (`next.config.ts` sets `reactStrictMode: true`).
- **Pattern in repo:** `src/hooks/useDraft.ts` persists via debounced update handlers (`persistDraftNow`) triggered only by user edits, and `productService.ts` / `consignmentService.ts` write to `localStorage` only inside explicit service operations.
- **Management rule:** All state transitions, review checklists, acknowledgments, and audit log writes happen only inside service calls invoked from user handlers (or controlled dev simulation ticks with cleanup).

---

## 4. Layout, Visual Canvas & Z-Index Scale
- **Rule:** Keep the visual language identical to `frontend.md` and the current trader build (`#ECEFF0` workspace canvas with `#FAF8F3` warm sand inset containers, emerald-700 primary actions, `#16232e` floating pill dock, amber warnings, `#F43F5E` alert rose).
- **Post-generation refinements carried over from the Trader build:**
  1. **Clean logo & open top bar:** Render `SuryaLogo` cleanly without opaque white card backgrounds or heavy top-header borders cutting across `#ECEFF0`; minimize excess gap between the fixed left floating dock (`lg:pl-[5.5rem]`) and main content.
  2. **Unified desktop tables, clearly separated mobile cards:** Desktop views use unified `rounded-3xl` tables with crisp column alignment (preventing overlapping text); below `lg`, render stacked `rounded-2xl` cards with clear vertical gaps (`space-y-3`) so adjacent records are visually distinct.
  3. **Header utility restraint:** Keep the top-right header focused on search, notifications bell (count badge on the bell icon itself, clean popover list with working "Clear" / "Mark read" controls), and role/identity chip. Keep Logout unobtrusive at the bottom of Settings (or compact utility row), not an attention-grabbing bright red CTA card.
  4. **Mobile toast & bottom offset:** `Toaster.tsx` configures `mobileOffset={{ bottom: 84 }}` so notifications sit above fixed mobile bars (`pb-24 lg:pb-10` on page containers).
- **Explicit Z-Index scale (must be defined in `src/lib/constants.ts`):**
  - Base content / Recharts tooltips: `z-10`–`z-20`
  - Leaflet map panes stay isolated inside `z-0`–`z-30` stacking context (`isolate relative z-0`) so map tiles/controls never overlap headers or modals
  - Trigger-anchored dropdowns (`Select`, Notification bell): `z-50`
  - Noise overlay (`.noise-overlay`, strictly `pointer-events: none`, opacity `0.035`): `z-[60]` (or below floating chrome/modals; note existing `globals.css` has `70` while `Modal` uses `999999`)
  - Floating Pill Dock / Mobile nav drawer: `z-50` (keep clickable above noise, and verify backdrop `pointer-events-none`)
  - Portaled Modals (`Modal.tsx` / `ConfirmModal.tsx`): `z-[999999]`

---

## 5. Forms, Validators & Date/Timezone Handling
- **Rule (Dates & Timezones):** Store all timestamps in ISO 8601 UTC (`new Date().toISOString()`). Format user-facing dates and times explicitly in `Asia/Kolkata` (`timeZone: "Asia/Kolkata"`). Use `<input type="date">` rather than inconsistent browser `datetime-local` inputs. Compute elapsed/TAT durations from timestamp differences rather than interval counter increments (`useMediaRecorder.ts` uses `Date.now() - startedAtMsRef.current`).
- **Rule (Permissive Indian Formats):** Normalize case, spaces, hyphens, and `+91` / `0` prefixes in `formatters.ts` and `validators.ts`. Warn softly on unusual vehicle plates/GSTIN/DL patterns rather than hard-blocking edge-case formats, while keeping strict blocks only where business rules require them (e.g., expired DL, expired E-Way bill, E-Way <60s video).
- **Rule (Zod Coercion + RHF Types):** When using `z.coerce.number()` with React Hook Form, type forms with `useForm<z.input<typeof schema>, unknown, z.output<typeof schema>>` (`Step1Products.tsx` / `Step2EWayBill.tsx` pattern) so HTML string inputs align with Zod's typed output.

---

## 6. Performance, Accessibility & Motion
- **Accessibility:** Every input must have an explicit `<label>` (`Input`, `Select`, `Toggle`, `FileDropzone`), visible `focus-visible` emerald rings, Escape-to-close + focus-trapping on portaled `Modal`s, and `aria-live="polite"` on live timers and alert feeds.
- **Reduced motion & mobile blur:** Keep `MotionProvider` (`<MotionConfig reducedMotion="user">`) active and keep `globals.css` `@media (prefers-reduced-motion: reduce)` guards intact. Throttle heavy blur (`backdrop-blur-sm sm:backdrop-blur-md`).
- **Large dataset responsiveness:** Debounce search inputs by `300ms` and paginate/slice tables past `~50` rows.

---

## 7. Build Architecture, Separation & Next.js 16 Guardrails
- **Tailwind content paths (`tailwind.config.js`):** Must include `./src/features/**/*.{js,ts,jsx,tsx,mdx}` whenever modular feature folders live under `src/features/`, otherwise Tailwind purges classes used inside feature components.
- **Next.js 16 route & error boundaries:**
  - `error.tsx` in Next.js 16 receives `{ error, retry }` (as well as legacy `reset` support). Follow `node_modules/next/dist/docs/app/api-reference/file-conventions/error.md`.
  - Keep zero cross-side root barrel files so trader and management bundles remain decoupled and ESLint `no-restricted-imports` enforces isolation between `features/trader` / `services/trader` and `features/management` / `services/management`.
- **Backward-compatible `ConsignmentStatus` extension:** Existing trader `localStorage` seeds and UI components persist SCREAMING_SNAKE_CASE values (`"DRAFT"`, `"LOADED"`, `"LOADED_PENDING_VERIFICATION"`, `"DISPATCH_APPROVED"`, `"IN_TRANSIT"`, `"DELIVERED"`, `"REJECTED"`). New management pipeline states must extend this canonical enum cleanly (`RESUBMISSION_REQUESTED`, `ARRIVED`, `UNLOADED`, `DELIVERY_VERIFIED`, `DISCREPANCY_RAISED`, `DISCREPANCY_RESOLVED`, `COMPLETED`) with normalized display labels and alias support for `DELIVERED` -> `DELIVERY_VERIFIED` so pre-seeded trader data works without breakage.
- **Step verification:** Run `npm run typecheck`, `npm run lint`, and `npm run build` at the close of every phase (`M0`–`M7`).
