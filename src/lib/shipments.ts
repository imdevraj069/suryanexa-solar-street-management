import type {
  Consignment,
  ConsignmentItem,
  ConsignmentShipment,
  Driver,
  EWayBill,
  LoadingProof,
  Vehicle,
} from "@/types";
import {
  ewayBillSchema,
  driverSchema,
  vehicleSchema,
} from "./validators";

export function isSplitConsignment(
  target: { isSplitShipment?: boolean; shipments?: ConsignmentShipment[] } | null | undefined
): boolean {
  return Boolean(
    target?.isSplitShipment &&
      Array.isArray(target.shipments) &&
      target.shipments.length > 1
  );
}

export function createShipmentId(existing: ConsignmentShipment[]): string {
  const used = new Set(existing.map((s) => s.id));
  let idx = existing.length + 1;
  while (used.has(`SHP-${idx}`)) {
    idx += 1;
  }
  return `SHP-${idx}`;
}

export function getShipmentTotalUnits(shipment: ConsignmentShipment): number {
  return shipment.items.reduce(
    (sum, item) => sum + (item.plannedQuantity || 0),
    0
  );
}

export function getShipmentLabelById(
  shipments: ConsignmentShipment[],
  id?: string
): string | null {
  if (!id) return null;
  return shipments.find((s) => s.id === id)?.label || null;
}

export function resolveShipmentEWayBill(
  shipment: ConsignmentShipment,
  shipments: ConsignmentShipment[]
): Partial<EWayBill> | undefined {
  const visited = new Set<string>();
  let current: ConsignmentShipment | undefined = shipment;
  while (current?.sameEwayBillAs && !visited.has(current.id)) {
    visited.add(current.id);
    const target = shipments.find((s) => s.id === current?.sameEwayBillAs);
    if (!target) break;
    current = target;
  }
  return current?.ewayBill;
}

export function resolveShipmentDriver(
  shipment: ConsignmentShipment,
  shipments: ConsignmentShipment[]
): Partial<Driver> | undefined {
  const visited = new Set<string>();
  let current: ConsignmentShipment | undefined = shipment;
  while (current?.sameDriverAs && !visited.has(current.id)) {
    visited.add(current.id);
    const target = shipments.find((s) => s.id === current?.sameDriverAs);
    if (!target) break;
    current = target;
  }
  return current?.driver;
}

export function resolveShipmentVehicle(
  shipment: ConsignmentShipment,
  shipments: ConsignmentShipment[]
): Partial<Vehicle> | undefined {
  const visited = new Set<string>();
  let current: ConsignmentShipment | undefined = shipment;
  while (current?.sameVehicleAs && !visited.has(current.id)) {
    visited.add(current.id);
    const target = shipments.find((s) => s.id === current?.sameVehicleAs);
    if (!target) break;
    current = target;
  }
  return current?.vehicle;
}

export function resolveShipmentLoadingProof(
  shipment: ConsignmentShipment
): LoadingProof | undefined {
  // Each shipment must carry its own unique live loading proof video.
  return shipment.loadingProof;
}

export function isShipmentSubmitted(shipment: ConsignmentShipment): boolean {
  const st = shipment.status;
  return Boolean(
    st &&
      st !== "DRAFT" &&
      st !== "LOADED" &&
      st !== "RESUBMISSION_REQUESTED"
  );
}

export interface ShipmentProgress {
  total: number;
  submitted: number;
  pending: number;
  pendingShipments: ConsignmentShipment[];
  submittedShipments: ConsignmentShipment[];
  isPartiallySubmitted: boolean;
  allSubmitted: boolean;
  nextPendingShipmentId?: string;
}

