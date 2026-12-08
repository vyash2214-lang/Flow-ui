
"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { createClient } from "../../../lib/supabase";

interface Product {
  id: string;
  name: string;
  sku: string | null;
  stock_quantity: number;
  low_stock_threshold: number;
}

interface Movement {
  id: string;
  product_id: string;
  movement_type: "stock_in" | "stock_out";
  quantity: number;
  previous_stock: number;
  new_stock: number;
  reason: string;
  created_at: string;
}

const emptyForm = {
  product_id: "",
  movement_type: "stock_in" as "stock_in" | "stock_out",
  quantity: "1",
  reason: "",
};

const selectClass =
  "w-full min-w-0 rounded-xl border border-[#26364D] bg-[#0D1728] px-3.5 py-3 text-sm text-slate-200 outline-none transition placeholder:text-slate-600 focus:border-blue-500 focus:ring-2 focus:ring-blue-500/10";

const panelClass =
  "rounded-2xl border border-[#26364D] bg-[#111C2E]";

export default function InventoryPage() {
  const supabase = useMemo(() => createClient(), []);

  const [products, setProducts] = useState<Product[]>([]);
  const [movements, setMovements] = useState<Movement[]>([]);
  const [userId, setUserId] = useState("");

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const [form, setForm] = useState(emptyForm);

  const [search, setSearch] = useState("");
  const [movementFilter, setMovementFilter] = useState("all");
  const [dateFilter, setDateFilter] = useState("30");
  const [productFilter, setProductFilter] = useState("all");

  const loadData = useCallback(
    async (currentUserId: string) => {
      const [productResult, movementResult] = await Promise.all([
        supabase
          .from("products")
          .select("id, name, sku, stock_quantity, low_stock_threshold")
          .eq("user_id", currentUserId)
          .order("name"),

        supabase
          .from("inventory_movements")
          .select("*")
          .eq("user_id", currentUserId)
          .order("created_at", { ascending: false })
          .limit(100),
      ]);

      if (productResult.error) {
        setError(productResult.error.message);
        return;
      }

      if (movementResult.error) {
        setError(movementResult.error.message);
        return;
      }

      setProducts((productResult.data || []) as Product[]);
      setMovements((movementResult.data || []) as Movement[]);
    },
    [supabase]
  );

  useEffect(() => {
    async function initialize() {
      setLoading(true);

      const {
        data: { user },
        error: authError,
      } = await supabase.auth.getUser();

      if (authError || !user) {
        setError("Please sign in to access inventory.");
        setLoading(false);
        return;
      }

      setUserId(user.id);
      await loadData(user.id);
      setLoading(false);
    }

    initialize();
  }, [supabase, loadData]);

  const selectedProduct = products.find(
    (product) => product.id === form.product_id
  );

  const handleSubmit = async (
    event: React.FormEvent<HTMLFormElement>
  ) => {
    event.preventDefault();
    setError("");
    setSuccess("");

    const quantity = Number(form.quantity);
    const reason = form.reason.trim();

    if (!form.product_id) {
      setError("Please select a product.");
      return;
    }

    if (!Number.isSafeInteger(quantity) || quantity <= 0) {
      setError("Enter a valid whole-number quantity greater than zero.");
      return;
    }

    if (!reason) {
      setError("Please enter a reason for this adjustment.");
      return;
    }

    setSaving(true);

    const { error: adjustmentError } = await supabase.rpc(
      "adjust_product_inventory",
      {
        p_product_id: form.product_id,
        p_movement_type: form.movement_type,
        p_quantity: quantity,
        p_reason: reason,
      }
    );

    if (adjustmentError) {
      setError(adjustmentError.message);
      setSaving(false);
      return;
    }

    await loadData(userId);

    setSuccess(
      form.movement_type === "stock_in"
        ? `${quantity} units added successfully.`
        : `${quantity} units removed successfully.`
    );

    setForm({
      ...emptyForm,
      product_id: form.product_id,
      movement_type: form.movement_type,
    });

    setSaving(false);
  };

  const formatDate = (date: string) =>
    new Intl.DateTimeFormat("en-IN", {
      dateStyle: "medium",
      timeStyle: "short",
    }).format(new Date(date));

  const lowStockCount = products.filter(
    (product) =>
      product.stock_quantity > 0 &&
      product.stock_quantity <= (product.low_stock_threshold ?? 5)
  ).length;

  const outOfStockCount = products.filter(
    (product) => product.stock_quantity === 0
  ).length;

  const totalUnits = products.reduce(
    (sum, product) => sum + Number(product.stock_quantity),
    0
  );

  const dateFilteredMovements = useMemo(() => {
    const now = new Date();
    const start = new Date(now);
    start.setHours(0, 0, 0, 0);

    if (dateFilter === "7") {
      start.setDate(start.getDate() - 6);
    } else if (dateFilter === "30") {
      start.setDate(start.getDate() - 29);
    }

    return movements.filter((movement) => {
      if (dateFilter === "all") return true;
      return new Date(movement.created_at) >= start;
    });
  }, [movements, dateFilter]);

  const filteredMovements = useMemo(() => {
    const searchText = search.toLowerCase().trim();

    return dateFilteredMovements.filter((movement) => {
      const product = products.find(
        (item) => item.id === movement.product_id
      );

      const matchesSearch =
        !searchText ||
        product?.name.toLowerCase().includes(searchText) ||
        movement.reason.toLowerCase().includes(searchText) ||
        movement.movement_type.toLowerCase().includes(searchText);

      const matchesType =
        movementFilter === "all" ||
        movement.movement_type === movementFilter;

      const matchesProduct =
        productFilter === "all" ||
        movement.product_id === productFilter;

      return matchesSearch && matchesType && matchesProduct;
    });
  }, [
    dateFilteredMovements,
    products,
    search,
    movementFilter,
    productFilter,
  ]);

  const totalStockIn = filteredMovements
    .filter((movement) => movement.movement_type === "stock_in")
    .reduce((sum, movement) => sum + movement.quantity, 0);

  const totalStockOut = filteredMovements
    .filter((movement) => movement.movement_type === "stock_out")
    .reduce((sum, movement) => sum + movement.quantity, 0);

  const netMovement = totalStockIn - totalStockOut;

  const productAnalytics = useMemo(() => {
    const totals = new Map<
      string,
      { stockIn: number; stockOut: number; movements: number }
    >();

    filteredMovements.forEach((movement) => {
      const current = totals.get(movement.product_id) || {
        stockIn: 0,
        stockOut: 0,
        movements: 0,
      };

      if (movement.movement_type === "stock_in") {
        current.stockIn += movement.quantity;
      } else {
        current.stockOut += movement.quantity;
      }

      current.movements += 1;
      totals.set(movement.product_id, current);
    });

    return Array.from(totals.entries())
      .map(([productId, data]) => ({
        productId,
        productName:
          products.find((product) => product.id === productId)?.name ||
          "Deleted product",
        ...data,
        net: data.stockIn - data.stockOut,
      }))
      .sort(
        (a, b) =>
          b.stockOut + b.stockIn - (a.stockOut + a.stockIn)
      );
  }, [filteredMovements, products]);

  const maxProductMovement = Math.max(
    ...productAnalytics.map((item) => item.stockIn + item.stockOut),
    1
  );

  const resetFilters = () => {
    setSearch("");
    setMovementFilter("all");
    setDateFilter("30");
    setProductFilter("all");
  };

  const metricCards = [
    {
      label: "Products tracked",
      value: products.length,
      detail: "Total products",
      color: "text-white",
      indicator: "bg-blue-400",
    },
    {
      label: "Total stock units",
      value: totalUnits,
      detail: "Across all products",
      color: "text-blue-400",
      indicator: "bg-blue-400",
    },
    {
      label: "Low-stock products",
      value: lowStockCount,
      detail: "Require attention",
      color: "text-amber-400",
      indicator: "bg-amber-400",
    },
    {
      label: "Out of stock",
      value: outOfStockCount,
      detail: "Currently unavailable",
      color: "text-red-400",
      indicator: "bg-red-400",
    },
  ];

  return (
    <div className="min-h-screen w-full min-w-0 overflow-x-hidden bg-[#0B1220] px-4 py-5 text-[#E8EEF7] sm:px-6 sm:py-7 lg:px-8 lg:py-9">
      <div className="mx-auto w-full max-w-7xl min-w-0 space-y-6 sm:space-y-7">

        {/* Header */}
        <div className="min-w-0">
          <div className="mb-3 flex items-center gap-2 text-xs font-medium uppercase tracking-[0.16em] text-blue-400">
            <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-blue-400" />
            Operations / Inventory
          </div>

          <div className="flex min-w-0 flex-col justify-between gap-4 sm:flex-row sm:items-end">
            <div className="min-w-0">
              <h1 className="text-2xl font-semibold tracking-tight text-white sm:text-3xl">
                Inventory
              </h1>
              <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-400">
                Manage stock levels, track product movements, and monitor inventory activity.
              </p>
            </div>

            <div className="inline-flex w-fit items-center rounded-xl border border-[#26364D] bg-[#111C2E] px-4 py-2.5 text-xs text-slate-400">
              <span className="mr-2 h-2 w-2 shrink-0 rounded-full bg-emerald-400" />
              Inventory tracking
              <span className="ml-2 font-medium text-slate-200">Active</span>
            </div>
          </div>
        </div>

        {/* Notifications */}
        {error && (
          <div className="flex min-w-0 items-start gap-3 rounded-xl border border-red-500/20 bg-red-500/[0.07] p-4 text-sm text-red-300">
            <span className="font-semibold">!</span>
            <p className="min-w-0 break-words">{error}</p>
          </div>
        )}

        {success && (
          <div className="flex min-w-0 items-start gap-3 rounded-xl border border-emerald-500/20 bg-emerald-500/[0.07] p-4 text-sm text-emerald-300">
            <span className="font-semibold">✓</span>
            <p className="min-w-0 break-words">{success}</p>
          </div>
        )}

        {/* Metrics */}
        <div className="grid min-w-0 grid-cols-1 gap-3 min-[390px]:grid-cols-2 sm:gap-4 xl:grid-cols-4">
          {metricCards.map((item) => (
            <div
              key={item.label}
              className="min-w-0 rounded-2xl border border-[#26364D] bg-[#111C2E] p-4 transition-colors hover:border-[#344966] sm:p-5"
            >
              <div className="flex items-center justify-between gap-2">
                <p className="min-w-0 text-sm text-slate-400">
                  {item.label}
                </p>
                <span className={`h-2 w-2 shrink-0 rounded-full ${item.indicator}`} />
              </div>

              <p className={`mt-4 break-words text-2xl font-semibold tracking-tight sm:text-3xl ${item.color}`}>
                {loading ? "—" : item.value.toLocaleString("en-IN")}
              </p>

              <p className="mt-2 text-xs text-slate-500">{item.detail}</p>
            </div>
          ))}
        </div>

        {/* Adjustment + Stock Levels */}
        <div className="grid min-w-0 items-start gap-4 sm:gap-5 xl:grid-cols-[0.9fr_1.1fr]">

          {/* Adjustment Form */}
          <section className={`${panelClass} min-w-0 p-4 sm:p-5 md:p-6`}>
            <div className="flex min-w-0 items-start justify-between gap-3">
              <div className="min-w-0">
                <h2 className="text-base font-semibold text-white">
                  Adjust inventory
                </h2>
                <p className="mt-1 text-xs text-slate-500">
                  Record incoming or outgoing stock.
                </p>
              </div>

              <span className="shrink-0 rounded-lg border border-blue-500/20 bg-blue-500/10 px-2.5 py-1.5 text-xs font-medium text-blue-300 sm:px-3">
                Stock control
              </span>
            </div>

            <form onSubmit={handleSubmit} className="mt-6 space-y-5">
              <div>
                <label className="mb-2 block text-sm font-medium text-slate-300">
                  Select product
                </label>

                <select
                  value={form.product_id}
                  onChange={(event) =>
                    setForm({ ...form, product_id: event.target.value })
                  }
                  required
                  className={selectClass}
                >
                  <option value="">Choose a product</option>
                  {products.map((product) => (
                    <option key={product.id} value={product.id}>
                      {product.name} — {product.stock_quantity} units
                    </option>
                  ))}
                </select>
              </div>

              {selectedProduct && (
                <div className="rounded-xl border border-[#26364D] bg-[#0D1728] p-4">
                  <div className="flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-xs text-slate-500">CURRENT STOCK</p>
                      <p className="mt-1 text-2xl font-semibold text-white">
                        {selectedProduct.stock_quantity}
                        <span className="ml-1.5 text-sm font-normal text-slate-400">
                          units
                        </span>
                      </p>
                    </div>
                    <div className="min-w-0 text-right">
                      <p className="text-xs text-slate-500">SKU</p>
                      <p className="mt-1 break-all text-sm text-slate-300">
                        {selectedProduct.sku || "—"}
                      </p>
                    </div>
                  </div>
                  <div className="mt-3 border-t border-[#26364D] pt-3 text-xs text-slate-500">
                    Low-stock threshold:{" "}
                    <span className="font-medium text-slate-300">
                      {selectedProduct.low_stock_threshold ?? 5} units
                    </span>
                  </div>
                </div>
              )}

              <div>
                <label className="mb-2 block text-sm font-medium text-slate-300">
                  Movement type
                </label>

                <div className="grid grid-cols-2 gap-2 sm:gap-3">
                  <button
                    type="button"
                    onClick={() =>
                      setForm({ ...form, movement_type: "stock_in" })
                    }
                    className={`flex items-center justify-center gap-2 rounded-xl border px-3 py-3 text-sm font-medium transition sm:px-4 ${
                      form.movement_type === "stock_in"
                        ? "border-emerald-500/40 bg-emerald-500/10 text-emerald-400"
                        : "border-[#26364D] bg-[#0D1728] text-slate-400 hover:border-[#40536D]"
                    }`}
                  >
                    <span className="text-base">+</span>
                    Stock in
                  </button>

                  <button
                    type="button"
                    onClick={() =>
                      setForm({ ...form, movement_type: "stock_out" })
                    }
                    className={`flex items-center justify-center gap-2 rounded-xl border px-3 py-3 text-sm font-medium transition sm:px-4 ${
                      form.movement_type === "stock_out"
                        ? "border-red-500/40 bg-red-500/10 text-red-400"
                        : "border-[#26364D] bg-[#0D1728] text-slate-400 hover:border-[#40536D]"
                    }`}
                  >
                    <span className="text-base">−</span>
                    Stock out
                  </button>
                </div>
              </div>

              <div>
                <label className="mb-2 block text-sm font-medium text-slate-300">
                  Quantity
                </label>
                <input
                  type="number"
                  min="1"
                  step="1"
                  value={form.quantity}
                  onChange={(event) =>
                    setForm({ ...form, quantity: event.target.value })
                  }
                  required
                  className={selectClass}
                />
              </div>

              <div>
                <label className="mb-2 block text-sm font-medium text-slate-300">
                  Reason for adjustment
                </label>
                <textarea
                  value={form.reason}
                  onChange={(event) =>
                    setForm({ ...form, reason: event.target.value })
                  }
                  rows={3}
                  required
                  placeholder="e.g. New shipment received, damaged goods..."
                  className={`${selectClass} resize-none`}
                />
              </div>

              {selectedProduct &&
                Number.isSafeInteger(Number(form.quantity)) &&
                Number(form.quantity) > 0 && (
                  <div className="rounded-xl border border-[#26364D] bg-[#0D1728] p-4">
                    <p className="text-xs font-medium uppercase tracking-wider text-slate-500">
                      Projected stock
                    </p>
                    <p className="mt-2 break-words text-2xl font-semibold text-white">
                      {form.movement_type === "stock_in"
                        ? selectedProduct.stock_quantity + Number(form.quantity)
                        : selectedProduct.stock_quantity - Number(form.quantity)}
                      <span className="ml-1.5 text-sm font-normal text-slate-400">
                        units
                      </span>
                    </p>
                  </div>
                )}

              <button
                type="submit"
                disabled={saving || loading || products.length === 0}
                className="w-full rounded-xl bg-blue-600 px-5 py-3.5 text-sm font-semibold text-white shadow-lg shadow-blue-950/20 transition hover:bg-blue-500 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {saving ? "Processing adjustment..." : "Confirm stock adjustment"}
              </button>
            </form>
          </section>

          {/* Current Stock */}
          <section className={`${panelClass} min-w-0 p-4 sm:p-5 md:p-6`}>
            <div className="flex min-w-0 flex-wrap items-start justify-between gap-3">
              <div>
                <h2 className="text-base font-semibold text-white">
                  Current stock levels
                </h2>
                <p className="mt-1 text-xs text-slate-500">
                  Overview of your product inventory.
                </p>
              </div>

              <span className="shrink-0 rounded-lg border border-[#26364D] bg-[#0D1728] px-3 py-1.5 text-xs text-slate-400">
                {products.length} products
              </span>
            </div>

            {loading ? (
              <div className="space-y-3 py-6">
                {[1, 2, 3, 4].map((item) => (
                  <div
                    key={item}
                    className="h-16 animate-pulse rounded-xl bg-[#0D1728]"
                  />
                ))}
              </div>
            ) : products.length === 0 ? (
              <div className="py-16 text-center">
                <p className="text-sm font-medium text-slate-300">
                  No products found
                </p>
                <p className="mt-2 text-xs text-slate-500">
                  Add products before managing inventory.
                </p>
              </div>
            ) : (
              <div className="mt-5 max-h-[520px] space-y-2.5 overflow-y-auto pr-1">
                {products.map((product) => {
                  const isOut = product.stock_quantity === 0;
                  const isLow =
                    !isOut &&
                    product.stock_quantity <=
                      (product.low_stock_threshold ?? 5);

                  const statusColor = isOut
                    ? "text-red-400"
                    : isLow
                      ? "text-amber-400"
                      : "text-emerald-400";

                  const statusDot = isOut
                    ? "bg-red-400"
                    : isLow
                      ? "bg-amber-400"
                      : "bg-emerald-400";

                  return (
                    <div
                      key={product.id}
                      className="flex min-w-0 items-center justify-between gap-3 rounded-xl border border-[#26364D]/70 bg-[#0D1728] p-3 transition hover:border-[#344966] sm:gap-4 sm:p-4"
                    >
                      <div className="min-w-0">
                        <p className="break-words text-sm font-medium text-slate-200">
                          {product.name}
                        </p>
                        <p className="mt-1 break-all text-xs text-slate-500">
                          {product.sku || "No SKU"}
                        </p>
                      </div>

                      <div className="shrink-0 text-right">
                        <p className="text-sm font-semibold text-white">
                          {product.stock_quantity.toLocaleString("en-IN")}
                          <span className="ml-1 text-xs font-normal text-slate-500">
                            units
                          </span>
                        </p>
                        <span className={`mt-1.5 inline-flex items-center gap-1.5 text-xs ${statusColor}`}>
                          <span className={`h-1.5 w-1.5 rounded-full ${statusDot}`} />
                          {isOut ? "Out of stock" : isLow ? "Low stock" : "Healthy"}
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        </div>

        {/* Inventory Analytics */}
        <section className={`${panelClass} min-w-0 p-4 sm:p-5 md:p-6`}>
          <div className="flex min-w-0 flex-col justify-between gap-3 sm:flex-row sm:items-start">
            <div>
              <h2 className="text-base font-semibold text-white">
                Inventory analytics
              </h2>
              <p className="mt-1 text-xs text-slate-500">
                Analyze stock movement activity over time.
              </p>
            </div>

            <select
              value={dateFilter}
              onChange={(event) => setDateFilter(event.target.value)}
              className="w-full rounded-xl border border-[#26364D] bg-[#0D1728] px-3 py-2.5 text-sm text-slate-300 outline-none focus:border-blue-500 sm:w-auto sm:min-w-[145px]"
            >
              <option value="0">Today</option>
              <option value="7">Last 7 days</option>
              <option value="30">Last 30 days</option>
              <option value="all">All time</option>
            </select>
          </div>

          <p className="mt-4 text-xs leading-5 text-slate-500">
            Based on the latest 100 movements loaded from the database and the selected date range.
          </p>

          {/* Movement metrics */}
          <div className="mt-6 grid grid-cols-1 gap-3 min-[390px]:grid-cols-2 sm:grid-cols-3 sm:gap-4">
            <div className="min-w-0 rounded-xl border border-emerald-500/15 bg-emerald-500/[0.045] p-4 sm:p-5">
              <div className="flex items-center justify-between gap-2">
                <p className="text-sm text-slate-400">Stock received</p>
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-emerald-500/10 text-lg text-emerald-400">
                  +
                </span>
              </div>
              <p className="mt-3 break-words text-2xl font-semibold text-emerald-400 sm:text-3xl">
                {totalStockIn.toLocaleString("en-IN")}
              </p>
              <p className="mt-1 text-xs text-slate-500">Units added</p>
            </div>

            <div className="min-w-0 rounded-xl border border-red-500/15 bg-red-500/[0.045] p-4 sm:p-5">
              <div className="flex items-center justify-between gap-2">
                <p className="text-sm text-slate-400">Stock removed</p>
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-red-500/10 text-lg text-red-400">
                  −
                </span>
              </div>
              <p className="mt-3 break-words text-2xl font-semibold text-red-400 sm:text-3xl">
                {totalStockOut.toLocaleString("en-IN")}
              </p>
              <p className="mt-1 text-xs text-slate-500">Units deducted</p>
            </div>

            <div className="min-w-0 rounded-xl border border-blue-500/15 bg-blue-500/[0.045] p-4 sm:col-span-2 sm:p-5">
              <div className="flex items-center justify-between gap-2">
                <p className="text-sm text-slate-400">Net movement</p>
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-blue-500/10 text-blue-400">
                  ↗
                </span>
              </div>
              <p className={`mt-3 break-words text-2xl font-semibold sm:text-3xl ${netMovement >= 0 ? "text-blue-400" : "text-red-400"}`}>
                {netMovement > 0 ? "+" : ""}
                {netMovement.toLocaleString("en-IN")}
              </p>
              <p className="mt-1 text-xs text-slate-500">
                Received minus removed
              </p>
            </div>
          </div>

          {/* Product-wise movement */}
          <div className="mt-8 border-t border-[#26364D] pt-6">
            <div className="mb-5">
              <h3 className="text-sm font-semibold text-white">
                Product-wise movement
              </h3>
              <p className="mt-1 text-xs text-slate-500">
                Products ranked by total movement volume.
              </p>
            </div>

            {productAnalytics.length === 0 ? (
              <div className="rounded-xl border border-[#26364D] bg-[#0D1728] p-7 text-center text-sm text-slate-500 sm:p-9">
                No movement data available for this period.
              </div>
            ) : (
              <div className="space-y-5">
                {productAnalytics.slice(0, 8).map((item) => {
                  const total = item.stockIn + item.stockOut;

                  return (
                    <div key={item.productId} className="min-w-0">
                      <div className="mb-2.5 flex min-w-0 flex-col justify-between gap-2 sm:flex-row sm:items-center">
                        <p className="break-words text-sm font-medium text-slate-200">
                          {item.productName}
                        </p>

                        <div className="flex flex-wrap items-center gap-3 text-xs">
                          <span className="text-emerald-400">
                            +{item.stockIn} in
                          </span>
                          <span className="text-red-400">
                            −{item.stockOut} out
                          </span>
                          <span className="text-slate-500">
                            {total} total
                          </span>
                        </div>
                      </div>

                      <div className="flex h-2 overflow-hidden rounded-full bg-[#0D1728]">
                        <div
                          className="h-full rounded-l-full bg-emerald-500 transition-all"
                          style={{
                            width: `${(item.stockIn / maxProductMovement) * 100}%`,
                          }}
                        />
                        <div
                          className="h-full bg-red-500 transition-all"
                          style={{
                            width: `${(item.stockOut / maxProductMovement) * 100}%`,
                          }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            <div className="mt-5 flex flex-wrap gap-5 text-xs text-slate-500">
              <span className="flex items-center gap-2">
                <span className="h-2 w-2 rounded-sm bg-emerald-500" />
                Stock in
              </span>
              <span className="flex items-center gap-2">
                <span className="h-2 w-2 rounded-sm bg-red-500" />
                Stock out
              </span>
            </div>
          </div>
        </section>

        {/* Movement History */}
        <section className="min-w-0 overflow-hidden rounded-2xl border border-[#26364D] bg-[#111C2E]">
          <div className="border-b border-[#26364D] p-4 sm:p-5 md:p-6">
            <div className="mb-5">
              <h2 className="text-base font-semibold text-white">
                Stock movement history
              </h2>
              <p className="mt-1 text-xs text-slate-500">
                Latest 100 recorded inventory movements.
              </p>
            </div>

            <div className="grid min-w-0 grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
              <input
                type="text"
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Search product or reason..."
                className={selectClass}
              />

              <select
                value={movementFilter}
                onChange={(event) => setMovementFilter(event.target.value)}
                className={selectClass}
              >
                <option value="all">All movements</option>
                <option value="stock_in">Stock in</option>
                <option value="stock_out">Stock out</option>
              </select>

              <select
                value={dateFilter}
                onChange={(event) => setDateFilter(event.target.value)}
                className={selectClass}
              >
                <option value="0">Today</option>
                <option value="7">Last 7 days</option>
                <option value="30">Last 30 days</option>
                <option value="all">All time</option>
              </select>

              <select
                value={productFilter}
                onChange={(event) => setProductFilter(event.target.value)}
                className={selectClass}
              >
                <option value="all">All products</option>
                {products.map((product) => (
                  <option key={product.id} value={product.id}>
                    {product.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
              <p className="text-xs text-slate-500">
                Showing{" "}
                <span className="font-medium text-slate-300">
                  {filteredMovements.length}
                </span>{" "}
                of {movements.length} loaded movements
              </p>

              <button
                type="button"
                onClick={resetFilters}
                className="text-xs font-medium text-blue-400 transition hover:text-blue-300"
              >
                Reset filters
              </button>
            </div>
          </div>

          {loading ? (
            <div className="p-12 text-center text-sm text-slate-400">
              Loading movement history...
            </div>
          ) : filteredMovements.length === 0 ? (
            <div className="p-10 text-center sm:p-12">
              <p className="text-sm font-medium text-slate-300">
                No stock movements found
              </p>
              <p className="mt-2 text-xs text-slate-500">
                Try changing your filters or recording a stock adjustment.
              </p>
            </div>
          ) : (
            <div className="w-full min-w-0 overflow-x-auto overscroll-x-contain">
              <table className="w-full min-w-[850px] text-left">
                <thead className="bg-[#0D1728]">
                  <tr>
                    {[
                      "PRODUCT",
                      "MOVEMENT",
                      "QUANTITY",
                      "STOCK CHANGE",
                      "REASON",
                      "DATE",
                    ].map((heading) => (
                      <th
                        key={heading}
                        className="px-5 py-4 text-[10px] font-semibold tracking-[0.12em] text-slate-500"
                      >
                        {heading}
                      </th>
                    ))}
                  </tr>
                </thead>

                <tbody className="divide-y divide-[#26364D]/70">
                  {filteredMovements.map((movement) => {
                    const product = products.find(
                      (item) => item.id === movement.product_id
                    );

                    return (
                      <tr
                        key={movement.id}
                        className="transition hover:bg-white/[0.02]"
                      >
                        <td className="px-5 py-4 text-sm font-medium text-slate-200">
                          {product?.name || "Deleted product"}
                        </td>

                        <td className="px-5 py-4">
                          <span
                            className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium ${
                              movement.movement_type === "stock_in"
                                ? "bg-emerald-500/10 text-emerald-400"
                                : "bg-red-500/10 text-red-400"
                            }`}
                          >
                            <span>
                              {movement.movement_type === "stock_in" ? "+" : "−"}
                            </span>
                            {movement.movement_type === "stock_in"
                              ? "Stock in"
                              : "Stock out"}
                          </span>
                        </td>

                        <td className="px-5 py-4 text-sm font-semibold text-slate-200">
                          {movement.quantity}
                        </td>

                        <td className="px-5 py-4 text-sm text-slate-300">
                          {movement.previous_stock}
                          <span className="mx-2 text-slate-600">→</span>
                          {movement.new_stock}
                        </td>

                        <td className="max-w-xs px-5 py-4 text-sm text-slate-400">
                          <p className="truncate">{movement.reason}</p>
                        </td>

                        <td className="whitespace-nowrap px-5 py-4 text-xs text-slate-500">
                          {formatDate(movement.created_at)}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
