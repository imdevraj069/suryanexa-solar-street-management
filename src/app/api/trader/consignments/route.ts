import { NextResponse } from "next/server";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { provisionOrResolveDriver } from "@/lib/supabase/provisionDriver";

const STEP_DEFS = [
  { key: "products", label: "1. Products & Quantities" },
  { key: "shipments", label: "2. Shipments, Vehicles & Drivers" },
  { key: "loading", label: "3. Warehouse Loading & Video" },
  { key: "checklist", label: "4. Pre-Dispatch Photo Checklist" },
  { key: "eway_bill", label: "5. E-Way Bill Upload" },
] as const;

const createConsignmentSchema = z.object({
  supply_package_id: z.string().uuid().optional(),
  project_id: z.string().uuid().optional(),
  project_manager_id: z.string().uuid().optional().nullable(),
  items: z
    .array(
      z.object({
        productId: z.string().optional(),
        productName: z.string().min(1),
        unit: z.string().default("Nos"),
        plannedQuantity: z.number().int().positive(),
      })
    )
    .min(1, "At least one product is required"),
  step_assignments: z.record(z.string(), z.string().uuid().nullable()).optional(),
});

const shipmentInputSchema = z.object({
  id: z.string().uuid().optional().nullable(),
  shipment_number: z.number().int().positive(),
  vehicle_label: z.string().trim().optional().nullable(),
  vehicle_number: z.string().trim().min(2, "Vehicle registration number is required"),
  vehicle_type: z.string().trim().optional().nullable(),
  capacity_tons: z.number().positive().optional().nullable(),
  vehicle_photo_drive_id: z.string().trim().optional().nullable(),
  external_tracking_provider: z.string().trim().optional().nullable(),
  external_tracking_url: z.string().trim().optional().nullable(),
  driver_id: z.string().uuid().optional().nullable(),
  driver_name: z.string().trim().optional().nullable(),
  driver_phone: z.string().trim().optional().nullable(),
  driver_email: z.string().trim().optional().nullable(),
  driver_dl_no: z.string().trim().optional().nullable(),
  driver_dl_expiry: z.string().trim().optional().nullable(),
  driver_dl_photo_drive_id: z.string().trim().optional().nullable(),
  origin_name: z.string().trim().optional().nullable(),
  origin_lat: z.union([z.number(), z.string()]).optional().nullable(),
  origin_lng: z.union([z.number(), z.string()]).optional().nullable(),
  dest_name: z.string().trim().optional().nullable(),
  dest_lat: z.union([z.number(), z.string()]).optional().nullable(),
  dest_lng: z.union([z.number(), z.string()]).optional().nullable(),
  route_checkpoints: z
    .array(
      z.object({
        name: z.string().trim().optional(),
        lat: z.union([z.number(), z.string()]).optional(),
        lng: z.union([z.number(), z.string()]).optional(),
      })
    )
    .optional(),
  allocations: z
    .array(
      z.object({
        consignment_item_id: z.string().uuid(),
        allocated_qty: z.number().int().min(0),
      })
    )
    .min(1, "Each shipment must allocate at least one product"),
});

const patchSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("assign_step"),
    consignment_id: z.string().uuid(),
    step_key: z.enum([
      "products",
      "shipments",
      "loading",
      "checklist",
      "eway_bill",
      "driver",
      "vehicle",
      "loading_video",
    ]),
    assigned_to: z.string().uuid().nullable(),
  }),
  z.object({
    action: z.literal("save_shipments"),
    consignment_id: z.string().uuid(),
    shipments: z.array(shipmentInputSchema).min(1, "At least one shipment is required"),
  }),
  z.object({
    action: z.literal("complete_step"),
    consignment_id: z.string().uuid(),
    step_key: z.enum(["eway_bill", "driver", "vehicle", "loading_video"]),
    step_data: z.record(z.string(), z.unknown()).default({}),
  }),
  z.object({
    action: z.literal("submit_consignment"),
    consignment_id: z.string().uuid(),
  }),
  z.object({
    action: z.literal("save_dispatch_checklist"),
    consignment_id: z.string().uuid(),
    checklist: z
      .array(
        z.object({
          key: z.string().min(1),
          label: z.string().min(1),
          drive_file_id: z.string().min(1),
          image_url: z.string().url(),
          uploaded_at: z.string().optional().nullable(),
          admin_checked: z.boolean().optional(),
        })
      )
      .min(1),
  }),
  z.object({
    action: z.literal("update_items"),
    consignment_id: z.string().uuid(),
    items: z
      .array(
        z.object({
          id: z.string().uuid(),
          item_name: z.string().trim().min(1, "Product name is required"),
          unit: z.string().trim().min(1).default("Nos"),
          requested_qty: z.number().int().positive("Quantity must be greater than 0"),
        })
      )
      .min(1, "At least one product is required"),
  }),
]);

