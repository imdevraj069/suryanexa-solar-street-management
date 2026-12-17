import { NextResponse } from "next/server";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";

const createDriverSchema = z.object({
  action: z.literal("create_driver"),
  name: z.string().trim().min(2, "Driver name is required"),
  email: z.string().trim().email("Valid email is required"),
  phone: z.string().trim().optional(),
  vehicle_number: z.string().trim().optional(),
  password: z.string().min(6, "Password must be at least 6 characters"),
});

const dispatchTripItemSchema = z.object({
  trip_id: z.string().uuid().optional().nullable(),
  driver_id: z.string().uuid("Driver selection is required"),
  vehicle_number: z.string().trim().min(2, "Vehicle number is required"),
  vehicle_label: z.string().trim().optional().nullable(),
  origin_name: z.string().trim().optional(),
  origin_lat: z.number().optional(),
  origin_lng: z.number().optional(),
  destination_name: z.string().trim().optional(),
  destination_lat: z.number().optional(),
  destination_lng: z.number().optional(),
  external_tracking_provider: z.string().trim().optional().nullable(),
  external_tracking_url: z
    .string()
    .trim()
    .refine((v) => !v || /^https:\/\//i.test(v), "External tracking URL must start with https://")
    .optional()
    .nullable(),
});

const dispatchTripsSchema = z.object({
  action: z.literal("dispatch_trips"),
  consignment_id: z.string().uuid(),
  trips: z.array(dispatchTripItemSchema).min(1, "At least one vehicle trip is required"),
});

const postSchema = z.discriminatedUnion("action", [
  createDriverSchema,
  dispatchTripsSchema,
]);

async function getTraderLeadershipContext() {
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
  const ctx = await getTraderLeadershipContext();
  if ("error" in ctx) {
    return NextResponse.json({ error: ctx.error }, { status: ctx.status });
  }

  const { adminClient, organizationId, orgRole } = ctx;

  const [orgMembersRes, consignmentsRes] = await Promise.all([
    adminClient
      .from("organization_members")
      .select("user_id, org_role, status, profiles(id, full_name, email, phone)")
      .eq("organization_id", organizationId)
      .eq("status", "active"),
    adminClient
      .from("consignments")
      .select(
        `
        id, consignment_number, status, vehicle_number, created_at,
        supply_packages!inner(id, project_id, trader_org_id, projects(id, name, code)),
        trips(id, driver_id, vehicle_number, vehicle_label, status, tracking_token, stream_channel_id, external_tracking_provider, external_tracking_url, origin_name, destination_name)
      `
      )
      .eq("supply_packages.trader_org_id", organizationId)
      .in("status", ["cleared", "in_transit"])
      .order("created_at", { ascending: false }),
  ]);

  if (orgMembersRes.error) {
    return NextResponse.json({ error: orgMembersRes.error.message }, { status: 500 });
  }
  if (consignmentsRes.error) {
    return NextResponse.json({ error: consignmentsRes.error.message }, { status: 500 });
  }

  const memberIds = (orgMembersRes.data ?? []).map((m) => m.user_id);
  let driverIds = new Set<string>();
  const trackingByDriver = new Map<string, { vehicle_number: string | null; is_active: boolean; tracking_token: string | null }>();

  if (memberIds.length > 0) {
    const [rolesRes, trackingRes] = await Promise.all([
      adminClient
        .from("user_roles")
        .select("user_id")
        .in("user_id", memberIds)
        .eq("role", "driver")
        .eq("status", "active"),
      adminClient
        .from("driver_tracking")
        .select("driver_id, vehicle_number, is_active, tracking_token")
        .in("driver_id", memberIds),
    ]);
    driverIds = new Set((rolesRes.data ?? []).map((r) => r.user_id));
    for (const tr of trackingRes.data ?? []) {
      trackingByDriver.set(tr.driver_id, {
        vehicle_number: tr.vehicle_number,
        is_active: tr.is_active,
        tracking_token: tr.tracking_token,
      });
    }
  }

  const drivers = (orgMembersRes.data ?? [])
    .filter((m) => driverIds.has(m.user_id))
    .map((m) => ({
      ...m,
      tracking: trackingByDriver.get(m.user_id) ?? null,
    }));

  return NextResponse.json({
    orgRole,
    drivers,
    consignments: consignmentsRes.data ?? [],
  });
}

export async function POST(req: Request) {
  const ctx = await getTraderLeadershipContext();
  if ("error" in ctx) {
    return NextResponse.json({ error: ctx.error }, { status: ctx.status });
  }

  if (ctx.orgRole !== "owner" && ctx.orgRole !== "manager") {
    return NextResponse.json(
      { error: "Forbidden: only Trader Owner or Project Manager can provision drivers and dispatch trips" },
      { status: 403 }
    );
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

  const { user, supabase, adminClient, organizationId } = ctx;
  const data = parsed.data;

  if (data.action === "create_driver") {
    const { data: authData, error: authErr } = await adminClient.auth.admin.createUser({
      email: data.email,
      password: data.password,
      email_confirm: true,
      user_metadata: { name: data.name },
    });

    if (authErr || !authData.user) {
      return NextResponse.json(
        { error: authErr?.message ?? "Failed to create driver Auth user" },
        { status: 400 }
      );
    }

    const driverId = authData.user.id;

    const { error: profileErr } = await adminClient.from("profiles").upsert({
      id: driverId,
      full_name: data.name,
      email: data.email,
      phone: data.phone || null,
      role: "driver",
      is_active: true,
      status: "active",
    });

    if (profileErr) {
      await adminClient.auth.admin.deleteUser(driverId);
      return NextResponse.json({ error: profileErr.message }, { status: 500 });
    }

    const { error: roleErr } = await adminClient.from("user_roles").upsert({
      user_id: driverId,
      role: "driver",
      status: "active",
    });

    if (roleErr) {
      await adminClient.auth.admin.deleteUser(driverId);
      return NextResponse.json({ error: roleErr.message }, { status: 500 });
    }

    const { error: memErr } = await adminClient.from("organization_members").upsert({
      organization_id: organizationId,
      user_id: driverId,
      org_role: "staff",
      status: "active",
    });

    if (memErr) {
      await adminClient.auth.admin.deleteUser(driverId);
      return NextResponse.json({ error: memErr.message }, { status: 500 });
    }

    const { error: trackErr } = await adminClient.from("driver_tracking").upsert({
      driver_id: driverId,
      vehicle_number: data.vehicle_number || null,
      is_active: true,
    });

    if (trackErr) {
      await adminClient.auth.admin.deleteUser(driverId);
      return NextResponse.json({ error: trackErr.message }, { status: 500 });
    }

    await adminClient.from("audit_logs").insert({
      actor_id: user.id,
      action: "trader_create_driver",
      entity_type: "profile",
      entity_id: driverId,
      metadata: {
        organization_id: organizationId,
        email: data.email,
        vehicle_number: data.vehicle_number || null,
      },
    });

    return NextResponse.json({ success: true, driver_id: driverId });
  }

  // dispatch_trips
  const { data: rpcRes, error: rpcErr } = await supabase.rpc(
    "create_vehicle_trips_for_consignment",
    {
      p_consignment_id: data.consignment_id,
      p_trips: data.trips,
    }
  );

  if (rpcErr) {
    return NextResponse.json({ error: rpcErr.message }, { status: 400 });
  }

  return NextResponse.json(rpcRes);
}
