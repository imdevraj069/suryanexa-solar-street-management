import { createClient as createSupabaseClient } from "./client";
import type { Consignment, ConsignmentDraft, ConsignmentStatus, VehicleType } from "@/types";

const DB_TO_UI_STATUS: Record<string, ConsignmentStatus> = {
  draft: "DRAFT",
  in_progress: "IN_PROGRESS",
  submitted: "LOADED_PENDING_VERIFICATION",
  resubmission_requested: "RESUBMISSION_REQUESTED",
  rejected: "REJECTED",
  cleared: "DISPATCH_APPROVED",
  in_transit: "IN_TRANSIT",
  received: "DELIVERY_VERIFIED",
  partially_received: "DISCREPANCY_RAISED",
  disputed: "DISCREPANCY_RAISED",
};

export function mapDbConsignmentToUi(r: Record<string, unknown>, traderFallback = ""): Consignment {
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
    serialNumbers: (it.serial_numbers as string[]) || [],
    loadedQuantity: Number(it.loaded_qty ?? 0),
    receivedQuantity: Number(it.received_qty ?? 0),
  }));
  const statusStr = (r.status as string) || "submitted";
  const dp = (r.draft_payload as Record<string, unknown> | null) || null;
  const stepsArr = (r.consignment_steps as Array<{ step_key: string; step_data: Record<string, unknown> }> | undefined) || [];
  const stepMap = Object.fromEntries(stepsArr.map((s) => [s.step_key, s.step_data || {}]));
  const dpEway = stepMap.eway_bill && Object.keys(stepMap.eway_bill).length > 0
    ? stepMap.eway_bill
    : (dp?.ewayBill as Record<string, unknown> | undefined);
  const dpDriver = stepMap.driver && Object.keys(stepMap.driver).length > 0
    ? stepMap.driver
    : (dp?.driver as Record<string, unknown> | undefined);
  const dpVehicle = stepMap.vehicle && Object.keys(stepMap.vehicle).length > 0
    ? stepMap.vehicle
    : (dp?.vehicle as Record<string, unknown> | undefined);
  const dpLoading = stepMap.loading_video && Object.keys(stepMap.loading_video).length > 0
    ? stepMap.loading_video
    : (dp?.loadingProof as Record<string, unknown> | undefined);
  const tripsArr = ((r.trips as Array<Record<string, unknown>> | undefined) || []).sort(
    (a, b) => Number(a.shipment_number ?? 1) - Number(b.shipment_number ?? 1)
  );
  const primaryTrip = tripsArr[0];
  const tripDriver = primaryTrip?.driver as Record<string, unknown> | undefined;
  return {
    id: (r.consignment_number as string) || (r.id as string),
    traderId: (pkg.trader_org_id as string) || traderFallback,
    traderBusinessName: "Assigned Trader",
    poNumber: `PO-${(r.consignment_number as string) || "LIVE"}`,
    projectId: (pkg.project_id as string) || "",
    status: DB_TO_UI_STATUS[statusStr] || "LOADED_PENDING_VERIFICATION",
    currentStep: Number(dp?.currentStep ?? 6),
    items,
    ewayBill: {
      ewayBillNumber: (r.eway_bill_no as string) || (dpEway?.ewayBillNumber as string) || "",
      fileAssetId: (r.eway_bill_drive_id as string) || (dpEway?.fileAssetId as string) || undefined,
      fromState: (dpEway?.fromState as string) || undefined,
      toState: (dpEway?.toState as string) || undefined,
      validityDate: (dpEway?.validityDate as string) || undefined,
      invoiceValue: dpEway?.invoiceValue ? Number(dpEway.invoiceValue) : undefined,
    },
    driver: {
      name: (dpDriver?.name as string) || (tripDriver?.full_name as string) || (tripDriver?.email as string) || "Assigned Driver",
      phone: (dpDriver?.phone as string) || (tripDriver?.phone as string) || undefined,
      licenceNumber: (dpDriver?.licenceNumber as string) || (primaryTrip?.driver_dl_no as string) || undefined,
      licenceExpiryDate: (dpDriver?.licenceExpiryDate as string) || (primaryTrip?.driver_dl_expiry as string) || undefined,
      photoAssetId: (dpDriver?.photoAssetId as string) || (primaryTrip?.driver_dl_photo_drive_id as string) || undefined,
    },
    vehicle: {
      registrationNumber: (r.vehicle_number as string) || (primaryTrip?.vehicle_number as string) || (dpVehicle?.registrationNumber as string) || "",
      vehicleType: ((primaryTrip?.vehicle_type as string) || (dpVehicle?.vehicleType as string) || "Open Truck") as VehicleType,
      capacityTons: primaryTrip?.capacity_tons ? Number(primaryTrip.capacity_tons) : (dpVehicle?.capacityTons ? Number(dpVehicle.capacityTons) : undefined),
      photoAssetId: (primaryTrip?.vehicle_photo_drive_id as string) || (dpVehicle?.photoAssetId as string) || undefined,
      externalTrackingProvider: (primaryTrip?.external_tracking_provider as string) || (dpVehicle?.externalTrackingProvider as string) || undefined,
      externalTrackingUrl: (primaryTrip?.external_tracking_url as string) || (dpVehicle?.externalTrackingUrl as string) || undefined,
    },
    loadingProof: (r.loading_video_drive_id || primaryTrip?.loading_video_drive_id || dpLoading?.videoAssetId)
      ? {
          videoAssetId: (r.loading_video_drive_id as string) || (primaryTrip?.loading_video_drive_id as string) || (dpLoading?.videoAssetId as string),
          durationSeconds: Number(dpLoading?.durationSeconds ?? 0),
          recordedAt: (dpLoading?.recordedAt as string) || (r.created_at as string) || "",
          locationMissing: false,
        }
      : undefined,
    declarationAccepted: true,
    submittedAt: (r.created_at as string) || new Date().toISOString(),
    createdAt: (r.created_at as string) || new Date().toISOString(),
    updatedAt: (r.created_at as string) || new Date().toISOString(),
    timeline: [],
  };
}

