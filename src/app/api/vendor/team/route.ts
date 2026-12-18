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
  member_type: z.enum(["manager", "staff", "installer"]),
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

async function getCallerVendorMembership() {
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
    return {
      error: `Membership lookup failed: ${memError.message}`,
      status: 500 as const,
    };
  }
  if (!member) {
    return {
      error: "No active organization membership found",
      status: 403 as const,
    };
  }

  const orgRaw = member.organizations;
  const org = Array.isArray(orgRaw) ? orgRaw[0] : orgRaw;
  if (!org || (org as { type?: string }).type !== "vendor") {
    return {
      error: "Vendor organization membership required",
      status: 403 as const,
    };
  }

  return {
    user,
    adminClient,
    organizationId: member.organization_id as string,
    organizationName: (org as { name?: string }).name || "Vendor Organization",
    orgRole: member.org_role as "owner" | "manager" | "staff",
  };
}

export async function GET() {
  const ctx = await getCallerVendorMembership();
  if ("error" in ctx) {
    return NextResponse.json({ error: ctx.error }, { status: ctx.status });
  }

  const { adminClient, organizationId, organizationName, orgRole, user } = ctx;

  const [membersRes, pkgsRes, assignRes] = await Promise.all([
    adminClient
      .from("organization_members")
      .select("user_id, org_role, status, created_at")
      .eq("organization_id", organizationId)
      .order("created_at", { ascending: false }),
    adminClient
      .from("supply_packages")
      .select(
        "id, project_id, status, projects(id, name, code, state, district, status)"
      )
      .eq("vendor_org_id", organizationId)
      .eq("status", "active"),
    adminClient
      .from("project_team_assignments")
      .select("id, project_id, user_id, assigned_role, status")
      .eq("organization_id", organizationId),
  ]);

  if (membersRes.error) {
    return NextResponse.json(
      { error: membersRes.error.message },
      { status: 500 }
    );
  }

  const userIds = (membersRes.data ?? []).map((m) => m.user_id as string);
  const [profilesRes, rolesRes] =
    userIds.length > 0
      ? await Promise.all([
          adminClient
            .from("profiles")
            .select("id, full_name, email, phone, role")
            .in("id", userIds),
          adminClient
            .from("user_roles")
            .select("user_id, role")
            .in("user_id", userIds)
            .eq("status", "active"),
        ])
      : [{ data: [] }, { data: [] }];

  const profileMap = new Map<
    string,
    {
      id: string;
      full_name: string | null;
      email: string | null;
      phone: string | null;
      role: string | null;
    }
  >();
  for (const p of profilesRes.data ?? []) {
    profileMap.set(p.id as string, {
      id: p.id as string,
      full_name: p.full_name as string | null,
      email: p.email as string | null,
      phone: p.phone as string | null,
      role: p.role as string | null,
    });
  }

  const roleMap = new Map<string, string[]>();
  for (const r of rolesRes.data ?? []) {
    const uid = r.user_id as string;
    const arr = roleMap.get(uid) ?? [];
    arr.push(r.role as string);
    roleMap.set(uid, arr);
  }

  const members = (membersRes.data ?? []).map((m) => {
    const uid = m.user_id as string;
    const roles = roleMap.get(uid) ?? [];
    return {
      user_id: uid,
      org_role: m.org_role,
      status: m.status,
      created_at: m.created_at,
      is_installer:
        roles.includes("installer") || profileMap.get(uid)?.role === "installer",
      profiles: profileMap.get(uid) ?? null,
    };
  });

  return NextResponse.json({
    currentUserId: user.id,
    organization: {
      id: organizationId,
      name: organizationName,
      org_role: orgRole,
    },
    members,
    supplyPackages: pkgsRes.data ?? [],
    projectAssignments: assignRes.data ?? [],
  });
}

export async function POST(req: Request) {
  const ctx = await getCallerVendorMembership();
  if ("error" in ctx) {
    return NextResponse.json({ error: ctx.error }, { status: ctx.status });
  }

  if (ctx.orgRole !== "owner" && ctx.orgRole !== "manager") {
    return NextResponse.json(
      { error: "Only Vendor Owner or Supervisor can manage team members" },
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
    const isInstaller = data.member_type === "installer";
    const orgRole = data.member_type === "manager" ? "manager" : "staff";
    const globalRole = isInstaller ? "installer" : "vendor";

    const { data: created, error: authErr } =
      await adminClient.auth.admin.createUser({
        email: data.email.toLowerCase(),
        password: data.password,
        email_confirm: true,
        user_metadata: { full_name: data.full_name },
      });

    if (authErr || !created.user) {
      return NextResponse.json(
        { error: authErr?.message ?? "Failed to create auth account" },
        { status: 400 }
      );
    }

    const newUserId = created.user.id;

    try {
      const { error: profErr } = await adminClient.from("profiles").upsert({
        id: newUserId,
        email: data.email.toLowerCase(),
        full_name: data.full_name,
        phone: data.phone || null,
        role: globalRole,
        status: "active",
      });
      if (profErr) throw new Error(profErr.message);

      const { error: roleErr } = await adminClient.from("user_roles").upsert(
        { user_id: newUserId, role: globalRole, status: "active" },
        { onConflict: "user_id,role" }
      );
      if (roleErr) throw new Error(roleErr.message);

      const { error: memErr } = await adminClient
        .from("organization_members")
        .insert({
          organization_id: organizationId,
          user_id: newUserId,
          org_role: orgRole,
          status: "active",
        });
      if (memErr) throw new Error(memErr.message);

      if (data.project_ids && data.project_ids.length > 0) {
        const { error: paErr } = await adminClient
          .from("project_team_assignments")
          .upsert(
            data.project_ids.map((pid) => ({
              project_id: pid,
              organization_id: organizationId,
              user_id: newUserId,
              assigned_role: orgRole,
              status: "active",
              assigned_by: user.id,
            })),
            { onConflict: "project_id,organization_id,user_id" }
          );
        if (paErr) throw new Error(paErr.message);
      }

      return NextResponse.json({
        success: true,
        user_id: newUserId,
        member_type: data.member_type,
      });
    } catch (err) {
      await adminClient.auth.admin.deleteUser(newUserId);
      return NextResponse.json(
        {
          error:
            err instanceof Error ? err.message : "Failed to provision member",
        },
        { status: 500 }
      );
    }
  }

  if (data.action === "toggle_status") {
    if (data.user_id === user.id) {
      return NextResponse.json(
        { error: "You cannot deactivate your own account" },
        { status: 400 }
      );
    }
    const { error } = await adminClient
      .from("organization_members")
      .update({ status: data.status })
      .eq("organization_id", organizationId)
      .eq("user_id", data.user_id);
    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }
    return NextResponse.json({ success: true });
  }

  // assign_projects
  await adminClient
    .from("project_team_assignments")
    .delete()
    .eq("organization_id", organizationId)
    .eq("user_id", data.user_id);

  if (data.project_ids.length > 0) {
    const { error } = await adminClient
      .from("project_team_assignments")
      .insert(
        data.project_ids.map((pid) => ({
          project_id: pid,
          organization_id: organizationId,
          user_id: data.user_id,
          assigned_role: data.assigned_role,
          status: "active",
          assigned_by: user.id,
        }))
      );
    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }
  }

  return NextResponse.json({ success: true });
}
