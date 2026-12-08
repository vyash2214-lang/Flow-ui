
"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { createClient } from "../../../lib/supabase";

interface Supplier {
  id: string;
  name: string;
  is_active: boolean;
}

interface Product {
  id: string;
  name: string;
  sku: string | null;
  price: number;
  cost_price: number;
  stock_quantity: number;
}

interface Purchase {
  id: string;
  supplier_id: string | null;
  purchase_date: string;
  reference_number: string | null;
  notes: string | null;
  total_amount: number;
  created_at: string;
}

interface PurchaseItem {
  id: string;
  purchase_id: string;
  product_id: string;
  product_name: string;
  quantity: number;
  unit_cost: number;
  line_total: number;
}

interface PurchaseRow {
  product_id: string;
  quantity: string;
  unit_cost: string;
}

const formatCurrency = (value: number) =>
  new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 2,
  }).format(value);

const today = new Date().toISOString().split("T")[0];

const card =
  "rounded-2xl border border-[#26364D] bg-[#111C2E] shadow-[0_8px_28px_rgba(0,0,0,0.12)]";

const inputClass =
  "w-full min-w-0 rounded-xl border border-[#26364D] bg-[#0B1426] px-3 py-3 text-sm text-slate-200 outline-none transition placeholder:text-slate-600 focus:border-blue-500 focus:ring-2 focus:ring-blue-500/10 sm:px-4";