export function getShipmentProgress(
  target: { isSplitShipment?: boolean; shipments?: ConsignmentShipment[] } | null | undefined
): ShipmentProgress {
  const shipments =
    isSplitConsignment(target) && target?.shipments ? target.shipments : [];
  if (shipments.length === 0) {
    return {
      total: 1,
      submitted: 0,
      pending: 1,
      pendingShipments: [],
      submittedShipments: [],
      isPartiallySubmitted: false,
      allSubmitted: false,
    };
  }
  const submittedShipments = shipments.filter(isShipmentSubmitted);
  const pendingShipments = shipments.filter((s) => !isShipmentSubmitted(s));
  return {
    total: shipments.length,
    submitted: submittedShipments.length,
    pending: pendingShipments.length,
    pendingShipments,
    submittedShipments,
    isPartiallySubmitted:
      submittedShipments.length > 0 && pendingShipments.length > 0,
    allSubmitted: pendingShipments.length === 0,
    nextPendingShipmentId: pendingShipments[0]?.id,
  };
}

export function isConsignmentIncomplete(consignment: Consignment): boolean {
  if (
    consignment.status === "DRAFT" ||
    consignment.status === "LOADED" ||
    consignment.status === "RESUBMISSION_REQUESTED"
  ) {
    return true;
  }
  if (isSplitConsignment(consignment)) {
    const progress = getShipmentProgress(consignment);
    return progress.pending > 0;
  }
  return false;
}

export function isConsignmentOngoing(consignment: Consignment): boolean {
  if (consignment.status === "REJECTED" || consignment.status === "COMPLETED") {
    return false;
  }
  if (
    consignment.status === "DRAFT" ||
    consignment.status === "LOADED" ||
    consignment.status === "RESUBMISSION_REQUESTED"
  ) {
    return false;
  }
  if (
    consignment.status === "DELIVERY_VERIFIED" ||
    consignment.status === "DELIVERED"
  ) {
    return false;
  }
  return true;
}

export function isEWayBillComplete(ewayBill?: Partial<EWayBill>): boolean {
  if (!ewayBill) return false;
  return ewayBillSchema.safeParse({
    ewayBillNumber: ewayBill.ewayBillNumber || "",
    validityDate: ewayBill.validityDate || "",
    fromState: ewayBill.fromState || "",
    toState: ewayBill.toState || "",
    invoiceValue: ewayBill.invoiceValue,
    fileAssetId: ewayBill.fileAssetId || "",
  }).success;
}

export function isDriverComplete(driver?: Partial<Driver>): boolean {
  if (!driver) return false;
  return driverSchema.safeParse({
    name: driver.name || "",
    phone: driver.phone || "",
    licenceNumber: driver.licenceNumber || "",
    licenceExpiryDate: driver.licenceExpiryDate || "",
    photoAssetId: driver.photoAssetId,
  }).success;
}

export function isVehicleComplete(vehicle?: Partial<Vehicle>): boolean {
  if (!vehicle) return false;
  return vehicleSchema.safeParse({
    registrationNumber: vehicle.registrationNumber || "",
    vehicleType: vehicle.vehicleType || "",
    capacityTons: vehicle.capacityTons,
    photoAssetId: vehicle.photoAssetId || "",
  }).success;
}

export function isLoadedItemsValid(items: ConsignmentItem[]): boolean {
  const activeItems = items.filter((i) => i.plannedQuantity > 0);
  if (activeItems.length === 0) return false;
  return activeItems.every((item) => {
    const loaded = item.loadedQuantity ?? item.plannedQuantity;
    if (!Number.isFinite(loaded) || loaded < 0) return false;
    if (loaded !== item.plannedQuantity) {
      return Boolean(item.mismatchRemark && item.mismatchRemark.trim());
    }
    return true;
  });
}

export function isShipmentStepComplete(
  step: 2 | 3 | 4 | 5,
  shipment: ConsignmentShipment,
  shipments: ConsignmentShipment[]
): boolean {
  switch (step) {
    case 2:
      return isEWayBillComplete(resolveShipmentEWayBill(shipment, shipments));
    case 3:
      return isDriverComplete(resolveShipmentDriver(shipment, shipments));
    case 4:
      return isVehicleComplete(resolveShipmentVehicle(shipment, shipments));
    case 5: {
      const proof = resolveShipmentLoadingProof(shipment);
      return Boolean(proof?.videoAssetId) && isLoadedItemsValid(shipment.items);
    }
  }
}

