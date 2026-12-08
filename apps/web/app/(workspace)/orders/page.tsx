
"use client";

import Link from "next/link";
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

type Customer = {
  id: string;
  name: string;
  email: string;
  country: string;
};

type Product = {
  id: string;
  name: string;
  category: string;
  price: number;
  stock_quantity: number;
  is_active: boolean;
};

type OrderItem = {
  id?: string;
  product_id: string | null;
  product_name: string;
  product_category: string;
  quantity: number;
  unit_price: number;
  line_total?: number;
};

type Order = {
  id: string;
  user_id: string;
  customer_id: string;
  order_number: number;
  order_date: string;
  status: string;
  currency_code: string;
  notes: string | null;
  customer_name: string;
  customer_email: string;
  customer_country: string;
  items: OrderItem[];
  total: number;
};

type OrderFormItem = {
  product_id: string;
  quantity: number;
  unit_price: string;
};

type OrderForm = {
  customer_id: string;
  order_date: string;
  status: string;
  notes: string;
  items: OrderFormItem[];
};

const ORDER_STATUSES = [
  "Order placed",
  "Payment confirmed",
  "Order delivered",
  "Cancelled",
];

const emptyForm: OrderForm = {
  customer_id: "",
  order_date: new Date().toISOString().slice(0, 16),
  status: "Order placed",
  notes: "",
  items: [{ product_id: "", quantity: 1, unit_price: "" }],
};

function formatCurrency(amount: number) {
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 2,
  }).format(amount);
}

