import type { ApiErrorPayload, PaginatedResult } from "@/types";
import { API_BASE_URL, API_TIMEOUT_MS, IS_LIVE_API } from "@/lib/env";

export class ApiClientError extends Error {
  readonly code: string;
  readonly status: number;
  readonly fieldErrors?: Record<string, string>;
  readonly requestId?: string;
  readonly details?: Record<string, unknown>;

  constructor(payload: ApiErrorPayload) {
    super(payload.message);
    this.name = "ApiClientError";
    this.code = payload.code;
    this.status = payload.status;
    this.fieldErrors = payload.fieldErrors;
    this.requestId = payload.requestId;
    this.details = payload.details;
  }
}

export interface ApiRequestOptions<TBody = unknown> {
  method?: "GET" | "POST" | "PUT" | "PATCH" | "DELETE";
  body?: TBody;
  query?: Record<string, string | number | boolean | undefined>;
  signal?: AbortSignal;
  timeoutMs?: number;
  idempotencyKey?: string;
  retries?: number;
  headers?: Record<string, string>;
}

export function createRequestId(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return `req-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

export function createIdempotencyKey(prefix = "idem"): string {
  return `${prefix}-${createRequestId()}`;
}

let unauthorizedHandler:
  | ((info: { endpoint: string; status: number; requestId: string }) => void)
  | null = null;

/**
 * Registers a single global handler invoked on HTTP 401 responses.
 */
export function registerUnauthorizedHandler(
  handler:
    | ((info: { endpoint: string; status: number; requestId: string }) => void)
    | null
): void {
  unauthorizedHandler = handler;
}

function getLoginUrlForEndpoint(endpoint: string): string {
  const lower = endpoint.toLowerCase();
  if (lower.includes("/api/management")) return "/management/login";
  if (lower.includes("/api/vendor")) return "/vendor/login";
  return "/login";
}

function defaultUnauthorizedRedirect(endpoint: string): void {
  if (typeof window === "undefined") return;
  const loginPath = getLoginUrlForEndpoint(endpoint);
  const current = window.location.pathname + window.location.search;
  if (window.location.pathname === loginPath) return;
  window.location.assign(`${loginPath}?next=${encodeURIComponent(current)}`);
}

/**
 * Canonical REST endpoint contract shared between frontend mock services and the upcoming backend.
 * Trader endpoints live under `/api/trader/*`, Management under `/api/management/*`, Vendor under `/api/vendor/*`.
 */
export const API_ENDPOINTS = {
  TRADER: {
    LOGIN: "POST /api/trader/auth/login",
    SIGNUP: "POST /api/trader/auth/signup",
    LOGOUT: "POST /api/trader/auth/logout",
    ME: "GET /api/trader/auth/me",
    UPDATE_PROFILE: "PUT /api/trader/profile",
    PRODUCTS_LIST: "GET /api/trader/products",
    PRODUCTS_CREATE: "POST /api/trader/products",
    PRODUCTS_UPDATE: "PUT /api/trader/products/:id",
    PRODUCTS_DELETE: "DELETE /api/trader/products/:id",
    CONSIGNMENTS_LIST: "GET /api/trader/consignments",
    CONSIGNMENTS_GET: "GET /api/trader/consignments/:id",
    CONSIGNMENT_DRAFT_LOAD: "GET /api/trader/consignments/draft",
    CONSIGNMENT_DRAFT_SAVE: "PUT /api/trader/consignments/draft",
    CONSIGNMENT_DRAFT_DELETE: "DELETE /api/trader/consignments/draft/:id",
    CONSIGNMENT_SUBMIT: "POST /api/trader/consignments/submit",
    CONSIGNMENT_RESUBMIT: "POST /api/trader/consignments/:id/resubmit",
    DASHBOARD_SUMMARY: "GET /api/trader/dashboard",
    MEDIA_PRESIGN_UPLOAD: "POST /api/trader/media/presign",
    MEDIA_CONFIRM_UPLOAD: "POST /api/trader/media/confirm",
    MEDIA_DOWNLOAD: "GET /api/trader/media/:assetId",
  },
  MANAGEMENT: {
    LOGIN: "POST /api/management/auth/login",
    LOGOUT: "POST /api/management/auth/logout",
    ME: "GET /api/management/auth/me",
    DASHBOARD: "GET /api/management/dashboard",
    VERIFICATION_QUEUE: "GET /api/management/verification/queue",
    VERIFICATION_DETAIL: "GET /api/management/verification/:consignmentId",
    VERIFICATION_APPROVE: "POST /api/management/verification/:consignmentId/approve",
    VERIFICATION_RESUBMIT:
      "POST /api/management/verification/:consignmentId/request-resubmission",
    VERIFICATION_REJECT: "POST /api/management/verification/:consignmentId/reject",
    VERIFICATION_NOTE: "POST /api/management/verification/:consignmentId/notes",
    CONSIGNMENTS_LIST: "GET /api/management/consignments",
    CONSIGNMENTS_DETAIL: "GET /api/management/consignments/:id",
    CONSIGNMENTS_TRANSITION: "POST /api/management/consignments/:id/transition",
    TRIPS_LIST: "GET /api/management/tracking/trips",
    TRIPS_DETAIL: "GET /api/management/tracking/trips/:id",
    TRIPS_PING: "POST /api/management/tracking/trips/:id/points",
    ALERTS_LIST: "GET /api/management/alerts",
    ALERTS_ACKNOWLEDGE: "POST /api/management/alerts/:id/acknowledge",
    ALERTS_RESOLVE: "POST /api/management/alerts/:id/resolve",
    RECEIPTS_SUBMIT: "POST /api/management/receipts",
    RECEIPTS_GET: "GET /api/management/receipts/by-consignment/:consignmentId",
    DISCREPANCIES_LIST: "GET /api/management/discrepancies",
    DISCREPANCIES_DETAIL: "GET /api/management/discrepancies/:id",
    DISCREPANCIES_THREAD: "POST /api/management/discrepancies/:id/thread",
    DISCREPANCIES_RESOLVE: "POST /api/management/discrepancies/:id/resolve",
    INSTALLATIONS_PROJECTS: "GET /api/management/installations/projects",
    INSTALLATIONS_SITES: "GET /api/management/installations/sites",
    INSTALLATIONS_SITE_DETAIL: "GET /api/management/installations/sites/:siteId",
    INSTALLATIONS_REPORT_SUBMIT: "POST /api/management/installations/reports",
    INSTALLATIONS_STAGE_DECISION:
      "POST /api/management/installations/reports/:reportId/decision",
    QC_SAVE: "PUT /api/management/qc/sites/:siteId",
    QC_WARRANTIES: "GET /api/management/qc/warranties",
    QC_HANDOVER: "POST /api/management/qc/sites/:siteId/handover",
    PARTNERS_VENDORS: "GET /api/management/partners/vendors",
    PARTNERS_VENDORS_WRITE: "POST /api/management/partners/vendors",
    PARTNERS_INSTALLERS: "GET /api/management/partners/installers",
    PARTNERS_WAREHOUSES: "GET /api/management/partners/warehouses",
    PARTNERS_RATES: "GET /api/management/partners/rates",
    PAYMENTS_LIST: "GET /api/management/payments/milestones",
    PAYMENTS_RELEASE: "POST /api/management/payments/milestones/:id/release",
    REPORTS_QUERY: "GET /api/management/reports/:reportType",
    NOTIFICATIONS_LIST: "GET /api/management/notifications",
    NOTIFICATIONS_READ: "POST /api/management/notifications/:id/read",
    NOTIFICATIONS_READ_ALL: "POST /api/management/notifications/read-all",
    AUDIT_LIST: "GET /api/management/audit",
    SETTINGS_SLA: "GET|PUT /api/management/settings/sla",
    SETTINGS_STAFF: "GET|POST|PATCH /api/management/settings/staff",
    SETTINGS_SITES: "POST /api/management/settings/sites/bulk",
    PO_LIST: "GET /api/management/purchase-orders",
    PO_CREATE: "POST /api/management/purchase-orders",
    PO_GET: "GET /api/management/purchase-orders/:id",
    PO_ISSUE: "POST /api/management/purchase-orders/:id/issue",
    PO_CANCEL: "POST /api/management/purchase-orders/:id/cancel",
    PO_CHANGE_REVIEW: "POST /api/management/purchase-orders/:id/change-requests/:reqId/review",
    AGREEMENT_TEMPLATES: "GET|POST /api/management/agreement-templates",
    VENDOR_ONBOARD: "POST /api/management/vendors/onboard",
    VENDOR_DOCS_VERIFY: "POST /api/management/vendors/:id/documents/verify",
    VENDOR_STATUS: "PATCH /api/management/vendors/:id/status",
    WARRANTY_REVIEW: "POST /api/management/warranties/:id/review",
    AGENTS_LIST: "GET /api/management/agents",
    AGENTS_DETAIL: "GET /api/management/agents/:id",
    DRIVERS_LIST: "GET /api/management/drivers",
    SURVEYS_LIST: "GET /api/management/surveys",
    CLUSTERS_LIST: "GET /api/management/clusters",
    ANALYTICS_SUMMARY: "GET /api/management/analytics",
  },
  VENDOR: {
    LOGIN: "POST /api/vendor/auth/login",
    LOGOUT: "POST /api/vendor/auth/logout",
    ME: "GET /api/vendor/auth/me",
    CHANGE_PASSWORD: "POST /api/vendor/auth/change-password",
    PROFILE_GET: "GET /api/vendor/profile",
    PROFILE_UPDATE: "PUT /api/vendor/profile",
    PROFILE_DOC_UPLOAD: "POST /api/vendor/profile/documents",
    DASHBOARD: "GET /api/vendor/dashboard",
    PO_LIST: "GET /api/vendor/purchase-orders",
    PO_GET: "GET /api/vendor/purchase-orders/:id",
    PO_ACCEPT: "POST /api/vendor/purchase-orders/:id/accept",
    PO_DECLINE: "POST /api/vendor/purchase-orders/:id/decline",
    PO_CHANGE_REQUEST: "POST /api/vendor/purchase-orders/:id/change-requests",
    PO_SIGN_AGREEMENT: "POST /api/vendor/purchase-orders/:id/sign-agreement",
    PO_PROCUREMENT_UPDATE: "POST /api/vendor/purchase-orders/:id/procurement-updates",
    PO_MARK_LINE_READY: "POST /api/vendor/purchase-orders/:id/lines/:lineId/ready",
    DISPATCH_SUBMIT: "POST /api/vendor/dispatch/submit",
    CONSIGNMENTS_LIST: "GET /api/vendor/consignments",
    CONSIGNMENTS_GET: "GET /api/vendor/consignments/:id",
    DISCREPANCIES_LIST: "GET /api/vendor/discrepancies",
    DISCREPANCIES_GET: "GET /api/vendor/discrepancies/:id",
    DISCREPANCIES_EXPLAIN: "POST /api/vendor/discrepancies/:id/explain",
    DISCREPANCIES_REPLACEMENT: "POST /api/vendor/discrepancies/:id/propose-replacement",
    WARRANTIES_LIST: "GET /api/vendor/documents/warranties",
    WARRANTIES_SUBMIT: "POST /api/vendor/documents/warranties/:id/submit",
    PAYMENTS_LIST: "GET /api/vendor/payments",
    SCORECARD_GET: "GET /api/vendor/scorecard",
    NOTIFICATIONS_LIST: "GET /api/vendor/notifications",
    NOTIFICATIONS_READ: "POST /api/vendor/notifications/:id/read",
    NOTIFICATIONS_READ_ALL: "POST /api/vendor/notifications/read-all",
  },
} as const;

export function buildPaginatedResult<T>(
  allItems: T[],
  page = 1,
  pageSize = 20
): PaginatedResult<T> {
  const safePage = Math.max(1, page);
  const safePageSize = Math.max(1, Math.min(100, pageSize));
  const total = allItems.length;
  const start = (safePage - 1) * safePageSize;
  return {
    items: allItems.slice(start, start + safePageSize),
    page: safePage,
    pageSize: safePageSize,
    total,
  };
}

function sleepWithAbort(ms: number, signal?: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) {
      reject(new ApiClientError({ code: "ABORTED", message: "Request cancelled.", status: 0 }));
      return;
    }
    const timer = setTimeout(resolve, ms);
    signal?.addEventListener(
      "abort",
      () => {
        clearTimeout(timer);
        reject(new ApiClientError({ code: "ABORTED", message: "Request cancelled.", status: 0 }));
      },
      { once: true }
    );
  });
}

