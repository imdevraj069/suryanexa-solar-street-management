import type { Product, ProductCategory } from "@/types";
import { DEMO_TRADER_USER_ID, requireTraderSession } from "../shared/authShared";
import {
  isBrowser,
  readJsonStorage,
  simulateLatency,
  STORAGE_KEYS,
  writeJsonStorage,
} from "../shared/localStore";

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

interface CounterMeta {
  seededProductTraders?: string[];
  seededConsignmentTraders?: string[];
  consignmentSeq?: number;
}

const DEMO_PRODUCTS_TEMPLATE: ProductInput[] = [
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
  {
    name: "IP66 LED Street-Light Luminaire 24W",
    category: "LED Luminaire",
    brand: "Havells Surya",
    modelSpec: "SL-24W · 3600lm 5700K Die-Cast",
    unit: "Nos",
    defaultQuantity: 40,
    hsnCode: "94054090",
    warrantyMonths: 60,
    serialTracking: true,
  },
  {
    name: "Hot-Dip GI Octagonal Pole 6m",
    category: "Pole",
    brand: "Bajaj Electricals",
    modelSpec: "6.0m · 3mm Wall · 70mm Top + Arm",
    unit: "Nos",
    defaultQuantity: 40,
    hsnCode: "73089090",
    warrantyMonths: 120,
    serialTracking: false,
  },
  {
    name: "MPPT Dusk-to-Dawn Charge Controller 10A",
    category: "Controller",
    brand: "Microtek Solar",
    modelSpec: "MTK-MPPT-12/24V-10A · IP67 Dimming",
    unit: "Nos",
    defaultQuantity: 40,
    hsnCode: "85044090",
    warrantyMonths: 36,
    serialTracking: true,
  },
];

function createSeedProductsForTrader(traderId: string): Product[] {
  const baseTime = Date.now() - 1000 * 60 * 60 * 24 * 5;
  return DEMO_PRODUCTS_TEMPLATE.map((item, index) => {
    const ts = new Date(baseTime + index * 1000 * 60 * 30).toISOString();
    return {
      id: `prod-${traderId.slice(-6)}-${index + 1}`,
      traderId,
      ...item,
      createdAt: ts,
      updatedAt: ts,
    };
  });
}

function ensureDemoProductsSeeded(traderId: string): Product[] {
  const allProducts = readJsonStorage<Product[]>(STORAGE_KEYS.PRODUCTS, []);
  if (traderId !== DEMO_TRADER_USER_ID) {
    return allProducts;
  }

  const meta = readJsonStorage<CounterMeta>(STORAGE_KEYS.COUNTERS, {});
  const seededList = meta.seededProductTraders || [];
  if (seededList.includes(traderId)) {
    return allProducts;
  }

  const existingForTrader = allProducts.some((p) => p.traderId === traderId);
  const nextProducts = existingForTrader
    ? allProducts
    : [...createSeedProductsForTrader(traderId), ...allProducts];

  if (!existingForTrader) {
    writeJsonStorage(STORAGE_KEYS.PRODUCTS, nextProducts);
  }
  writeJsonStorage<CounterMeta>(STORAGE_KEYS.COUNTERS, {
    ...meta,
    seededProductTraders: [...seededList, traderId],
  });

  return nextProducts;
}

