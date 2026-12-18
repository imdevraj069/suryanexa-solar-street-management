import type { SupabaseClient } from "@supabase/supabase-js";

export interface ProvisionDriverInput {
  adminClient: SupabaseClient;
  organizationId: string;
  name: string;
  phone?: string | null;
  email?: string | null;
  vehicleNumber?: string | null;
}

export interface ProvisionDriverResult {
  driverId: string;
  email: string;
  tempPassword: string | null;
  created: boolean;
}

export async function provisionOrResolveDriver(
  input: ProvisionDriverInput
): Promise<ProvisionDriverResult> {
  const { adminClient, organizationId, name, phone, email, vehicleNumber } = input;
  const cleanName = name.trim();
  const cleanPhone = phone?.trim() || null;
  const cleanDigits = (cleanPhone || cleanName).replace(/[^a-zA-Z0-9]/g, "").toLowerCase();
  const resolvedEmail =
    email?.trim().toLowerCase() ||
    `${cleanDigits || "driver"}-${Date.now().toString(36).slice(-4)}@driver.suryasangam.local`;

  // Check if driver already exists by email or phone
  const { data: byEmail } = await adminClient
    .from("profiles")
    .select("id, email")
    .eq("email", resolvedEmail)
    .maybeSingle();

  if (byEmail?.id) {
    const { data: trackRow } = await adminClient
      .from("driver_tracking")
      .select("temp_password")
      .eq("driver_id", byEmail.id)
      .maybeSingle();
    return {
      driverId: byEmail.id as string,
      email: (byEmail.email as string) || resolvedEmail,
      tempPassword: (trackRow?.temp_password as string | null) ?? null,
      created: false,
    };
  }

  if (cleanPhone) {
    const { data: byPhone } = await adminClient
      .from("profiles")
      .select("id, email")
      .eq("phone", cleanPhone)
      .eq("role", "driver")
      .maybeSingle();
    if (byPhone?.id) {
      const { data: trackRow } = await adminClient
        .from("driver_tracking")
        .select("temp_password")
        .eq("driver_id", byPhone.id)
        .maybeSingle();
      return {
        driverId: byPhone.id as string,
        email: (byPhone.email as string) || resolvedEmail,
        tempPassword: (trackRow?.temp_password as string | null) ?? null,
        created: false,
      };
    }
  }

  const tempPassword = `Drv@${Math.random().toString(36).slice(2, 8).toUpperCase()}`;

  const { data: authData, error: authErr } = await adminClient.auth.admin.createUser({
    email: resolvedEmail,
    password: tempPassword,
    email_confirm: true,
    user_metadata: { name: cleanName },
  });

  if (authErr || !authData.user) {
    throw new Error(authErr?.message ?? "Failed to create driver auth account");
  }

  const driverId = authData.user.id;

  const { error: profileErr } = await adminClient.from("profiles").upsert({
    id: driverId,
    full_name: cleanName,
    email: resolvedEmail,
    phone: cleanPhone,
    role: "driver",
    is_active: true,
    status: "active",
  });
  if (profileErr) {
    await adminClient.auth.admin.deleteUser(driverId);
    throw new Error(profileErr.message);
  }

  const { error: roleErr } = await adminClient.from("user_roles").upsert({
    user_id: driverId,
    role: "driver",
    status: "active",
  });
  if (roleErr) {
    await adminClient.auth.admin.deleteUser(driverId);
    throw new Error(roleErr.message);
  }

  const { error: memErr } = await adminClient.from("organization_members").upsert({
    organization_id: organizationId,
    user_id: driverId,
    org_role: "staff",
    status: "active",
  });
  if (memErr) {
    await adminClient.auth.admin.deleteUser(driverId);
    throw new Error(memErr.message);
  }

  const { error: trackErr } = await adminClient.from("driver_tracking").upsert({
    driver_id: driverId,
    vehicle_number: vehicleNumber?.trim() || null,
    is_active: true,
    temp_password: tempPassword,
  });
  if (trackErr) {
    await adminClient.auth.admin.deleteUser(driverId);
    throw new Error(trackErr.message);
  }

  return {
    driverId,
    email: resolvedEmail,
    tempPassword,
    created: true,
  };
}
