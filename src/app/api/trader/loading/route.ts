import { NextResponse } from "next/server";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";

const assignPmSchema = z.object({
  action: z.literal("assign_pm"),
  consignment_id: z.string().uuid(),
  project_manager_id: z.string().uuid().nullable(),
});

const createVehicleSplitSchema = z.object({
  action: z.literal("create_vehicle_split"),
  consignment_id: z.string().uuid(),
  vehicle_label: z.string().trim().min(1, "Vehicle label is required"),
  vehicle_number: z.string().trim().min(1, "Vehicle number or placeholder is required"),
  allocations: z
    .array(
      z.object({
        consignment_item_id: z.string().uuid(),
        allocated_qty: z.number().int().positive("Allocated quantity must be > 0"),
      })
    )
    .min(1, "At least one item allocation is required"),
});

const createLoadingTaskSchema = z.object({
  action: z.literal("create_loading_task"),
  consignment_id: z.string().uuid(),
  assigned_to: z.string().uuid(),
  trip_id: z.string().uuid().optional().nullable(),
  vehicle_label: z.string().trim().optional().nullable(),
  consignment_item_id: z.string().uuid().optional().nullable(),
  title: z.string().trim().min(2, "Task title is required"),
});

const submitEmployeeLoadingSchema = z.object({
  action: z.literal("submit_employee_loading"),
  task_id: z.string().uuid(),
  loaded_qty: z.number().int().min(0),
  drive_file_id: z.string().trim().optional().nullable(),
  remarks: z.string().trim().optional().nullable(),
});

const rpcConsignmentSchema = z.object({
  action: z.enum(["pm_submit_loading", "trader_approve_loading"]),
  consignment_id: z.string().uuid(),
});

const postSchema = z.union([
  assignPmSchema,
  createVehicleSplitSchema,
  createLoadingTaskSchema,
  submitEmployeeLoadingSchema,
  rpcConsignmentSchema,
]);

async function getTraderContext() {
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
    .select("organization_id, org_role, status, organizations!inner(id, name, type)")
    .eq("user_id", user.id)
    .eq("status", "active")
    .maybeSingle();

  if (memErr || !member) {
    return { error: "Active organization membership required", status: 403 as const };
  }

  const org = Array.isArray(member.organizations)
    ? member.organizations[0]
    : member.organizations;

  if (!org || org.type !== "trader") {
    return { error: "Trader organization membership required", status: 403 as const };
  }

  return {
    user,
    supabase,
    adminClient,
    organizationId: member.organization_id as string,
    orgRole: member.org_role as "owner" | "manager" | "staff",
  };
}

export async function GET() {
  const ctx = await getTraderContext();
  if ("error" in ctx) {
    return NextResponse.json({ error: ctx.error }, { status: ctx.status });
  }

  const { adminClient, organizationId, orgRole, user } = ctx;

  const [consignmentsRes, membersRes] = await Promise.all([
    adminClient
      .from("consignments")
      .select(
        `
        id, consignment_number, status, vehicle_number, project_manager_id, trader_approved_by, trader_approved_at, created_at,
        supply_packages!inner(id, project_id, trader_org_id, projects(id, name, code)),
        consignment_items(id, item_name, unit, requested_qty, loaded_qty),
        trips(id, vehicle_number, vehicle_label, status, driver_id, trip_item_allocations(id, consignment_item_id, allocated_qty, loaded_qty)),
        loading_tasks(id, consignment_id, assigned_to, title, status, loaded_qty, drive_file_id, remarks, vehicle_label, trip_id, consignment_item_id, verified_by, verified_at, created_at)
      `
      )
      .eq("supply_packages.trader_org_id", organizationId)
      .order("created_at", { ascending: false }),
    adminClient
      .from("organization_members")
      .select("user_id, org_role, status, profiles(id, full_name, email)")
      .eq("organization_id", organizationId)
      .eq("status", "active"),
  ]);

  if (consignmentsRes.error) {
    return NextResponse.json({ error: consignmentsRes.error.message }, { status: 500 });
  }
  if (membersRes.error) {
    return NextResponse.json({ error: membersRes.error.message }, { status: 500 });
  }

  return NextResponse.json({
    currentUserId: user.id,
    orgRole,
    organizationId,
    consignments: consignmentsRes.data ?? [],
    members: membersRes.data ?? [],
  });
}

