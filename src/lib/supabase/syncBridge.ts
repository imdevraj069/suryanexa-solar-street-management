import { createClient as createSupabaseClient } from "./client";
import type { Consignment, ConsignmentDraft, ConsignmentStatus } from "@/types";

const DB_TO_UI_STATUS: Record<string, ConsignmentStatus> = {
  draft: "DRAFT",
  submitted: "LOADED_PENDING_VERIFICATION",
  resubmission_requested: "RESUBMISSION_REQUESTED",
  rejected: "REJECTED",
  cleared: "DISPATCH_APPROVED",
  in_transit: "IN_TRANSIT",
  received: "DELIVERY_VERIFIED",
  partially_received: "DISCREPANCY_RAISED",
  disputed: "DISCREPANCY_RAISED",
};

export async function syncConsignmentSubmitToSupabase(
  draft: ConsignmentDraft,
  consignmentNumber: string
): Promise<string | null> {
  try {
    const supabase = createSupabaseClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return null;

    const { data: member } = await supabase
      .from("organization_members")
      .select("organization_id")
      .eq("user_id", user.id)
      .eq("status", "active")
      .maybeSingle();

    if (!member?.organization_id) return null;

    const { data: pkg } = await supabase
      .from("supply_packages")
      .select("id")
      .eq("trader_org_id", member.organization_id)
      .eq("status", "active")
      .limit(1)
      .maybeSingle();

    if (!pkg?.id) return null;

    const { data: existing } = await supabase
      .from("consignments")
      .select("id")
      .eq("consignment_number", consignmentNumber)
      .maybeSingle();

    let consignmentId = existing?.id as string | undefined;

    if (consignmentId) {
      await supabase
        .from("consignments")
        .update({
          vehicle_number: draft.vehicle?.registrationNumber || null,
          eway_bill_no: draft.ewayBill?.ewayBillNumber || null,
          eway_bill_drive_id: draft.ewayBill?.fileAssetId || null,
          loading_video_drive_id: draft.loadingProof?.videoAssetId || null,
          status: "submitted",
        })
        .eq("id", consignmentId);
    } else {
      const { data: inserted } = await supabase
        .from("consignments")
        .insert({
          supply_package_id: pkg.id,
          consignment_number: consignmentNumber,
          vehicle_number: draft.vehicle?.registrationNumber || null,
          eway_bill_no: draft.ewayBill?.ewayBillNumber || null,
          eway_bill_drive_id: draft.ewayBill?.fileAssetId || null,
          loading_video_drive_id: draft.loadingProof?.videoAssetId || null,
          status: "submitted",
        })
        .select("id")
        .single();
      consignmentId = inserted?.id as string | undefined;
    }

    if (consignmentId && draft.items?.length) {
      await supabase.from("consignment_items").delete().eq("consignment_id", consignmentId);
      await supabase.from("consignment_items").insert(
        draft.items.map((item) => ({
          consignment_id: consignmentId,
          item_name: item.productName,
          unit: item.unit || "Nos",
          requested_qty: item.plannedQuantity,
          loaded_qty: item.loadedQuantity ?? item.plannedQuantity,
          verified_qty: item.loadedQuantity ?? item.plannedQuantity,
        }))
      );
    }

    return consignmentId ?? null;
  } catch (err) {
    console.warn("syncConsignmentSubmitToSupabase error:", err);
    return null;
  }
}

export async function fetchConsignmentsFromSupabase(traderIdFallback: string): Promise<Consignment[] | null> {
  try {
    const supabase = createSupabaseClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return null;

    const { data: rows, error } = await supabase
      .from("consignments")
      .select("*, consignment_items(*), supply_packages(project_id, trader_org_id)")
      .order("created_at", { ascending: false });

    if (error || !rows || rows.length === 0) return null;

    return rows.map((r: Record<string, unknown>) => {
      const pkg = (r.supply_packages as Record<string, unknown>) || {};
      const items = ((r.consignment_items as Record<string, unknown>[]) || []).map((it) => ({
        productId: (it.product_id as string) || (it.id as string),
        productName: it.item_name as string,
        category: "Solar Panel" as const,
        brand: "",
        modelSpec: "",
        unit: (it.unit as string) || "Nos",
        serialTracking: false,
        plannedQuantity: Number(it.requested_qty ?? 0),
        serialNumbers: [],
        loadedQuantity: Number(it.loaded_qty ?? it.requested_qty ?? 0),
      }));
      const statusStr = (r.status as string) || "submitted";
      return {
        id: (r.consignment_number as string) || (r.id as string),
        traderId: (pkg.trader_org_id as string) || traderIdFallback,
        traderBusinessName: "Assigned Trader",
        poNumber: `PO-${(r.consignment_number as string) || "LIVE"}`,
        projectId: (pkg.project_id as string) || "proj-prayagraj",
        status: DB_TO_UI_STATUS[statusStr] || "LOADED_PENDING_VERIFICATION",
        currentStep: 6,
        items,
        ewayBill: {
          ewayBillNumber: (r.eway_bill_no as string) || "",
          fileAssetId: (r.eway_bill_drive_id as string) || undefined,
        },
        driver: {
          name: "Assigned Driver",
        },
        vehicle: {
          registrationNumber: (r.vehicle_number as string) || "",
          vehicleType: "Open Truck",
        },
        loadingProof: r.loading_video_drive_id
          ? {
              videoAssetId: r.loading_video_drive_id as string,
              durationSeconds: 0,
              recordedAt: (r.created_at as string) || "",
              locationMissing: false,
            }
          : undefined,
        declarationAccepted: true,
        submittedAt: (r.created_at as string) || new Date().toISOString(),
        createdAt: (r.created_at as string) || new Date().toISOString(),
        updatedAt: (r.created_at as string) || new Date().toISOString(),
        timeline: [],
      } satisfies Consignment;
    });
  } catch {
    return null;
  }
}

export async function approveDispatchInSupabase(consignmentNumber: string, vehicleNumber?: string) {
  try {
    const supabase = createSupabaseClient();
    const { data: row } = await supabase
      .from("consignments")
      .select("id, driver_id, vehicle_number")
      .eq("consignment_number", consignmentNumber)
      .maybeSingle();
    if (!row?.id || !row?.driver_id) return;

    await supabase.rpc("approve_consignment_dispatch", {
      p_consignment_id: row.id,
      p_driver_id: row.driver_id,
      p_vehicle_number: vehicleNumber || row.vehicle_number || "UNASSIGNED",
      p_idempotency_key: `dispatch-${row.id}`,
    });
  } catch (e) {
    console.warn("approveDispatchInSupabase:", e);
  }
}

export async function submitReceiptInSupabase(
  consignmentNumber: string,
  items: Array<{ consignment_item_id: string; received_qty: number; damage_qty?: number }>,
  notes?: string,
  idempotencyKey?: string
) {
  try {
    const supabase = createSupabaseClient();
    const { data: row } = await supabase
      .from("consignments")
      .select("id")
      .eq("consignment_number", consignmentNumber)
      .maybeSingle();
    if (!row?.id) return;

    await supabase.rpc("submit_delivery_receipt", {
      p_consignment_id: row.id,
      p_items: items,
      p_notes: notes || null,
      p_idempotency_key: idempotencyKey || null,
    });
  } catch (e) {
    console.warn("submitReceiptInSupabase:", e);
  }
}
