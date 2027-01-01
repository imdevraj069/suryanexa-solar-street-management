import { z } from "zod";
import type { ConsignmentStatus, PurchaseOrderStatus } from "@/types";

export const apiErrorPayloadSchema = z.object({
  code: z.string().default("UNKNOWN_ERROR"),
  message: z.string().default("An unexpected error occurred."),
  status: z.number().int().min(100).max(599).default(500),
  fieldErrors: z.record(z.string()).optional(),
  requestId: z.string().optional(),
  details: z.record(z.unknown()).optional(),
});

export function paginatedResultSchema<T extends z.ZodTypeAny>(itemSchema: T) {
  return z.object({
    items: z.array(itemSchema),
    page: z.number().int().min(1),
    pageSize: z.number().int().min(1),
    total: z.number().int().min(0),
  });
}

export const KNOWN_CONSIGNMENT_STATUSES: readonly ConsignmentStatus[] = [
  "DRAFT",
  "LOADED",
  "LOADED_PENDING_VERIFICATION",
  "RESUBMISSION_REQUESTED",
  "REJECTED",
  "DISPATCH_APPROVED",
  "IN_TRANSIT",
  "ARRIVED",
  "UNLOADED",
  "DELIVERY_VERIFIED",
  "DELIVERED",
  "DISCREPANCY_RAISED",
  "DISCREPANCY_RESOLVED",
  "COMPLETED",
] as const;

export const KNOWN_PO_STATUSES: readonly PurchaseOrderStatus[] = [
  "ISSUED",
  "ACCEPTED",
  "DECLINED",
  "CHANGE_REQUESTED",
  "AGREEMENT_PENDING",
  "AGREEMENT_SIGNED",
  "IN_PRODUCTION",
  "PARTIALLY_READY",
  "READY_FOR_DISPATCH",
  "DISPATCHED",
  "PARTIALLY_DELIVERED",
  "CLOSED",
  "CANCELLED",
] as const;

export function isKnownConsignmentStatus(
  value: string
): value is ConsignmentStatus {
  return (KNOWN_CONSIGNMENT_STATUSES as readonly string[]).includes(value);
}

export function isKnownPoStatus(value: string): value is PurchaseOrderStatus {
  return (KNOWN_PO_STATUSES as readonly string[]).includes(value);
}

/**
 * Validates an API payload against a Zod schema at the transport boundary.
 * - Development: logs detailed issue info and throws so contract drift is caught immediately.
 * - Production: logs error and fails soft (returns raw data cast as T) so UI stays alive.
 */
export function validateApiResponse<T>(
  schema: z.ZodType<T>,
  data: unknown,
  contextLabel: string
): T {
  const parsed = schema.safeParse(data);
  if (parsed.success) {
    return parsed.data;
  }

  if (process.env.NODE_ENV !== "production") {
    console.error(
      `[API Contract Drift] ${contextLabel}:`,
      parsed.error.flatten()
    );
    throw new Error(
      `Invalid response shape for "${contextLabel}". Check console for schema details.`
    );
  }

  console.error(`[API Validation Warning] ${contextLabel}`, parsed.error.issues);
  return data as T;
}