export async function listTraderConsignments(traderIdFallback: string): Promise<Consignment[]> {
  const supabase = createSupabaseClient();
  const { data: { user }, error: authErr } = await supabase.auth.getUser();
  if (authErr || !user) throw new Error("Authentication required to load consignments.");

  const { data: rows, error } = await supabase
    .from("consignments")
    .select("*, consignment_items(*), supply_packages(project_id, trader_org_id)")
    .order("created_at", { ascending: false });

  if (error) throw new Error(`Failed to fetch consignments: ${error.message}`);
  return (rows ?? []).map((r) => mapDbConsignmentToUi(r as Record<string, unknown>, traderIdFallback));
}

export async function getTraderConsignmentById(idOrNumber: string, traderIdFallback: string): Promise<Consignment | null> {
  const supabase = createSupabaseClient();
  const { data: { user }, error: authErr } = await supabase.auth.getUser();
  if (authErr || !user) throw new Error("Authentication required.");

  const isUuid = /^[0-9a-f-]{36}$/i.test(idOrNumber);
  const query = supabase
    .from("consignments")
    .select("*, consignment_items(*), consignment_steps(step_key, step_data), trips(*, driver:profiles!trips_driver_id_fkey(id, full_name, phone, email)), supply_packages(project_id, trader_org_id)");

  const { data: row, error } = isUuid
    ? await query.eq("id", idOrNumber).maybeSingle()
    : await query.eq("consignment_number", idOrNumber).maybeSingle();

  if (error) throw new Error(`Failed to load consignment: ${error.message}`);
  return row ? mapDbConsignmentToUi(row as Record<string, unknown>, traderIdFallback) : null;
}