export async function POST(req: Request) {
  const ctx = await getTraderContext();
  if ("error" in ctx) {
    return NextResponse.json({ error: ctx.error }, { status: ctx.status });
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const parsed = postSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid payload" },
      { status: 400 }
    );
  }

  const { user, supabase, adminClient, organizationId, orgRole } = ctx;
  const data = parsed.data;

  // Verify consignment belongs to caller's Trader org
  const verifyConsignmentOwnership = async (consignmentId: string) => {
    const { data: row, error } = await adminClient
      .from("consignments")
      .select("id, project_manager_id, supply_packages!inner(trader_org_id)")
      .eq("id", consignmentId)
      .maybeSingle();
    if (error || !row) return null;
    const sp = Array.isArray(row.supply_packages)
      ? row.supply_packages[0]
      : row.supply_packages;
    if (!sp || sp.trader_org_id !== organizationId) return null;
    return row;
  };

  if (data.action === "assign_pm") {
    if (orgRole !== "owner") {
      return NextResponse.json({ error: "Only Trader Owner can assign a Project Manager" }, { status: 403 });
    }
    const owned = await verifyConsignmentOwnership(data.consignment_id);
    if (!owned) {
      return NextResponse.json({ error: "Consignment not found in your organization" }, { status: 404 });
    }
    const { error } = await adminClient
      .from("consignments")
      .update({ project_manager_id: data.project_manager_id, updated_at: new Date().toISOString() })
      .eq("id", data.consignment_id);
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    return NextResponse.json({ success: true });
  }

  if (data.action === "create_vehicle_split") {
    const owned = await verifyConsignmentOwnership(data.consignment_id);
    if (!owned) {
      return NextResponse.json({ error: "Consignment not found in your organization" }, { status: 404 });
    }
    if (orgRole !== "owner" && orgRole !== "manager" && owned.project_manager_id !== user.id) {
      return NextResponse.json({ error: "Only PM or Trader Owner can split vehicle allocations" }, { status: 403 });
    }

    const { data: trip, error: tripErr } = await adminClient
      .from("trips")
      .insert({
        consignment_id: data.consignment_id,
        vehicle_label: data.vehicle_label,
        vehicle_number: data.vehicle_number,
        status: "planned",
      })
      .select("id")
      .single();

    if (tripErr || !trip) {
      return NextResponse.json({ error: tripErr?.message ?? "Failed to create vehicle split" }, { status: 400 });
    }

    const { error: allocErr } = await adminClient.from("trip_item_allocations").insert(
      data.allocations.map((a) => ({
        trip_id: trip.id,
        consignment_item_id: a.consignment_item_id,
        allocated_qty: a.allocated_qty,
      }))
    );

    if (allocErr) {
      await adminClient.from("trips").delete().eq("id", trip.id);
      return NextResponse.json({ error: allocErr.message }, { status: 400 });
    }

    return NextResponse.json({ success: true, trip_id: trip.id });
  }

  if (data.action === "create_loading_task") {
    const owned = await verifyConsignmentOwnership(data.consignment_id);
    if (!owned) {
      return NextResponse.json({ error: "Consignment not found in your organization" }, { status: 404 });
    }
    if (orgRole !== "owner" && orgRole !== "manager" && owned.project_manager_id !== user.id) {
      return NextResponse.json({ error: "Only PM or Trader Owner can delegate loading tasks" }, { status: 403 });
    }

    const { data: inserted, error: ltErr } = await adminClient
      .from("loading_tasks")
      .insert({
        consignment_id: data.consignment_id,
        organization_id: organizationId,
        assigned_to: data.assigned_to,
        trip_id: data.trip_id || null,
        vehicle_label: data.vehicle_label || null,
        consignment_item_id: data.consignment_item_id || null,
        title: data.title,
        status: "pending",
      })
      .select("id")
      .single();

    if (ltErr || !inserted) {
      return NextResponse.json({ error: ltErr?.message ?? "Failed to create loading task" }, { status: 400 });
    }

    return NextResponse.json({ success: true, task_id: inserted.id });
  }

  if (data.action === "submit_employee_loading") {
    const { data: task, error: taskErr } = await adminClient
      .from("loading_tasks")
      .select("id, organization_id, assigned_to, trip_id, consignment_item_id")
      .eq("id", data.task_id)
      .maybeSingle();

    if (taskErr || !task || task.organization_id !== organizationId) {
      return NextResponse.json({ error: "Loading task not found" }, { status: 404 });
    }

    if (orgRole === "staff" && task.assigned_to && task.assigned_to !== user.id) {
      return NextResponse.json({ error: "You can only submit loading tasks assigned to you" }, { status: 403 });
    }

    const { error: updErr } = await adminClient
      .from("loading_tasks")
      .update({
        loaded_qty: data.loaded_qty,
        drive_file_id: data.drive_file_id || null,
        remarks: data.remarks || null,
        status: "loaded",
        updated_at: new Date().toISOString(),
      })
      .eq("id", data.task_id);

    if (updErr) {
      return NextResponse.json({ error: updErr.message }, { status: 500 });
    }

    if (task.trip_id && task.consignment_item_id) {
      await adminClient
        .from("trip_item_allocations")
        .update({
          loaded_qty: data.loaded_qty,
          loaded_by: user.id,
          loaded_at: new Date().toISOString(),
        })
        .eq("trip_id", task.trip_id)
        .eq("consignment_item_id", task.consignment_item_id);
    }

    return NextResponse.json({ success: true });
  }

  if (data.action === "pm_submit_loading") {
    const { data: rpcRes, error: rpcErr } = await supabase.rpc("pm_submit_consignment_loading", {
      p_consignment_id: data.consignment_id,
    });
    if (rpcErr) {
      return NextResponse.json({ error: rpcErr.message }, { status: 400 });
    }
    return NextResponse.json(rpcRes);
  }

  // trader_approve_loading
  const { data: rpcRes, error: rpcErr } = await supabase.rpc("trader_approve_loading", {
    p_consignment_id: data.consignment_id,
  });
  if (rpcErr) {
    return NextResponse.json({ error: rpcErr.message }, { status: 400 });
  }
  return NextResponse.json(rpcRes);
}
