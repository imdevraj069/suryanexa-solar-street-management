import { NextResponse } from "next/server";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";

const createMemberSchema = z.object({
  action: z.literal("create_member"),
  full_name: z.string().trim().min(2, "Full name is required"),
  email: z.string().trim().email("Valid email is required"),
  phone: z.string().trim().optional(),
  password: z.string().min(6, "Password must be at least 6 characters"),
  org_role: z.enum(["manager", "staff"]),
  project_ids: z.array(z.string().uuid()).optional(),
});

const toggleStatusSchema = z.object({
  action: z.literal("toggle_status"),
  user_id: z.string().uuid(),
  status: z.enum(["active", "inactive"]),
});

const assignProjectsSchema = z.object({
  action: z.literal("assign_projects"),
  user_id: z.string().uuid(),
  assigned_role: z.enum(["owner", "manager", "staff"]).default("staff"),
  project_ids: z.array(z.string().uuid()),
});

const postSchema = z.discriminatedUnion("action", [
  createMemberSchema,
  toggleStatusSchema,
  assignProjectsSchema,
]);

async function getCallerTraderMembership() {
  const supabase = await createClient();
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    return { error: "Authentication required", status: 401 as const };
  }

  const adminClient = createAdminClient();
  const { data: member, error: memError } = await adminClient
    .from("organization_members")
    .select("organization_id, org_role, status, organizations!inner(id, name, type)")
    .eq("user_id", user.id)
    .eq("status", "active")
    .maybeSingle();

  if (memError) {
    return { error: `Membership lookup failed: ${memError.message}`, status: 500 as const };
  }
  if (!member) {
    return { error: "No active organization membership found", status: 403 as const };
  }

  const org = Array.isArray(member.organizations)
    ? member.organizations[0]
    : member.organizations;

  if (!org || org.type !== "trader") {
    return { error: "Trader organization membership required", status: 403 as const };
  }

  return {
    user,
    adminClient,
    organizationId: member.organization_id as string,
    orgRole: member.org_role as "owner" | "manager" | "staff",
    orgName: (org.name as string) || "Trader Organization",
  };
}

export async function GET() {
  const ctx = await getCallerTraderMembership();
  if ("error" in ctx) {
    return NextResponse.json({ error: ctx.error }, { status: ctx.status });
  }

  const { adminClient, organizationId, orgRole, orgName, user } = ctx;

  const [membersRes, packagesRes, assignmentsRes] = await Promise.all([
    adminClient
      .from("organization_members")
      .select("user_id, org_role, status, created_at, profiles(id, full_name, email, phone)")
      .eq("organization_id", organizationId)
      .order("created_at", { ascending: true }),
    adminClient
      .from("supply_packages")
      .select("id, project_id, status, projects(id, name, code, state, district, status)")
      .eq("trader_org_id", organizationId)
      .eq("status", "active"),
    adminClient
      .from("project_team_assignments")
      .select("id, project_id, user_id, assigned_role, status")
      .eq("organization_id", organizationId)
      .eq("status", "active"),
  ]);

  if (membersRes.error) {
    return NextResponse.json({ error: membersRes.error.message }, { status: 500 });
  }
  if (packagesRes.error) {
    return NextResponse.json({ error: packagesRes.error.message }, { status: 500 });
  }
  if (assignmentsRes.error) {
    return NextResponse.json({ error: assignmentsRes.error.message }, { status: 500 });
  }

  return NextResponse.json({
    currentUserId: user.id,
    organization: { id: organizationId, name: orgName, org_role: orgRole },
    members: membersRes.data ?? [],
    supplyPackages: packagesRes.data ?? [],
    projectAssignments: assignmentsRes.data ?? [],
  });
}