export function canSubmitSingleShipment(
  shipment: ConsignmentShipment,
  shipments: ConsignmentShipment[]
): boolean {
  if (isShipmentSubmitted(shipment)) return false;
  return (
    isShipmentStepComplete(2, shipment, shipments) &&
    isShipmentStepComplete(3, shipment, shipments) &&
    isShipmentStepComplete(4, shipment, shipments) &&
    isShipmentStepComplete(5, shipment, shipments)
  );
}

export interface ProductAllocationStatus {
  productId: string;
  productName: string;
  unit: string;
  plannedQuantity: number;
  allocatedQuantity: number;
  remainingQuantity: number;
  isExact: boolean;
  isOver: boolean;
}

export interface ShipmentAllocationSummary {
  byProduct: ProductAllocationStatus[];
  emptyShipments: string[];
  allExact: boolean;
  isValid: boolean;
}

export function getShipmentAllocationSummary(
  masterItems: ConsignmentItem[],
  shipments: ConsignmentShipment[]
): ShipmentAllocationSummary {
  const byProduct: ProductAllocationStatus[] = masterItems.map((item) => {
    const allocatedQuantity = shipments.reduce((sum, shp) => {
      const found = shp.items.find((si) => si.productId === item.productId);
      return sum + (found?.plannedQuantity || 0);
    }, 0);
    const remainingQuantity = item.plannedQuantity - allocatedQuantity;
    return {
      productId: item.productId,
      productName: item.productName,
      unit: item.unit,
      plannedQuantity: item.plannedQuantity,
      allocatedQuantity,
      remainingQuantity,
      isExact: remainingQuantity === 0,
      isOver: remainingQuantity < 0,
    };
  });

  const emptyShipments = shipments
    .filter((shp) => getShipmentTotalUnits(shp) <= 0)
    .map((shp) => shp.label);

  const allExact = byProduct.length > 0 && byProduct.every((p) => p.isExact);
  const isValid =
    shipments.length >= 2 && allExact && emptyShipments.length === 0;

  return {
    byProduct,
    emptyShipments,
    allExact,
    isValid,
  };
}

/**
 * Splits consignment master items evenly across `count` shipments.
 * Preserves existing shipment metadata (ewayBill/driver/vehicle/loadingProof) when passed in.
 */
export function buildAutoSplitShipments(
  masterItems: ConsignmentItem[],
  count: number,
  existingShipments: ConsignmentShipment[] = [],
  seedFirst?: {
    ewayBill?: Partial<EWayBill>;
    driver?: Partial<Driver>;
    vehicle?: Partial<Vehicle>;
    loadingProof?: LoadingProof;
  }
): ConsignmentShipment[] {
  const safeCount = Math.max(2, Math.min(10, Math.floor(count)));
  const now = new Date().toISOString();

  const nextShipments: ConsignmentShipment[] = Array.from(
    { length: safeCount },
    (_, idx) => {
      const prev = existingShipments[idx];
      return {
        id: prev?.id || `SHP-${idx + 1}`,
        label: prev?.label || `Shipment ${idx + 1}`,
        items: [],
        ewayBill:
          prev?.ewayBill ?? (idx === 0 ? seedFirst?.ewayBill : undefined),
        sameEwayBillAs: prev?.sameEwayBillAs,
        driver: prev?.driver ?? (idx === 0 ? seedFirst?.driver : undefined),
        sameDriverAs: prev?.sameDriverAs,
        vehicle: prev?.vehicle ?? (idx === 0 ? seedFirst?.vehicle : undefined),
        sameVehicleAs: prev?.sameVehicleAs,
        loadingProof:
          prev?.loadingProof ??
          (idx === 0 ? seedFirst?.loadingProof : undefined),
        status: prev?.status || "DRAFT",
        submittedAt: prev?.submittedAt,
        createdAt: prev?.createdAt || now,
        updatedAt: now,
      };
    }
  );

  for (const item of masterItems) {
    const baseQty = Math.floor(item.plannedQuantity / safeCount);
    let remainder = item.plannedQuantity % safeCount;
    let serialOffset = 0;

    for (let i = 0; i < safeCount; i += 1) {
      const allocatedQty = baseQty + (remainder > 0 ? 1 : 0);
      if (remainder > 0) remainder -= 1;

      const sliceSerials =
        allocatedQty > 0 && item.serialNumbers.length > 0
          ? item.serialNumbers.slice(serialOffset, serialOffset + allocatedQty)
          : [];
      serialOffset += sliceSerials.length;

      if (allocatedQty > 0) {
        nextShipments[i].items.push({
          ...item,
          plannedQuantity: allocatedQty,
          loadedQuantity: undefined,
          mismatchRemark: undefined,
          serialNumbers: sliceSerials,
        });
      }
    }
  }

  return nextShipments;
}

