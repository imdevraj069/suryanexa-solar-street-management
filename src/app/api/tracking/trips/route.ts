import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";

export async function GET() {
  const supabase = await createClient();
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    return NextResponse.json({ error: "Authentication required" }, { status: 401 });
  }

  const adminClient = createAdminClient();

  const [roleRes, memberRes] = await Promise.all([
    adminClient
      .from("user_roles")
      .select("role")
      .eq("user_id", user.id)
      .eq("status", "active"),
    adminClient
      .from("organization_members")
      .select("organization_id, organizations(type)")
      .eq("user_id", user.id)
      .eq("status", "active"),
  ]);

  const roles = (roleRes.data ?? []).map((r) => r.role);
  const isAdmin = roles.includes("admin") || roles.includes("superadmin");
  const orgIds = (memberRes.data ?? []).map((m) => m.organization_id as string);

  if (!isAdmin && orgIds.length === 0) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const { data: trips, error: tripsErr } = await adminClient
    .from("trips")
    .select(
      `
      id, consignment_id, driver_id, vehicle_number, vehicle_label, tracking_token, stream_channel_id,
      status, origin_name, origin_lat, origin_lng, destination_name, destination_lat, destination_lng,
      external_tracking_provider, external_tracking_url, started_at, completed_at, created_at, updated_at,
      consignments!inner(
        id, consignment_number,
        supply_packages!inner(id, project_id, trader_org_id, vendor_org_id, projects(id, name, code))
      ),
      driver_checkpoints(id, name, latitude, longitude, sequence_order, is_origin, is_destination, is_crossed, crossed_at)
    `
    )
    .order("created_at", { ascending: false })
    .limit(100);

  if (tripsErr) {
    return NextResponse.json({ error: tripsErr.message }, { status: 500 });
  }

  const scoped = (trips ?? []).filter((t) => {
    if (isAdmin) return true;
    const cons = Array.isArray(t.consignments) ? t.consignments[0] : t.consignments;
    const sp = cons?.supply_packages
      ? Array.isArray(cons.supply_packages)
        ? cons.supply_packages[0]
        : cons.supply_packages
      : null;
    if (!sp) return false;
    return orgIds.includes(sp.trader_org_id) || orgIds.includes(sp.vendor_org_id);
  });

  // Fetch recent location points for active/assigned/completed trips
  const tripIds = scoped.map((t) => t.id as string);
  const pointsByTrip = new Map<string, Array<{ lat: number; lng: number; speed_kmph: number; recorded_at: string }>>();

  if (tripIds.length > 0) {
    const { data: pts } = await adminClient
      .from("trip_location_points")
      .select("trip_id, lat, lng, speed_kmph, recorded_at")
      .in("trip_id", tripIds)
      .order("recorded_at", { ascending: false })
      .limit(500);

    for (const pt of pts ?? []) {
      const list = pointsByTrip.get(pt.trip_id as string) ?? [];
      if (list.length < 30) {
        list.push({
          lat: Number(pt.lat),
          lng: Number(pt.lng),
          speed_kmph: Number(pt.speed_kmph ?? 0),
          recorded_at: pt.recorded_at as string,
        });
        pointsByTrip.set(pt.trip_id as string, list);
      }
    }
  }

  return NextResponse.json({
    trips: scoped.map((t) => ({
      ...t,
      recent_points: (pointsByTrip.get(t.id as string) ?? []).reverse(),
    })),
  });
}
