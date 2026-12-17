import { NextResponse } from "next/server";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";

const createDefinitionSchema = z.object({
  action: z.literal("create_definition"),
  project_id: z.string().uuid(),
  stage_code: z.string().trim().min(2),
  stage_name: z.string().trim().min(2),
  sequence_order: z.number().int().min(1).default(1),
  required_fields: z
    .array(
      z.object({
        key: z.string().trim().min(1),
        label: z.string().trim().min(1),
        type: z.enum(["text", "number", "select"]).default("text"),
        required: z.boolean().default(true),
      })
    )
    .default([]),
  checklist_items: z.array(z.string().trim().min(1)).default([]),
  required_photos: z.number().int().min(0).default(1),
  require_video: z.boolean().default(false),
  require_gps: z.boolean().default(true),
});

const assignTaskSchema = z.object({
  action: z.literal("assign_task"),
  definition_id: z.string().uuid(),
  survey_id: z.string().uuid(),
  pole_sequence: z.number().int().min(1).default(1),
  assigned_to: z.string().uuid(),
});

const postSchema = z.discriminatedUnion("action", [
  createDefinitionSchema,
  assignTaskSchema,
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

  const { adminClient, organizationId, orgRole } = ctx;

  const [partsRes, defsRes, membersRes] = await Promise.all([
    adminClient
      .from("project_participants")
      .select("project_id, projects(id, name, code)")
      .eq("organization_id", organizationId),
    adminClient
      .from("installation_task_definitions")
      .select("*")
      .eq("vendor_org_id", organizationId)
      .order("sequence_order", { ascending: true }),
    adminClient
      .from("organization_members")
      .select("user_id, org_role, profiles(id, full_name, email)")
      .eq("organization_id", organizationId)
      .eq("status", "active"),
  ]);

  const projects = (partsRes.data ?? [])
    .map((p) => (Array.isArray(p.projects) ? p.projects[0] : p.projects))
    .filter((p): p is { id: string; name: string; code: string } => Boolean(p));

  const projectIds = projects.map((p) => p.id);
  let sites: Array<{ id: string; pole_id: string; village_name: string | null; project_id: string }> = [];
  let tasks: Array<Record<string, unknown>> = [];

  if (projectIds.length > 0) {
    const sitesRes = await adminClient
      .from("surveys")
      .select("id, pole_id, village_name, project_id")
      .in("project_id", projectIds)
      .eq("review_status", "approved");
    sites = (sitesRes.data ?? []) as typeof sites;

    const siteIds = sites.map((s) => s.id);
    if (siteIds.length > 0) {
      const tasksRes = await adminClient
        .from("installation_tasks")
        .select(
          "*, surveys(pole_id, village_name), installation_evidence(id, drive_file_id, media_type, remarks)"
        )
        .in("survey_id", siteIds)
        .order("created_at", { ascending: false });
      tasks = (tasksRes.data ?? []) as Array<Record<string, unknown>>;
    }
  }

  return NextResponse.json({
    orgRole,
    projects,
    definitions: defsRes.data ?? [],
    sites,
    members: membersRes.data ?? [],
    tasks,
  });
}

export async function POST(req: Request) {
  const ctx = await getVendorContext();
  if ("error" in ctx) {
    return NextResponse.json({ error: ctx.error }, { status: ctx.status });
  }

  if (ctx.orgRole !== "owner" && ctx.orgRole !== "manager") {
    return NextResponse.json(
      { error: "Only Vendor Owner or Manager can configure installation stages and assign tasks" },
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

  const { adminClient, organizationId, user } = ctx;
  const data = parsed.data;

  if (data.action === "create_definition") {
    const { data: inserted, error } = await adminClient
      .from("installation_task_definitions")
      .insert({
        project_id: data.project_id,
        vendor_org_id: organizationId,
        stage_code: data.stage_code,
        stage_name: data.stage_name,
        sequence_order: data.sequence_order,
        required_fields: data.required_fields,
        checklist_items: data.checklist_items,
        required_photos: data.required_photos,
        require_video: data.require_video,
        require_gps: data.require_gps,
        created_by: user.id,
      })
      .select("id")
      .single();

    if (error) return NextResponse.json({ error: error.message }, { status: 400 });
    return NextResponse.json({ success: true, id: inserted.id });
  }

  // assign_task
  const { data: defRow, error: defErr } = await adminClient
    .from("installation_task_definitions")
    .select("id, stage_name, vendor_org_id")
    .eq("id", data.definition_id)
    .maybeSingle();

  if (defErr || !defRow || defRow.vendor_org_id !== organizationId) {
    return NextResponse.json({ error: "Stage definition not found" }, { status: 404 });
  }

  const { data: taskRow, error: taskErr } = await adminClient
    .from("installation_tasks")
    .insert({
      survey_id: data.survey_id,
      definition_id: defRow.id,
      stage_name: defRow.stage_name,
      pole_sequence: data.pole_sequence,
      assigned_to: data.assigned_to,
      status: "not_started",
    })
    .select("id")
    .single();

  if (taskErr) return NextResponse.json({ error: taskErr.message }, { status: 400 });
  return NextResponse.json({ success: true, task_id: taskRow.id });
}