const RETRYABLE_STATUSES = new Set([429, 502, 503, 504]);

/**
 * Typed REST transport layer supporting:
 * - Single `NEXT_PUBLIC_DATA_SOURCE=mock|api` switch (live mode never executes mock handlers)
 * - Request ID (`X-Request-Id`) and mutation `Idempotency-Key` headers
 * - Timeout via `AbortController` (chained with caller's `signal`)
 * - Exponential backoff retry for idempotent GET requests only
 * - Global 401 handler hook
 */
export async function apiRequest<TResponse, TBody = unknown>(
  endpoint: string,
  options: ApiRequestOptions<TBody> = {},
  mockExecutor?: () => Promise<TResponse>
): Promise<TResponse> {
  const method = (
    options.method ||
    endpoint.match(/^(GET|POST|PUT|PATCH|DELETE)\s+/)?.[1] ||
    "GET"
  ).toUpperCase() as NonNullable<ApiRequestOptions["method"]>;
  const path = endpoint.replace(/^(GET|POST|PUT|PATCH|DELETE)\s+/, "");
  const requestId = createRequestId();

  // Mock mode uses explicit local executor ONLY when NOT in live API mode
  if (!IS_LIVE_API && mockExecutor) {
    return mockExecutor();
  }

  if (IS_LIVE_API && !API_BASE_URL) {
    throw new ApiClientError({
      code: "CONFIG_ERROR",
      message:
        "NEXT_PUBLIC_API_BASE_URL is not configured for live API mode.",
      status: 500,
      requestId,
    });
  }

  const origin =
    API_BASE_URL ||
    (typeof window !== "undefined" ? window.location.origin : "");
  const url = new URL(path, origin || "http://localhost:3000");
  if (options.query) {
    Object.entries(options.query).forEach(([k, v]) => {
      if (v !== undefined) url.searchParams.set(k, String(v));
    });
  }

  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    "X-Request-Id": requestId,
    ...options.headers,
  };
  if (method !== "GET" && options.idempotencyKey) {
    headers["Idempotency-Key"] = options.idempotencyKey;
  }

  const timeoutMs = options.timeoutMs ?? API_TIMEOUT_MS;
  const maxRetries = method === "GET" ? (options.retries ?? 2) : 0;

  let lastError: ApiClientError | null = null;

  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    const controller = new AbortController();
    let timedOut = false;
    const timeoutTimer = setTimeout(() => {
      timedOut = true;
      controller.abort();
    }, timeoutMs);

    const onCallerAbort = () => controller.abort();
    options.signal?.addEventListener("abort", onCallerAbort, { once: true });

    try {
      const res = await fetch(url.toString(), {
        method,
        headers,
        body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
        signal: controller.signal,
        credentials: "include",
      });

      if (!res.ok) {
        const rawErr = (await res.json().catch(() => null)) as
          | Partial<ApiErrorPayload>
          | null;
        const payload: ApiErrorPayload = {
          code: rawErr?.code || (res.status === 401 ? "UNAUTHORIZED" : "HTTP_ERROR"),
          message:
            rawErr?.message || `Request failed with status ${res.status}.`,
          status: res.status,
          fieldErrors: rawErr?.fieldErrors,
          requestId:
            rawErr?.requestId || res.headers.get("X-Request-Id") || requestId,
          details: rawErr?.details,
        };
        const err = new ApiClientError(payload);

        if (res.status === 401) {
          (unauthorizedHandler ?? (() => defaultUnauthorizedRedirect(path)))({
            endpoint: path,
            status: 401,
            requestId: payload.requestId || requestId,
          });
          throw err;
        }

        if (
          method === "GET" &&
          RETRYABLE_STATUSES.has(res.status) &&
          attempt < maxRetries
        ) {
          lastError = err;
          await sleepWithAbort(300 * 2 ** attempt, options.signal);
          continue;
        }

        throw err;
      }

      if (res.status === 204) {
        return undefined as TResponse;
      }

      const text = await res.text();
      if (!text) return undefined as TResponse;
      try {
        return JSON.parse(text) as TResponse;
      } catch {
        throw new ApiClientError({
          code: "MALFORMED_RESPONSE",
          message: "Received an unreadable response from the server.",
          status: res.status,
          requestId,
        });
      }
    } catch (err) {
      if (err instanceof ApiClientError) {
        throw err;
      }
      if (timedOut) {
        lastError = new ApiClientError({
          code: "TIMEOUT",
          message: "Request timed out. Please check your connection and try again.",
          status: 408,
          requestId,
        });
      } else if (options.signal?.aborted) {
        throw new ApiClientError({
          code: "ABORTED",
          message: "Request cancelled.",
          status: 0,
          requestId,
        });
      } else {
        lastError = new ApiClientError({
          code: typeof navigator !== "undefined" && !navigator.onLine ? "OFFLINE" : "NETWORK_ERROR",
          message:
            typeof navigator !== "undefined" && !navigator.onLine
              ? "You are offline. Reconnect and try again."
              : "Network error. Please check your connection and try again.",
          status: 0,
          requestId,
        });
      }

      if (method === "GET" && attempt < maxRetries) {
        await sleepWithAbort(300 * 2 ** attempt, options.signal);
        continue;
      }
      throw lastError;
    } finally {
      clearTimeout(timeoutTimer);
      options.signal?.removeEventListener("abort", onCallerAbort);
    }
  }

  throw (
    lastError ||
    new ApiClientError({
      code: "NETWORK_ERROR",
      message: "Request failed after retries.",
      status: 0,
      requestId,
    })
  );
}
