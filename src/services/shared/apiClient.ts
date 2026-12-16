import type { ApiErrorPayload, PaginatedResult } from "@/types";

export class ApiClientError extends Error {
  readonly code: string;
  readonly status: number;
  readonly details?: Record<string, unknown>;

  constructor(payload: ApiErrorPayload) {
    super(payload.message);
    this.name = "ApiClientError";
    this.code = payload.code;
    this.status = payload.status;
    this.details = payload.details;
  }
}

export interface ApiRequestOptions<TBody = unknown> {
  method?: "GET" | "POST" | "PUT" | "PATCH" | "DELETE";
  body?: TBody;
  query?: Record<string, string | number | boolean | undefined>;
  signal?: AbortSignal;
}

/**
 * Canonical REST endpoint contract shared between frontend mock services and the upcoming backend.
 * Trader endpoints live under `/api/trader/*` and Management endpoints under `/api/management/*`.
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

/**
 * Typed REST transport stub ready for API cutover.
 * In frontend-only mock mode, domain services pass an explicit local handler.
 */
export async function apiRequest<TResponse, TBody = unknown>(
  endpoint: string,
  options: ApiRequestOptions<TBody> = {},
  mockExecutor?: () => Promise<TResponse>
): Promise<TResponse> {
  if (mockExecutor) {
    return mockExecutor();
  }

  const baseUrl = process.env.NEXT_PUBLIC_API_BASE_URL || "";
  const url = new URL(
    endpoint.replace(/^[A-Z]+\s+/, ""),
    baseUrl || "http://localhost:3000"
  );
  if (options.query) {
    Object.entries(options.query).forEach(([k, v]) => {
      if (v !== undefined) url.searchParams.set(k, String(v));
    });
  }

  const res = await fetch(url.toString(), {
    method: options.method || "GET",
    headers: { "Content-Type": "application/json" },
    body: options.body ? JSON.stringify(options.body) : undefined,
    signal: options.signal,
    credentials: "include",
  });

  if (!res.ok) {
    const errPayload = (await res
      .json()
      .catch(() => null)) as ApiErrorPayload | null;
    throw new ApiClientError(
      errPayload || {
        code: "HTTP_ERROR",
        message: `Request failed with status ${res.status}`,
        status: res.status,
      }
    );
  }

  return (await res.json()) as TResponse;
}