export default function PurchasesPage() {
  const supabase = useMemo(() => createClient(), []);

  const [suppliers, setSuppliers] = useState<Supplier[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [purchases, setPurchases] = useState<Purchase[]>([]);
  const [purchaseItems, setPurchaseItems] = useState<PurchaseItem[]>([]);

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const [search, setSearch] = useState("");

  const [modalOpen, setModalOpen] = useState(false);
  const [selectedPurchase, setSelectedPurchase] =
    useState<Purchase | null>(null);

  const [supplierId, setSupplierId] = useState("");
  const [purchaseDate, setPurchaseDate] = useState(today);
  const [referenceNumber, setReferenceNumber] = useState("");
  const [notes, setNotes] = useState("");

  const [rows, setRows] = useState<PurchaseRow[]>([
    { product_id: "", quantity: "1", unit_cost: "" },
  ]);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError("");

    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError || !user) {
      setError("Please sign in to view purchases.");
      setLoading(false);
      return;
    }

    const [
      supplierResult,
      productResult,
      purchaseResult,
      itemResult,
    ] = await Promise.all([
      supabase
        .from("suppliers")
        .select("id, name, is_active")
        .eq("user_id", user.id)
        .eq("is_active", true)
        .order("name"),

      supabase
        .from("products")
        .select("id, name, sku, price, cost_price, stock_quantity")
        .eq("user_id", user.id)
        .order("name"),

      supabase
        .from("purchases")
        .select("*")
        .eq("user_id", user.id)
        .order("purchase_date", { ascending: false }),

      supabase
        .from("purchase_items")
        .select("*")
        .eq("user_id", user.id),
    ]);

    const queryError =
      supplierResult.error ||
      productResult.error ||
      purchaseResult.error ||
      itemResult.error;

    if (queryError) {
      setError(queryError.message);
    } else {
      setSuppliers(supplierResult.data || []);
      setProducts(productResult.data || []);
      setPurchases(purchaseResult.data || []);
      setPurchaseItems(itemResult.data || []);
    }

    setLoading(false);
  }, [supabase]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const filteredPurchases = useMemo(() => {
    const query = search.toLowerCase().trim();

    return purchases.filter((purchase) => {
      if (!query) return true;

      const supplier = suppliers.find(
        (item) => item.id === purchase.supplier_id
      );

      const relatedItems = purchaseItems.filter(
        (item) => item.purchase_id === purchase.id
      );

      return (
        (supplier?.name || "Unknown supplier")
          .toLowerCase()
          .includes(query) ||
        (purchase.reference_number || "")
          .toLowerCase()
          .includes(query) ||
        relatedItems.some((item) =>
          item.product_name.toLowerCase().includes(query)
        )
      );
    });
  }, [purchases, suppliers, purchaseItems, search]);

  const totalPurchased = purchases.reduce(
    (sum, purchase) => sum + Number(purchase.total_amount || 0),
    0
  );

  const totalUnits = purchaseItems.reduce(
    (sum, item) => sum + Number(item.quantity || 0),
    0
  );

  const activeSupplierCount = new Set(
    purchases
      .map((purchase) => purchase.supplier_id)
      .filter(Boolean)
  ).size;

  const calculatedTotal = rows.reduce((sum, row) => {
    const quantity = Number(row.quantity) || 0;
    const unitCost = Number(row.unit_cost) || 0;
    return sum + quantity * unitCost;
  }, 0);

  function openPurchaseModal() {
    setSupplierId("");
    setPurchaseDate(today);
    setReferenceNumber("");
    setNotes("");
    setRows([{ product_id: "", quantity: "1", unit_cost: "" }]);
    setError("");
    setModalOpen(true);
  }

  function updateRow(
    index: number,
    field: keyof PurchaseRow,
    value: string
  ) {
    setRows((previous) =>
      previous.map((row, rowIndex) =>
        rowIndex === index ? { ...row, [field]: value } : row
      )
    );
  }

  function addRow() {
    setRows((previous) => [
      ...previous,
      { product_id: "", quantity: "1", unit_cost: "" },
    ]);
  }

  function removeRow(index: number) {
    setRows((previous) =>
      previous.length === 1
        ? previous
        : previous.filter((_, rowIndex) => rowIndex !== index)
    );
  }

  function handleProductChange(index: number, productId: string) {
    const product = products.find((item) => item.id === productId);

    setRows((previous) =>
      previous.map((row, rowIndex) =>
        rowIndex === index
          ? {
              ...row,
              product_id: productId,
              unit_cost:
                product && product.cost_price > 0
                  ? String(product.cost_price)
                  : row.unit_cost,
            }
          : row
      )
    );
  }

  async function handleSubmit(
    event: React.FormEvent<HTMLFormElement>
  ) {
    event.preventDefault();

    setError("");
    setSuccess("");

    if (!purchaseDate) {
      setError("Purchase date is required.");
      return;
    }

    if (rows.some((row) => !row.product_id)) {
      setError("Please select a product for every purchase row.");
      return;
    }

    if (
      rows.some(
        (row) =>
          !Number.isInteger(Number(row.quantity)) ||
          Number(row.quantity) <= 0
      )
    ) {
      setError("Every quantity must be a positive whole number.");
      return;
    }

    if (
      rows.some(
        (row) =>
          row.unit_cost.trim() === "" ||
          !Number.isFinite(Number(row.unit_cost)) ||
          Number(row.unit_cost) < 0
      )
    ) {
      setError("Enter a valid non-negative unit cost for every product.");
      return;
    }

    if (new Set(rows.map((row) => row.product_id)).size !== rows.length) {
      setError(
        "Each product can appear only once in a purchase. Combine its quantity into one row."
      );
      return;
    }

    const itemPayload = rows.map((row) => ({
      product_id: row.product_id,
      quantity: Number(row.quantity),
      unit_cost: Number(row.unit_cost),
    }));

    setSaving(true);

    const { error: purchaseError } = await supabase.rpc(
      "create_purchase_with_inventory",
      {
        p_supplier_id: supplierId || null,
        p_purchase_date: purchaseDate,
        p_reference_number: referenceNumber.trim() || null,
        p_notes: notes.trim() || null,
        p_items: itemPayload,
      }
    );

    if (purchaseError) {
      setError(purchaseError.message);
      setSaving(false);
      return;
    }

    setModalOpen(false);
    setSuccess("Purchase recorded and inventory updated successfully.");

    await loadData();

    setSaving(false);
  }

  const supplierName = (id: string | null) => {
    if (!id) return "No supplier";

    return (
      suppliers.find((supplier) => supplier.id === id)?.name ||
      "Supplier unavailable"
    );
  };

  function openPurchaseDetails(purchase: Purchase) {
    setSelectedPurchase(purchase);
  }

  const selectedItems = selectedPurchase
    ? purchaseItems.filter(
        (item) => item.purchase_id === selectedPurchase.id
      )
    : [];

  if (loading) {
    return (
      <div className="min-h-screen w-full min-w-0 overflow-x-hidden bg-[#0B1220] px-4 py-6 text-slate-400 sm:p-8">
        <div className="mx-auto w-full max-w-7xl">
          <div className="h-3 w-36 animate-pulse rounded bg-[#26364D]" />
          <div className="mt-4 h-8 w-48 animate-pulse rounded bg-[#17243A]" />
          <div className="mt-3 h-4 w-80 max-w-full animate-pulse rounded bg-[#17243A]" />
          <div className="mt-8 grid grid-cols-1 gap-4 min-[390px]:grid-cols-2 sm:grid-cols-3">
            {Array.from({ length: 3 }).map((_, i) => (
              <div
                key={i}
                className="h-28 animate-pulse rounded-2xl border border-[#26364D] bg-[#111C2E]"
              />
            ))}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen w-full min-w-0 overflow-x-hidden bg-[#0B1220] px-4 py-5 text-[#E8EEF7] sm:px-6 sm:py-7 lg:px-8 lg:py-9">
      <div className="mx-auto w-full min-w-0 max-w-7xl space-y-6 sm:space-y-7">

        {/* Header */}
        <header className="flex min-w-0 flex-col justify-between gap-4 sm:flex-row sm:items-end sm:gap-5">
          <div className="min-w-0">
            <div className="mb-3 flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.16em] text-blue-400 sm:text-xs">
              <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-blue-400" />
              Inventory management
            </div>

            <h1 className="text-2xl font-bold tracking-tight text-white sm:text-[34px]">
              Purchases
            </h1>

            <p className="mt-2 max-w-xl text-sm leading-6 text-slate-400">
              Record supplier purchases, manage incoming stock, and keep
              your inventory up to date.
            </p>
          </div>

          <button
            onClick={openPurchaseModal}
            className="inline-flex w-full shrink-0 items-center justify-center gap-2 rounded-xl bg-blue-600 px-5 py-3 text-sm font-semibold text-white shadow-lg shadow-blue-600/15 transition hover:bg-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-400 focus:ring-offset-2 focus:ring-offset-[#0B1220] sm:w-auto"
          >
            <span className="text-lg leading-none">+</span>
            Record Purchase
          </button>
        </header>

        {/* Feedback */}
        {error && !modalOpen && (
          <div className="flex min-w-0 items-start gap-3 break-words rounded-xl border border-red-500/20 bg-red-500/[0.07] px-4 py-3.5 text-sm text-red-300">
            <span className="mt-0.5 shrink-0">!</span>
            <span className="min-w-0 break-words">{error}</span>
          </div>
        )}

        {success && (
          <div className="flex min-w-0 items-center gap-3 rounded-xl border border-emerald-500/20 bg-emerald-500/[0.07] px-4 py-3.5 text-sm text-emerald-300">
            <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-emerald-500/15">
              ✓
            </span>
            <span className="min-w-0 flex-1 break-words">{success}</span>
            <button
              onClick={() => setSuccess("")}
              className="shrink-0 text-emerald-300/60 hover:text-emerald-200"
              aria-label="Dismiss success message"
            >
              ✕
            </button>
          </div>
        )}

        {/* Summary cards */}
        <section className="min-w-0">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-sm font-semibold text-slate-300">
              Purchase overview
            </h2>
            <span className="text-[11px] text-slate-500 sm:text-xs">
              All recorded purchases
            </span>
          </div>

          <div className="grid min-w-0 grid-cols-1 gap-3 min-[390px]:grid-cols-2 sm:grid-cols-3 sm:gap-4">
            <div className={`${card} min-w-0 p-4 transition hover:border-[#354A67] sm:p-5`}>
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-medium text-slate-400">
                  Total purchases
                </p>
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-blue-500/10 text-blue-400">
                  ▤
                </span>
              </div>
              <p className="mt-4 text-2xl font-bold tracking-tight text-white sm:text-3xl">
                {purchases.length}
              </p>
              <p className="mt-1 text-xs text-slate-500">
                Purchase records created
              </p>
            </div>

            <div className={`${card} min-w-0 p-4 transition hover:border-[#354A67] sm:p-5`}>
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-medium text-slate-400">
                  Total purchase value
                </p>
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-blue-500/10 text-blue-400">
                  ₹
                </span>
              </div>
              <p className="mt-4 break-words text-xl font-bold tracking-tight text-blue-400 sm:text-2xl">
                {formatCurrency(totalPurchased)}
              </p>
              <p className="mt-1 text-xs text-slate-500">
                Combined recorded value
              </p>
            </div>

            <div className={`${card} min-w-0 p-4 transition hover:border-[#354A67] sm:p-5`}>
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-medium text-slate-400">
                  Units purchased
                </p>
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-emerald-500/10 text-emerald-400">
                  ⇧
                </span>
              </div>
              <p className="mt-4 text-2xl font-bold tracking-tight text-emerald-400 sm:text-3xl">
                {totalUnits.toLocaleString("en-IN")}
              </p>
              <p className="mt-1 text-xs text-slate-500">
                Total units across all purchase items
              </p>
            </div>
          </div>
        </section>

        {/* Purchase history */}
        <section className={`${card} min-w-0 overflow-hidden`}>
          <div className="flex min-w-0 flex-col gap-4 border-b border-[#26364D] p-4 sm:p-6 md:flex-row md:items-center md:justify-between">
            <div className="min-w-0">
              <h2 className="text-base font-semibold text-white">
                Purchase history
              </h2>
              <p className="mt-1 text-xs text-slate-500">
                {filteredPurchases.length}{" "}
                {filteredPurchases.length === 1 ? "record" : "records"}
                {search ? " matching your search" : " found"}
              </p>
            </div>

            <div className="relative w-full min-w-0 md:max-w-sm">
              <span className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-500">
                ⌕
              </span>
              <input
                type="text"
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Search supplier, product, reference..."
                className="w-full min-w-0 rounded-xl border border-[#26364D] bg-[#0B1426] py-3 pl-10 pr-4 text-sm text-slate-200 outline-none transition placeholder:text-slate-600 focus:border-blue-500 focus:ring-2 focus:ring-blue-500/10"
              />
            </div>
          </div>

          {filteredPurchases.length === 0 ? (
            <div className="px-4 py-14 text-center sm:px-6 sm:py-16">
              <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl border border-[#26364D] bg-[#17243A] text-2xl text-slate-400">
                ▤
              </div>

              <h3 className="mt-4 text-sm font-semibold text-slate-200">
                {search ? "No matching purchases" : "No purchases yet"}
              </h3>

              <p className="mx-auto mt-2 max-w-sm text-xs leading-5 text-slate-500">
                {search
                  ? "Try another supplier, product name, or reference number."
                  : "Record your first purchase to start tracking incoming stock."}
              </p>

              {!search && (
                <button
                  onClick={openPurchaseModal}
                  className="mt-5 w-full rounded-xl bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-blue-500 sm:w-auto"
                >
                  Record first purchase
                </button>
              )}
            </div>
          ) : (
            <div className="w-full min-w-0 overflow-x-auto overscroll-x-contain">
              <table className="w-full min-w-[760px] text-left text-sm">
                <thead className="bg-[#17243A]/70 text-[11px] uppercase tracking-wider text-slate-500">
                  <tr>
                    <th className="px-6 py-4 font-medium">Reference</th>
                    <th className="px-6 py-4 font-medium">Supplier</th>
                    <th className="px-6 py-4 font-medium">Purchase date</th>
                    <th className="px-6 py-4 font-medium">Items</th>
                    <th className="px-6 py-4 font-medium">Total value</th>
                    <th className="px-6 py-4 text-right font-medium">Details</th>
                  </tr>
                </thead>

                <tbody className="divide-y divide-[#26364D]">
                  {filteredPurchases.map((purchase) => {
                    const count = purchaseItems.filter(
                      (item) => item.purchase_id === purchase.id
                    ).length;

                    return (
                      <tr
                        key={purchase.id}
                        className="transition hover:bg-[#17243A]/50"
                      >
                        <td className="max-w-[200px] break-words px-6 py-4">
                          <span className="font-medium text-slate-200">
                            {purchase.reference_number || (
                              <span className="font-mono text-xs text-slate-400">
                                #{purchase.id.slice(0, 8)}
                              </span>
                            )}
                          </span>
                        </td>

                        <td className="max-w-[200px] break-words px-6 py-4 text-slate-300">
                          {supplierName(purchase.supplier_id)}
                        </td>

                        <td className="whitespace-nowrap px-6 py-4 text-slate-400">
                          {new Date(
                            `${purchase.purchase_date}T00:00:00`
                          ).toLocaleDateString("en-IN", {
                            day: "2-digit",
                            month: "short",
                            year: "numeric",
                          })}
                        </td>

                        <td className="px-6 py-4">
                          <span className="whitespace-nowrap rounded-lg border border-[#26364D] bg-[#17243A] px-2.5 py-1 text-xs text-slate-300">
                            {count} {count === 1 ? "item" : "items"}
                          </span>
                        </td>

                        <td className="whitespace-nowrap px-6 py-4 font-semibold text-white">
                          {formatCurrency(Number(purchase.total_amount))}
                        </td>

                        <td className="px-6 py-4 text-right">
                          <button
                            onClick={() => openPurchaseDetails(purchase)}
                            className="whitespace-nowrap rounded-lg border border-[#354A67] px-3 py-2 text-xs font-medium text-blue-300 transition hover:border-blue-500/40 hover:bg-blue-500/10 hover:text-blue-200"
                          >
                            View details →
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>

        {/* Create purchase modal */}
        {modalOpen && (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-black/75 p-2 backdrop-blur-sm sm:p-5"
            onMouseDown={(event) => {
              if (event.target === event.currentTarget && !saving) {
                setModalOpen(false);
              }
            }}
          >
            <div className="my-auto flex max-h-[calc(100dvh-1rem)] w-full min-w-0 max-w-4xl flex-col overflow-hidden rounded-2xl border border-[#354A67] bg-[#111C2E] shadow-2xl sm:max-h-[calc(100dvh-2.5rem)]">
              <div className="flex shrink-0 items-center justify-between gap-3 border-b border-[#26364D] px-4 py-4 sm:px-7 sm:py-5">
                <div className="min-w-0">
                  <div className="text-[10px] font-semibold uppercase tracking-wider text-blue-400 sm:text-xs">
                    Inventory management
                  </div>
                  <h2 className="mt-1 text-lg font-bold text-white sm:text-xl">
                    Record purchase
                  </h2>
                  <p className="mt-1 text-xs text-slate-500">
                    Add purchased products and update inventory.
                  </p>
                </div>

                <button
                  type="button"
                  disabled={saving}
                  onClick={() => setModalOpen(false)}
                  className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-slate-400 transition hover:bg-[#26364D] hover:text-white disabled:opacity-40"
                  aria-label="Close purchase form"
                >
                  ✕
                </button>
              </div>

              <form
                onSubmit={handleSubmit}
                className="min-h-0 space-y-5 overflow-y-auto overscroll-contain p-4 sm:space-y-6 sm:p-7"
              >
                {/* Purchase information */}
                <div className="min-w-0">
                  <h3 className="mb-4 text-sm font-semibold text-slate-200">
                    Purchase information
                  </h3>

                  <div className="grid min-w-0 grid-cols-1 gap-4 sm:grid-cols-2">
                    <div className="min-w-0">
                      <label className="mb-2 block text-xs font-medium text-slate-400">
                        Supplier
                      </label>
                      <select
                        value={supplierId}
                        onChange={(event) => setSupplierId(event.target.value)}
                        className={inputClass}
                      >
                        <option value="">No supplier selected</option>
                        {suppliers.map((supplier) => (
                          <option key={supplier.id} value={supplier.id}>
                            {supplier.name}
                          </option>
                        ))}
                      </select>

                      {suppliers.length === 0 && (
                        <p className="mt-2 text-xs leading-5 text-amber-400">
                          No active suppliers found. You can still record a purchase without one.
                        </p>
                      )}
                    </div>

                    <div className="min-w-0">
                      <label className="mb-2 block text-xs font-medium text-slate-400">
                        Purchase date *
                      </label>
                      <input
                        required
                        type="date"
                        value={purchaseDate}
                        onChange={(event) => setPurchaseDate(event.target.value)}
                        className={inputClass}
                      />
                    </div>

                    <div className="min-w-0">
                      <label className="mb-2 block text-xs font-medium text-slate-400">
                        Reference number
                      </label>
                      <input
                        value={referenceNumber}
                        onChange={(event) => setReferenceNumber(event.target.value)}
                        placeholder="Invoice or bill number"
                        className={inputClass}
                      />
                    </div>

                    <div className="min-w-0">
                      <label className="mb-2 block text-xs font-medium text-slate-400">
                        Notes
                      </label>
                      <input
                        value={notes}
                        onChange={(event) => setNotes(event.target.value)}
                        placeholder="Optional purchase notes"
                        className={inputClass}
                      />
                    </div>
                  </div>
                </div>

                {/* Product rows */}
                <div className="min-w-0 border-t border-[#26364D] pt-5 sm:pt-6">
                  <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
                    <div className="min-w-0">
                      <h3 className="text-sm font-semibold text-slate-200">
                        Purchased products
                      </h3>
                      <p className="mt-1 text-xs leading-5 text-slate-500">
                        Select products and enter quantities and unit costs.
                      </p>
                    </div>

                    <button
                      type="button"
                      onClick={addRow}
                      className="shrink-0 rounded-lg border border-blue-500/30 bg-blue-500/[0.06] px-3 py-2 text-xs font-semibold text-blue-300 transition hover:bg-blue-500/15"
                    >
                      + Add product
                    </button>
                  </div>

                  {products.length === 0 ? (
                    <div className="rounded-xl border border-amber-500/20 bg-amber-500/[0.06] p-4 text-sm leading-5 text-amber-300">
                      No products found. Add products before recording purchases.
                    </div>
                  ) : (
                    <div className="space-y-3">
                      {rows.map((row, index) => (
                        <div
                          key={index}
                          className="min-w-0 rounded-xl border border-[#26364D] bg-[#0B1426] p-3 sm:p-4"
                        >
                          <div className="mb-3 flex items-center justify-between gap-3">
                            <span className="text-xs font-semibold text-slate-400">
                              PRODUCT {String(index + 1).padStart(2, "0")}
                            </span>
                            <button
                              type="button"
                              onClick={() => removeRow(index)}
                              disabled={rows.length === 1}
                              className="shrink-0 text-xs text-red-400 transition hover:text-red-300 disabled:cursor-not-allowed disabled:opacity-30"
                            >
                              Remove
                            </button>
                          </div>

                          <div className="grid min-w-0 grid-cols-1 gap-3 sm:grid-cols-12">
                            <div className="min-w-0 sm:col-span-6">
                              <label className="mb-2 block text-xs text-slate-500">
                                Product
                              </label>
                              <select
                                required
                                value={row.product_id}
                                onChange={(event) =>
                                  handleProductChange(index, event.target.value)
                                }
                                className={inputClass}
                              >
                                <option value="">Select product</option>
                                {products.map((product) => (
                                  <option key={product.id} value={product.id}>
                                    {product.name}
                                    {product.sku ? ` (${product.sku})` : ""}
                                  </option>
                                ))}
                              </select>
                            </div>

                            <div className="min-w-0 sm:col-span-2">
                              <label className="mb-2 block text-xs text-slate-500">
                                Quantity
                              </label>
                              <input
                                required
                                type="number"
                                min="1"
                                step="1"
                                value={row.quantity}
                                onChange={(event) =>
                                  updateRow(index, "quantity", event.target.value)
                                }
                                className={inputClass}
                              />
                            </div>

                            <div className="min-w-0 sm:col-span-2">
                              <label className="mb-2 block text-xs text-slate-500">
                                Unit cost (₹)
                              </label>
                              <input
                                required
                                type="number"
                                min="0"
                                step="0.01"
                                value={row.unit_cost}
                                onChange={(event) =>
                                  updateRow(index, "unit_cost", event.target.value)
                                }
                                placeholder="0.00"
                                className={inputClass}
                              />
                            </div>

                            <div className="min-w-0 sm:col-span-2">
                              <label className="mb-2 block text-xs text-slate-500 sm:hidden">
                                Subtotal
                              </label>
                              <div className="w-full min-w-0 rounded-xl border border-[#26364D] bg-[#17243A] px-3 py-3">
                                <p className="text-[10px] uppercase tracking-wider text-slate-500">
                                  Subtotal
                                </p>
                                <p className="mt-1 break-words text-sm font-semibold text-slate-200">
                                  {formatCurrency(
                                    (Number(row.quantity) || 0) *
                                      (Number(row.unit_cost) || 0)
                                  )}
                                </p>
                              </div>
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* Purchase total */}
                <div className="flex min-w-0 flex-col justify-between gap-3 rounded-xl border border-blue-500/20 bg-blue-500/[0.06] p-4 sm:flex-row sm:items-center sm:p-5">
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-slate-200">
                      Purchase total
                    </p>
                    <p className="mt-1 text-xs text-slate-500">
                      Calculated from quantity × unit cost.
                    </p>
                  </div>
                  <p className="break-words text-xl font-bold tracking-tight text-blue-400 sm:text-2xl">
                    {formatCurrency(calculatedTotal)}
                  </p>
                </div>

                {error && (
                  <div className="break-words rounded-xl border border-red-500/20 bg-red-500/[0.07] px-4 py-3 text-sm text-red-300">
                    {error}
                  </div>
                )}

                <div className="flex flex-col-reverse gap-3 border-t border-[#26364D] pt-5 sm:flex-row sm:justify-end">
                  <button
                    type="button"
                    disabled={saving}
                    onClick={() => setModalOpen(false)}
                    className="w-full rounded-xl border border-[#354A67] px-5 py-3 text-sm font-medium text-slate-300 transition hover:bg-[#17243A] disabled:opacity-50 sm:w-auto"
                  >
                    Cancel
                  </button>

                  <button
                    type="submit"
                    disabled={saving || products.length === 0 || rows.length === 0}
                    className="w-full rounded-xl bg-blue-600 px-5 py-3 text-sm font-semibold text-white shadow-lg shadow-blue-600/15 transition hover:bg-blue-500 disabled:cursor-not-allowed disabled:opacity-50 sm:w-auto"
                  >
                    {saving
                      ? "Saving purchase..."
                      : "Save purchase & update stock"}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* Purchase details modal */}
        {selectedPurchase && (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-black/75 p-2 backdrop-blur-sm sm:p-5"
            onMouseDown={(event) => {
              if (event.target === event.currentTarget) {
                setSelectedPurchase(null);
              }
            }}
          >
            <div className="my-auto flex max-h-[calc(100dvh-1rem)] w-full min-w-0 max-w-2xl flex-col overflow-hidden rounded-2xl border border-[#354A67] bg-[#111C2E] shadow-2xl sm:max-h-[calc(100dvh-2.5rem)]">
              <div className="flex shrink-0 items-center justify-between gap-3 border-b border-[#26364D] px-4 py-4 sm:px-6 sm:py-5">
                <div className="min-w-0">
                  <div className="text-[10px] font-semibold uppercase tracking-wider text-blue-400 sm:text-xs">
                    Purchase record
                  </div>
                  <h2 className="mt-1 text-lg font-bold text-white sm:text-xl">
                    Purchase details
                  </h2>
                  <p className="mt-1 break-words text-xs text-slate-500">
                    Reference:{" "}
                    {selectedPurchase.reference_number ||
                      selectedPurchase.id.slice(0, 8)}
                  </p>
                </div>

                <button
                  onClick={() => setSelectedPurchase(null)}
                  className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-slate-400 transition hover:bg-[#26364D] hover:text-white"
                  aria-label="Close purchase details"
                >
                  ✕
                </button>
              </div>

              <div className="min-h-0 space-y-5 overflow-y-auto overscroll-contain p-4 sm:space-y-6 sm:p-6">
                <div className="grid min-w-0 grid-cols-1 gap-3 min-[390px]:grid-cols-2 sm:gap-4">
                  <div className="min-w-0 rounded-xl border border-[#26364D] bg-[#0B1426] p-4">
                    <p className="text-[11px] font-medium uppercase tracking-wider text-slate-500">
                      Supplier
                    </p>
                    <p className="mt-2 break-words text-sm font-semibold text-slate-200">
                      {supplierName(selectedPurchase.supplier_id)}
                    </p>
                  </div>

                  <div className="min-w-0 rounded-xl border border-[#26364D] bg-[#0B1426] p-4">
                    <p className="text-[11px] font-medium uppercase tracking-wider text-slate-500">
                      Purchase date
                    </p>
                    <p className="mt-2 text-sm font-semibold text-slate-200">
                      {new Date(
                        `${selectedPurchase.purchase_date}T00:00:00`
                      ).toLocaleDateString("en-IN", {
                        day: "2-digit",
                        month: "short",
                        year: "numeric",
                      })}
                    </p>
                  </div>

                  <div className="min-w-0 rounded-xl border border-[#26364D] bg-[#0B1426] p-4">
                    <p className="text-[11px] font-medium uppercase tracking-wider text-slate-500">
                      Reference number
                    </p>
                    <p className="mt-2 break-words text-sm font-semibold text-slate-200">
                      {selectedPurchase.reference_number || "—"}
                    </p>
                  </div>

                  <div className="min-w-0 rounded-xl border border-[#26364D] bg-[#0B1426] p-4">
                    <p className="text-[11px] font-medium uppercase tracking-wider text-slate-500">
                      Notes
                    </p>
                    <p className="mt-2 break-words text-sm font-semibold text-slate-200">
                      {selectedPurchase.notes || "—"}
                    </p>
                  </div>
                </div>

                <div className="min-w-0">
                  <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
                    <h3 className="text-sm font-semibold text-slate-200">
                      Purchased items
                    </h3>
                    <span className="text-xs text-slate-500">
                      {selectedItems.length}{" "}
                      {selectedItems.length === 1 ? "item" : "items"}
                    </span>
                  </div>

                  <div className="min-w-0 overflow-hidden rounded-xl border border-[#26364D]">
                    <div className="w-full min-w-0 overflow-x-auto overscroll-x-contain">
                      <table className="w-full min-w-[450px] text-left text-sm">
                        <thead className="bg-[#17243A] text-[11px] uppercase tracking-wider text-slate-500">
                          <tr>
                            <th className="px-4 py-3 font-medium">Product</th>
                            <th className="px-4 py-3 font-medium">Quantity</th>
                            <th className="px-4 py-3 font-medium">Unit cost</th>
                            <th className="px-4 py-3 text-right font-medium">Total</th>
                          </tr>
                        </thead>

                        <tbody className="divide-y divide-[#26364D]">
                          {selectedItems.map((item) => (
                            <tr key={item.id}>
                              <td className="max-w-[180px] break-words px-4 py-3 font-medium text-slate-200">
                                {item.product_name}
                              </td>
                              <td className="px-4 py-3 text-slate-400">
                                {item.quantity}
                              </td>
                              <td className="whitespace-nowrap px-4 py-3 text-slate-400">
                                {formatCurrency(Number(item.unit_cost))}
                              </td>
                              <td className="whitespace-nowrap px-4 py-3 text-right font-medium text-slate-200">
                                {formatCurrency(Number(item.line_total))}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                </div>

                <div className="flex min-w-0 flex-col justify-between gap-2 rounded-xl border border-blue-500/20 bg-blue-500/[0.06] p-4 sm:flex-row sm:items-center sm:gap-3 sm:p-5">
                  <span className="text-sm font-semibold text-slate-300">
                    Purchase total
                  </span>
                  <span className="break-words text-xl font-bold text-blue-400">
                    {formatCurrency(Number(selectedPurchase.total_amount))}
                  </span>
                </div>

                <div className="flex min-w-0 items-start gap-3 rounded-xl border border-emerald-500/20 bg-emerald-500/[0.06] p-4">
                  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-emerald-500/10 text-emerald-400">
                    ✓
                  </span>
                  <p className="min-w-0 text-xs leading-5 text-emerald-300">
                    Inventory was updated when this purchase was recorded.
                  </p>
                </div>

                <button
                  onClick={() => setSelectedPurchase(null)}
                  className="w-full rounded-xl border border-[#354A67] px-5 py-3 text-sm font-medium text-slate-300 transition hover:bg-[#17243A] sm:hidden"
                >
                  Close details
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