export async function POST(req: Request) {
  const ctx = await getCallerTraderMembership();
  if ("error" in ctx) {
    return NextResponse.json({ error: ctx.error }, { status: ctx.status });
  }

  if (ctx.orgRole !== "owner") {
    return NextResponse.json(
      { error: "Forbidden: only the Trader Owner can manage team members and project assignments" },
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

  if (data.action === "create_member") {
    const { data: authData, error: authErr } = await adminClient.auth.admin.createUser({
      email: data.email,
      password: data.password,
      email_confirm: true,
      user_metadata: { name: data.full_name },
    });

    if (authErr || !authData.user) {
      return NextResponse.json(
        { error: authErr?.message ?? "Failed to create Auth user" },
        { status: 400 }
      );
    }

    const newUserId = authData.user.id;

    const { error: profileErr } = await adminClient.from("profiles").upsert({
      id: newUserId,
      full_name: data.full_name,
      email: data.email,
      phone: data.phone || null,
      role: "trader",
      is_active: true,
      status: "active",
    });

    if (profileErr) {
      await adminClient.auth.admin.deleteUser(newUserId);
      return NextResponse.json({ error: profileErr.message }, { status: 500 });
    }

    const { error: roleErr } = await adminClient.from("user_roles").upsert({
      user_id: newUserId,
      role: "trader",
      status: "active",
    });

    if (roleErr) {
      await adminClient.auth.admin.deleteUser(newUserId);
      return NextResponse.json({ error: roleErr.message }, { status: 500 });
    }

    const { error: memErr } = await adminClient.from("organization_members").upsert({
      organization_id: organizationId,
      user_id: newUserId,
      org_role: data.org_role,
      status: "active",
    });

    if (memErr) {
      await adminClient.auth.admin.deleteUser(newUserId);
      return NextResponse.json({ error: memErr.message }, { status: 500 });
    }

    if (data.project_ids && data.project_ids.length > 0) {
      const { error: ptaErr } = await adminClient.from("project_team_assignments").upsert(
        data.project_ids.map((projectId) => ({
          project_id: projectId,
          organization_id: organizationId,
          user_id: newUserId,
          assigned_role: data.org_role,
          status: "active",
          assigned_by: user.id,
        })),
        { onConflict: "project_id,organization_id,user_id" }
      );
      if (ptaErr) {
        return NextResponse.json(
          { error: `Member created, but project assignment failed: ${ptaErr.message}` },
          { status: 500 }
        );
      }
    }

    await adminClient.from("audit_logs").insert({
      actor_id: user.id,
      action: "trader_create_member",
      entity_type: "organization_member",
      entity_id: newUserId,
      metadata: { organization_id: organizationId, org_role: data.org_role, email: data.email },
    });

    return NextResponse.json({ success: true, user_id: newUserId });
  }

  if (data.action === "toggle_status") {
    if (data.user_id === user.id && data.status === "inactive") {
      return NextResponse.json({ error: "You cannot deactivate your own owner account" }, { status: 400 });
    }

    const { error: updErr } = await adminClient
      .from("organization_members")
      .update({ status: data.status })
      .eq("organization_id", organizationId)
      .eq("user_id", data.user_id);

    if (updErr) {
      return NextResponse.json({ error: updErr.message }, { status: 500 });
    }

    await adminClient.from("audit_logs").insert({
      actor_id: user.id,
      action: "trader_toggle_member_status",
      entity_type: "organization_member",
      entity_id: data.user_id,
      metadata: { organization_id: organizationId, status: data.status },
    });

    return NextResponse.json({ success: true });
  }

  // assign_projects
  const { error: deactivateErr } = await adminClient
    .from("project_team_assignments")
    .update({ status: "inactive", updated_at: new Date().toISOString() })
    .eq("organization_id", organizationId)
    .eq("user_id", data.user_id);

  if (deactivateErr) {
    return NextResponse.json({ error: deactivateErr.message }, { status: 500 });
  }

  if (data.project_ids.length > 0) {
    const { error: upsertErr } = await adminClient.from("project_team_assignments").upsert(
      data.project_ids.map((projectId) => ({
        project_id: projectId,
        organization_id: organizationId,
        user_id: data.user_id,
        assigned_role: data.assigned_role,
        status: "active",
        assigned_by: user.id,
        updated_at: new Date().toISOString(),
      })),
      { onConflict: "project_id,organization_id,user_id" }
    );
    if (upsertErr) {
      return NextResponse.json({ error: upsertErr.message }, { status: 500 });
    }
  }

  await adminClient.from("audit_logs").insert({
    actor_id: user.id,
    action: "trader_assign_member_projects",
    entity_type: "project_team_assignments",
    entity_id: data.user_id,
    metadata: { organization_id: organizationId, project_ids: data.project_ids },
  });

  return NextResponse.json({ success: true });
}
