"use client";

import React, { useEffect, useMemo, useState } from "react";
import { Controller, useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import type { z } from "zod";
import {
  AlertTriangle,
  ArrowRight,
  Barcode,
  Check,
  CheckCircle2,
  Minus,
  Package,
  PackagePlus,
  Plus,
  Search,
  Trash2,
} from "lucide-react";
import { toast } from "sonner";
import type {
  ConsignmentItem,
  ConsignmentShipment,
  Product,
  ProductCategory,
} from "@/types";
import { PRODUCT_CATEGORIES, PRODUCT_UNITS } from "@/lib/constants";
import { productSchema, type ProductFormValues } from "@/lib/validators";
import { getShipmentAllocationSummary } from "@/lib/shipments";
import { ShipmentSplitter } from "./ShipmentSplitter";
import { productService } from "@/services/trader/productService";
import { parseSerialNumbers } from "@/lib/formatters";
import { Button } from "@/components/ui/Button";
import { Badge } from "@/components/ui/Badge";
import { Input } from "@/components/ui/Input";
import { Select } from "@/components/ui/Select";
import { Toggle } from "@/components/ui/Toggle";
import { Modal } from "@/components/ui/Modal";
import { ConfirmModal } from "@/components/ui/ConfirmModal";
import { CardSkeleton } from "@/components/ui/Skeleton";
import { cn } from "@/lib/cn";

type ProductFormInput = z.input<typeof productSchema>;

interface Step1ProductsProps {
  traderId: string;
  items: ConsignmentItem[];
  onChangeItems: (items: ConsignmentItem[]) => void;
  onNext: () => void;
  isSplitShipment?: boolean;
  shipments?: ConsignmentShipment[];
  onToggleSplit?: (split: boolean) => void;
  onChangeShipments?: (next: ConsignmentShipment[]) => void;
}

export function Step1Products({
  traderId,
  items,
  onChangeItems,
  onNext,
  isSplitShipment = false,
  shipments = [],
  onToggleSplit,
  onChangeShipments,
}: Step1ProductsProps) {
  const [catalogue, setCatalogue] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [customModalOpen, setCustomModalOpen] = useState(false);
  const [productToDelete, setProductToDelete] = useState<Product | null>(null);
  const [deletingProduct, setDeletingProduct] = useState(false);

  // Local text state for serial textareas so newlines/commas don't get stripped mid-typing
  const [serialDrafts, setSerialDrafts] = useState<Record<string, string>>({});

  const {
    register: registerCustom,
    control: controlCustom,
    handleSubmit: handleCustomSubmit,
    reset: resetCustomForm,
    formState: {
      errors: customErrors,
      isValid: isCustomValid,
      isSubmitting: isCreatingCustom,
    },
  } = useForm<ProductFormInput, unknown, ProductFormValues>({
    resolver: zodResolver(productSchema),
    mode: "onChange",
    defaultValues: {
      name: "",
      category: "Solar Panel",
      brand: "",
      modelSpec: "",
      unit: "Nos",
      defaultQuantity: 20,
      hsnCode: "",
      warrantyMonths: 60,
      serialTracking: true,
    },
  });

  useEffect(() => {
    let active = true;
    productService
      .list(traderId)
      .then((list) => {
        if (active) setCatalogue(list);
      })
      .catch(() => {
        if (active) toast.error("Failed to load product catalogue");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [traderId]);

  const selectedMap = useMemo(() => {
    const map = new Map<string, ConsignmentItem>();
    items.forEach((item) => map.set(item.productId, item));
    return map;
  }, [items]);

  const filteredCatalogue = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return catalogue;
    return catalogue.filter(
      (p) =>
        p.name.toLowerCase().includes(q) ||
        p.brand.toLowerCase().includes(q) ||
        p.category.toLowerCase().includes(q) ||
        p.modelSpec.toLowerCase().includes(q)
    );
  }, [catalogue, search]);

  const toggleProduct = (product: Product) => {
    if (selectedMap.has(product.id)) {
      onChangeItems(items.filter((i) => i.productId !== product.id));
    } else {
      const nextItem: ConsignmentItem = {
        productId: product.id,
        productName: product.name,
        category: product.category,
        brand: product.brand,
        modelSpec: product.modelSpec,
        unit: product.unit,
        serialTracking: product.serialTracking,
        plannedQuantity: product.defaultQuantity,
        serialNumbers: [],
      };
      onChangeItems([...items, nextItem]);
    }
  };

  const updateItemQuantity = (productId: string, nextQty: number) => {
    const safeQty = Math.max(1, Math.min(100000, Math.floor(nextQty || 1)));
    onChangeItems(
      items.map((item) =>
        item.productId === productId
          ? { ...item, plannedQuantity: safeQty }
          : item
      )
    );
  };

  const updateSerialText = (productId: string, rawText: string) => {
    setSerialDrafts((prev) => ({ ...prev, [productId]: rawText }));
    const parsed = parseSerialNumbers(rawText);
    onChangeItems(
      items.map((item) =>
        item.productId === productId ? { ...item, serialNumbers: parsed } : item
      )
    );
  };

  const handleCreateCustomItem = async (values: ProductFormValues) => {
    try {
      const created = await productService.create(traderId, {
        ...values,
        category: values.category as ProductCategory,
      });
      setCatalogue((prev) => [created, ...prev]);
      const addedItem: ConsignmentItem = {
        productId: created.id,
        productName: created.name,
        category: created.category,
        brand: created.brand,
        modelSpec: created.modelSpec,
        unit: created.unit,
        serialTracking: created.serialTracking,
        plannedQuantity: created.defaultQuantity,
        serialNumbers: [],
      };
      onChangeItems([...items, addedItem]);
      setCustomModalOpen(false);
      resetCustomForm();
      toast.success(`Added "${created.name}" to this shipment`);
    } catch {
      toast.error("Failed to add custom item");
    }
  };

  const handleConfirmDeleteProduct = async () => {
    if (!productToDelete) return;
    setDeletingProduct(true);
    try {
      const deleted = await productService.delete(traderId, productToDelete.id);
      setCatalogue((prev) => prev.filter((p) => p.id !== deleted.id));
      if (selectedMap.has(deleted.id)) {
        onChangeItems(items.filter((i) => i.productId !== deleted.id));
      }
      setProductToDelete(null);
      toast.success(`Deleted "${deleted.name}"`, {
        action: {
          label: "Undo",
          onClick: () => {
            void productService
              .restore(traderId, deleted)
              .then((restored) => {
                setCatalogue((prev) =>
                  prev.some((p) => p.id === restored.id)
                    ? prev
                    : [restored, ...prev]
                );
                toast.success(`Restored "${restored.name}"`);
              })
              .catch(() => toast.error("Failed to restore product"));
          },
        },
      });
    } catch {
      toast.error("Failed to delete product");
    } finally {
      setDeletingProduct(false);
    }
  };

  // Running Total grouped by unit
  const runningTotals = useMemo(() => {
    const byUnit = new Map<string, number>();
    let grandTotal = 0;
    items.forEach((item) => {
      grandTotal += item.plannedQuantity;
      byUnit.set(
        item.unit,
        (byUnit.get(item.unit) || 0) + item.plannedQuantity
      );
    });
    const unitSummary = Array.from(byUnit.entries())
      .map(([unit, qty]) => `${qty} ${unit}`)
      .join(" · ");
    return {
      skuCount: items.length,
      grandTotal,
      unitSummary: unitSummary || "0 units",
    };
  }, [items]);

  const splitAllocationValid = useMemo(() => {
    if (!isSplitShipment) return true;
    return getShipmentAllocationSummary(items, shipments).isValid;
  }, [isSplitShipment, items, shipments]);

  const isStepValid =
    items.length > 0 &&
    items.every((item) => item.plannedQuantity >= 1) &&
    splitAllocationValid;

  return (
    <div className="space-y-6">
      <div>
        <h2 className="font-display text-xl sm:text-2xl font-bold text-zinc-950">
          1. Products in This Shipment
        </h2>
        <p className="mt-1 font-sans text-xs sm:text-sm text-zinc-600">
          Pick equipment from your saved solar items or add custom items inline,
          set planned quantities, and optionally paste serial numbers.
        </p>
      </div>

      {/* Equipment Picker */}
      <div className="space-y-3">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <div className="relative flex h-10 w-full items-center rounded-full border border-zinc-200 bg-white px-4 shadow-2xs focus-within:border-emerald-500 focus-within:ring-2 focus-within:ring-emerald-500/20 sm:max-w-sm">
            <Search className="mr-2.5 h-4 w-4 text-zinc-400 shrink-0" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Filter available items..."
              aria-label="Filter available items"
              className="w-full bg-transparent font-sans text-xs sm:text-sm text-zinc-900 placeholder:text-zinc-400 focus:outline-none"
            />
          </div>
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={() => setCustomModalOpen(true)}
            leftIcon={<PackagePlus className="h-3.5 w-3.5 text-emerald-700" />}
          >
            Add Custom Item
          </Button>
        </div>

        {loading ? (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <CardSkeleton />
            <CardSkeleton />
          </div>
        ) : catalogue.length === 0 ? (
          <div className="rounded-2xl border border-[#ece8dc] bg-[#FAF8F3] p-6 text-center">
            <Package className="mx-auto h-8 w-8 text-emerald-700" />
            <p className="mt-2 font-display text-sm font-bold text-zinc-950">
              No saved items yet
            </p>
            <p className="mt-1 font-sans text-xs text-zinc-600">
              Add a custom item inline to start building this consignment.
            </p>
            <div className="mt-4 flex flex-wrap justify-center gap-2.5">
              <Button
                type="button"
                size="sm"
                variant="primary"
                onClick={() => setCustomModalOpen(true)}
                leftIcon={<PackagePlus className="h-3.5 w-3.5" />}
              >
                Add Custom Item
              </Button>
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            {filteredCatalogue.map((product) => {
              const isSelected = selectedMap.has(product.id);
              return (
                <div
                  key={product.id}
                  className={cn(
                    "flex items-start justify-between gap-2 rounded-2xl border p-3.5 transition-all",
                    isSelected
                      ? "border-emerald-600 bg-emerald-50/70 ring-1 ring-emerald-500/30"
                      : "border-[#ece8dc] bg-white hover:border-zinc-300"
                  )}
                >
                  <button
                    type="button"
                    onClick={() => toggleProduct(product)}
                    className="min-w-0 flex-1 text-left cursor-pointer focus:outline-none"
                  >
                    <div className="flex flex-wrap items-center gap-1.5">
                      <Badge variant="slate" className="px-2 py-0.5 text-[10px]">
                        {product.category}
                      </Badge>
                      {product.serialTracking && (
                        <Badge
                          variant="emerald"
                          className="px-2 py-0.5 text-[10px]"
                        >
                          Serials
                        </Badge>
                      )}
                    </div>
                    <p className="mt-1.5 font-display text-sm font-bold text-zinc-950 truncate">
                      {product.name}
                    </p>
                    <p className="font-sans text-xs text-zinc-500 truncate">
                      {product.brand} · Default {product.defaultQuantity}{" "}
                      {product.unit}
                    </p>
                  </button>

                  <div className="mt-0.5 flex shrink-0 items-center gap-1.5">
                    <button
                      type="button"
                      aria-label={`Delete ${product.name} from saved items`}
                      title="Delete saved product"
                      onClick={() => setProductToDelete(product)}
                      className="flex h-7 w-7 items-center justify-center rounded-full text-zinc-400 transition-colors hover:bg-rose-50 hover:text-rose-600 cursor-pointer"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>

                    <button
                      type="button"
                      aria-label={
                        isSelected
                          ? `Remove ${product.name} from shipment`
                          : `Add ${product.name} to shipment`
                      }
                      onClick={() => toggleProduct(product)}
                      className={cn(
                        "flex h-7 w-7 shrink-0 items-center justify-center rounded-full border transition-colors cursor-pointer",
                        isSelected
                          ? "border-emerald-700 bg-emerald-700 text-white"
                          : "border-zinc-300 bg-white text-zinc-500 hover:border-emerald-600 hover:text-emerald-700"
                      )}
                    >
                      {isSelected ? (
                        <Check className="h-4 w-4" />
                      ) : (
                        <Plus className="h-4 w-4" />
                      )}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Selected Line Items + Serial Numbers */}
      <div className="space-y-3 border-t border-zinc-200/80 pt-5">
        <div className="flex items-center justify-between">
          <h3 className="font-display text-sm sm:text-base font-bold text-zinc-950">
            Selected Shipment Items ({items.length})
          </h3>
          {items.length > 0 && (
            <span className="font-mono text-xs font-bold text-emerald-700">
              {runningTotals.unitSummary}
            </span>
          )}
        </div>

        {items.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-zinc-300 bg-[#FAF8F3] p-5 text-center font-sans text-xs text-zinc-500">
            Pick at least one product above to begin building this consignment.
          </div>
        ) : (
          <div className="space-y-3">
            {items.map((item) => {
              const rawText =
                serialDrafts[item.productId] ??
                item.serialNumbers.join("\n");
              const enteredCount = item.serialNumbers.length;
              const exactMatch =
                enteredCount > 0 && enteredCount === item.plannedQuantity;
              const mismatch =
                enteredCount > 0 && enteredCount !== item.plannedQuantity;

              return (
                <div
                  key={item.productId}
                  className="rounded-2xl border border-[#ece8dc] bg-white p-4 shadow-xs space-y-3"
                >
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                    <div className="min-w-0">
                      <p className="font-display text-sm font-bold text-zinc-950">
                        {item.productName}
                      </p>
                      <p className="font-sans text-xs text-zinc-500">
                        {item.brand} · {item.modelSpec}
                      </p>
                    </div>

                    <div className="flex items-center justify-between sm:justify-end gap-3">
                      <div className="flex items-center rounded-xl border border-zinc-200 bg-zinc-50 p-1">
                        <button
                          type="button"
                          aria-label={`Decrease quantity for ${item.productName}`}
                          onClick={() =>
                            updateItemQuantity(
                              item.productId,
                              item.plannedQuantity - 1
                            )
                          }
                          className="flex h-8 w-8 items-center justify-center rounded-lg text-zinc-700 hover:bg-white cursor-pointer"
                        >
                          <Minus className="h-3.5 w-3.5" />
                        </button>
                        <input
                          type="number"
                          min={1}
                          aria-label={`Planned quantity for ${item.productName}`}
                          value={item.plannedQuantity}
                          onChange={(e) =>
                            updateItemQuantity(
                              item.productId,
                              Number(e.target.value)
                            )
                          }
                          className="w-16 bg-transparent text-center font-mono text-sm font-bold text-zinc-950 focus:outline-none"
                        />
                        <button
                          type="button"
                          aria-label={`Increase quantity for ${item.productName}`}
                          onClick={() =>
                            updateItemQuantity(
                              item.productId,
                              item.plannedQuantity + 1
                            )
                          }
                          className="flex h-8 w-8 items-center justify-center rounded-lg text-zinc-700 hover:bg-white cursor-pointer"
                        >
                          <Plus className="h-3.5 w-3.5" />
                        </button>
                      </div>

                      <span className="font-mono text-xs font-semibold text-zinc-500 min-w-[2.5rem]">
                        {item.unit}
                      </span>

                      <button
                        type="button"
                        aria-label={`Remove ${item.productName}`}
                        onClick={() =>
                          onChangeItems(
                            items.filter((i) => i.productId !== item.productId)
                          )
                        }
                        className="rounded-xl p-2 text-zinc-400 hover:bg-rose-50 hover:text-rose-600 cursor-pointer"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </div>

                  {item.serialTracking && (
                    <div className="rounded-xl border border-[#ece8dc] bg-[#FAF8F3] p-3 space-y-2">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <label
                          htmlFor={`serials-${item.productId}`}
                          className="flex items-center gap-1.5 font-sans text-xs font-semibold text-zinc-800"
                        >
                          <Barcode className="h-3.5 w-3.5 text-emerald-700" />
                          <span>Serial Numbers (Optional · one per line or comma-separated)</span>
                        </label>

                        <Badge
                          variant={
                            exactMatch
                              ? "green"
                              : mismatch
                              ? "amber"
                              : "zinc"
                          }
                          className="px-2.5 py-0.5 text-[11px] font-mono"
                        >
                          {exactMatch ? (
                            <CheckCircle2 className="h-3 w-3" />
                          ) : mismatch ? (
                            <AlertTriangle className="h-3 w-3" />
                          ) : null}
                          {enteredCount} / {item.plannedQuantity} serials
                        </Badge>
                      </div>

                      <textarea
                        id={`serials-${item.productId}`}
                        rows={2}
                        value={rawText}
                        onChange={(e) =>
                          updateSerialText(item.productId, e.target.value)
                        }
                        placeholder="Paste serial numbers here, e.g.&#10;SN-2026-0001&#10;SN-2026-0002"
                        className="w-full rounded-xl border border-zinc-200 bg-white px-3 py-2 font-mono text-xs text-zinc-900 placeholder:text-zinc-400 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
                      />

                      {mismatch && (
                        <p className="font-sans text-[11px] font-medium text-amber-700">
                          Serial count ({enteredCount}) differs from planned
                          quantity ({item.plannedQuantity}). You can still
                          continue or adjust above.
                        </p>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Optional Split into Multiple Shipments */}
      {onToggleSplit && onChangeShipments && items.length > 0 && (
        <ShipmentSplitter
          items={items}
          isSplitShipment={isSplitShipment}
          shipments={shipments}
          onToggleSplit={onToggleSplit}
          onChangeShipments={onChangeShipments}
        />
      )}

      {/* Running Total & Footer Action */}
      <div className="flex flex-col gap-3 rounded-2xl border border-[#ece8dc] bg-[#FAF8F3] p-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="font-sans text-[11px] font-semibold uppercase tracking-wider text-zinc-500">
            Running Shipment Total
          </p>
          <p className="mt-0.5 font-display text-base sm:text-lg font-extrabold text-zinc-950">
            {runningTotals.skuCount}{" "}
            {runningTotals.skuCount === 1 ? "Product" : "Products"} ·{" "}
            <span className="text-emerald-700">{runningTotals.unitSummary}</span>
          </p>
        </div>

        <Button
          type="button"
          disabled={!isStepValid}
          onClick={onNext}
          rightIcon={<ArrowRight className="h-4 w-4" />}
        >
          Continue to E-Way Bill
        </Button>
      </div>

      {/* Inline Add Custom Item Modal */}
      <Modal
        isOpen={customModalOpen}
        onClose={() => setCustomModalOpen(false)}
        title="Add Custom Shipment Item"
        description="Add a new product directly into this consignment (saved for future shipments too)."
        size="lg"
      >
        <form
          onSubmit={handleCustomSubmit(handleCreateCustomItem)}
          className="space-y-4"
          noValidate
        >
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Input
              label="Product Name"
              required
              placeholder="e.g. Mono-PERC Solar Panel 75Wp"
              error={customErrors.name?.message}
              containerClassName="sm:col-span-2"
              {...registerCustom("name")}
            />

            <Controller
              name="category"
              control={controlCustom}
              render={({ field }) => (
                <Select
                  label="Category"
                  required
                  value={field.value}
                  onChange={field.onChange}
                  error={customErrors.category?.message}
                  options={PRODUCT_CATEGORIES.map((cat) => ({
                    value: cat,
                    label: cat,
                  }))}
                />
              )}
            />

            <Input
              label="Brand / Manufacturer"
              required
              placeholder="e.g. Waaree Energies"
              error={customErrors.brand?.message}
              {...registerCustom("brand")}
            />

            <Input
              label="Model / Technical Spec"
              required
              placeholder="e.g. WS-75M · 12V Mono-PERC"
              error={customErrors.modelSpec?.message}
              containerClassName="sm:col-span-2"
              {...registerCustom("modelSpec")}
            />

            <Controller
              name="unit"
              control={controlCustom}
              render={({ field }) => (
                <Select
                  label="Unit of Measure"
                  required
                  value={field.value}
                  onChange={field.onChange}
                  error={customErrors.unit?.message}
                  options={PRODUCT_UNITS.map((u) => ({ value: u, label: u }))}
                />
              )}
            />

            <Input
              label="Default Quantity"
              required
              type="number"
              min={1}
              step={1}
              error={customErrors.defaultQuantity?.message}
              {...registerCustom("defaultQuantity")}
            />

            <Input
              label="HSN Code (Optional)"
              placeholder="4–8 digits e.g. 85414300"
              className="font-mono"
              maxLength={8}
              error={customErrors.hsnCode?.message}
              {...registerCustom("hsnCode")}
            />

            <Input
              label="Warranty (Months)"
              required
              type="number"
              min={0}
              max={360}
              step={1}
              error={customErrors.warrantyMonths?.message}
              {...registerCustom("warrantyMonths")}
            />
          </div>

          <div className="rounded-2xl border border-[#ece8dc] bg-[#FAF8F3] p-4">
            <Controller
              name="serialTracking"
              control={controlCustom}
              render={({ field }) => (
                <Toggle
                  checked={Boolean(field.value)}
                  onChange={field.onChange}
                  label="Serial-Number Tracking"
                  description="Enable to enter or paste per-unit serial numbers for this item."
                />
              )}
            />
          </div>

          <div className="flex flex-col-reverse gap-2.5 border-t border-zinc-200/80 pt-3 sm:flex-row sm:justify-end">
            <Button
              type="button"
              variant="outline"
              onClick={() => setCustomModalOpen(false)}
              disabled={isCreatingCustom}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              disabled={!isCustomValid || isCreatingCustom}
              isLoading={isCreatingCustom}
              loadingText="Adding item..."
              leftIcon={<PackagePlus className="h-4 w-4" />}
            >
              Add to Shipment
            </Button>
          </div>
        </form>
      </Modal>

      <ConfirmModal
        isOpen={Boolean(productToDelete)}
        onClose={() => setProductToDelete(null)}
        onConfirm={handleConfirmDeleteProduct}
        isLoading={deletingProduct}
        title={`Delete "${productToDelete?.name || "product"}"?`}
        description="This removes the product from your quick-selection catalogue. If it is currently selected in this shipment, it will also be removed from the shipment."
        confirmLabel="Delete Product"
      />
    </div>
  );
}
