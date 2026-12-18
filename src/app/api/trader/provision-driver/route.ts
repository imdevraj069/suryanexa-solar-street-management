import { NextResponse } from "next/server";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { provisionOrResolveDriver } from "@/lib/supabase/provisionDriver";

const bodySchema = z.object({
  consignment_id: z.string().uuid(),
  name: z.string().trim().min(2),
  phone: z.string().trim().optional().nullable(),
  email: z.string().trim().email().optional().nullable(),
  vehicle_number: z.string().trim().optional().nullable(),
});

export async function POST(req: Request) {
  const supabase = await createClient();
  const {
    data: { user },
    error: authErr,
  } = await supabase.auth.getUser();

  let callerUserId = user?.id ?? null;

  // Also allow Bearer JWT from Flutter mobile app
  if (!callerUserId) {
    const authHeader = req.headers.get("authorization") || "";
    const token = authHeader.replace(/^Bearer\s+/i, "").trim();
    if (token) {
      const adminClient = createAdminClient();
      const { data: tokenUser } = await adminClient.auth.getUser(token);
      callerUserId = tokenUser.user?.id ?? null;
    }
  }

  if (authErr && !callerUserId) {
    return NextResponse.json({ error: "Authentication required" }, { status: 401 });
  }
  if (!callerUserId) {
    return NextResponse.json({ error: "Authentication required" }, { status: 401 });
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const parsed = bodySchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid driver payload" },
      { status: 400 }
    );
  }

  const adminClient = createAdminClient();
  const { data: member } = await adminClient
    .from("organization_members")
    .select("organization_id")
    .eq("user_id", callerUserId)
    .eq("status", "active")
    .maybeSingle();

  if (!member?.organization_id) {
    return NextResponse.json({ error: "Active organization membership required" }, { status: 403 });
  }

  try {
    const result = await provisionOrResolveDriver({
      adminClient,
      organizationId: member.organization_id as string,
      name: parsed.data.name,
      phone: parsed.data.phone,
      email: parsed.data.email,
      vehicleNumber: parsed.data.vehicle_number,
    });

    await adminClient
      .from("consignments")
      .update({ driver_id: result.driverId, updated_at: new Date().toISOString() })
      .eq("id", parsed.data.consignment_id);

    return NextResponse.json({ success: true, ...result });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to provision driver" },
      { status: 500 }
    );
  }
}