/**
 * Syncs shipment line items whenever the master Step 1 product list changes.
 * Keeps existing quantities for unchanged products, removes dropped products,
 * and ensures new products are tracked across the allocation view.
 */
export function syncShipmentItemsWithConsignment(
  masterItems: ConsignmentItem[],
  shipments: ConsignmentShipment[]
): ConsignmentShipment[] {
  const masterMap = new Map(masterItems.map((m) => [m.productId, m]));

  return shipments.map((shp) => {
    const updatedItems = shp.items
      .filter((si) => masterMap.has(si.productId))
      .map((si) => {
        const master = masterMap.get(si.productId)!;
        return {
          ...si,
          productName: master.productName,
          category: master.category,
          brand: master.brand,
          modelSpec: master.modelSpec,
          unit: master.unit,
          serialTracking: master.serialTracking,
        };
      });
    return {
      ...shp,
      items: updatedItems,
      updatedAt: new Date().toISOString(),
    };
  });
}

/**
 * Resolves linked E-Way Bill / driver / vehicle / loading proof snapshots so each
 * persisted shipment carries full readable data while keeping `same*As` metadata intact.
 */
export function normalizeShipmentsForSubmit(
  shipments: ConsignmentShipment[]
): ConsignmentShipment[] {
  const now = new Date().toISOString();
  return shipments.map((shp) => {
    const resolvedEwb = resolveShipmentEWayBill(shp, shipments);
    const resolvedDrv = resolveShipmentDriver(shp, shipments);
    const resolvedVeh = resolveShipmentVehicle(shp, shipments);
    const alreadySubmitted = isShipmentSubmitted(shp);

    return {
      ...shp,
      items: shp.items
        .filter((i) => i.plannedQuantity > 0)
        .map((i) => ({
          ...i,
          loadedQuantity: i.loadedQuantity ?? i.plannedQuantity,
        })),
      ewayBill: resolvedEwb ? { ...resolvedEwb } : undefined,
      driver: resolvedDrv ? { ...resolvedDrv } : undefined,
      vehicle: resolvedVeh ? { ...resolvedVeh } : undefined,
      loadingProof: shp.loadingProof ? { ...shp.loadingProof } : undefined,
      status: alreadySubmitted ? shp.status : "LOADED_PENDING_VERIFICATION",
      submittedAt: alreadySubmitted ? shp.submittedAt : now,
      updatedAt: now,
    };
  });
}

/**
 * Rolls up per-shipment loaded quantities, serials, and mismatch remarks into
 * top-level consignment items so existing Management/Vendor views remain accurate.
 */
