
"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  ColumnDef,
  flexRender,
  getCoreRowModel,
  getFilteredRowModel,
  getPaginationRowModel,
  getSortedRowModel,
  SortingState,
  useReactTable,
} from "@tanstack/react-table";
import { createClient } from "../../../lib/supabase";

interface Product {
  id: string;
  user_id: string;
  name: string;
  category: string;
  sku: string | null;
  description: string | null;
  price: number;
  stock_quantity: number;
  low_stock_threshold: number;
  image_url: string | null;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

interface ProductForm {
  name: string;
  category: string;
  sku: string;
  description: string;
  price: string;
  stock_quantity: string;
  low_stock_threshold: string;
}

type InventoryFilter = "all" | "low" | "out";

const emptyForm: ProductForm = {
  name: "",
  category: "",
  sku: "",
  description: "",
  price: "",
  stock_quantity: "0",
  low_stock_threshold: "5",
};

const colors = {
  page: "#0B1220",
  card: "#111D30",
  elevated: "#172840",
  border: "#263951",
  blue: "#3B82F6",
  blueHover: "#60A5FA",
  text: "#E7EDF6",
  muted: "#94A3B8",
  subtle: "#64748B",
};

const inputClass =
  "w-full rounded-xl border border-[#263951] bg-[#0B1220] px-4 py-3 text-sm text-[#E7EDF6] outline-none transition placeholder:text-[#64748B] focus:border-blue-500 focus:ring-2 focus:ring-blue-500/15";

const cardClass =
  "rounded-2xl border border-[#263951] bg-[#111D30] shadow-sm shadow-black/10";

function formatPrice(price: number) {
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 2,
  }).format(Number(price) || 0);
}

function getStockStatus(product: Product) {
  if (product.stock_quantity === 0) {
    return {
      label: "Out of stock",
      badge: "border-red-500/20 bg-red-500/10 text-red-300",
      dot: "bg-red-400",
    };
  }

  if (product.stock_quantity <= (product.low_stock_threshold ?? 5)) {
    return {
      label: "Low stock",
      badge: "border-amber-500/20 bg-amber-500/10 text-amber-300",
      dot: "bg-amber-400",
    };
  }

  return {
    label: "In stock",
    badge: "border-emerald-500/20 bg-emerald-500/10 text-emerald-300",
    dot: "bg-emerald-400",
  };
}

