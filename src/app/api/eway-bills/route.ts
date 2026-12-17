import { NextResponse } from "next/server";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";

const createEwayDocSchema = z.object({
  project_id: z.string().uuid(),
  consignment_id: z.string().uuid().optional().nullable(),
  trip_id: z.string().uuid().optional().nullable(),
  document_number: z.string().trim().min(1, "Document number is required"),
  drive_file_id: z.string().trim().min(1, "Google Drive file ID is required"),
  file_name: z.string().trim().min(1, "File name is required"),
});

async function getOrgContext() {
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
    .select("organization_id, org_role, status")
    .eq("user_id", user.id)
    .eq("status", "active")
    .maybeSingle();

  if (!member) {
    return { error: "Active organization membership required", status: 403 as const };
  }

  return {
    user,
    adminClient,
    organizationId: member.organization_id as string,
  };
}

export async function GET(req: Request) {
  const ctx = await getOrgContext();
  if ("error" in ctx) {
    return NextResponse.json({ error: ctx.error }, { status: ctx.status });
  }

  const { searchParams } = new URL(req.url);
  const projectId = searchParams.get("project_id");
  const consignmentId = searchParams.get("consignment_id");

  let query = ctx.adminClient
    .from("eway_bill_documents")
    .select(
      "id, project_id, consignment_id, trip_id, organization_id, document_number, drive_file_id, file_name, uploaded_by, created_at, profiles(full_name, email)"
    )
    .order("created_at", { ascending: false });

  if (projectId) query = query.eq("project_id", projectId);
  if (consignmentId) query = query.eq("consignment_id", consignmentId);

  const { data, error } = await query;
  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({ documents: data ?? [] });
}

export async function POST(req: Request) {
  const ctx = await getOrgContext();
  if ("error" in ctx) {
    return NextResponse.json({ error: ctx.error }, { status: ctx.status });
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const parsed = createEwayDocSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid E-Way bill payload" },
      { status: 400 }
    );
  }

  const { data: inserted, error } = await ctx.adminClient
    .from("eway_bill_documents")
    .insert({
      project_id: parsed.data.project_id,
      consignment_id: parsed.data.consignment_id || null,
      trip_id: parsed.data.trip_id || null,
      organization_id: ctx.organizationId,
      document_number: parsed.data.document_number,
      drive_file_id: parsed.data.drive_file_id,
      file_name: parsed.data.file_name,
      uploaded_by: ctx.user.id,
    })
    .select("id")
    .single();

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({ success: true, id: inserted.id });
}
