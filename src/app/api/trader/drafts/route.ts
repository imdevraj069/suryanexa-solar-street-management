import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import type { ConsignmentDraft } from "@/types";

async function getTraderOrg() {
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
  };
}

export async function GET(req: Request) {
  const ctx = await getTraderOrg();
  if ("error" in ctx) {
    return NextResponse.json({ error: ctx.error }, { status: ctx.status });
  }

  const { searchParams } = new URL(req.url);
  const draftId = searchParams.get("draftId");

  const { data: rows, error } = await ctx.adminClient
    .from("consignments")
    .select(
      "id, consignment_number, status, vehicle_number, eway_bill_no, eway_bill_drive_id, loading_video_drive_id, project_manager_id, draft_payload, updated_at, created_at, supply_packages!inner(id, project_id, trader_org_id), consignment_items(*)"
    )
    .eq("supply_packages.trader_org_id", ctx.organizationId)
    .eq("status", "draft")
    .order("updated_at", { ascending: false })
    .limit(20);

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  const drafts: ConsignmentDraft[] = (rows ?? []).map((r) => {
    const sp = Array.isArray(r.supply_packages)
      ? r.supply_packages[0]
      : r.supply_packages;
    const payload = (r.draft_payload as Partial<ConsignmentDraft> | null) ?? {};
    const dbItems = ((r.consignment_items as Array<Record<string, unknown>>) ?? []).map((it) => ({
      productId: String(it.product_id || it.id),
      productName: String(it.item_name),
      category: "Solar Panel" as const,
      brand: "",
      modelSpec: "",
      unit: String(it.unit || "Nos"),
      serialTracking: false,
      plannedQuantity: Number(it.requested_qty ?? 0),
      serialNumbers: [],
      loadedQuantity: Number(it.loaded_qty ?? 0),
    }));

    return {
      ...payload,
      id: (r.consignment_number as string) || (r.id as string),
      traderId: ctx.organizationId,
      projectId: payload.projectId || (sp?.project_id as string | undefined),
      supplyPackageId: payload.supplyPackageId || (sp?.id as string | undefined),
      projectManagerId: payload.projectManagerId || (r.project_manager_id as string | undefined),
      currentStep: payload.currentStep ?? 1,
      maxReachedStep: payload.maxReachedStep ?? 1,
      items: payload.items && payload.items.length > 0 ? payload.items : dbItems,
      declarationAccepted: payload.declarationAccepted ?? false,
      createdAt: (r.created_at as string) || new Date().toISOString(),
      updatedAt: (r.updated_at as string) || new Date().toISOString(),
    };
  });

  const matched = draftId
    ? drafts.find((d) => d.id === draftId) ?? null
    : drafts[0] ?? null;

  return NextResponse.json({ draft: matched, drafts });
}