async function getTraderCtx() {
  const supabase = await createClient();
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    return { error: "Authentication required", status: 401 as const };
  }

  const adminClient = createAdminClient();
  const { data: member, error: memErr } = await adminClient
    .from("organization_members")
    .select("organization_id, org_role, status, organizations!inner(type)")
    .eq("user_id", user.id)
    .eq("status", "active")
    .maybeSingle();

  if (memErr) {
    return { error: `Membership lookup failed: ${memErr.message}`, status: 500 as const };
  }
  if (!member) {
    return { error: "No active organization membership found", status: 403 as const };
  }

  return {
    user,
    adminClient,
    organizationId: member.organization_id as string,
    orgRole: member.org_role as "owner" | "manager" | "staff",
  };
}

export async function GET(req: Request) {
  const ctx = await getTraderCtx();
  if ("error" in ctx) {
    return NextResponse.json({ error: ctx.error }, { status: ctx.status });
  }

  const { searchParams } = new URL(req.url);
  const consignmentIdOrNum = searchParams.get("consignmentId");

  const [myStepsRes, myLoadingRes, membersRes, driverRolesRes] = await Promise.all([
    ctx.adminClient
      .from("consignment_steps")
      .select(
        "id, consignment_id, step_key, step_label, status, assigned_to, completed_at, consignments!inner(id, consignment_number, status, supply_packages!inner(trader_org_id, projects(name)))"
      )
      .eq("consignments.supply_packages.trader_org_id", ctx.organizationId)
      .eq("assigned_to", ctx.user.id)
      .neq("status", "completed")
      .order("updated_at", { ascending: false }),
    ctx.adminClient
      .from("loading_tasks")
      .select(
        "id, consignment_id, trip_id, title, status, vehicle_label, assigned_to, consignments!inner(id, consignment_number, status), trips(shipment_number, vehicle_number)"
      )
      .eq("organization_id", ctx.organizationId)
      .eq("assigned_to", ctx.user.id)
      .in("status", ["pending", "in_progress", "recheck_required"])
      .order("created_at", { ascending: false }),
    ctx.adminClient
      .from("organization_members")
      .select("user_id, org_role, profiles(id, full_name, email, phone)")
      .eq("organization_id", ctx.organizationId)
      .eq("status", "active"),
    ctx.adminClient
      .from("user_roles")
      .select("user_id")
      .eq("role", "driver")
      .eq("status", "active"),
  ]);

  const driverIds = (driverRolesRes.data ?? []).map((d) => d.user_id as string);
  const trackingMap = new Map<string, { vehicle_number: string | null }>();
  const driverProfileMap = new Map<
    string,
    { id: string; full_name: string | null; email: string | null; phone: string | null }
  >();
  if (driverIds.length > 0) {
    const [{ data: trRows }, { data: profRows }] = await Promise.all([
      ctx.adminClient
        .from("driver_tracking")
        .select("driver_id, vehicle_number")
        .in("driver_id", driverIds),
      ctx.adminClient
        .from("profiles")
        .select("id, full_name, email, phone")
        .in("id", driverIds),
    ]);
    for (const tr of trRows ?? []) {
      trackingMap.set(tr.driver_id as string, {
        vehicle_number: tr.vehicle_number as string | null,
      });
    }
    for (const p of profRows ?? []) {
      driverProfileMap.set(p.id as string, {
        id: p.id as string,
        full_name: p.full_name as string | null,
        email: p.email as string | null,
        phone: p.phone as string | null,
      });
    }
  }

  const drivers = driverIds.map((id) => ({
    user_id: id,
    profiles: driverProfileMap.get(id) ?? null,
    vehicle_number: trackingMap.get(id)?.vehicle_number ?? null,
  }));

  let consignment = null;
  let steps: unknown[] = [];

  if (consignmentIdOrNum) {
    const isUuid = /^[0-9a-f-]{36}$/i.test(consignmentIdOrNum);
    const q = ctx.adminClient
      .from("consignments")
      .select(
        "*, consignment_items(*), trips(*, trip_item_allocations(*)), loading_tasks(*), eway_bill_documents(*), supply_packages!inner(id, project_id, trader_org_id, projects(id, name, code, dispatch_checklist_config))"
      )
      .eq("supply_packages.trader_org_id", ctx.organizationId);

    const { data: cRow } = isUuid
      ? await q.eq("id", consignmentIdOrNum).maybeSingle()
      : await q.eq("consignment_number", consignmentIdOrNum).maybeSingle();

    if (cRow) {
      consignment = cRow;
      const { data: sRows } = await ctx.adminClient
        .from("consignment_steps")
        .select("*")
        .eq("consignment_id", cRow.id);

      // Auto-complete Step 4 (checklist) when project has 0 mandatory checklist items
      const projCfgForStep = (
        cRow as {
          supply_packages?: {
            projects?: {
              dispatch_checklist_config?: Array<{ key: string; required?: boolean }> | null;
            } | null;
          } | null;
        }
      )?.supply_packages?.projects?.dispatch_checklist_config;
      const reqKeysForStep = Array.isArray(projCfgForStep)
        ? projCfgForStep.filter((i) => i?.required === true).map((i) => i.key)
        : [];
      const currentRows = [...(sRows ?? [])];
      const clStep = currentRows.find((s) => String(s.step_key) === "checklist");
      if (reqKeysForStep.length === 0 && clStep && clStep.status !== "completed") {
        const nowIso = new Date().toISOString();
        await ctx.adminClient.from("consignment_steps").upsert(
          {
            consignment_id: cRow.id,
            step_key: "checklist",
            step_label: "4. Pre-Dispatch Photo Checklist",
            status: "completed",
            completed_by: ctx.user.id,
            completed_at: nowIso,
            updated_at: nowIso,
          },
          { onConflict: "consignment_id,step_key" }
        );
        clStep.status = "completed";
        clStep.completed_at = nowIso;
      }

      const STEP_ORDER: Record<string, number> = {
        products: 1,
        shipments: 2,
        loading: 3,
        checklist: 4,
        eway_bill: 5,
        driver: 6,
        vehicle: 7,
        loading_video: 8,
      };
      steps = currentRows.sort(
        (a, b) => (STEP_ORDER[String(a.step_key)] ?? 99) - (STEP_ORDER[String(b.step_key)] ?? 99)
      );
    }
  }

  return NextResponse.json({
    currentUserId: ctx.user.id,
    orgRole: ctx.orgRole,
    mySteps: myStepsRes.data ?? [],
    myLoadingTasks: myLoadingRes.data ?? [],
    members: membersRes.data ?? [],
    drivers,
    consignment,
    steps,
  });
}