function formatDate(date: string) {
  return new Date(date).toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

function getStatusStyle(status: string) {
  switch (status) {
    case "Payment confirmed":
      return "border-blue-500/20 bg-blue-500/10 text-blue-400";
    case "Order delivered":
      return "border-emerald-500/20 bg-emerald-500/10 text-emerald-400";
    case "Cancelled":
      return "border-red-500/20 bg-red-500/10 text-red-400";
    default:
      return "border-amber-500/20 bg-amber-500/10 text-amber-400";
  }
}

const inputClass =
  "w-full min-w-0 rounded-xl border border-[#293950] bg-[#0B1424] px-3 py-3 text-sm text-[#E8EEF7] outline-none transition placeholder:text-slate-600 focus:border-blue-500 focus:ring-2 focus:ring-blue-500/10 sm:px-3.5";

const labelClass = "mb-2 block text-sm font-medium text-slate-300";

export default function OrdersPage() {
  const supabase = useMemo(() => createClient(), []);

  const [userId, setUserId] = useState("");
  const [orders, setOrders] = useState<Order[]>([]);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [products, setProducts] = useState<Product[]>([]);

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");
  const [sorting, setSorting] = useState<SortingState>([]);

  const [modalOpen, setModalOpen] = useState(false);
  const [editingOrder, setEditingOrder] = useState<Order | null>(null);
  const [form, setForm] = useState<OrderForm>(emptyForm);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError("");

    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError || !user) {
      setError("Please sign in to view your orders.");
      setLoading(false);
      return;
    }

    setUserId(user.id);

    const [
      { data: customerData, error: customerError },
      { data: productData, error: productError },
      { data: orderData, error: orderError },
    ] = await Promise.all([
      supabase
        .from("customers")
        .select("id, name, email, country")
        .eq("user_id", user.id)
        .order("name"),

      supabase
        .from("products")
        .select("id, name, category, price, stock_quantity, is_active")
        .eq("user_id", user.id)
        .order("name"),

      supabase
        .from("orders")
        .select("*")
        .eq("user_id", user.id)
        .order("order_date", { ascending: false }),
    ]);

    if (customerError || productError || orderError) {
      setError(
        customerError?.message ||
          productError?.message ||
          orderError?.message ||
          "Unable to load order data."
      );
      setLoading(false);
      return;
    }

    const customerList = (customerData || []) as Customer[];
    const productList = (productData || []) as Product[];
    const rawOrders = orderData || [];

    setCustomers(customerList);
    setProducts(productList);

    if (rawOrders.length === 0) {
      setOrders([]);
      setLoading(false);
      return;
    }

    const orderIds = rawOrders.map((order) => order.id);

    const { data: itemData, error: itemError } = await supabase
      .from("order_items")
      .select("*")
      .eq("user_id", user.id)
      .in("order_id", orderIds);

    if (itemError) {
      setError(itemError.message);
      setLoading(false);
      return;
    }

    const customerMap = new Map(
      customerList.map((customer) => [customer.id, customer])
    );

    const itemsByOrder = new Map<string, OrderItem[]>();

    (itemData || []).forEach((item) => {
      const existing = itemsByOrder.get(item.order_id) || [];

      existing.push({
        id: item.id,
        product_id: item.product_id,
        product_name: item.product_name,
        product_category: item.product_category,
        quantity: Number(item.quantity),
        unit_price: Number(item.unit_price),
        line_total: Number(item.line_total),
      });

      itemsByOrder.set(item.order_id, existing);
    });

    const formattedOrders: Order[] = rawOrders.map((order) => {
      const customer = customerMap.get(order.customer_id);
      const items = itemsByOrder.get(order.id) || [];

      return {
        ...order,
        customer_name: customer?.name || "Unknown customer",
        customer_email: customer?.email || "",
        customer_country: customer?.country || "",
        items,
        total: items.reduce(
          (sum, item) => sum + item.quantity * item.unit_price,
          0
        ),
      };
    });

    setOrders(formattedOrders);
    setLoading(false);
  }, [supabase]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const openCreateModal = () => {
    setEditingOrder(null);

    setForm({
      ...emptyForm,
      order_date: new Date().toISOString().slice(0, 16),
      items: [{ product_id: "", quantity: 1, unit_price: "" }],
    });

    setError("");
    setModalOpen(true);
  };

  const openEditModal = (order: Order) => {
    setEditingOrder(order);

    setForm({
      customer_id: order.customer_id,
      order_date: new Date(order.order_date).toISOString().slice(0, 16),
      status: order.status,
      notes: order.notes || "",
      items:
        order.items.length > 0
          ? order.items.map((item) => ({
              product_id: item.product_id || "",
              quantity: item.quantity,
              unit_price: String(item.unit_price),
            }))
          : [{ product_id: "", quantity: 1, unit_price: "" }],
    });

    setError("");
    setModalOpen(true);
  };

  const updateFormItem = (
    index: number,
    field: keyof OrderFormItem,
    value: string | number
  ) => {
    setForm((current) => ({
      ...current,
      items: current.items.map((item, itemIndex) =>
        itemIndex === index ? { ...item, [field]: value } : item
      ),
    }));
  };

  const addItem = () => {
    setForm((current) => ({
      ...current,
      items: [
        ...current.items,
        { product_id: "", quantity: 1, unit_price: "" },
      ],
    }));
  };

  const removeItem = (index: number) => {
    setForm((current) => ({
      ...current,
      items: current.items.filter((_, itemIndex) => itemIndex !== index),
    }));
  };

  const handleProductChange = (index: number, productId: string) => {
    const selectedProduct = products.find(
      (product) => product.id === productId
    );

    setForm((current) => ({
      ...current,
      items: current.items.map((item, itemIndex) =>
        itemIndex === index
          ? {
              ...item,
              product_id: productId,
              unit_price: selectedProduct
                ? String(selectedProduct.price)
                : "",
            }
          : item
      ),
    }));
  };

  const formTotal = form.items.reduce((sum, item) => {
    return (
      sum +
      (Number(item.quantity) || 0) * (Number(item.unit_price) || 0)
    );
  }, 0);

  const handleSubmit = async (
    event: React.FormEvent<HTMLFormElement>
  ) => {
    event.preventDefault();
    setError("");

    if (!userId) {
      setError("Your session could not be verified. Please sign in again.");
      return;
    }

    if (!form.customer_id) {
      setError("Please select a customer.");
      return;
    }

    if (!form.order_date) {
      setError("Please select an order date.");
      return;
    }

    if (form.items.length === 0) {
      setError("Add at least one product to this order.");
      return;
    }

    for (const item of form.items) {
      const quantity = Number(item.quantity);
      const price = Number(item.unit_price);

      if (!item.product_id) {
        setError("Please select a product for every order item.");
        return;
      }

      if (!Number.isInteger(quantity) || quantity < 1) {
        setError(
          "Product quantities must be whole numbers greater than zero."
        );
        return;
      }

      if (!Number.isFinite(price) || price < 0) {
        setError("Product prices must be valid non-negative numbers.");
        return;
      }

      const product = products.find(
        (entry) => entry.id === item.product_id
      );

      if (!product) {
        setError("One of the selected products could not be found.");
        return;
      }
    }

    const selectedCustomer = customers.find(
      (customer) => customer.id === form.customer_id
    );

    if (!selectedCustomer) {
      setError("The selected customer could not be found.");
      return;
    }

    const itemRows = form.items.map((item) => {
      const product = products.find(
        (entry) => entry.id === item.product_id
      )!;

      return {
        product_id: product.id,
        product_name: product.name,
        product_category: product.category || "Uncategorized",
        quantity: Number(item.quantity),
        unit_price: Number(item.unit_price),
      };
    });

    setSaving(true);

    try {
      const { error: saveError } = await supabase.rpc(
        "save_order_with_inventory",
        {
          p_order_id: editingOrder?.id ?? null,
          p_customer_id: form.customer_id,
          p_order_date: new Date(form.order_date).toISOString(),
          p_status: form.status,
          p_currency_code: "INR",
          p_notes: form.notes.trim() || null,
          p_items: itemRows,
        }
      );

      if (saveError) throw saveError;

      setModalOpen(false);
      setEditingOrder(null);

      await loadData();
    } catch (err) {
      console.error("Order save error:", err);

      setError(
        err instanceof Error
          ? err.message
          : "Unable to save this order."
      );
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (order: Order) => {
    const confirmed = window.confirm(
      `Delete order #${order.order_number}? Its reserved stock will be restored automatically.`
    );

    if (!confirmed) return;

    setError("");

    const { error: deleteError } = await supabase.rpc(
      "delete_order_with_inventory",
      {
        p_order_id: order.id,
      }
    );

    if (deleteError) {
      setError(deleteError.message);
      return;
    }

    await loadData();
  };

  const columns = useMemo<ColumnDef<Order>[]>(
    () => [
      {
        accessorKey: "order_number",
        header: "Order",
        cell: ({ row }) => (
          <Link
            href={`/orders/${row.original.id}`}
            className="font-semibold text-blue-400 transition hover:text-blue-300"
          >
            #{row.original.order_number} →
          </Link>
        ),
      },
      {
        accessorKey: "order_date",
        header: "Date",
        cell: ({ row }) => (
          <span className="text-slate-400">
            {formatDate(row.original.order_date)}
          </span>
        ),
      },
      {
        accessorKey: "customer_name",
        header: "Customer",
        cell: ({ row }) => (
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-blue-500/10 text-xs font-semibold text-blue-400">
              {row.original.customer_name
                .split(" ")
                .map((part) => part[0])
                .join("")
                .slice(0, 2)
                .toUpperCase()}
            </div>
            <div>
              <p className="font-medium text-slate-200">
                {row.original.customer_name}
              </p>
              <p className="mt-0.5 text-xs text-slate-500">
                {row.original.customer_email || "No email"}
              </p>
            </div>
          </div>
        ),
      },
      {
        accessorKey: "customer_country",
        header: "Country",
        cell: ({ row }) => (
          <span className="text-slate-400">
            {row.original.customer_country || "—"}
          </span>
        ),
      },
      {
        accessorKey: "total",
        header: "Total",
        cell: ({ row }) => (
          <span className="font-semibold tabular-nums text-slate-100">
            {formatCurrency(row.original.total)}
          </span>
        ),
      },
      {
        accessorKey: "status",
        header: "Status",
        cell: ({ row }) => (
          <span
            className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-medium ${getStatusStyle(
              row.original.status
            )}`}
          >
            <span className="h-1.5 w-1.5 rounded-full bg-current" />
            {row.original.status}
          </span>
        ),
      },
      {
        id: "actions",
        header: "Actions",
        enableSorting: false,
        cell: ({ row }) => (
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => openEditModal(row.original)}
              className="min-h-9 font-medium text-blue-400 transition hover:text-blue-300"
            >
              Edit
            </button>

            <button
              type="button"
              onClick={() => handleDelete(row.original)}
              className="min-h-9 text-slate-500 transition hover:text-red-400"
            >
              Delete
            </button>
          </div>
        ),
      },
    ],
    [userId, orders]
  );

  const table = useReactTable({
    data: orders,
    columns,
    state: {
      sorting,
      globalFilter: search,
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
      },
    },
  });

  const totalRevenue = orders
    .filter((order) => order.status !== "Cancelled")
    .reduce((sum, order) => sum + order.total, 0);

  const completedOrders = orders.filter(
    (order) => order.status === "Order delivered"
  ).length;

  const activeOrders = orders.filter(
    (order) =>
      order.status !== "Cancelled" &&
      order.status !== "Order delivered"
  ).length;

  const totalStockUnits = products.reduce(
    (sum, product) => sum + Number(product.stock_quantity),
    0
  );

  const lowStockProducts = products.filter(
    (product) =>
      product.is_active &&
      Number(product.stock_quantity) <= 5
  ).length;

  const summaryCards = [
    {
      label: "Total orders",
      value: orders.length.toLocaleString("en-IN"),
      detail: "All recorded orders",
      color: "text-blue-400",
      icon: "▤",
    },
    {
      label: "Order revenue",
      value: formatCurrency(totalRevenue),
      detail: "Excludes cancelled orders",
      color: "text-emerald-400",
      icon: "₹",
    },
    {
      label: "Active orders",
      value: activeOrders.toLocaleString("en-IN"),
      detail: `${completedOrders} delivered`,
      color: "text-violet-400",
      icon: "↗",
    },
    {
      label: "Available stock units",
      value: totalStockUnits.toLocaleString("en-IN"),
      detail: `${lowStockProducts} products with 5 or fewer units`,
      color: "text-amber-400",
      icon: "▦",
    },
  ];

  return (
    <div className="min-h-screen w-full min-w-0 overflow-x-hidden bg-[#0B1220] px-4 py-5 text-[#E8EEF7] sm:px-6 sm:py-7 lg:px-8 lg:py-9">
      <div className="mx-auto w-full max-w-[1500px] min-w-0">

        {/* Header */}
        <div className="mb-6 flex min-w-0 flex-col justify-between gap-5 sm:mb-8 lg:flex-row lg:items-center">
          <div className="min-w-0">
            <div className="mb-2 flex flex-wrap items-center gap-2 text-xs font-medium text-slate-500">
              <span>Workspace</span>
              <span>/</span>
              <span className="text-blue-400">Orders</span>
            </div>

            <h1 className="text-2xl font-semibold tracking-tight text-white sm:text-3xl">
              Orders
            </h1>

            <p className="mt-2 text-sm leading-6 text-slate-400">
              Manage customer orders, payments and inventory.
            </p>
          </div>

          <button
            type="button"
            onClick={openCreateModal}
            className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl bg-blue-600 px-5 py-3 text-sm font-semibold text-white shadow-lg shadow-blue-950/30 transition hover:bg-blue-500 sm:w-auto"
          >
            <span className="text-lg leading-none">+</span>
            Create order
          </button>
        </div>

        {error && !modalOpen && (
          <div className="mb-6 flex min-w-0 flex-col justify-between gap-3 rounded-xl border border-red-500/20 bg-red-500/[0.07] px-4 py-3 text-sm text-red-300 sm:flex-row sm:items-center">
            <span className="min-w-0 break-words">{error}</span>
            <button
              type="button"
              onClick={loadData}
              className="min-h-9 shrink-0 self-start font-medium text-red-300 hover:text-white sm:self-auto"
            >
              Try again
            </button>
          </div>
        )}

        {/* Summary */}
        <div className="mb-6 grid grid-cols-1 gap-3 min-[390px]:grid-cols-2 sm:mb-7 sm:gap-4 xl:grid-cols-4">
          {summaryCards.map((card) => (
            <div
              key={card.label}
              className="min-w-0 rounded-2xl border border-[#26364D] bg-[#111C2E] p-4 transition hover:border-[#344964] sm:p-5"
            >
              <div className="flex items-start justify-between gap-2">
                <p className="min-w-0 text-sm font-medium leading-5 text-slate-400">
                  {card.label}
                </p>
                <div
                  className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white/[0.04] text-lg ${card.color}`}
                >
                  {card.icon}
                </div>
              </div>

              <p className="mt-3 break-words text-xl font-semibold tracking-tight text-white sm:mt-4 sm:text-2xl">
                {card.value}
              </p>

              <p className="mt-1.5 break-words text-xs leading-5 text-slate-500">
                {card.detail}
              </p>
            </div>
          ))}
        </div>

        {/* Orders table */}
        <section className="min-w-0 overflow-hidden rounded-2xl border border-[#26364D] bg-[#111C2E]">
          <div className="flex min-w-0 flex-col justify-between gap-4 border-b border-[#26364D] p-4 sm:p-5 md:flex-row md:items-center">
            <div className="min-w-0">
              <h2 className="text-base font-semibold text-white">
                All orders
              </h2>
              <p className="mt-1 text-xs leading-5 text-slate-500">
                View, search and manage your customer orders.
              </p>
            </div>

            <div className="relative w-full md:max-w-xs">
              <span className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-500">
                ⌕
              </span>
              <input
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Search orders..."
                className="w-full rounded-xl border border-[#293950] bg-[#0B1424] py-3 pl-10 pr-4 text-sm text-white outline-none transition placeholder:text-slate-500 focus:border-blue-500"
              />
            </div>
          </div>

          {loading ? (
            <div className="flex flex-col items-center justify-center gap-3 p-12 sm:p-16">
              <div className="h-7 w-7 animate-spin rounded-full border-2 border-slate-700 border-t-blue-500" />
              <p className="text-sm text-slate-400">Loading orders...</p>
            </div>
          ) : orders.length === 0 ? (
            <div className="px-5 py-16 text-center sm:px-6 sm:py-20">
              <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl border border-[#293950] bg-[#17243A] text-2xl text-slate-400">
                ▤
              </div>
              <h3 className="font-semibold text-slate-200">
                No orders yet
              </h3>
              <p className="mt-2 text-sm text-slate-500">
                Create your first order to get started.
              </p>
              <button
                type="button"
                onClick={openCreateModal}
                className="mt-5 min-h-10 rounded-lg bg-blue-600 px-4 py-2.5 text-sm font-medium text-white transition hover:bg-blue-500"
              >
                Create your first order
              </button>
            </div>
          ) : table.getFilteredRowModel().rows.length === 0 ? (
            <div className="px-5 py-14 text-center sm:px-6 sm:py-16">
              <p className="font-medium text-slate-300">
                No matching orders
              </p>
              <p className="mt-2 text-sm text-slate-500">
                Try a different search term.
              </p>
            </div>
          ) : (
            <>
              {/* Table scrolls independently on mobile */}
              <div className="w-full min-w-0 overflow-x-auto">
                <table className="w-full min-w-[950px] text-left text-sm">
                  <thead className="border-b border-[#26364D] bg-[#17243A]/60 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                    {table.getHeaderGroups().map((headerGroup) => (
                      <tr key={headerGroup.id}>
                        {headerGroup.headers.map((header) => (
                          <th
                            key={header.id}
                            className="whitespace-nowrap px-5 py-4"
                          >
                            {header.isPlaceholder ? null : (
                              <button
                                type="button"
                                className={`inline-flex items-center gap-1.5 ${
                                  header.column.getCanSort()
                                    ? "cursor-pointer select-none transition hover:text-slate-200"
                                    : ""
                                }`}
                                onClick={header.column.getToggleSortingHandler()}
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
                                  ] ?? ""}
                                </span>
                              </button>
                            )}
                          </th>
                        ))}
                      </tr>
                    ))}
                  </thead>

                  <tbody className="divide-y divide-[#26364D]/70">
                    {table.getRowModel().rows.map((row) => (
                      <tr
                        key={row.id}
                        className="transition hover:bg-[#17243A]/50"
                      >
                        {row.getVisibleCells().map((cell) => (
                          <td
                            key={cell.id}
                            className="whitespace-nowrap px-5 py-4"
                          >
                            {flexRender(
                              cell.column.columnDef.cell,
                              cell.getContext()
                            )}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {/* Pagination */}
              <div className="flex min-w-0 flex-col justify-between gap-4 border-t border-[#26364D] px-4 py-4 sm:px-5 md:flex-row md:items-center">
                <p className="text-xs text-slate-500">
                  Showing{" "}
                  <span className="font-medium text-slate-300">
                    {table.getRowModel().rows.length}
                  </span>{" "}
                  of{" "}
                  <span className="font-medium text-slate-300">
                    {table.getFilteredRowModel().rows.length}
                  </span>{" "}
                  orders
                </p>

                <div className="flex min-w-0 flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => table.previousPage()}
                    disabled={!table.getCanPreviousPage()}
                    className="min-h-9 rounded-lg border border-[#293950] px-3 py-2 text-xs text-slate-300 transition hover:bg-[#1E3150] disabled:cursor-not-allowed disabled:opacity-30"
                  >
                    Previous
                  </button>

                  {Array.from(
                    { length: table.getPageCount() },
                    (_, index) => index
                  ).map((page) => (
                    <button
                      type="button"
                      key={page}
                      onClick={() => table.setPageIndex(page)}
                      className={`h-9 min-w-9 rounded-lg px-2 text-xs font-medium transition ${
                        table.getState().pagination.pageIndex === page
                          ? "bg-blue-600 text-white"
                          : "text-slate-400 hover:bg-[#1E3150] hover:text-white"
                      }`}
                    >
                      {page + 1}
                    </button>
                  ))}

                  <button
                    type="button"
                    onClick={() => table.nextPage()}
                    disabled={!table.getCanNextPage()}
                    className="min-h-9 rounded-lg border border-[#293950] px-3 py-2 text-xs text-slate-300 transition hover:bg-[#1E3150] disabled:cursor-not-allowed disabled:opacity-30"
                  >
                    Next
                  </button>
                </div>
              </div>
            </>
          )}
        </section>
      </div>

      {/* Create / Edit modal */}
      {modalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-black/70 p-2 backdrop-blur-sm sm:items-center sm:p-4"
          onClick={() => !saving && setModalOpen(false)}
        >
          <div
            className="my-auto flex max-h-[calc(100dvh-1rem)] w-full max-w-2xl min-w-0 flex-col overflow-hidden rounded-2xl border border-[#34445D] bg-[#111C2E] shadow-2xl shadow-black/40 sm:max-h-[calc(100dvh-2rem)]"
            onClick={(event) => event.stopPropagation()}
          >
            {/* Modal header */}
            <div className="flex shrink-0 items-center justify-between gap-3 border-b border-[#26364D] px-4 py-4 sm:px-6 sm:py-5">
              <div className="min-w-0">
                <h2 className="text-base font-semibold text-white sm:text-lg">
                  {editingOrder ? "Edit order" : "Create order"}
                </h2>
                <p className="mt-1 text-xs leading-5 text-slate-500">
                  Inventory is adjusted automatically when you save.
                </p>
              </div>

              <button
                type="button"
                onClick={() => setModalOpen(false)}
                disabled={saving}
                aria-label="Close modal"
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-xl text-slate-400 transition hover:bg-white/5 hover:text-white disabled:opacity-40"
              >
                ×
              </button>
            </div>

            {/* Scrollable modal form */}
            <form
              onSubmit={handleSubmit}
              className="min-h-0 space-y-5 overflow-y-auto p-4 sm:space-y-6 sm:p-6"
            >
              {error && (
                <div className="break-words rounded-xl border border-red-500/20 bg-red-500/[0.07] px-4 py-3 text-sm text-red-300">
                  {error}
                </div>
              )}

              {/* Customer and date */}
              <div className="grid min-w-0 grid-cols-1 gap-4 sm:grid-cols-2">
                <div className="min-w-0">
                  <label className={labelClass}>Customer</label>

                  <select
                    value={form.customer_id}
                    onChange={(event) =>
                      setForm({
                        ...form,
                        customer_id: event.target.value,
                      })
                    }
                    required
                    className={inputClass}
                  >
                    <option value="">Select customer</option>
                    {customers.map((customer) => (
                      <option key={customer.id} value={customer.id}>
                        {customer.name} — {customer.email}
                      </option>
                    ))}
                  </select>

                  {customers.length === 0 && (
                    <p className="mt-2 text-xs text-amber-400">
                      Add a customer before creating an order.
                    </p>
                  )}
                </div>

                <div className="min-w-0">
                  <label className={labelClass}>Order date</label>
                  <input
                    type="datetime-local"
                    value={form.order_date}
                    onChange={(event) =>
                      setForm({
                        ...form,
                        order_date: event.target.value,
                      })
                    }
                    required
                    className={inputClass}
                  />
                </div>
              </div>

              {/* Status */}
              <div>
                <label className={labelClass}>Order status</label>
                <select
                  value={form.status}
                  onChange={(event) =>
                    setForm({ ...form, status: event.target.value })
                  }
                  className={inputClass}
                >
                  {ORDER_STATUSES.map((status) => (
                    <option key={status} value={status}>
                      {status}
                    </option>
                  ))}
                </select>
                <p className="mt-2 text-xs text-slate-500">
                  Cancelled orders do not reserve inventory.
                </p>
              </div>

              {/* Products */}
              <div className="min-w-0">
                <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
                  <div className="min-w-0">
                    <h3 className="text-sm font-semibold text-slate-200">
                      Order items
                    </h3>
                    <p className="mt-1 text-xs text-slate-500">
                      Add products and specify their quantities.
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={addItem}
                    className="min-h-9 shrink-0 rounded-lg border border-blue-500/20 bg-blue-500/10 px-3 py-2 text-xs font-medium text-blue-400 transition hover:bg-blue-500/15"
                  >
                    + Add product
                  </button>
                </div>

                <div className="min-w-0 space-y-3">
                  {form.items.map((item, index) => {
                    const selectedProduct = products.find(
                      (product) => product.id === item.product_id
                    );

                    return (
                      <div
                        key={index}
                        className="min-w-0 rounded-xl border border-[#293950] bg-[#0B1424] p-3 sm:p-4"
                      >
                        <div className="mb-3 flex items-center justify-between gap-3">
                          <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                            Item {index + 1}
                          </span>

                          <button
                            type="button"
                            onClick={() => removeItem(index)}
                            disabled={form.items.length === 1}
                            title="Remove product"
                            className="min-h-9 rounded-lg px-2 py-1 text-sm text-slate-500 transition hover:bg-red-500/10 hover:text-red-400 disabled:cursor-not-allowed disabled:opacity-30"
                          >
                            Remove ×
                          </button>
                        </div>

                        <div className="grid min-w-0 grid-cols-12 gap-3">
                          <div className="col-span-12 min-w-0 sm:col-span-6">
                            <label className="mb-1.5 block text-xs text-slate-400">
                              Product
                            </label>

                            <select
                              value={item.product_id}
                              onChange={(event) =>
                                handleProductChange(
                                  index,
                                  event.target.value
                                )
                              }
                              required
                              className={inputClass}
                            >
                              <option value="">Select product</option>
                              {products
                                .filter(
                                  (product) =>
                                    product.is_active ||
                                    product.id === item.product_id
                                )
                                .map((product) => (
                                  <option
                                    key={product.id}
                                    value={product.id}
                                  >
                                    {product.name} — {product.stock_quantity} in stock
                                  </option>
                                ))}
                            </select>

                            {selectedProduct && (
                              <p
                                className={`mt-2 text-xs ${
                                  selectedProduct.stock_quantity <= 5
                                    ? "text-amber-400"
                                    : "text-slate-500"
                                }`}
                              >
                                Available stock:{" "}
                                {selectedProduct.stock_quantity}
                              </p>
                            )}
                          </div>

                          <div className="col-span-5 min-w-0 sm:col-span-2">
                            <label className="mb-1.5 block text-xs text-slate-400">
                              Quantity
                            </label>

                            <input
                              type="number"
                              min="1"
                              step="1"
                              value={item.quantity}
                              onChange={(event) =>
                                updateFormItem(
                                  index,
                                  "quantity",
                                  Number(event.target.value)
                                )
                              }
                              required
                              className={inputClass}
                            />
                          </div>

                          <div className="col-span-7 min-w-0 sm:col-span-4">
                            <label className="mb-1.5 block text-xs text-slate-400">
                              Unit price (₹)
                            </label>

                            <input
                              type="number"
                              min="0"
                              step="0.01"
                              value={item.unit_price}
                              onChange={(event) =>
                                updateFormItem(
                                  index,
                                  "unit_price",
                                  event.target.value
                                )
                              }
                              required
                              className={inputClass}
                            />
                          </div>
                        </div>

                        <div className="mt-3 flex justify-end border-t border-[#26364D] pt-3">
                          <p className="text-xs text-slate-500">
                            Subtotal:{" "}
                            <span className="font-semibold text-slate-200">
                              {formatCurrency(
                                (Number(item.quantity) || 0) *
                                  (Number(item.unit_price) || 0)
                              )}
                            </span>
                          </p>
                        </div>
                      </div>
                    );
                  })}
                </div>

                {products.filter((product) => product.is_active).length ===
                  0 && (
                  <p className="mt-3 text-xs text-amber-400">
                    You need at least one active product to create an order.
                  </p>
                )}
              </div>

              {/* Notes */}
              <div>
                <label className={labelClass}>Notes (optional)</label>
                <textarea
                  value={form.notes}
                  onChange={(event) =>
                    setForm({ ...form, notes: event.target.value })
                  }
                  rows={3}
                  placeholder="Add any additional order information..."
                  className={`${inputClass} resize-none`}
                />
              </div>

              {/* Total */}
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-blue-500/20 bg-blue-500/[0.07] p-4 sm:p-5">
                <div>
                  <p className="text-sm font-medium text-slate-300">
                    Order total
                  </p>
                  <p className="mt-1 text-xs text-slate-500">
                    Based on the selected items
                  </p>
                </div>

                <span className="break-words text-lg font-semibold tracking-tight text-white sm:text-xl">
                  {formatCurrency(formTotal)}
                </span>
              </div>

              {/* Footer */}
              <div className="flex flex-col-reverse justify-end gap-2 border-t border-[#26364D] pt-5 sm:flex-row sm:gap-3">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  disabled={saving}
                  className="min-h-11 rounded-xl border border-[#34445D] px-5 py-2.5 text-sm font-medium text-slate-300 transition hover:bg-white/[0.04] disabled:opacity-50"
                >
                  Cancel
                </button>

                <button
                  type="submit"
                  disabled={
                    saving ||
                    customers.length === 0 ||
                    products.filter((product) => product.is_active).length === 0
                  }
                  className="min-h-11 rounded-xl bg-blue-600 px-6 py-2.5 text-sm font-semibold text-white shadow-lg shadow-blue-950/20 transition hover:bg-blue-500 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {saving
                    ? "Saving..."
                    : editingOrder
                      ? "Save changes"
                      : "Create order"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