export async function submitTraderConsignmentStrict(
  draft: ConsignmentDraft,
  consignmentNumber: string
): Promise<Consignment> {
  const supabase = createSupabaseClient();
  const { data: { user }, error: authErr } = await supabase.auth.getUser();
  if (authErr || !user) throw new Error("Authentication required to submit consignment.");

  const { data: member, error: memErr } = await supabase
    .from("organization_members")
    .select("organization_id")
    .eq("user_id", user.id)
    .eq("status", "active")
    .maybeSingle();

  if (memErr || !member?.organization_id) {
    throw new Error("No active Trader organization membership found for your account.");
  }

  let pkgQuery = supabase
    .from("supply_packages")
    .select("id, project_id, trader_org_id")
    .eq("trader_org_id", member.organization_id)
    .eq("status", "active");

  if (draft.supplyPackageId && /^[0-9a-f-]{36}$/i.test(draft.supplyPackageId)) {
    pkgQuery = pkgQuery.eq("id", draft.supplyPackageId);
  }
  if (draft.projectId && /^[0-9a-f-]{36}$/i.test(draft.projectId)) {
    pkgQuery = pkgQuery.eq("project_id", draft.projectId);
  }

  const { data: pkgs, error: pkgErr } = await pkgQuery;
  if (pkgErr) throw new Error(`Failed to verify supply package: ${pkgErr.message}`);
  if (!pkgs || pkgs.length === 0) {
    throw new Error("No active supply package is assigned to your Trader organization for this project.");
  }
  if (pkgs.length > 1 && !draft.projectId) {
    throw new Error("Multiple active projects found; please select a specific project before submitting.");
  }

  const pkg = pkgs[0];
  const { data: existing } = await supabase
    .from("consignments")
    .select("id")
    .eq("consignment_number", consignmentNumber)
    .maybeSingle();

  let consignmentId = existing?.id as string | undefined;

  if (consignmentId) {
    const { error: updErr } = await supabase
      .from("consignments")
      .update({
        vehicle_number: draft.vehicle?.registrationNumber || null,
        eway_bill_no: draft.ewayBill?.ewayBillNumber || null,
        eway_bill_drive_id: draft.ewayBill?.fileAssetId || null,
        loading_video_drive_id: draft.loadingProof?.videoAssetId || null,
        project_manager_id: draft.projectManagerId || null,
        status: "submitted",
      })
      .eq("id", consignmentId);
    if (updErr) throw new Error(`Failed to update consignment: ${updErr.message}`);
  } else {
    const { data: inserted, error: insErr } = await supabase
      .from("consignments")
      .insert({
        supply_package_id: pkg.id,
        consignment_number: consignmentNumber,
        vehicle_number: draft.vehicle?.registrationNumber || null,
        eway_bill_no: draft.ewayBill?.ewayBillNumber || null,
        eway_bill_drive_id: draft.ewayBill?.fileAssetId || null,
        loading_video_drive_id: draft.loadingProof?.videoAssetId || null,
        project_manager_id: draft.projectManagerId || null,
        status: "submitted",
      })
      .select("id")
      .single();
    if (insErr || !inserted) throw new Error(`Failed to create consignment: ${insErr?.message}`);
    consignmentId = inserted.id as string;
  }

  if (draft.items?.length) {
    const { error: delErr } = await supabase.from("consignment_items").delete().eq("consignment_id", consignmentId);
    if (delErr) throw new Error(`Failed to reset consignment items: ${delErr.message}`);

    const { error: itemErr } = await supabase.from("consignment_items").insert(
      draft.items.map((item) => ({
        consignment_id: consignmentId,
        product_id: /^[0-9a-f-]{36}$/i.test(item.productId) ? item.productId : null,
        item_name: item.productName,
        unit: item.unit || "Nos",
        requested_qty: item.plannedQuantity,
        loaded_qty: item.loadedQuantity ?? 0,
        verified_qty: 0,
      }))
    );
    if (itemErr) throw new Error(`Failed to save consignment items: ${itemErr.message}`);

    // Create real loading_tasks record for warehouse tracking
    const { error: ltErr } = await supabase.from("loading_tasks").insert({
      consignment_id: consignmentId,
      organization_id: member.organization_id,
      title: `Loading & Verification for ${consignmentNumber} (${draft.items.length} items)`,
      status: draft.loadingProof?.videoAssetId ? "loaded" : "pending",
      loaded_qty: draft.items.reduce((sum, i) => sum + (i.loadedQuantity ?? 0), 0),
      drive_file_id: draft.loadingProof?.videoAssetId || null,
    });
    if (ltErr) throw new Error(`Failed to create loading task: ${ltErr.message}`);
  }

  const saved = await getTraderConsignmentById(consignmentId, member.organization_id);
  if (!saved) throw new Error("Consignment saved but could not be reloaded from Supabase.");
  return saved;
}