export async function POST(req: Request) {
  const ctx = await getTraderOrg();
  if ("error" in ctx) {
    return NextResponse.json({ error: ctx.error }, { status: ctx.status });
  }

  let draft: ConsignmentDraft;
  try {
    draft = (await req.json()) as ConsignmentDraft;
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  if (!draft?.id) {
    return NextResponse.json({ error: "Draft id is required" }, { status: 400 });
  }

  // Resolve supply_package_id for this Trader org
  let pkgQuery = ctx.adminClient
    .from("supply_packages")
    .select("id, project_id")
    .eq("trader_org_id", ctx.organizationId)
    .eq("status", "active");

  if (draft.supplyPackageId && /^[0-9a-f-]{36}$/i.test(draft.supplyPackageId)) {
    pkgQuery = pkgQuery.eq("id", draft.supplyPackageId);
  } else if (draft.projectId && /^[0-9a-f-]{36}$/i.test(draft.projectId)) {
    pkgQuery = pkgQuery.eq("project_id", draft.projectId);
  }

  const { data: pkgs, error: pkgErr } = await pkgQuery.limit(1);
  if (pkgErr || !pkgs || pkgs.length === 0) {
    return NextResponse.json(
      { error: "No active supply package found for draft sync" },
      { status: 400 }
    );
  }

  const pkg = pkgs[0];
  const { data: existing } = await ctx.adminClient
    .from("consignments")
    .select("id, status")
    .eq("consignment_number", draft.id)
    .maybeSingle();

  let consignmentId = existing?.id as string | undefined;
  const now = new Date().toISOString();

  if (consignmentId) {
    if (existing?.status !== "draft") {
      return NextResponse.json({ success: true, skipped: true });
    }
    const { error: updErr } = await ctx.adminClient
      .from("consignments")
      .update({
        supply_package_id: pkg.id,
        vehicle_number: draft.vehicle?.registrationNumber || null,
        eway_bill_no: draft.ewayBill?.ewayBillNumber || null,
        eway_bill_drive_id: draft.ewayBill?.fileAssetId || null,
        loading_video_drive_id: draft.loadingProof?.videoAssetId || null,
        project_manager_id: draft.projectManagerId || null,
        draft_payload: draft,
        updated_at: now,
      })
      .eq("id", consignmentId);
    if (updErr) {
      return NextResponse.json({ error: updErr.message }, { status: 500 });
    }
  } else {
    const { data: inserted, error: insErr } = await ctx.adminClient
      .from("consignments")
      .insert({
        supply_package_id: pkg.id,
        consignment_number: draft.id,
        vehicle_number: draft.vehicle?.registrationNumber || null,
        eway_bill_no: draft.ewayBill?.ewayBillNumber || null,
        eway_bill_drive_id: draft.ewayBill?.fileAssetId || null,
        loading_video_drive_id: draft.loadingProof?.videoAssetId || null,
        project_manager_id: draft.projectManagerId || null,
        draft_payload: draft,
        status: "draft",
        updated_at: now,
      })
      .select("id")
      .single();
    if (insErr || !inserted) {
      return NextResponse.json({ error: insErr?.message ?? "Insert failed" }, { status: 500 });
    }
    consignmentId = inserted.id as string;
  }

  if (draft.items?.length) {
    await ctx.adminClient
      .from("consignment_items")
      .delete()
      .eq("consignment_id", consignmentId);

    await ctx.adminClient.from("consignment_items").insert(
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
  }

  return NextResponse.json({ success: true, consignment_id: consignmentId, draft_id: draft.id });
}

export async function DELETE(req: Request) {
  const ctx = await getTraderOrg();
  if ("error" in ctx) {
    return NextResponse.json({ error: ctx.error }, { status: ctx.status });
  }

  const { searchParams } = new URL(req.url);
  const draftId = searchParams.get("draftId");
  if (!draftId) {
    return NextResponse.json({ error: "draftId is required" }, { status: 400 });
  }

  const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(draftId);
  let query = ctx.adminClient
    .from("consignments")
    .select("id, supply_packages!inner(trader_org_id)")
    .eq("supply_packages.trader_org_id", ctx.organizationId)
    .eq("status", "draft");

  query = isUuid
    ? query.or(`id.eq.${draftId},consignment_number.eq.${draftId}`)
    : query.eq("consignment_number", draftId);

  const { data: rows, error: findErr } = await query;
  if (findErr) {
    return NextResponse.json({ error: findErr.message }, { status: 500 });
  }

  const ids = (rows ?? []).map((r) => r.id as string);
  if (ids.length === 0) {
    return NextResponse.json({ success: true, deleted: 0 });
  }

  await ctx.adminClient.from("consignment_items").delete().in("consignment_id", ids);
  await ctx.adminClient.from("loading_tasks").delete().in("consignment_id", ids);
  const { error: delErr } = await ctx.adminClient
    .from("consignments")
    .delete()
    .in("id", ids)
    .eq("status", "draft");

  if (delErr) {
    return NextResponse.json({ error: delErr.message }, { status: 500 });
  }

  return NextResponse.json({ success: true, deleted: ids.length });
}
