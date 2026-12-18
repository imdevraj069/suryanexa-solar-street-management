export interface TripLike {
  status?: string | null;
}

export interface DerivedConsignmentStatus {
  label: string;
  tone: "amber" | "sky" | "emerald" | "zinc" | "rose";
  isAwaitingReceipt: boolean;
}

/**
 * Computes a clear, operator-friendly status label for a consignment.
 * Specifically distinguishes "Arrived — Awaiting Unloading Receipt" when all
 * trips have completed but no delivery receipt has been submitted yet.
 */
export function getDerivedConsignmentStatus(
  rawStatus: string | null | undefined,
  trips?: TripLike[] | null,
  receiptCount?: number | null
): DerivedConsignmentStatus {
  const status = (rawStatus || "draft").toLowerCase();
  const hasTrips = Array.isArray(trips) && trips.length > 0;
  const allTripsCompleted =
    hasTrips && trips.every((t) => (t.status || "").toLowerCase() === "completed");
  const hasReceipt = (receiptCount ?? 0) > 0;

  if (status === "in_transit" && allTripsCompleted && !hasReceipt) {
    return {
      label: "Arrived — Awaiting Unloading Receipt",
      tone: "amber",
      isAwaitingReceipt: true,
    };
  }

  switch (status) {
    case "draft":
      return { label: "Draft", tone: "zinc", isAwaitingReceipt: false };
    case "in_progress":
      return { label: "In Progress", tone: "sky", isAwaitingReceipt: false };
    case "submitted":
    case "loaded_pending_verification":
      return { label: "Pending Verification", tone: "amber", isAwaitingReceipt: false };
    case "cleared":
    case "dispatch_approved":
      return { label: "Dispatch Approved", tone: "sky", isAwaitingReceipt: false };
    case "in_transit":
      return { label: "In Transit", tone: "sky", isAwaitingReceipt: false };
    case "delivered":
    case "delivery_verified":
    case "completed":
    case "received":
      return { label: "Received", tone: "emerald", isAwaitingReceipt: false };
    case "discrepancy":
    case "discrepancy_raised":
    case "rejected":
      return { label: status.replace(/_/g, " "), tone: "rose", isAwaitingReceipt: false };
    default:
      return { label: status.replace(/_/g, " "), tone: "zinc", isAwaitingReceipt: false };
  }
}