export const productService = {
  async list(traderId: string): Promise<Product[]> {
    await simulateLatency(300, 600);
    if (!isBrowser()) return [];
    requireTraderSession();
    const all = ensureDemoProductsSeeded(traderId);
    return all
      .filter((p) => p.traderId === traderId)
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  },

  async get(traderId: string, productId: string): Promise<Product | null> {
    await simulateLatency(250, 450);
    if (!isBrowser()) return null;
    requireTraderSession();
    const all = ensureDemoProductsSeeded(traderId);
    return (
      all.find((p) => p.traderId === traderId && p.id === productId) || null
    );
  },

  async create(traderId: string, input: ProductInput): Promise<Product> {
    await simulateLatency(350, 700);
    if (!isBrowser()) {
      throw new Error("Product creation requires a browser session.");
    }
    requireTraderSession();
    const all = ensureDemoProductsSeeded(traderId);
    const now = new Date().toISOString();
    const created: Product = {
      id: `prod-${Date.now().toString(36)}-${Math.random()
        .toString(36)
        .slice(2, 6)}`,
      traderId,
      name: input.name.trim(),
      category: input.category,
      brand: input.brand.trim(),
      modelSpec: input.modelSpec.trim(),
      unit: input.unit.trim(),
      defaultQuantity: Number(input.defaultQuantity),
      hsnCode: input.hsnCode?.trim() || undefined,
      warrantyMonths: Number(input.warrantyMonths),
      serialTracking: Boolean(input.serialTracking),
      createdAt: now,
      updatedAt: now,
    };
    const next = [created, ...all];
    writeJsonStorage(STORAGE_KEYS.PRODUCTS, next);
    return created;
  },

  async update(
    traderId: string,
    productId: string,
    input: ProductInput
  ): Promise<Product> {
    await simulateLatency(350, 680);
    if (!isBrowser()) {
      throw new Error("Product update requires a browser session.");
    }
    requireTraderSession();
    const all = ensureDemoProductsSeeded(traderId);
    const idx = all.findIndex(
      (p) => p.traderId === traderId && p.id === productId
    );
    if (idx === -1) {
      throw new Error("Product not found.");
    }

    const updated: Product = {
      ...all[idx],
      name: input.name.trim(),
      category: input.category,
      brand: input.brand.trim(),
      modelSpec: input.modelSpec.trim(),
      unit: input.unit.trim(),
      defaultQuantity: Number(input.defaultQuantity),
      hsnCode: input.hsnCode?.trim() || undefined,
      warrantyMonths: Number(input.warrantyMonths),
      serialTracking: Boolean(input.serialTracking),
      updatedAt: new Date().toISOString(),
    };

    const next = [...all];
    next[idx] = updated;
    writeJsonStorage(STORAGE_KEYS.PRODUCTS, next);
    return updated;
  },

  async delete(traderId: string, productId: string): Promise<Product> {
    await simulateLatency(300, 600);
    if (!isBrowser()) {
      throw new Error("Product deletion requires a browser session.");
    }
    requireTraderSession();
    const all = ensureDemoProductsSeeded(traderId);
    const target = all.find(
      (p) => p.traderId === traderId && p.id === productId
    );
    if (!target) {
      throw new Error("Product not found.");
    }
    const next = all.filter(
      (p) => !(p.traderId === traderId && p.id === productId)
    );
    writeJsonStorage(STORAGE_KEYS.PRODUCTS, next);
    return target;
  },

  async restore(traderId: string, product: Product): Promise<Product> {
    await simulateLatency(300, 550);
    if (!isBrowser()) {
      throw new Error("Product restore requires a browser session.");
    }
    requireTraderSession();
    const all = ensureDemoProductsSeeded(traderId);
    const exists = all.some(
      (p) => p.traderId === traderId && p.id === product.id
    );
    if (exists) return product;
    const restored: Product = {
      ...product,
      traderId,
      updatedAt: new Date().toISOString(),
    };
    writeJsonStorage(STORAGE_KEYS.PRODUCTS, [restored, ...all]);
    return restored;
  },

  async seedStarterProducts(traderId: string): Promise<Product[]> {
    await simulateLatency(380, 650);
    if (!isBrowser()) return [];
    requireTraderSession();
    const all = readJsonStorage<Product[]>(STORAGE_KEYS.PRODUCTS, []);
    const existing = all.filter((p) => p.traderId === traderId);
    if (existing.length > 0) return existing;
    const seeded = createSeedProductsForTrader(traderId);
    writeJsonStorage(STORAGE_KEYS.PRODUCTS, [...seeded, ...all]);
    return seeded;
  },
};
