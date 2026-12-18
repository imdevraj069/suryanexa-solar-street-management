import { NextResponse } from "next/server";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { provisionOrResolveDriver } from "@/lib/supabase/provisionDriver";

const STEP_DEFS = [
  { key: "products", label: "1. Products & Quantities" },
  { key: "eway_bill", label: "2. E-Way Bill Upload" },
  { key: "driver", label: "3. Driver Details" },
  { key: "vehicle", label: "4. Vehicle & Tracking Link" },
  { key: "loading_video", label: "5. Loading Video & Verification" },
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

const patchSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("assign_step"),
    consignment_id: z.string().uuid(),
    step_key: z.enum(["products", "eway_bill", "driver", "vehicle", "loading_video"]),
    assigned_to: z.string().uuid().nullable(),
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

  const [myStepsRes, membersRes] = await Promise.all([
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
      .from("organization_members")
      .select("user_id, org_role, profiles(id, full_name, email)")
      .eq("organization_id", ctx.organizationId)
      .eq("status", "active"),
  ]);

  let consignment = null;
  let steps: unknown[] = [];

  if (consignmentIdOrNum) {
    const isUuid = /^[0-9a-f-]{36}$/i.test(consignmentIdOrNum);
    const q = ctx.adminClient
      .from("consignments")
      .select(
        "*, consignment_items(*), supply_packages!inner(id, project_id, trader_org_id, projects(id, name, code))"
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
      steps = sRows ?? [];
    }
  }

  return NextResponse.json({
    currentUserId: ctx.user.id,
    orgRole: ctx.orgRole,
    mySteps: myStepsRes.data ?? [],
    members: membersRes.data ?? [],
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

  const { error: itemsErr } = await ctx.adminClient.from("consignment_items").insert(
    data.items.map((item) => ({
      consignment_id: consignmentId,
      product_id: item.productId && /^[0-9a-f-]{36}$/i.test(item.productId) ? item.productId : null,
      item_name: item.productName,
      unit: item.unit || "Nos",
      requested_qty: item.plannedQuantity,
      loaded_qty: 0,
      verified_qty: 0,
    }))
  );

  if (itemsErr) {
    await ctx.adminClient.from("consignments").delete().eq("id", consignmentId);
    return NextResponse.json({ error: itemsErr.message }, { status: 500 });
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
    .select("id, project_manager_id, draft_payload, supply_packages!inner(trader_org_id)")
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
    return NextResponse.json({ success: true });
  }

  if (data.action === "complete_step") {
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

    const prevPayload = (consRow.draft_payload as Record<string, unknown> | null) ?? {};
    const consPatch: Record<string, unknown> = { updated_at: now };

    if (data.step_key === "eway_bill") {
      consPatch.eway_bill_no = data.step_data.ewayBillNumber || null;
      consPatch.eway_bill_drive_id = data.step_data.fileAssetId || null;
      consPatch.draft_payload = { ...prevPayload, ewayBill: data.step_data };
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

    await ctx.adminClient
      .from("consignments")
      .update(consPatch)
      .eq("id", data.consignment_id);

    return NextResponse.json({ success: true });
  }

  // submit_consignment
  const { error: subErr } = await ctx.adminClient
    .from("consignments")
    .update({ status: "submitted", updated_at: now })
    .eq("id", data.consignment_id);

  if (subErr) return NextResponse.json({ error: subErr.message }, { status: 500 });
  return NextResponse.json({ success: true });
}
