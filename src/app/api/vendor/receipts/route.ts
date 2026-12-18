import { NextResponse } from "next/server";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";

const assignReceiverSchema = z.object({
  action: z.literal("assign_receiver"),
  trip_id: z.string().uuid(),
  assigned_to: z.string().uuid().nullable(),
});

const submitReceiptSchema = z.object({
  action: z.literal("submit_receipt"),
  consignment_id: z.string().uuid(),
  trip_id: z.string().uuid().optional().nullable(),
  notes: z.string().trim().min(2, "Unloading remarks are required"),
  evidence_drive_id: z.string().trim().min(1, "Unloading video upload is required"),
  idempotency_key: z.string().trim().optional().nullable(),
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

const postSchema = z.discriminatedUnion("action", [
  assignReceiverSchema,
  submitReceiptSchema,
]);

async function getVendorCtx() {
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

  const orgRaw = member.organizations;
  const org = Array.isArray(orgRaw) ? orgRaw[0] : orgRaw;
  if (!org || (org as { type?: string }).type !== "vendor") {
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
  const ctx = await getVendorCtx();
  if ("error" in ctx) {
    return NextResponse.json({ error: ctx.error }, { status: ctx.status });
  }

  const { adminClient, organizationId, orgRole, user } = ctx;

  const [{ data: pkgs }, { data: memRows }] = await Promise.all([
    adminClient
      .from("supply_packages")
      .select("id")
      .eq("vendor_org_id", organizationId),
    adminClient
      .from("organization_members")
      .select("user_id, org_role, status")
      .eq("organization_id", organizationId)
      .eq("status", "active"),
  ]);

  const memberIds = (memRows ?? []).map((m) => m.user_id as string);
  const { data: memberProfiles } =
    memberIds.length > 0
      ? await adminClient
          .from("profiles")
          .select("id, full_name, email")
          .in("id", memberIds)
      : { data: [] };

  const members = (memRows ?? []).map((m) => {
    const p = (memberProfiles ?? []).find((pr) => pr.id === m.user_id);
    return {
      user_id: m.user_id as string,
      org_role: m.org_role as "owner" | "manager" | "staff",
      full_name: (p?.full_name as string | null) ?? null,
      email: (p?.email as string | null) ?? null,
    };
  });

  const pkgIds = (pkgs ?? []).map((p) => p.id as string);
  if (pkgIds.length === 0) {
    return NextResponse.json({
      currentUserId: user.id,
      orgRole,
      members,
      consignments: [],
      driverTokens: {},
      receipts: [],
      discrepancies: [],
    });
  }

  const { data: consRows, error: consErr } = await adminClient
    .from("consignments")
    .select(
      "id, consignment_number, vehicle_number, status, supply_packages(projects(name, code)), consignment_items(id, item_name, unit, requested_qty, loaded_qty, received_qty), trips(id, shipment_number, vehicle_number, vehicle_label, status, driver_id, receiver_assigned_to, external_tracking_provider, external_tracking_url, tracking_token, trip_item_allocations(consignment_item_id, allocated_qty, loaded_qty, received_qty))"
    )
    .in("supply_package_id", pkgIds)
    .order("created_at", { ascending: false });

  if (consErr) {
    return NextResponse.json({ error: consErr.message }, { status: 500 });
  }

  const cList = consRows ?? [];
  const driverIds = Array.from(
    new Set(
      cList.flatMap((c) =>
        ((c.trips as Array<{ driver_id?: string | null }>) ?? [])
          .map((t) => t.driver_id)
          .filter((id): id is string => Boolean(id))
      )
    )
  );

  const driverTokens: Record<string, string> = {};
  if (driverIds.length > 0) {
    const { data: trRows } = await adminClient
      .from("driver_tracking")
      .select("driver_id, tracking_token")
      .in("driver_id", driverIds);
    for (const r of trRows ?? []) {
      if (r.tracking_token) {
        driverTokens[r.driver_id as string] = r.tracking_token as string;
      }
    }
  }

  const cIds = cList.map((c) => c.id as string);
  const [{ data: receipts }, { data: discrepancies }] =
    cIds.length > 0
      ? await Promise.all([
          adminClient
            .from("delivery_receipts")
            .select(
              "id, consignment_id, trip_id, status, received_qty, evidence_drive_id, discrepancy_notes, created_at"
            )
            .in("consignment_id", cIds)
            .order("created_at", { ascending: false }),
          adminClient
            .from("discrepancies")
            .select(
              "id, consignment_id, item_name, expected_qty, received_qty, shortage_qty, damage_qty, status"
            )
            .in("consignment_id", cIds)
            .order("created_at", { ascending: false }),
        ])
      : [{ data: [] }, { data: [] }];

  return NextResponse.json({
    currentUserId: user.id,
    orgRole,
    members,
    consignments: cList,
    driverTokens,
    receipts: receipts ?? [],
    discrepancies: discrepancies ?? [],
  });
}

export async function POST(req: Request) {
  const ctx = await getVendorCtx();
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

  const { adminClient, supabase, organizationId, orgRole, user } = ctx;
  const data = parsed.data;

  if (data.action === "assign_receiver") {
    if (orgRole !== "owner" && orgRole !== "manager") {
      return NextResponse.json(
        { error: "Only Vendor Owner or Supervisor can assign receipt tasks" },
        { status: 403 }
      );
    }

    const { data: tripRow } = await adminClient
      .from("trips")
      .select("id, consignments!inner(supply_packages!inner(vendor_org_id))")
      .eq("id", data.trip_id)
      .maybeSingle();

    const consRaw = tripRow?.consignments;
    const cons = Array.isArray(consRaw) ? consRaw[0] : consRaw;
    const spRaw = (cons as { supply_packages?: unknown } | undefined)?.supply_packages;
    const sp = Array.isArray(spRaw) ? spRaw[0] : spRaw;
    if (!tripRow || (sp as { vendor_org_id?: string } | undefined)?.vendor_org_id !== organizationId) {
      return NextResponse.json({ error: "Shipment not found" }, { status: 404 });
    }

    const { error } = await adminClient
      .from("trips")
      .update({
        receiver_assigned_to: data.assigned_to,
        updated_at: new Date().toISOString(),
      })
      .eq("id", data.trip_id);
    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }
    return NextResponse.json({ success: true });
  }

  // submit_receipt
  if (data.trip_id && orgRole === "staff") {
    const { data: tripRow } = await adminClient
      .from("trips")
      .select("receiver_assigned_to")
      .eq("id", data.trip_id)
      .maybeSingle();
    if (
      tripRow?.receiver_assigned_to &&
      tripRow.receiver_assigned_to !== user.id
    ) {
      return NextResponse.json(
        { error: "This shipment unloading receipt is assigned to another team member" },
        { status: 403 }
      );
    }
  }

  const { data: receiptId, error } = await supabase.rpc(
    "submit_delivery_receipt",
    {
      p_consignment_id: data.consignment_id,
      p_items: data.items,
      p_notes: data.notes,
      p_idempotency_key:
        data.idempotency_key ||
        `vendor-receipt-${data.consignment_id}-${data.trip_id ?? "all"}-${Date.now()}`,
      p_evidence_drive_id: data.evidence_drive_id,
      p_trip_id: data.trip_id ?? null,
    }
  );

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 400 });
  }

  return NextResponse.json({ success: true, receipt_id: receiptId });
}