export async function POST(req: Request) {
  const ctx = await getTraderCtx();
  if ("error" in ctx) {
    return NextResponse.json({ error: ctx.error }, { status: ctx.status });
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const parsed = createConsignmentSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid payload" },
      { status: 400 }
    );
  }

  const data = parsed.data;
  let pkgQuery = ctx.adminClient
    .from("supply_packages")
    .select("id, project_id")
    .eq("trader_org_id", ctx.organizationId)
    .eq("status", "active");

  if (data.supply_package_id) {
    pkgQuery = pkgQuery.eq("id", data.supply_package_id);
  } else if (data.project_id) {
    pkgQuery = pkgQuery.eq("project_id", data.project_id);
  }

  const { data: pkgs, error: pkgErr } = await pkgQuery;
  if (pkgErr || !pkgs || pkgs.length === 0) {
    return NextResponse.json(
      { error: "No active supply package found for your Trader organization" },
      { status: 400 }
    );
  }
  if (pkgs.length > 1 && !data.supply_package_id && !data.project_id) {
    return NextResponse.json(
      { error: "Multiple active projects found; please select a target project" },
      { status: 400 }
    );
  }

  const pkg = pkgs[0];
  const consignmentNumber = `CN-${new Date().getFullYear()}-${Math.floor(
    1000 + Math.random() * 9000
  )}`;

  const { data: inserted, error: insErr } = await ctx.adminClient
    .from("consignments")
    .insert({
      supply_package_id: pkg.id,
      consignment_number: consignmentNumber,
      project_manager_id: data.project_manager_id || null,
      status: "in_progress",
      draft_payload: {
        projectId: pkg.project_id,
        supplyPackageId: pkg.id,
        projectManagerId: data.project_manager_id || undefined,
        currentStep: 2,
      },
    })
    .select("id")
    .single();

  if (insErr || !inserted) {
    return NextResponse.json({ error: insErr?.message ?? "Insert failed" }, { status: 500 });
  }

  const consignmentId = inserted.id as string;

  const { data: insertedItems, error: itemsErr } = await ctx.adminClient
    .from("consignment_items")
    .insert(
      data.items.map((item) => ({
        consignment_id: consignmentId,
        product_id: item.productId && /^[0-9a-f-]{36}$/i.test(item.productId) ? item.productId : null,
        item_name: item.productName,
        unit: item.unit || "Nos",
        requested_qty: item.plannedQuantity,
        loaded_qty: 0,
        verified_qty: 0,
      }))
    )
    .select("id, item_name, requested_qty");

  if (itemsErr || !insertedItems) {
    await ctx.adminClient.from("consignments").delete().eq("id", consignmentId);
    return NextResponse.json({ error: itemsErr?.message ?? "Item insert failed" }, { status: 500 });
  }

  const now = new Date().toISOString();
  const { error: stepsErr } = await ctx.adminClient.from("consignment_steps").insert(
    STEP_DEFS.map((s) => ({
      consignment_id: consignmentId,
      step_key: s.key,
      step_label: s.label,
      status: s.key === "products" ? "completed" : "pending",
      assigned_to: data.step_assignments?.[s.key] || null,
      completed_by: s.key === "products" ? ctx.user.id : null,
      completed_at: s.key === "products" ? now : null,
      step_data: s.key === "products" ? { items: data.items } : {},
      updated_at: now,
    }))
  );

  if (stepsErr) {
    await ctx.adminClient.from("consignments").delete().eq("id", consignmentId);
    return NextResponse.json({ error: stepsErr.message }, { status: 500 });
  }

  // Seed default Shipment #1 (100% items allocated) + initial loading task
  const { data: defaultTrip } = await ctx.adminClient
    .from("trips")
    .insert({
      consignment_id: consignmentId,
      shipment_number: 1,
      vehicle_label: "Shipment #1",
      vehicle_number: "PENDING-1",
      status: "planned",
    })
    .select("id")
    .single();

  if (defaultTrip) {
    await ctx.adminClient.from("trip_item_allocations").insert(
      insertedItems.map((it) => ({
        trip_id: defaultTrip.id,
        consignment_item_id: it.id,
        allocated_qty: it.requested_qty,
        loaded_qty: 0,
      }))
    );

    await ctx.adminClient.from("loading_tasks").insert({
      consignment_id: consignmentId,
      organization_id: ctx.organizationId,
      trip_id: defaultTrip.id,
      vehicle_label: "Shipment #1",
      title: `Load Shipment #1 (${consignmentNumber})`,
      status: "pending",
      assigned_to: data.step_assignments?.loading || null,
    });
  }

  return NextResponse.json({
    success: true,
    consignment_id: consignmentId,
    consignment_number: consignmentNumber,
  });
}