export function aggregateConsignmentItemsFromShipments(
  masterItems: ConsignmentItem[],
  shipments: ConsignmentShipment[]
): ConsignmentItem[] {
  return masterItems.map((master) => {
    let totalLoaded = 0;
    const allSerials: string[] = [];
    const remarks: string[] = [];

    for (const shp of shipments) {
      const line = shp.items.find((i) => i.productId === master.productId);
      if (!line || line.plannedQuantity <= 0) continue;
      totalLoaded += line.loadedQuantity ?? line.plannedQuantity;
      if (line.serialNumbers.length > 0) {
        allSerials.push(...line.serialNumbers);
      }
      if (line.mismatchRemark && line.mismatchRemark.trim()) {
        remarks.push(`${shp.label}: ${line.mismatchRemark.trim()}`);
      }
    }

    const uniqueSerials = Array.from(
      new Set(allSerials.length > 0 ? allSerials : master.serialNumbers)
    );

    return {
      ...master,
      loadedQuantity: totalLoaded,
      serialNumbers: uniqueSerials,
      mismatchRemark: remarks.length > 0 ? remarks.join(" | ") : undefined,
    };
  });
}

export function isAssetReferencedByOtherShipment(
  assetId: string | undefined,
  currentShipmentId: string,
  shipments: ConsignmentShipment[]
): boolean {
  if (!assetId) return false;
  return shipments.some((shp) => {
    if (shp.id === currentShipmentId) return false;
    return (
      shp.ewayBill?.fileAssetId === assetId ||
      shp.driver?.photoAssetId === assetId ||
      shp.vehicle?.photoAssetId === assetId ||
      shp.loadingProof?.videoAssetId === assetId
    );
  });
}

export function getConsignmentTotalInvoiceValue(consignment: Consignment): number {
  if (isSplitConsignment(consignment) && consignment.shipments) {
    const seenEwb = new Set<string>();
    let total = 0;
    for (const shp of consignment.shipments) {
      const ewb = resolveShipmentEWayBill(shp, consignment.shipments);
      if (!ewb?.invoiceValue) continue;
      const key = shp.sameEwayBillAs
        ? `REF:${shp.sameEwayBillAs}`
        : ewb.ewayBillNumber || shp.id;
      if (seenEwb.has(key)) continue;
      seenEwb.add(key);
      total += ewb.invoiceValue;
    }
    if (total > 0) return total;
  }
  return consignment.ewayBill?.invoiceValue || 0;
}

export function summarizeShipmentTransport(consignment: Consignment): {
  shipmentCount: number;
  uniqueVehicles: string[];
  uniqueDrivers: string[];
  summaryText: string;
} {
  if (!isSplitConsignment(consignment) || !consignment.shipments) {
    const veh = consignment.vehicle?.registrationNumber;
    const drv = consignment.driver?.name;
    return {
      shipmentCount: 1,
      uniqueVehicles: veh ? [veh] : [],
      uniqueDrivers: drv ? [drv] : [],
      summaryText: veh || drv || "Pending",
    };
  }

  const vehicles = new Set<string>();
  const drivers = new Set<string>();
  for (const shp of consignment.shipments) {
    const v = resolveShipmentVehicle(shp, consignment.shipments);
    const d = resolveShipmentDriver(shp, consignment.shipments);
    if (v?.registrationNumber) vehicles.add(v.registrationNumber);
    if (d?.name) drivers.add(d.name);
  }

  const uniqueVehicles = Array.from(vehicles);
  const uniqueDrivers = Array.from(drivers);
  const parts: string[] = [];
  if (uniqueVehicles.length > 0) {
    parts.push(
      uniqueVehicles.length === 1
        ? "Same vehicle"
        : `${uniqueVehicles.length} vehicles`
    );
  }
  if (uniqueDrivers.length > 0) {
    parts.push(
      uniqueDrivers.length === 1
        ? "Same driver"
        : `${uniqueDrivers.length} drivers`
    );
  }

  return {
    shipmentCount: consignment.shipments.length,
    uniqueVehicles,
    uniqueDrivers,
    summaryText: parts.join(" · ") || `${consignment.shipments.length} shipments`,
  };
}
