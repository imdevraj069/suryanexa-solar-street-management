import { NextResponse } from "next/server";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";

const submitReceiptSchema = z.object({
  action: z.literal("submit_receipt"),
  consignment_id: z.string().uuid(),
  trip_id: z.string().uuid().optional().nullable(),
  notes: z.string().trim().optional().nullable(),
  idempotency_key: z.string().trim().optional().nullable(),
  evidence_drive_id: z.string().trim().optional().nullable(),
  items: z
    .array(
      z.object({
        consignment_item_id: z.string().uuid(),
        received_qty: z.number().int().min(0),
        damage_qty: z.number().int().min(0).default(0),
      })
    )
    .min(1),
});

const createDistributionSchema = z.object({
  action: z.literal("create_distribution"),
  project_id: z.string().uuid(),
  cluster_name: z.string().trim().min(1, "Cluster name is required"),
  assigned_to: z.string().uuid().optional().nullable(),
  cluster_id: z.string().uuid().optional().nullable(),
  items: z
    .array(
      z.object({
        product_id: z.string().uuid().optional().nullable(),
        item_name: z.string().trim().min(1),
        unit: z.string().trim().default("Nos"),
        planned_qty: z.number().int().positive(),
      })
    )
    .min(1),
});

const recordArrivalSchema = z.object({
  action: z.literal("record_arrival"),
  distribution_id: z.string().uuid(),
  items: z
    .array(
      z.object({
        distribution_item_id: z.string().uuid(),
        actual_arrived_qty: z.number().int().min(0),
        remarks: z.string().trim().optional().nullable(),
      })
    )
    .min(1),
});

const postSchema = z.discriminatedUnion("action", [
  submitReceiptSchema,
  createDistributionSchema,
  recordArrivalSchema,
]);

async function getVendorContext() {
  const supabase = await createClient();
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    return { error: "Authentication required", status: 401 as const };
  }

  const adminClient = createAdminClient();
  const { data: member } = await adminClient
    .from("organization_members")
    .select("organization_id, org_role, status, organizations!inner(id, name, type)")
    .eq("user_id", user.id)
    .eq("status", "active")
    .maybeSingle();

  if (!member) {
    return { error: "Active organization membership required", status: 403 as const };
  }

  const org = Array.isArray(member.organizations)
    ? member.organizations[0]
    : member.organizations;

  if (!org || org.type !== "vendor") {
    return { error: "Vendor organization membership required", status: 403 as const };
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
  const ctx = await getVendorContext();
  if ("error" in ctx) {
    return NextResponse.json({ error: ctx.error }, { status: ctx.status });
  }

  const { adminClient, organizationId, orgRole, user } = ctx;

  const [ledgerRes, distRes, consignmentsRes, membersRes] = await Promise.all([
    adminClient
      .from("warehouse_ledger")
      .select("id, project_id, product_id, item_name, movement_type, quantity_delta, reference_type, reference_id, notes, created_at")
      .eq("vendor_org_id", organizationId)
      .order("created_at", { ascending: false })
      .limit(200),
    adminClient
      .from("cluster_distributions")
      .select(
        "id, project_id, cluster_name, assigned_to, status, created_at, cluster_distribution_items(id, product_id, item_name, unit, planned_qty, actual_arrived_qty, confirmed_at, remarks)"
      )
      .eq("vendor_org_id", organizationId)
      .order("created_at", { ascending: false }),
    adminClient
      .from("consignments")
      .select(
        `
        id, consignment_number, status, vehicle_number, created_at,
        supply_packages!inner(id, project_id, vendor_org_id, projects(id, name, code)),
        consignment_items(id, product_id, item_name, unit, requested_qty, loaded_qty, received_qty),
        trips(id, shipment_number, vehicle_number, vehicle_label, status, trip_item_allocations(id, consignment_item_id, allocated_qty, loaded_qty, received_qty))
      `
      )
      .eq("supply_packages.vendor_org_id", organizationId)
      .order("created_at", { ascending: false }),
    adminClient
      .from("organization_members")
      .select("user_id, org_role, profiles(id, full_name, email)")
      .eq("organization_id", organizationId)
      .eq("status", "active"),
  ]);

  if (ledgerRes.error) return NextResponse.json({ error: ledgerRes.error.message }, { status: 500 });
  if (distRes.error) return NextResponse.json({ error: distRes.error.message }, { status: 500 });
  if (consignmentsRes.error) return NextResponse.json({ error: consignmentsRes.error.message }, { status: 500 });

  // Build per-item stock summary from warehouse_ledger + consignments
  const summaryMap = new Map<
    string,
    { item_name: string; dispatched: number; receipt_in: number; cluster_out: number; available: number }
  >();

  for (const c of consignmentsRes.data ?? []) {
    if (["cleared", "in_transit", "received", "partially_received"].includes(c.status)) {
      for (const it of (c.consignment_items ?? []) as Array<{ item_name: string; loaded_qty: number | null; requested_qty: number }>) {
        const cur = summaryMap.get(it.item_name) ?? {
          item_name: it.item_name,
          dispatched: 0,
          receipt_in: 0,
          cluster_out: 0,
          available: 0,
        };
        cur.dispatched += Number(it.loaded_qty ?? it.requested_qty ?? 0);
        summaryMap.set(it.item_name, cur);
      }
    }
  }

  for (const row of ledgerRes.data ?? []) {
    const cur = summaryMap.get(row.item_name) ?? {
      item_name: row.item_name,
      dispatched: 0,
      receipt_in: 0,
      cluster_out: 0,
      available: 0,
    };
    const delta = Number(row.quantity_delta ?? 0);
    if (row.movement_type === "receipt_in") cur.receipt_in += delta;
    if (row.movement_type === "cluster_out") cur.cluster_out += Math.abs(delta);
    cur.available += delta;
    summaryMap.set(row.item_name, cur);
  }

  return NextResponse.json({
    currentUserId: user.id,
    orgRole,
    stockSummary: Array.from(summaryMap.values()),
    ledger: ledgerRes.data ?? [],
    distributions: distRes.data ?? [],
    consignments: consignmentsRes.data ?? [],
    members: membersRes.data ?? [],
  });
}

export async function POST(req: Request) {
  const ctx = await getVendorContext();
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

  const { supabase } = ctx;
  const data = parsed.data;

  if (data.action === "submit_receipt") {
    const { data: receiptId, error } = await supabase.rpc("submit_delivery_receipt", {
      p_consignment_id: data.consignment_id,
      p_items: data.items,
      p_notes: data.notes ?? null,
      p_idempotency_key: data.idempotency_key ?? null,
      p_evidence_drive_id: data.evidence_drive_id ?? null,
      p_trip_id: data.trip_id ?? null,
    });
    if (error) return NextResponse.json({ error: error.message }, { status: 400 });
    return NextResponse.json({ success: true, receipt_id: receiptId });
  }

  if (data.action === "create_distribution") {
    const { data: distId, error } = await supabase.rpc("create_cluster_distribution", {
      p_project_id: data.project_id,
      p_cluster_name: data.cluster_name,
      p_assigned_to: data.assigned_to ?? null,
      p_items: data.items,
      p_cluster_id: data.cluster_id ?? null,
    });
    if (error) return NextResponse.json({ error: error.message }, { status: 400 });
    return NextResponse.json({ success: true, distribution_id: distId });
  }

  // record_arrival
  const { data: res, error } = await supabase.rpc("record_cluster_arrival", {
    p_distribution_id: data.distribution_id,
    p_items: data.items,
  });
  if (error) return NextResponse.json({ error: error.message }, { status: 400 });
  return NextResponse.json(res);
}