export async function PATCH(req: Request) {
  const ctx = await getTraderCtx();
  if ("error" in ctx) {
    return NextResponse.json({ error: ctx.error }, { status: ctx.status });
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const parsed = patchSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid payload" },
      { status: 400 }
    );
  }

  const data = parsed.data;
  const { data: consRow } = await ctx.adminClient
    .from("consignments")
    .select(
      "id, consignment_number, status, project_manager_id, draft_payload, consignment_items(id, item_name, requested_qty, loaded_qty), supply_packages!inner(id, project_id, trader_org_id)"
    )
    .eq("id", data.consignment_id)
    .maybeSingle();

  const sp = consRow?.supply_packages
    ? Array.isArray(consRow.supply_packages)
      ? consRow.supply_packages[0]
      : consRow.supply_packages
    : null;

  if (!consRow || !sp || sp.trader_org_id !== ctx.organizationId) {
    return NextResponse.json({ error: "Consignment not found" }, { status: 404 });
  }

  const now = new Date().toISOString();

  if (data.action === "save_dispatch_checklist") {
    if (!["in_progress", "resubmission_requested"].includes(String(consRow.status))) {
      return NextResponse.json(
        { error: "Checklist photos can only be updated while consignment is in progress." },
        { status: 400 }
      );
    }

    const enriched = data.checklist.map((item) => ({
      ...item,
      uploaded_by: ctx.user.id,
      uploaded_at: item.uploaded_at || now,
      admin_checked: false,
    }));

    const { error: clErr } = await ctx.adminClient
      .from("consignments")
      .update({ dispatch_checklist: enriched, updated_at: now })
      .eq("id", data.consignment_id);

    if (clErr) return NextResponse.json({ error: clErr.message }, { status: 500 });

    // Read project-specific checklist config dynamically (default: [] — blank & NOT mandatory)
    const { data: projMeta } = await ctx.adminClient
      .from("consignments")
      .select("supply_packages(projects(dispatch_checklist_config))")
      .eq("id", data.consignment_id)
      .maybeSingle();
    const cfgRaw = (
      projMeta as {
        supply_packages?: {
          projects?: {
            dispatch_checklist_config?: Array<{ key: string; required?: boolean }> | null;
          } | null;
        } | null;
      } | null
    )?.supply_packages?.projects?.dispatch_checklist_config;
    const requiredKeys = Array.isArray(cfgRaw)
      ? cfgRaw.filter((i) => i?.required === true).map((i) => i.key)
      : [];
    const allUploaded =
      requiredKeys.length === 0 ||
      requiredKeys.every((k) =>
        enriched.some((item) => item.key === k && item.drive_file_id)
      );
    await ctx.adminClient.from("consignment_steps").upsert(
      {
        consignment_id: data.consignment_id,
        step_key: "checklist",
        step_label: "4. Pre-Dispatch Photo Checklist",
        status: allUploaded ? "completed" : "in_progress",
        completed_by: allUploaded ? ctx.user.id : null,
        completed_at: allUploaded ? now : null,
        updated_at: now,
      },
      { onConflict: "consignment_id,step_key" }
    );

    return NextResponse.json({ success: true });
  }

  if (data.action === "update_items") {
    if (!["in_progress", "resubmission_requested"].includes(String(consRow.status))) {
      return NextResponse.json(
        { error: "Products can only be edited while consignment is in progress." },
        { status: 400 }
      );
    }

    for (const item of data.items) {
      const { error: upErr } = await ctx.adminClient
        .from("consignment_items")
        .update({
          item_name: item.item_name,
          unit: item.unit,
          requested_qty: item.requested_qty,
        })
        .eq("id", item.id)
        .eq("consignment_id", data.consignment_id);

      if (upErr) {
        return NextResponse.json({ error: upErr.message }, { status: 500 });
      }
    }

    await ctx.adminClient
      .from("consignment_steps")
      .update({ updated_at: now })
      .eq("consignment_id", data.consignment_id)
      .eq("step_key", "products");

    return NextResponse.json({ success: true });
  }

  if (data.action === "assign_step") {
    if (
      ctx.orgRole !== "owner" &&
      ctx.orgRole !== "manager" &&
      consRow.project_manager_id !== ctx.user.id
    ) {
      return NextResponse.json(
        { error: "Only Trader Owner or Project Manager can assign steps" },
        { status: 403 }
      );
    }

    const { error } = await ctx.adminClient
      .from("consignment_steps")
      .update({ assigned_to: data.assigned_to, updated_at: now })
      .eq("consignment_id", data.consignment_id)
      .eq("step_key", data.step_key);

    if (error) return NextResponse.json({ error: error.message }, { status: 500 });

    if (data.step_key === "loading" && data.assigned_to) {
      await ctx.adminClient
        .from("loading_tasks")
        .update({ assigned_to: data.assigned_to, updated_at: now })
        .eq("consignment_id", data.consignment_id)
        .is("assigned_to", null)
        .eq("status", "pending");
    }

    return NextResponse.json({ success: true });
  }

  if (data.action === "save_shipments") {
    const items = (consRow.consignment_items ?? []) as Array<{
      id: string;
      item_name: string;
      requested_qty: number;
    }>;

    // 1. Validate total allocated quantity matches requested_qty 100% per item
    const allocTotals = new Map<string, number>();
    for (const sh of data.shipments) {
      const hasPositive = sh.allocations.some((a) => a.allocated_qty > 0);
      if (!hasPositive) {
        return NextResponse.json(
          { error: `Shipment #${sh.shipment_number} must allocate at least one product (> 0)` },
          { status: 400 }
        );
      }
      if (!sh.driver_id && !(sh.driver_name && sh.driver_name.trim().length >= 2)) {
        return NextResponse.json(
          { error: `Shipment #${sh.shipment_number} requires a selected or new Driver` },
          { status: 400 }
        );
      }
      if (
        sh.external_tracking_url &&
        sh.external_tracking_url.trim().length > 0 &&
        !/^https:\/\//i.test(sh.external_tracking_url.trim())
      ) {
        return NextResponse.json(
          { error: `Shipment #${sh.shipment_number} external tracking URL must start with https://` },
          { status: 400 }
        );
      }
      for (const a of sh.allocations) {
        allocTotals.set(
          a.consignment_item_id,
          (allocTotals.get(a.consignment_item_id) ?? 0) + a.allocated_qty
        );
      }
    }

    for (const it of items) {
      const totalAlloc = allocTotals.get(it.id) ?? 0;
      if (totalAlloc !== it.requested_qty) {
        return NextResponse.json(
          {
            error: `Item "${it.item_name}" has ${totalAlloc} allocated across shipments, but ${it.requested_qty} is requested. Allocate 100% of every product.`,
          },
          { status: 400 }
        );
      }
    }

    // 2. Fetch existing planned trips to reconcile safely
    const { data: existingTrips } = await ctx.adminClient
      .from("trips")
      .select("id, status")
      .eq("consignment_id", data.consignment_id)
      .eq("status", "planned");

    const existingIds = new Set((existingTrips ?? []).map((t) => t.id as string));
    const keptIds = new Set<string>();
    const savedTripSummaries: Array<{
      id: string;
      shipment_number: number;
      vehicle_number: string;
      driver_id: string;
    }> = [];

    // Resolve and provision drivers cleanly (deduping identical new driver names in the same payload)
    const resolvedDriverByKey = new Map<string, string>();

    for (const sh of [...data.shipments].sort((a, b) => a.shipment_number - b.shipment_number)) {
      let driverId = sh.driver_id || null;
      const vehReg = sh.vehicle_number.trim().toUpperCase();

      if (!driverId && sh.driver_name) {
        const key = `${sh.driver_name.trim().toLowerCase()}|${(sh.driver_phone || "").trim()}|${(sh.driver_email || "").trim().toLowerCase()}`;
        if (resolvedDriverByKey.has(key)) {
          driverId = resolvedDriverByKey.get(key)!;
        } else {
          const prov = await provisionOrResolveDriver({
            adminClient: ctx.adminClient,
            organizationId: ctx.organizationId,
            name: sh.driver_name.trim(),
            phone: sh.driver_phone?.trim() || null,
            email: sh.driver_email?.trim() || null,
            vehicleNumber: vehReg,
          });
          driverId = prov.driverId;
          resolvedDriverByKey.set(key, driverId);
        }
      }

      if (!driverId) {
        return NextResponse.json(
          { error: `Could not resolve driver for Shipment #${sh.shipment_number}` },
          { status: 400 }
        );
      }

      const label = sh.vehicle_label?.trim() || `Shipment #${sh.shipment_number}`;
      const tripPatch = {
        consignment_id: data.consignment_id,
        shipment_number: sh.shipment_number,
        vehicle_label: label,
        vehicle_number: vehReg,
        vehicle_type: sh.vehicle_type?.trim() || "Mini Truck",
        capacity_tons: sh.capacity_tons ?? null,
        vehicle_photo_drive_id: sh.vehicle_photo_drive_id?.trim() || null,
        external_tracking_provider: sh.external_tracking_provider?.trim() || null,
        external_tracking_url: sh.external_tracking_url?.trim() || null,
        driver_id: driverId,
        driver_dl_no: sh.driver_dl_no?.trim().toUpperCase() || null,
        driver_dl_expiry: sh.driver_dl_expiry?.trim() || null,
        driver_dl_photo_drive_id: sh.driver_dl_photo_drive_id?.trim() || null,
        status: "planned",
        updated_at: now,
      };

      let tripId: string;
      if (sh.id && existingIds.has(sh.id)) {
        const { error: updErr } = await ctx.adminClient
          .from("trips")
          .update(tripPatch)
          .eq("id", sh.id);
        if (updErr) {
          return NextResponse.json({ error: updErr.message }, { status: 400 });
        }
        tripId = sh.id;
        keptIds.add(tripId);
      } else {
        const { data: insTrip, error: insTripErr } = await ctx.adminClient
          .from("trips")
          .insert(tripPatch)
          .select("id")
          .single();
        if (insTripErr || !insTrip) {
          return NextResponse.json(
            { error: insTripErr?.message ?? "Failed to save shipment" },
            { status: 400 }
          );
        }
        tripId = insTrip.id as string;
        keptIds.add(tripId);
      }

      // Sync trip_item_allocations for this trip
      await ctx.adminClient.from("trip_item_allocations").delete().eq("trip_id", tripId);
      const positiveAllocs = sh.allocations.filter((a) => a.allocated_qty > 0);
      const { error: allocErr } = await ctx.adminClient
        .from("trip_item_allocations")
        .insert(
          positiveAllocs.map((a) => ({
            trip_id: tripId,
            consignment_item_id: a.consignment_item_id,
            allocated_qty: a.allocated_qty,
            loaded_qty: 0,
          }))
        );
      if (allocErr) {
        return NextResponse.json({ error: allocErr.message }, { status: 400 });
      }

      // Sync optional route checkpoints (Origin -> Checkpoints -> Destination)
      const oLat = sh.origin_lat != null && String(sh.origin_lat).trim() !== "" ? Number(sh.origin_lat) : null;
      const oLng = sh.origin_lng != null && String(sh.origin_lng).trim() !== "" ? Number(sh.origin_lng) : null;
      const dLat = sh.dest_lat != null && String(sh.dest_lat).trim() !== "" ? Number(sh.dest_lat) : null;
      const dLng = sh.dest_lng != null && String(sh.dest_lng).trim() !== "" ? Number(sh.dest_lng) : null;
      const cpRows: Array<{
        driver_id: string | null;
        trip_id: string;
        name: string;
        latitude: number;
        longitude: number;
        sequence_order: number;
        is_origin: boolean;
        is_destination: boolean;
        is_crossed: boolean;
      }> = [];
      let seq = 1;
      if (oLat != null && oLng != null && Number.isFinite(oLat) && Number.isFinite(oLng)) {
        cpRows.push({
          driver_id: driverId,
          trip_id: tripId,
          name: sh.origin_name?.trim() || "Origin",
          latitude: oLat,
          longitude: oLng,
          sequence_order: seq++,
          is_origin: true,
          is_destination: false,
          is_crossed: false,
        });
      }
      for (const cp of sh.route_checkpoints ?? []) {
        const cLat = cp.lat != null && String(cp.lat).trim() !== "" ? Number(cp.lat) : null;
        const cLng = cp.lng != null && String(cp.lng).trim() !== "" ? Number(cp.lng) : null;
        if (cLat != null && cLng != null && Number.isFinite(cLat) && Number.isFinite(cLng)) {
          cpRows.push({
            driver_id: driverId,
            trip_id: tripId,
            name: cp.name?.trim() || `Checkpoint #${seq}`,
            latitude: cLat,
            longitude: cLng,
            sequence_order: seq++,
            is_origin: false,
            is_destination: false,
            is_crossed: false,
          });
        }
      }
      if (dLat != null && dLng != null && Number.isFinite(dLat) && Number.isFinite(dLng)) {
        cpRows.push({
          driver_id: driverId,
          trip_id: tripId,
          name: sh.dest_name?.trim() || "Destination",
          latitude: dLat,
          longitude: dLng,
          sequence_order: seq++,
          is_origin: false,
          is_destination: true,
          is_crossed: false,
        });
      }
      if (cpRows.length > 0 && driverId) {
        await ctx.adminClient.from("driver_checkpoints").delete().eq("trip_id", tripId);
        await ctx.adminClient.from("driver_checkpoints").insert(cpRows);
      }

      // Ensure at least one loading_task exists for this shipment
      const { data: existingTasks } = await ctx.adminClient
        .from("loading_tasks")
        .select("id")
        .eq("trip_id", tripId);

      if (!existingTasks || existingTasks.length === 0) {
        await ctx.adminClient.from("loading_tasks").insert({
          consignment_id: data.consignment_id,
          organization_id: ctx.organizationId,
          trip_id: tripId,
          vehicle_label: `${label} (${vehReg})`,
          title: `Load ${label} · ${vehReg}`,
          status: "pending",
        });
      } else {
        await ctx.adminClient
          .from("loading_tasks")
          .update({ vehicle_label: `${label} (${vehReg})`, updated_at: now })
          .eq("trip_id", tripId);
      }

      savedTripSummaries.push({
        id: tripId,
        shipment_number: sh.shipment_number,
        vehicle_number: vehReg,
        driver_id: driverId,
      });
    }

    // Delete any removed planned shipments
    const toRemove = [...existingIds].filter((id) => !keptIds.has(id));
    if (toRemove.length > 0) {
      await ctx.adminClient.from("loading_tasks").delete().in("trip_id", toRemove);
      await ctx.adminClient.from("trips").delete().in("id", toRemove).eq("status", "planned");
    }

    // Mark shipments step completed and mirror primary vehicle/driver onto consignment summary
    const primary = savedTripSummaries[0];
    await Promise.all([
      ctx.adminClient
        .from("consignments")
        .update({
          vehicle_number: primary?.vehicle_number ?? null,
          driver_id: primary?.driver_id ?? null,
          updated_at: now,
        })
        .eq("id", data.consignment_id),
      ctx.adminClient
        .from("consignment_steps")
        .update({
          status: "completed",
          completed_by: ctx.user.id,
          completed_at: now,
          step_data: { shipmentCount: savedTripSummaries.length, shipments: savedTripSummaries },
          updated_at: now,
        })
        .eq("consignment_id", data.consignment_id)
        .eq("step_key", "shipments"),
    ]);

    return NextResponse.json({ success: true, shipments: savedTripSummaries });
  }

  if (data.action === "complete_step") {
    const prevPayload = (consRow.draft_payload as Record<string, unknown> | null) ?? {};
    const consPatch: Record<string, unknown> = { updated_at: now };

    if (data.step_key === "eway_bill") {
      const ewayBills = Array.isArray(data.step_data.ewayBills)
        ? (data.step_data.ewayBills as Array<Record<string, unknown>>)
        : [data.step_data];

      const primaryDoc = ewayBills[0] ?? {};
      consPatch.eway_bill_no = primaryDoc.ewayBillNumber || null;
      consPatch.eway_bill_drive_id = primaryDoc.fileAssetId || null;
      consPatch.draft_payload = { ...prevPayload, ewayBill: primaryDoc, ewayBills };

      // Upsert into eway_bill_documents cleanly
      await ctx.adminClient
        .from("eway_bill_documents")
        .delete()
        .eq("consignment_id", data.consignment_id);

      const docsToInsert = ewayBills
        .filter((d) => Boolean(d.fileAssetId) || Boolean(d.ewayBillNumber))
        .map((d) => ({
          project_id: sp.project_id as string,
          consignment_id: data.consignment_id,
          trip_id: d.tripId ? String(d.tripId) : null,
          organization_id: ctx.organizationId,
          document_number: String(d.ewayBillNumber || ""),
          drive_file_id: String(d.fileAssetId || ""),
          file_name: String(d.fileName || `eway-${d.ewayBillNumber || "doc"}.pdf`),
          uploaded_by: ctx.user.id,
        }));

      if (docsToInsert.length > 0) {
        await ctx.adminClient.from("eway_bill_documents").insert(docsToInsert);
      }
    } else if (data.step_key === "driver") {
      const drvName = String(data.step_data.name || "").trim();
      const drvPhone = data.step_data.phone ? String(data.step_data.phone).trim() : null;
      const drvEmail = data.step_data.email ? String(data.step_data.email).trim() : null;
      if (drvName) {
        const provisioned = await provisionOrResolveDriver({
          adminClient: ctx.adminClient,
          organizationId: ctx.organizationId,
          name: drvName,
          phone: drvPhone,
          email: drvEmail,
        });
        consPatch.driver_id = provisioned.driverId;
      }
      consPatch.draft_payload = { ...prevPayload, driver: data.step_data };
    } else if (data.step_key === "vehicle") {
      consPatch.vehicle_number = data.step_data.registrationNumber || null;
      consPatch.draft_payload = { ...prevPayload, vehicle: data.step_data };
    } else if (data.step_key === "loading_video") {
      consPatch.loading_video_drive_id = data.step_data.videoAssetId || null;
      consPatch.draft_payload = { ...prevPayload, loadingProof: data.step_data };
    }

    const { error: stepErr } = await ctx.adminClient
      .from("consignment_steps")
      .update({
        status: "completed",
        completed_by: ctx.user.id,
        completed_at: now,
        step_data: data.step_data,
        updated_at: now,
      })
      .eq("consignment_id", data.consignment_id)
      .eq("step_key", data.step_key);

    if (stepErr) return NextResponse.json({ error: stepErr.message }, { status: 500 });

    await ctx.adminClient.from("consignments").update(consPatch).eq("id", data.consignment_id);

    return NextResponse.json({ success: true });
  }

  // submit_consignment — verify all steps completed & loaded items > 0
  const { data: stepRows } = await ctx.adminClient
    .from("consignment_steps")
    .select("step_key, status")
    .eq("consignment_id", data.consignment_id);

  const incomplete = (stepRows ?? []).filter((s) => s.status !== "completed");
  if (incomplete.length > 0) {
    return NextResponse.json(
      { error: `Complete all steps before submitting (pending: ${incomplete.map((s) => s.step_key).join(", ")})` },
      { status: 400 }
    );
  }

  const totalLoaded = ((consRow.consignment_items ?? []) as Array<{ loaded_qty: number | null }>).reduce(
    (sum, it) => sum + Number(it.loaded_qty ?? 0),
    0
  );
  if (totalLoaded <= 0) {
    return NextResponse.json(
      { error: "At least one item must have loaded quantity > 0 before submitting" },
      { status: 400 }
    );
  }

  // Enforce only project-configured mandatory pre-dispatch checklist photos (default: [] — none required)
  const { data: clRow } = await ctx.adminClient
    .from("consignments")
    .select("dispatch_checklist, supply_packages(projects(dispatch_checklist_config))")
    .eq("id", data.consignment_id)
    .maybeSingle();

  const submitCfgRaw = (
    clRow as {
      supply_packages?: {
        projects?: {
          dispatch_checklist_config?: Array<{ key: string; required?: boolean }> | null;
        } | null;
      } | null;
    } | null
  )?.supply_packages?.projects?.dispatch_checklist_config;
  const requiredChecklistKeys = Array.isArray(submitCfgRaw)
    ? submitCfgRaw.filter((i) => i?.required === true).map((i) => i.key)
    : [];

  const savedChecklist = Array.isArray(clRow?.dispatch_checklist)
    ? (clRow.dispatch_checklist as Array<{ key?: string; drive_file_id?: string }>)
    : [];
  const missingPhotos = requiredChecklistKeys.filter(
    (k) => !savedChecklist.some((c) => c?.key === k && c?.drive_file_id)
  );
  if (missingPhotos.length > 0) {
    return NextResponse.json(
      {
        error: `Upload all mandatory pre-dispatch checklist photos before submitting (missing: ${missingPhotos.length}).`,
      },
      { status: 400 }
    );
  }

  const { error: subErr } = await ctx.adminClient
    .from("consignments")
    .update({ status: "submitted", updated_at: now })
    .eq("id", data.consignment_id);

  if (subErr) return NextResponse.json({ error: subErr.message }, { status: 500 });
  return NextResponse.json({ success: true });
}
