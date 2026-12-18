import { NextResponse } from "next/server";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";

export const dynamic = "force-dynamic";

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

  const org = Array.isArray(member.organizations)
    ? member.organizations[0]
    : member.organizations;

  if (!org || org.type !== "vendor") {
    return { error: "Vendor organization membership required", status: 403 as const };
  }

  const { data: pkgs } = await adminClient
    .from("supply_packages")
    .select("id, project_id")
    .eq("vendor_org_id", member.organization_id);

  const packageIds = (pkgs ?? []).map((p) => p.id as string);
  const projectIds = Array.from(
    new Set((pkgs ?? []).map((p) => p.project_id as string).filter(Boolean))
  );

  return {
    user,
    adminClient,
    organizationId: member.organization_id as string,
    orgRole: member.org_role as "owner" | "manager" | "staff",
    packageIds,
    projectIds,
  };
}

export async function GET(req: Request) {
  const ctx = await getVendorCtx();
  if ("error" in ctx) {
    return NextResponse.json({ error: ctx.error }, { status: ctx.status });
  }

  const url = new URL(req.url);
  const section = url.searchParams.get("section") || "all";
  const { adminClient, user, organizationId, packageIds, projectIds } = ctx;

  // Fetch scoped consignments once for discrepancies / tracking / reports
  const { data: consignments } = packageIds.length
    ? await adminClient
        .from("consignments")
        .select(
          "id, consignment_number, status, vehicle_number, created_at, supply_package_id, supply_packages(projects(id, name, code))"
        )
        .in("supply_package_id", packageIds)
        .order("created_at", { ascending: false })
    : { data: [] as Array<Record<string, unknown>> };

  const consignmentIds = (consignments ?? []).map((c) => c.id as string);

  if (section === "discrepancies") {
    const { data: discrepancies, error } = consignmentIds.length
      ? await adminClient
          .from("discrepancies")
          .select("*")
          .in("consignment_id", consignmentIds)
          .order("created_at", { ascending: false })
      : { data: [], error: null };

    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    return NextResponse.json({
      discrepancies: discrepancies ?? [],
      consignments: consignments ?? [],
    });
  }

  if (section === "qc") {
    const { data: surveys } = projectIds.length
      ? await adminClient
          .from("surveys")
          .select("id, pole_id, village_name, project_id")
          .in("project_id", projectIds)
      : { data: [] as Array<{ id: string; pole_id: string; village_name: string | null; project_id: string }> };

    const surveyIds = (surveys ?? []).map((s) => s.id);
    const surveyMap = new Map((surveys ?? []).map((s) => [s.id, s]));

    const { data: inspections, error } = surveyIds.length
      ? await adminClient
          .from("qc_inspections")
          .select("*")
          .in("survey_id", surveyIds)
          .order("created_at", { ascending: false })
      : { data: [], error: null };

    if (error) return NextResponse.json({ error: error.message }, { status: 500 });

    const enriched = (inspections ?? []).map((qc) => ({
      ...qc,
      survey: surveyMap.get(qc.survey_id as string) ?? null,
    }));
    return NextResponse.json({ inspections: enriched, totalSurveys: surveyIds.length });
  }

  if (section === "tracking") {
    const { data: trips, error } = consignmentIds.length
      ? await adminClient
          .from("trips")
          .select(
            "id, consignment_id, driver_id, vehicle_number, vehicle_label, status, origin_name, destination_name, external_tracking_provider, external_tracking_url, started_at, completed_at, created_at"
          )
          .in("consignment_id", consignmentIds)
          .order("created_at", { ascending: false })
      : { data: [], error: null };

    if (error) return NextResponse.json({ error: error.message }, { status: 500 });

    const driverIds = Array.from(
      new Set((trips ?? []).map((t) => t.driver_id as string | null).filter(Boolean))
    ) as string[];
    const tripIds = (trips ?? []).map((t) => t.id as string);

    const [trackRes, cpRes, profRes] = await Promise.all([
      driverIds.length
        ? adminClient
            .from("driver_tracking")
            .select("driver_id, tracking_token, is_active")
            .in("driver_id", driverIds)
            .eq("is_active", true)
        : Promise.resolve({ data: [] as Array<{ driver_id: string; tracking_token: string; is_active: boolean }> }),
      tripIds.length
        ? adminClient
            .from("driver_checkpoints")
            .select("id, trip_id, name, is_origin, is_destination, is_crossed, crossed_at, sequence_order")
            .in("trip_id", tripIds)
            .order("sequence_order", { ascending: true })
        : Promise.resolve({ data: [] as Array<Record<string, unknown>> }),
      driverIds.length
        ? adminClient
            .from("profiles")
            .select("id, full_name, email, phone")
            .in("id", driverIds)
        : Promise.resolve({ data: [] as Array<{ id: string; full_name: string | null; email: string | null; phone: string | null }> }),
    ]);

    const tokenMap = new Map((trackRes.data ?? []).map((t) => [t.driver_id, t.tracking_token]));
    const profMap = new Map((profRes.data ?? []).map((p) => [p.id, p]));
    const cpMap = new Map<string, Array<Record<string, unknown>>>();
    for (const cp of cpRes.data ?? []) {
      const tid = String(cp.trip_id ?? "");
      if (!cpMap.has(tid)) cpMap.set(tid, []);
      cpMap.get(tid)!.push(cp);
    }

    const consMap = new Map((consignments ?? []).map((c) => [c.id as string, c]));
    const adminBase = (
      process.env.NEXT_PUBLIC_ADMIN_APP_URL || "https://ssprojectmanagementhub.vercel.app"
    ).replace(/\/$/, "");

    const enrichedTrips = (trips ?? []).map((t) => {
      const token = t.driver_id ? tokenMap.get(t.driver_id as string) ?? null : null;
      return {
        ...t,
        consignment: consMap.get(t.consignment_id as string) ?? null,
        driver: t.driver_id ? profMap.get(t.driver_id as string) ?? null : null,
        tracking_token: token,
        web_tracking_url: token ? `${adminBase}/track/${token}` : null,
        checkpoints: cpMap.get(t.id as string) ?? [],
      };
    });

    return NextResponse.json({ trips: enrichedTrips });
  }

  if (section === "notifications") {
    const { data: notifications, error } = await adminClient
      .from("notifications")
      .select("*")
      .or(`user_id.eq.${user.id},organization_id.eq.${organizationId}`)
      .order("created_at", { ascending: false })
      .limit(100);

    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    return NextResponse.json({ notifications: notifications ?? [] });
  }

  if (section === "reports") {
    const [receiptsRes, discRes, installRes, qcRes] = await Promise.all([
      consignmentIds.length
        ? adminClient
            .from("delivery_receipts")
            .select("id, consignment_id, trip_id, status, received_qty, created_at")
            .in("consignment_id", consignmentIds)
        : Promise.resolve({ data: [] }),
      consignmentIds.length
        ? adminClient
            .from("discrepancies")
            .select("id, consignment_id, item_name, expected_qty, received_qty, shortage_qty, damage_qty, status, created_at")
            .in("consignment_id", consignmentIds)
        : Promise.resolve({ data: [] }),
      projectIds.length
        ? adminClient
            .from("installation_tasks")
            .select("id, stage_name, pole_sequence, status, completed_at, surveys!inner(project_id, pole_id, village_name)")
            .in("surveys.project_id", projectIds)
        : Promise.resolve({ data: [] }),
      projectIds.length
        ? adminClient
            .from("qc_inspections")
            .select("id, status, notes, created_at, surveys!inner(project_id, pole_id, village_name)")
            .in("surveys.project_id", projectIds)
        : Promise.resolve({ data: [] }),
    ]);

    return NextResponse.json({
      consignments: consignments ?? [],
      receipts: receiptsRes.data ?? [],
      discrepancies: discRes.data ?? [],
      installations: installRes.data ?? [],
      qcInspections: qcRes.data ?? [],
    });
  }

  // Default summary
  return NextResponse.json({
    packageCount: packageIds.length,
    projectCount: projectIds.length,
    consignmentCount: consignmentIds.length,
  });
}

const patchSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("mark_notification_read"),
    id: z.string().uuid(),
  }),
  z.object({
    action: z.literal("update_discrepancy"),
    id: z.string().uuid(),
    resolution_notes: z.string().trim().min(2),
  }),
]);

export async function POST(req: Request) {
  const ctx = await getVendorCtx();
  if ("error" in ctx) {
    return NextResponse.json({ error: ctx.error }, { status: ctx.status });
  }

  const parsed = patchSchema.safeParse(await req.json());
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues[0]?.message || "Invalid payload" }, { status: 400 });
  }

  const { adminClient, user, organizationId, packageIds } = ctx;

  if (parsed.data.action === "mark_notification_read") {
    const { error } = await adminClient
      .from("notifications")
      .update({ read_at: new Date().toISOString() })
      .eq("id", parsed.data.id)
      .or(`user_id.eq.${user.id},organization_id.eq.${organizationId}`);

    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    return NextResponse.json({ success: true });
  }

  // update_discrepancy — verify ownership through supply_packages
  const { data: disc } = await adminClient
    .from("discrepancies")
    .select("id, consignment_id")
    .eq("id", parsed.data.id)
    .maybeSingle();

  if (!disc) return NextResponse.json({ error: "Discrepancy not found" }, { status: 404 });

  const { data: cons } = await adminClient
    .from("consignments")
    .select("id, supply_package_id")
    .eq("id", disc.consignment_id)
    .maybeSingle();

  if (!cons || !packageIds.includes(cons.supply_package_id as string)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const { error } = await adminClient
    .from("discrepancies")
    .update({
      resolution_notes: parsed.data.resolution_notes,
      status: "under_review",
    })
    .eq("id", parsed.data.id);

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ success: true });
}
