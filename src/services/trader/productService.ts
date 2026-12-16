import type { Product, ProductCategory } from "@/types";
import { createClient as createSupabaseClient } from "@/lib/supabase/client";

export interface ProductInput {
  name: string;
  category: ProductCategory;
  brand: string;
  modelSpec: string;
  unit: string;
  defaultQuantity: number;
  hsnCode?: string;
  warrantyMonths: number;
  serialTracking: boolean;
}

function mapRowToProduct(row: Record<string, unknown>, traderId: string): Product {
  const specs = (row.specifications as Record<string, unknown>) || {};
  return {
    id: row.id as string,
    traderId: (row.organization_id as string) || traderId,
    name: row.name as string,
    category: (row.category as ProductCategory) || "Solar Panel",
    brand: (specs.brand as string) || "",
    modelSpec: (specs.modelSpec as string) || "",
    unit: (row.unit as string) || "Nos",
    defaultQuantity: Number(specs.defaultQuantity ?? 40),
    hsnCode: (specs.hsnCode as string) || undefined,
    warrantyMonths: Number(specs.warrantyMonths ?? 60),
    serialTracking: Boolean(specs.serialTracking ?? true),
    createdAt: (row.created_at as string) || new Date().toISOString(),
    updatedAt: (row.updated_at as string) || new Date().toISOString(),
  };
}

async function resolveOrgId(traderId: string): Promise<string | null> {
  const supabase = createSupabaseClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return null;
  const { data: member } = await supabase
    .from("organization_members")
    .select("organization_id")
    .eq("user_id", user.id)
    .eq("status", "active")
    .maybeSingle();
  return (member?.organization_id as string) || traderId || null;
}

export const productService = {
  async list(traderId: string): Promise<Product[]> {
    const supabase = createSupabaseClient();
    const orgId = await resolveOrgId(traderId);
    const query = supabase
      .from("products")
      .select("*")
      .eq("is_active", true)
      .order("updated_at", { ascending: false });

    const { data, error } = orgId
      ? await query.eq("organization_id", orgId)
      : await query;

    if (error || !data) return [];
    return data.map((row) => mapRowToProduct(row as Record<string, unknown>, traderId));
  },

  async get(traderId: string, productId: string): Promise<Product | null> {
    const supabase = createSupabaseClient();
    const { data, error } = await supabase
      .from("products")
      .select("*")
      .eq("id", productId)
      .maybeSingle();

    if (error || !data) return null;
    return mapRowToProduct(data as Record<string, unknown>, traderId);
  },

  async create(traderId: string, input: ProductInput): Promise<Product> {
    const supabase = createSupabaseClient();
    const orgId = await resolveOrgId(traderId);
    const sku = `SKU-${Date.now().toString(36).toUpperCase()}`;

    const { data, error } = await supabase
      .from("products")
      .insert({
        organization_id: orgId,
        sku,
        name: input.name.trim(),
        category: input.category,
        unit: input.unit.trim(),
        specifications: {
          brand: input.brand.trim(),
          modelSpec: input.modelSpec.trim(),
          defaultQuantity: Number(input.defaultQuantity),
          hsnCode: input.hsnCode?.trim() || null,
          warrantyMonths: Number(input.warrantyMonths),
          serialTracking: Boolean(input.serialTracking),
        },
        is_active: true,
      })
      .select()
      .single();

    if (error || !data) {
      throw new Error(error?.message || "Failed to create product in Supabase.");
    }
    return mapRowToProduct(data as Record<string, unknown>, traderId);
  },

  async update(
    traderId: string,
    productId: string,
    input: ProductInput
  ): Promise<Product> {
    const supabase = createSupabaseClient();
    const { data, error } = await supabase
      .from("products")
      .update({
        name: input.name.trim(),
        category: input.category,
        unit: input.unit.trim(),
        specifications: {
          brand: input.brand.trim(),
          modelSpec: input.modelSpec.trim(),
          defaultQuantity: Number(input.defaultQuantity),
          hsnCode: input.hsnCode?.trim() || null,
          warrantyMonths: Number(input.warrantyMonths),
          serialTracking: Boolean(input.serialTracking),
        },
        updated_at: new Date().toISOString(),
      })
      .eq("id", productId)
      .select()
      .single();

    if (error || !data) {
      throw new Error(error?.message || "Failed to update product in Supabase.");
    }
    return mapRowToProduct(data as Record<string, unknown>, traderId);
  },


  async seedStarterProducts(traderId: string): Promise<Product[]> {
    const existing = await this.list(traderId);
    if (existing.length > 0) return existing;
    const starter: ProductInput[] = [
      {
        name: "Mono-PERC Solar PV Module 75Wp",
        category: "Solar Panel",
        brand: "Waaree Energies",
        modelSpec: "WS-75M · 12V ALMM Certified",
        unit: "Nos",
        defaultQuantity: 40,
        hsnCode: "85414300",
        warrantyMonths: 300,
        serialTracking: true,
      },
      {
        name: "LiFePO4 Solar Battery 12.8V 30Ah",
        category: "Battery",
        brand: "Luminous Solar",
        modelSpec: "LPFP-12.8-30 · IP65 Smart BMS",
        unit: "Nos",
        defaultQuantity: 40,
        hsnCode: "85076000",
        warrantyMonths: 60,
        serialTracking: true,
      },
    ];
    const created: Product[] = [];
    for (const item of starter) {
      created.push(await this.create(traderId, item));
    }
    return created;
  },

  async remove(_traderId: string, productId: string): Promise<void> {
    const supabase = createSupabaseClient();
    const { error } = await supabase
      .from("products")
      .update({ is_active: false, updated_at: new Date().toISOString() })
      .eq("id", productId);
    if (error) {
      throw new Error(error.message);
    }
  },
};
