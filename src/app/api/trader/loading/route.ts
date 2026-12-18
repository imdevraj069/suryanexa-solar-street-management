import { NextResponse } from "next/server";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";

const assignPmSchema = z.object({
  action: z.literal("assign_pm"),
  consignment_id: z.string().uuid(),
  project_manager_id: z.string().uuid().nullable(),
});

const assignTaskSchema = z.object({
  action: z.literal("assign_loading_task"),
  task_id: z.string().uuid(),
  assigned_to: z.string().uuid().nullable(),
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

const submitLoadingTaskEvidenceSchema = z.object({
  action: z.literal("submit_loading_task_evidence"),
  task_id: z.string().uuid(),
  video_drive_id: z.string().trim().min(1, "Loading video Google Drive ID is required"),
  remarks: z.string().trim().optional().nullable(),
  items: z
    .array(
      z.object({
        consignment_item_id: z.string().uuid(),
        loaded_qty: z.number().int().min(0),
      })
    )
    .default([]),
});

const submitConsignmentSchema = z.object({
  action: z.literal("submit_consignment"),
  consignment_id: z.string().uuid(),
});

const postSchema = z.union([
  assignPmSchema,
  assignTaskSchema,
  createLoadingTaskSchema,
  submitLoadingTaskEvidenceSchema,
  submitConsignmentSchema,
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

export async function GET(req: Request) {
  const ctx = await getTraderContext();
  if ("error" in ctx) {
    return NextResponse.json({ error: ctx.error }, { status: ctx.status });
  }

  const { adminClient, organizationId, orgRole, user } = ctx;
  const { searchParams } = new URL(req.url);
  const consignmentId = searchParams.get("consignmentId");

  let consQuery = adminClient
    .from("consignments")
    .select(
      `
      id, consignment_number, status, vehicle_number, project_manager_id, created_at,
      supply_packages!inner(id, project_id, trader_org_id, projects(id, name, code)),
      consignment_items(id, item_name, unit, requested_qty, loaded_qty),
      consignment_steps(step_key, status, assigned_to),
      trips(id, shipment_number, vehicle_number, vehicle_label, vehicle_type, status, driver_id, loading_video_drive_id, loading_remarks, driver:profiles!trips_driver_id_fkey(id, full_name, email, phone), trip_item_allocations(id, consignment_item_id, allocated_qty, loaded_qty)),
      loading_tasks(id, consignment_id, assigned_to, title, status, loaded_qty, drive_file_id, remarks, vehicle_label, trip_id, consignment_item_id, verified_by, verified_at, created_at)
    `
    )
    .eq("supply_packages.trader_org_id", organizationId)
    .order("created_at", { ascending: false });

  if (consignmentId) {
    consQuery = consQuery.eq("id", consignmentId);
  }

  const [consignmentsRes, membersRes] = await Promise.all([
    consQuery,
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
      return NextResponse.json(
        { error: "Only Trader Owner can assign a Project Manager" },
        { status: 403 }
      );
    }
    const owned = await verifyConsignmentOwnership(data.consignment_id);
    if (!owned) {
      return NextResponse.json({ error: "Consignment not found" }, { status: 404 });
    }
    const { error } = await adminClient
      .from("consignments")
      .update({
        project_manager_id: data.project_manager_id,
        updated_at: new Date().toISOString(),
      })
      .eq("id", data.consignment_id);
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    return NextResponse.json({ success: true });
  }

  if (data.action === "assign_loading_task") {
    const { data: task } = await adminClient
      .from("loading_tasks")
      .select("id, organization_id, consignment_id")
      .eq("id", data.task_id)
      .maybeSingle();
    if (!task || task.organization_id !== organizationId) {
      return NextResponse.json({ error: "Loading task not found" }, { status: 404 });
    }
    const owned = await verifyConsignmentOwnership(task.consignment_id as string);
    if (
      orgRole !== "owner" &&
      orgRole !== "manager" &&
      owned?.project_manager_id !== user.id
    ) {
      return NextResponse.json(
        { error: "Only PM or Trader Owner can delegate loading tasks" },
        { status: 403 }
      );
    }

    const { error } = await adminClient
      .from("loading_tasks")
      .update({ assigned_to: data.assigned_to, updated_at: new Date().toISOString() })
      .eq("id", data.task_id);
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    return NextResponse.json({ success: true });
  }

  if (data.action === "create_loading_task") {
    const owned = await verifyConsignmentOwnership(data.consignment_id);
    if (!owned) {
      return NextResponse.json({ error: "Consignment not found" }, { status: 404 });
    }
    if (orgRole !== "owner" && orgRole !== "manager" && owned.project_manager_id !== user.id) {
      return NextResponse.json(
        { error: "Only PM or Trader Owner can delegate loading tasks" },
        { status: 403 }
      );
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
      return NextResponse.json(
        { error: ltErr?.message ?? "Failed to create loading task" },
        { status: 400 }
      );
    }

    return NextResponse.json({ success: true, task_id: inserted.id });
  }

  if (data.action === "submit_loading_task_evidence") {
    const { data: rpcRes, error: rpcErr } = await supabase.rpc(
      "submit_loading_task_evidence",
      {
        p_task_id: data.task_id,
        p_video_drive_id: data.video_drive_id,
        p_items: data.items,
        p_remarks: data.remarks || null,
      }
    );

    if (rpcErr) {
      return NextResponse.json({ error: rpcErr.message }, { status: 400 });
    }

    return NextResponse.json(rpcRes);
  }

  // submit_consignment
  const owned = await verifyConsignmentOwnership(data.consignment_id);
  if (!owned) {
    return NextResponse.json({ error: "Consignment not found" }, { status: 404 });
  }

  const { data: stepRows } = await adminClient
    .from("consignment_steps")
    .select("step_key, status")
    .eq("consignment_id", data.consignment_id);

  const pending = (stepRows ?? []).filter((s) => s.status !== "completed");
  if (pending.length > 0) {
    return NextResponse.json(
      { error: `Complete all steps before submitting (pending: ${pending.map((s) => s.step_key).join(", ")})` },
      { status: 400 }
    );
  }

  const { error: subErr } = await adminClient
    .from("consignments")
    .update({ status: "submitted", updated_at: new Date().toISOString() })
    .eq("id", data.consignment_id);

  if (subErr) return NextResponse.json({ error: subErr.message }, { status: 500 });
  return NextResponse.json({ success: true });
}