export default function ProductsPage() {
  const supabase = useMemo(() => createClient(), []);

  const [products, setProducts] = useState<Product[]>([]);
  const [userId, setUserId] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const [search, setSearch] = useState("");
  const [sorting, setSorting] = useState<SortingState>([]);
  const [inventoryFilter, setInventoryFilter] =
    useState<InventoryFilter>("all");

  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingProduct, setEditingProduct] = useState<Product | null>(null);
  const [form, setForm] = useState<ProductForm>(emptyForm);
  const [error, setError] = useState("");

  const loadProducts = useCallback(
    async (currentUserId: string) => {
      const { data, error } = await supabase
        .from("products")
        .select("*")
        .eq("user_id", currentUserId)
        .order("created_at", { ascending: false });

      if (error) {
        setError(error.message);
        return;
      }

      setProducts((data || []) as Product[]);
    },
    [supabase]
  );

  useEffect(() => {
    async function initialize() {
      setLoading(true);

      const {
        data: { user },
        error,
      } = await supabase.auth.getUser();

      if (error || !user) {
        setError("Please sign in to view your products.");
        setLoading(false);
        return;
      }

      setUserId(user.id);
      await loadProducts(user.id);
      setLoading(false);
    }

    initialize();
  }, [supabase, loadProducts]);

  const openAddDialog = () => {
    setEditingProduct(null);
    setForm(emptyForm);
    setError("");
    setDialogOpen(true);
  };

  const openEditDialog = useCallback((product: Product) => {
    setEditingProduct(product);
    setForm({
      name: product.name,
      category: product.category,
      sku: product.sku ?? "",
      description: product.description ?? "",
      price: String(product.price),
      stock_quantity: String(product.stock_quantity),
      low_stock_threshold: String(product.low_stock_threshold ?? 5),
    });
    setError("");
    setDialogOpen(true);
  }, []);

  const closeDialog = () => {
    setDialogOpen(false);
    setEditingProduct(null);
    setForm(emptyForm);
    setError("");
  };

  const handleDelete = useCallback(
    async (product: Product) => {
      const confirmed = window.confirm(
        `Are you sure you want to delete ${product.name}?`
      );

      if (!confirmed) return;

      const { error } = await supabase
        .from("products")
        .delete()
        .eq("id", product.id)
        .eq("user_id", userId);

      if (error) {
        window.alert(error.message);
        return;
      }

      setProducts((previous) =>
        previous.filter((item) => item.id !== product.id)
      );
    },
    [supabase, userId]
  );

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError("");

    const name = form.name.trim();
    const category = form.category.trim();
    const sku = form.sku.trim();
    const description = form.description.trim();

    const price = Number(form.price);
    const stockQuantity = Number(form.stock_quantity);
    const lowStockThreshold = Number(form.low_stock_threshold);

    if (!name || !category || form.price.trim() === "") {
      setError("Please enter the product name, category and price.");
      return;
    }

    if (!Number.isFinite(price) || price < 0) {
      setError("Please enter a valid price.");
      return;
    }

    if (!Number.isInteger(stockQuantity) || stockQuantity < 0) {
      setError("Stock quantity must be a non-negative whole number.");
      return;
    }

    if (!Number.isInteger(lowStockThreshold) || lowStockThreshold < 0) {
      setError("Low-stock threshold must be a non-negative whole number.");
      return;
    }

    setSaving(true);

    const productData = {
      name,
      category,
      sku: sku || null,
      description: description || null,
      price,
      stock_quantity: stockQuantity,
      low_stock_threshold: lowStockThreshold,
      updated_at: new Date().toISOString(),
    };

    if (editingProduct) {
      const { error } = await supabase
        .from("products")
        .update(productData)
        .eq("id", editingProduct.id)
        .eq("user_id", userId);

      if (error) {
        setError(error.message);
        setSaving(false);
        return;
      }
    } else {
      const { error } = await supabase.from("products").insert({
        ...productData,
        user_id: userId,
      });

      if (error) {
        setError(error.message);
        setSaving(false);
        return;
      }
    }

    await loadProducts(userId);
    setSaving(false);
    closeDialog();
  };

  const lowStockProducts = products.filter(
    (product) =>
      product.stock_quantity > 0 &&
      product.stock_quantity <= (product.low_stock_threshold ?? 5)
  );

  const outOfStockProducts = products.filter(
    (product) => product.stock_quantity === 0
  );

  const totalStock = products.reduce(
    (total, product) => total + Number(product.stock_quantity),
    0
  );

  const activeProducts = products.filter(
    (product) => product.is_active
  ).length;

  const inventoryValue = products.reduce(
    (total, product) =>
      total + Number(product.price) * Number(product.stock_quantity),
    0
  );

  const filteredProducts = useMemo(() => {
    if (inventoryFilter === "low") {
      return products.filter(
        (product) =>
          product.stock_quantity > 0 &&
          product.stock_quantity <= (product.low_stock_threshold ?? 5)
      );
    }

    if (inventoryFilter === "out") {
      return products.filter((product) => product.stock_quantity === 0);
    }

    return products;
  }, [products, inventoryFilter]);

  const columns = useMemo<ColumnDef<Product>[]>(
    () => [
      {
        accessorKey: "name",
        header: "PRODUCT",
        cell: ({ row }) => (
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-blue-500/20 bg-blue-500/10 text-sm font-semibold text-blue-300">
              {row.original.name.charAt(0).toUpperCase()}
            </div>
            <div className="min-w-0">
              <p className="font-medium text-[#E7EDF6]">
                {row.original.name}
              </p>
              {row.original.sku && (
                <p className="mt-1 text-xs text-[#64748B]">
                  SKU: {row.original.sku}
                </p>
              )}
            </div>
          </div>
        ),
      },
      {
        accessorKey: "category",
        header: "CATEGORY",
        cell: ({ row }) => (
          <span className="inline-flex rounded-lg border border-[#263951] bg-[#172840] px-2.5 py-1.5 text-xs text-[#B7C4D6]">
            {row.original.category}
          </span>
        ),
      },
      {
        accessorKey: "price",
        header: "PRICE",
        cell: ({ row }) => (
          <span className="font-medium text-[#E7EDF6]">
            {formatPrice(Number(row.original.price))}
          </span>
        ),
      },
      {
        accessorKey: "stock_quantity",
        header: "STOCK",
        cell: ({ row }) => (
          <div>
            <p className="text-sm font-medium text-[#E7EDF6]">
              {row.original.stock_quantity} units
            </p>
            <p className="mt-1 text-[11px] text-[#64748B]">
              Alert at {row.original.low_stock_threshold ?? 5}
            </p>
          </div>
        ),
      },
      {
        id: "inventory_status",
        header: "INVENTORY",
        enableSorting: false,
        cell: ({ row }) => {
          const status = getStockStatus(row.original);
          return (
            <span
              className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium ${status.badge}`}
            >
              <span className={`h-1.5 w-1.5 rounded-full ${status.dot}`} />
              {status.label}
            </span>
          );
        },
      },
      {
        id: "status",
        header: "STATUS",
        enableSorting: false,
        cell: ({ row }) => (
          <span
            className={`inline-flex rounded-full border px-2.5 py-1 text-xs font-medium ${
              row.original.is_active
                ? "border-emerald-500/20 bg-emerald-500/10 text-emerald-300"
                : "border-[#263951] bg-[#172840] text-[#94A3B8]"
            }`}
          >
            {row.original.is_active ? "Active" : "Inactive"}
          </span>
        ),
      },
      {
        id: "actions",
        header: "ACTIONS",
        enableSorting: false,
        cell: ({ row }) => (
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => openEditDialog(row.original)}
              className="rounded-lg border border-[#30445F] px-3 py-2 text-xs font-medium text-[#B7C4D6] transition hover:border-blue-500/40 hover:bg-blue-500/10 hover:text-blue-300"
            >
              Edit
            </button>
            <button
              type="button"
              onClick={() => handleDelete(row.original)}
              className="rounded-lg px-3 py-2 text-xs font-medium text-red-300 transition hover:bg-red-500/10 hover:text-red-200"
            >
              Delete
            </button>
          </div>
        ),
      },
    ],
    [handleDelete, openEditDialog]
  );

  const table = useReactTable({
    data: filteredProducts,
    columns,
    state: {
      globalFilter: search,
      sorting,
    },
    onSortingChange: setSorting,
    onGlobalFilterChange: setSearch,
    getCoreRowModel: getCoreRowModel(),
    getFilteredRowModel: getFilteredRowModel(),
    getSortedRowModel: getSortedRowModel(),
    getPaginationRowModel: getPaginationRowModel(),
    initialState: {
      pagination: {
        pageSize: 10,
        pageIndex: 0,
      },
    },
  });

  const filteredCount = table.getFilteredRowModel().rows.length;
  const pageCount = table.getPageCount();
  const currentPage = table.getState().pagination.pageIndex;
  const firstItem = filteredCount === 0 ? 0 : currentPage * 10 + 1;
  const lastItem = Math.min((currentPage + 1) * 10, filteredCount);

  const filterButtonClass = (active: boolean) =>
    `rounded-lg border px-3 py-2 text-xs font-medium transition ${
      active
        ? "border-blue-500/40 bg-blue-500/10 text-blue-300"
        : "border-[#263951] text-[#94A3B8] hover:bg-[#172840] hover:text-[#E7EDF6]"
    }`;

  const statCards = [
    {
      label: "Total products",
      value: loading ? "—" : products.length.toLocaleString("en-IN"),
      description: "Products in your catalogue",
      icon: "▦",
      color: "blue",
    },
    {
      label: "Active products",
      value: loading ? "—" : activeProducts.toLocaleString("en-IN"),
      description: "Currently marked as active",
      icon: "✓",
      color: "emerald",
    },
    {
      label: "Total stock units",
      value: loading ? "—" : totalStock.toLocaleString("en-IN"),
      description: "Units across all products",
      icon: "▤",
      color: "purple",
    },
    {
      label: "Inventory selling value",
      value: loading ? "—" : formatPrice(inventoryValue),
      description: "Current stock × selling price",
      icon: "₹",
      color: "amber",
    },
  ];

  return (
    <div className="min-h-screen bg-[#0B1220] text-[#E7EDF6]">
      <main className="min-w-0 px-5 py-8 md:px-8 lg:px-10">
        <div className="mx-auto max-w-7xl">
          {/* Header */}
          <div className="mb-8 flex flex-col justify-between gap-5 sm:flex-row sm:items-center">
            <div>
              <div className="mb-3 flex items-center gap-2">
                <span className="h-1.5 w-1.5 rounded-full bg-blue-400" />
                <p className="text-[11px] font-semibold tracking-[0.16em] text-blue-400">
                  INVENTORY MANAGEMENT
                </p>
              </div>
              <h1 className="text-3xl font-semibold tracking-tight">
                Products
              </h1>
              <p className="mt-2 text-sm text-[#94A3B8]">
                Manage your product catalogue and inventory.
              </p>
            </div>

            <button
              type="button"
              onClick={openAddDialog}
              className="inline-flex items-center justify-center gap-2 rounded-xl bg-blue-600 px-5 py-3 text-sm font-semibold text-white shadow-lg shadow-blue-600/15 transition hover:bg-blue-500"
            >
              <span className="text-lg leading-none">+</span>
              Add product
            </button>
          </div>

          {/* Inventory alert */}
          {!loading &&
            (lowStockProducts.length > 0 ||
              outOfStockProducts.length > 0) && (
              <div className="mb-6 flex flex-col gap-3 rounded-2xl border border-amber-500/20 bg-amber-500/[0.06] p-5 sm:flex-row sm:items-center">
                <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-amber-500/20 bg-amber-500/10 text-lg text-amber-300">
                  !
                </div>
                <div className="flex-1">
                  <p className="font-medium text-amber-200">
                    Inventory attention required
                  </p>
                  <p className="mt-1 text-sm text-[#94A3B8]">
                    {lowStockProducts.length} low-stock product(s) and{" "}
                    {outOfStockProducts.length} out-of-stock product(s).
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setInventoryFilter(
                      outOfStockProducts.length > 0 ? "out" : "low"
                    );
                    table.setPageIndex(0);
                  }}
                  className="rounded-lg border border-amber-500/20 px-4 py-2.5 text-xs font-medium text-amber-200 transition hover:bg-amber-500/10"
                >
                  View products
                </button>
              </div>
            )}

          {/* Summary cards */}
          <div className="mb-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            {statCards.map((stat) => {
              const styles: Record<string, string> = {
                blue: "bg-blue-500/10 text-blue-300 border-blue-500/15",
                emerald:
                  "bg-emerald-500/10 text-emerald-300 border-emerald-500/15",
                purple:
                  "bg-purple-500/10 text-purple-300 border-purple-500/15",
                amber:
                  "bg-amber-500/10 text-amber-300 border-amber-500/15",
              };

              const valueStyles: Record<string, string> = {
                blue: "text-[#E7EDF6]",
                emerald: "text-emerald-300",
                purple: "text-purple-300",
                amber: "text-amber-300",
              };

              return (
                <div
                  key={stat.label}
                  className={`${cardClass} p-5 transition duration-200 hover:border-[#38516F]`}
                >
                  <div className="flex items-center justify-between">
                    <p className="text-sm text-[#94A3B8]">{stat.label}</p>
                    <span
                      className={`flex h-9 w-9 items-center justify-center rounded-xl border text-sm ${styles[stat.color]}`}
                    >
                      {stat.icon}
                    </span>
                  </div>
                  <p
                    className={`mt-4 text-2xl font-semibold tracking-tight ${valueStyles[stat.color]}`}
                  >
                    {stat.value}
                  </p>
                  <p className="mt-2 text-xs text-[#64748B]">
                    {stat.description}
                  </p>
                </div>
              );
            })}
          </div>

          {/* Inventory health */}
          <div className="mb-7 grid gap-4 sm:grid-cols-2">
            <button
              type="button"
              onClick={() => {
                setInventoryFilter("low");
                table.setPageIndex(0);
              }}
              className={`flex items-center justify-between rounded-2xl border p-5 text-left transition ${
                inventoryFilter === "low"
                  ? "border-amber-500/40 bg-amber-500/[0.08]"
                  : "border-[#263951] bg-[#111D30] hover:border-amber-500/30"
              }`}
            >
              <div>
                <p className="text-sm text-[#94A3B8]">
                  Low-stock products
                </p>
                <p className="mt-2 text-2xl font-semibold text-amber-300">
                  {loading ? "—" : lowStockProducts.length}
                </p>
                <p className="mt-1 text-xs text-[#64748B]">
                  At or below configured threshold
                </p>
              </div>
              <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-amber-500/10 text-xl text-amber-300">
                !
              </span>
            </button>

            <button
              type="button"
              onClick={() => {
                setInventoryFilter("out");
                table.setPageIndex(0);
              }}
              className={`flex items-center justify-between rounded-2xl border p-5 text-left transition ${
                inventoryFilter === "out"
                  ? "border-red-500/40 bg-red-500/[0.08]"
                  : "border-[#263951] bg-[#111D30] hover:border-red-500/30"
              }`}
            >
              <div>
                <p className="text-sm text-[#94A3B8]">
                  Out-of-stock products
                </p>
                <p className="mt-2 text-2xl font-semibold text-red-300">
                  {loading ? "—" : outOfStockProducts.length}
                </p>
                <p className="mt-1 text-xs text-[#64748B]">
                  Products with zero available units
                </p>
              </div>
              <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-red-500/10 text-xl text-red-300">
                ×
              </span>
            </button>
          </div>

          {/* Product catalogue */}
          <div className="overflow-hidden rounded-2xl border border-[#263951] bg-[#111D30] shadow-sm shadow-black/10">
            <div className="flex flex-col gap-5 border-b border-[#263951] p-5">
              <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <h2 className="font-semibold text-[#E7EDF6]">
                    Product catalogue
                  </h2>
                  <p className="mt-1 text-xs text-[#64748B]">
                    Search, filter and manage your inventory.
                  </p>
                </div>

                <div className="relative w-full sm:max-w-xs">
                  <span className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-[#64748B]">
                    ⌕
                  </span>
                  <input
                    type="text"
                    value={search}
                    onChange={(event) => {
                      setSearch(event.target.value);
                      table.setPageIndex(0);
                    }}
                    placeholder="Search products..."
                    className="w-full rounded-xl border border-[#263951] bg-[#0B1220] py-2.5 pl-10 pr-10 text-sm text-[#E7EDF6] outline-none transition placeholder:text-[#64748B] focus:border-blue-500 focus:ring-2 focus:ring-blue-500/15"
                  />
                  {search && (
                    <button
                      type="button"
                      onClick={() => setSearch("")}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-sm text-[#64748B] hover:text-[#E7EDF6]"
                      aria-label="Clear search"
                    >
                      ×
                    </button>
                  )}
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setInventoryFilter("all");
                    table.setPageIndex(0);
                  }}
                  className={filterButtonClass(inventoryFilter === "all")}
                >
                  All products ({products.length})
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setInventoryFilter("low");
                    table.setPageIndex(0);
                  }}
                  className={filterButtonClass(inventoryFilter === "low")}
                >
                  Low stock ({lowStockProducts.length})
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setInventoryFilter("out");
                    table.setPageIndex(0);
                  }}
                  className={filterButtonClass(inventoryFilter === "out")}
                >
                  Out of stock ({outOfStockProducts.length})
                </button>
              </div>
            </div>

            {loading ? (
              <div className="p-16 text-center">
                <div className="mx-auto mb-4 h-7 w-7 animate-spin rounded-full border-2 border-[#263951] border-t-blue-500" />
                <p className="text-sm text-[#94A3B8]">
                  Loading products...
                </p>
              </div>
            ) : error && !dialogOpen ? (
              <div className="m-5 rounded-xl border border-red-500/20 bg-red-500/10 p-5 text-sm text-red-300">
                {error}
              </div>
            ) : (
              <>
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[1050px] text-left">
                    <thead className="bg-[#172840]/70">
                      {table.getHeaderGroups().map((headerGroup) => (
                        <tr key={headerGroup.id}>
                          {headerGroup.headers.map((header) => (
                            <th
                              key={header.id}
                              className="px-6 py-4 text-[10px] font-semibold tracking-[0.13em] text-[#64748B]"
                            >
                              {header.isPlaceholder ? null : (
                                <button
                                  type="button"
                                  onClick={header.column.getToggleSortingHandler()}
                                  className={
                                    header.column.getCanSort()
                                      ? "inline-flex items-center gap-2 transition hover:text-blue-300"
                                      : "cursor-default"
                                  }
                                >
                                  {flexRender(
                                    header.column.columnDef.header,
                                    header.getContext()
                                  )}
                                  <span className="text-blue-400">
                                    {{
                                      asc: "↑",
                                      desc: "↓",
                                    }[
                                      header.column.getIsSorted() as string
                                    ] ??
                                      (header.column.getCanSort() ? "↕" : "")}
                                  </span>
                                </button>
                              )}
                            </th>
                          ))}
                        </tr>
                      ))}
                    </thead>

                    <tbody className="divide-y divide-[#263951]/70">
                      {table.getRowModel().rows.length > 0 ? (
                        table.getRowModel().rows.map((row) => (
                          <tr
                            key={row.id}
                            className="transition hover:bg-[#172840]/50"
                          >
                            {row.getVisibleCells().map((cell) => (
                              <td
                                key={cell.id}
                                className="px-6 py-4 text-sm"
                              >
                                {flexRender(
                                  cell.column.columnDef.cell,
                                  cell.getContext()
                                )}
                              </td>
                            ))}
                          </tr>
                        ))
                      ) : (
                        <tr>
                          <td
                            colSpan={columns.length}
                            className="px-6 py-20 text-center"
                          >
                            <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-2xl border border-[#263951] bg-[#172840] text-xl text-blue-300">
                              ▦
                            </div>
                            <p className="font-medium text-[#E7EDF6]">
                              {search
                                ? "No matching products found"
                                : inventoryFilter === "low"
                                  ? "No low-stock products"
                                  : inventoryFilter === "out"
                                    ? "No out-of-stock products"
                                    : "No products yet"}
                            </p>
                            <p className="mt-2 text-sm text-[#64748B]">
                              {search
                                ? "Try another search term."
                                : "Your inventory will appear here."}
                            </p>
                            {!search && inventoryFilter === "all" && (
                              <button
                                type="button"
                                onClick={openAddDialog}
                                className="mt-5 rounded-lg bg-blue-600 px-4 py-2.5 text-xs font-semibold text-white transition hover:bg-blue-500"
                              >
                                Add your first product
                              </button>
                            )}
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>

                {/* Pagination */}
                <div className="flex flex-col items-center justify-between gap-4 border-t border-[#263951] px-5 py-4 sm:flex-row">
                  <p className="text-xs text-[#64748B]">
                    Showing{" "}
                    <span className="font-medium text-[#B7C4D6]">
                      {firstItem}–{lastItem}
                    </span>{" "}
                    of{" "}
                    <span className="font-medium text-[#B7C4D6]">
                      {filteredCount}
                    </span>{" "}
                    products
                  </p>

                  <div className="flex flex-wrap items-center justify-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => table.previousPage()}
                      disabled={!table.getCanPreviousPage()}
                      className="rounded-lg border border-[#263951] px-3 py-2 text-xs text-[#94A3B8] transition hover:border-blue-500/40 hover:text-blue-300 disabled:cursor-not-allowed disabled:opacity-30"
                    >
                      Previous
                    </button>

                    {Array.from({ length: pageCount }, (_, index) => (
                      <button
                        key={index}
                        type="button"
                        onClick={() => table.setPageIndex(index)}
                        className={`h-8 min-w-8 rounded-lg px-2 text-xs transition ${
                          currentPage === index
                            ? "bg-blue-600 font-semibold text-white"
                            : "border border-[#263951] text-[#94A3B8] hover:border-blue-500/40 hover:text-blue-300"
                        }`}
                      >
                        {index + 1}
                      </button>
                    ))}

                    <button
                      type="button"
                      onClick={() => table.nextPage()}
                      disabled={!table.getCanNextPage()}
                      className="rounded-lg border border-[#263951] px-3 py-2 text-xs text-[#94A3B8] transition hover:border-blue-500/40 hover:text-blue-300 disabled:cursor-not-allowed disabled:opacity-30"
                    >
                      Next
                    </button>
                  </div>
                </div>
              </>
            )}
          </div>

          <p className="mt-6 text-center text-[11px] text-[#52647B]">
            Flow CRM · Inventory management
          </p>
        </div>

        {/* Add / Edit Product Dialog */}
        {dialogOpen && (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-[#050B16]/80 p-4 backdrop-blur-sm"
            onMouseDown={(event) => {
              if (event.target === event.currentTarget) closeDialog();
            }}
          >
            <div
              role="dialog"
              aria-modal="true"
              aria-labelledby="product-dialog-title"
              className="my-auto w-full max-w-lg rounded-2xl border border-[#30445F] bg-[#111D30] p-6 shadow-2xl shadow-black/40"
            >
              <div className="mb-6 flex items-start justify-between">
                <div>
                  <div className="mb-2 text-[10px] font-semibold tracking-[0.15em] text-blue-400">
                    PRODUCT DETAILS
                  </div>
                  <h2
                    id="product-dialog-title"
                    className="text-xl font-semibold text-[#E7EDF6]"
                  >
                    {editingProduct ? "Edit product" : "Add product"}
                  </h2>
                  <p className="mt-1 text-sm text-[#94A3B8]">
                    {editingProduct
                      ? "Update this product's information."
                      : "Enter the product details below."}
                  </p>
                </div>

                <button
                  type="button"
                  onClick={closeDialog}
                  className="flex h-8 w-8 items-center justify-center rounded-lg text-xl text-[#64748B] transition hover:bg-[#172840] hover:text-[#E7EDF6]"
                  aria-label="Close dialog"
                >
                  ×
                </button>
              </div>

              <form onSubmit={handleSubmit} className="space-y-4">
                <div>
                  <label className="mb-2 block text-sm font-medium text-[#B7C4D6]">
                    Product name
                  </label>
                  <input
                    type="text"
                    value={form.name}
                    onChange={(event) =>
                      setForm({ ...form, name: event.target.value })
                    }
                    placeholder="e.g. Wireless headphones"
                    required
                    className={inputClass}
                  />
                </div>

                <div>
                  <label className="mb-2 block text-sm font-medium text-[#B7C4D6]">
                    Category
                  </label>
                  <input
                    type="text"
                    value={form.category}
                    onChange={(event) =>
                      setForm({ ...form, category: event.target.value })
                    }
                    placeholder="e.g. Electronics"
                    required
                    className={inputClass}
                  />
                </div>

                <div>
                  <label className="mb-2 block text-sm font-medium text-[#B7C4D6]">
                    SKU <span className="text-[#64748B]">(Optional)</span>
                  </label>
                  <input
                    type="text"
                    value={form.sku}
                    onChange={(event) =>
                      setForm({ ...form, sku: event.target.value })
                    }
                    placeholder="e.g. PROD-001"
                    className={inputClass}
                  />
                </div>

                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="mb-2 block text-sm font-medium text-[#B7C4D6]">
                      Price (₹)
                    </label>
                    <input
                      type="number"
                      min="0"
                      step="0.01"
                      value={form.price}
                      onChange={(event) =>
                        setForm({ ...form, price: event.target.value })
                      }
                      placeholder="0.00"
                      required
                      className={inputClass}
                    />
                  </div>

                  <div>
                    <label className="mb-2 block text-sm font-medium text-[#B7C4D6]">
                      Stock quantity
                    </label>
                    <input
                      type="number"
                      min="0"
                      step="1"
                      value={form.stock_quantity}
                      onChange={(event) =>
                        setForm({
                          ...form,
                          stock_quantity: event.target.value,
                        })
                      }
                      required
                      className={inputClass}
                    />
                  </div>
                </div>

                <div>
                  <label className="mb-2 block text-sm font-medium text-[#B7C4D6]">
                    Low-stock alert threshold
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="1"
                    value={form.low_stock_threshold}
                    onChange={(event) =>
                      setForm({
                        ...form,
                        low_stock_threshold: event.target.value,
                      })
                    }
                    required
                    className={inputClass}
                  />
                  <p className="mt-2 text-xs leading-relaxed text-[#64748B]">
                    Flow flags this product when its stock reaches this
                    quantity or lower. Zero disables low-stock warnings
                    until the product is out of stock.
                  </p>
                </div>

                <div>
                  <label className="mb-2 block text-sm font-medium text-[#B7C4D6]">
                    Description{" "}
                    <span className="text-[#64748B]">(Optional)</span>
                  </label>
                  <textarea
                    value={form.description}
                    onChange={(event) =>
                      setForm({ ...form, description: event.target.value })
                    }
                    placeholder="Add product details..."
                    rows={3}
                    className={`${inputClass} resize-none`}
                  />
                </div>

                {error && (
                  <p className="rounded-xl border border-red-500/20 bg-red-500/10 p-3 text-sm text-red-300">
                    {error}
                  </p>
                )}

                <div className="flex gap-3 border-t border-[#263951] pt-5">
                  <button
                    type="button"
                    onClick={closeDialog}
                    className="flex-1 rounded-xl border border-[#263951] px-4 py-3 text-sm font-medium text-[#94A3B8] transition hover:bg-[#172840] hover:text-[#E7EDF6]"
                  >
                    Cancel
                  </button>

                  <button
                    type="submit"
                    disabled={saving}
                    className="flex-1 rounded-xl bg-blue-600 px-4 py-3 text-sm font-semibold text-white transition hover:bg-blue-500 disabled:cursor-not-allowed disabled:opacity-60"
                  >
                    {saving
                      ? "Saving..."
                      : editingProduct
                        ? "Save changes"
                        : "Add product"}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
