
"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { createClient } from "../../../../lib/supabase";

interface Order {
  id: string;
  order_number: number;
  customer_id: string;
  order_date: string;
  status: string;
  currency_code: string;
  notes: string | null;
  created_at: string;
}

interface Customer {
  id: string;
  name: string;
  email: string;
  country: string;
}

interface OrderItem {
  id: string;
  product_id: string | null;
  product_name: string;
  product_category: string;
  quantity: number;
  unit_price: number;
  line_total: number;
}

interface StatusHistory {
  id: string;
  old_status: string | null;
  new_status: string;
  changed_at: string;
}

const statusStyles: Record<string, string> = {
  "Order placed": "border-blue-500/20 bg-blue-500/10 text-blue-400",
  "Payment confirmed":
    "border-purple-500/20 bg-purple-500/10 text-purple-400",
  "Order delivered":
    "border-emerald-500/20 bg-emerald-500/10 text-emerald-400",
  Cancelled: "border-red-500/20 bg-red-500/10 text-red-400",
};

function getStatusStyle(status: string) {
  return (
    statusStyles[status] ||
    "border-slate-500/20 bg-slate-500/10 text-slate-400"
  );
}

export default function OrderDetailsPage() {
  const params = useParams();
  const orderId = params.id as string;

  const supabase = useMemo(() => createClient(), []);

  const [order, setOrder] = useState<Order | null>(null);
  const [customer, setCustomer] = useState<Customer | null>(null);
  const [items, setItems] = useState<OrderItem[]>([]);
  const [history, setHistory] = useState<StatusHistory[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const money = (value: number) =>
    new Intl.NumberFormat("en-IN", {
      style: "currency",
      currency: "INR",
      maximumFractionDigits: 2,
    }).format(value || 0);

  const dateTime = (value: string) =>
    new Date(value).toLocaleString("en-IN", {
      dateStyle: "medium",
      timeStyle: "short",
    });

  useEffect(() => {
    let mounted = true;

    async function loadOrder() {
      setLoading(true);
      setError("");

      const {
        data: { user },
        error: authError,
      } = await supabase.auth.getUser();

      if (!mounted) return;

      if (authError || !user) {
        setError("Please sign in to view this order.");
        setLoading(false);
        return;
      }

      const { data: orderData, error: orderError } = await supabase
        .from("orders")
        .select("*")
        .eq("id", orderId)
        .eq("user_id", user.id)
        .single();

      if (!mounted) return;

      if (orderError || !orderData) {
        setError("Order not found or you do not have permission to view it.");
        setLoading(false);
        return;
      }

      const { data: customerData, error: customerError } = await supabase
        .from("customers")
        .select("id, name, email, country")
        .eq("id", orderData.customer_id)
        .eq("user_id", user.id)
        .single();

      if (!mounted) return;

      if (customerError) {
        setError("Could not load the customer details.");
        setLoading(false);
        return;
      }

      const { data: itemData, error: itemError } = await supabase
        .from("order_items")
        .select("*")
        .eq("order_id", orderId)
        .eq("user_id", user.id)
        .order("created_at", { ascending: true });

      if (!mounted) return;

      if (itemError) {
        setError("Could not load the order products.");
        setLoading(false);
        return;
      }

      const { data: historyData, error: historyError } = await supabase
        .from("order_status_history")
        .select("id, old_status, new_status, changed_at")
        .eq("order_id", orderId)
        .eq("user_id", user.id)
        .order("changed_at", { ascending: true });

      if (!mounted) return;

      if (historyError) {
        setError("Could not load the order status history.");
        setLoading(false);
        return;
      }

      setOrder(orderData as Order);
      setCustomer(customerData as Customer);
      setItems((itemData || []) as OrderItem[]);
      setHistory((historyData || []) as StatusHistory[]);
      setLoading(false);
    }

    if (orderId) loadOrder();

    return () => {
      mounted = false;
    };
  }, [supabase, orderId]);

  const total = items.reduce(
    (sum, item) => sum + Number(item.line_total),
    0
  );

  const totalUnits = items.reduce(
    (sum, item) => sum + Number(item.quantity),
    0
  );

  if (loading) {
    return (
      <div className="flex min-h-screen w-full flex-col items-center justify-center gap-3 bg-[#0B1220] px-4 text-slate-400">
        <div className="h-8 w-8 animate-spin rounded-full border-2 border-slate-700 border-t-blue-500" />
        <p className="text-sm">Loading order details...</p>
      </div>
    );
  }

  if (error || !order) {
    return (
      <div className="min-h-screen w-full overflow-x-hidden bg-[#0B1220] px-4 py-6 text-[#E8EEF7] sm:px-8 sm:py-8">
        <div className="mx-auto max-w-5xl">
          <Link
            href="/orders"
            className="mb-6 inline-flex min-h-10 items-center gap-2 text-sm text-slate-400 transition hover:text-blue-400"
          >
            ← Back to Orders
          </Link>

          <div className="rounded-2xl border border-red-500/20 bg-red-500/[0.07] p-5 sm:p-6">
            <p className="font-medium text-red-300">
              Unable to open this order
            </p>
            <p className="mt-2 break-words text-sm text-red-300/80">
              {error || "Order not found."}
            </p>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen w-full min-w-0 overflow-x-hidden bg-[#0B1220] px-4 py-5 text-[#E8EEF7] sm:px-6 sm:py-7 lg:px-8 lg:py-9">
      <div className="mx-auto w-full max-w-[1350px] min-w-0">

        {/* Breadcrumb */}
        <div className="mb-5 flex flex-wrap items-center gap-2 text-xs font-medium text-slate-500 sm:mb-6">
          <Link href="/orders" className="transition hover:text-blue-400">
            Workspace
          </Link>
          <span>/</span>
          <Link href="/orders" className="transition hover:text-blue-400">
            Orders
          </Link>
          <span>/</span>
          <span className="text-blue-400">
            #{order.order_number}
          </span>
        </div>

        {/* Header */}
        <div className="mb-6 flex min-w-0 flex-col justify-between gap-4 sm:mb-8 lg:flex-row lg:items-center">
          <div className="min-w-0">
            <div className="flex min-w-0 flex-wrap items-center gap-2 sm:gap-3">
              <h1 className="text-2xl font-semibold tracking-tight text-white sm:text-3xl">
                Order #{order.order_number}
              </h1>

              <span
                className={`inline-flex max-w-full items-center gap-2 rounded-full border px-3 py-1.5 text-xs font-medium ${getStatusStyle(
                  order.status
                )}`}
              >
                <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-current" />
                {order.status}
              </span>
            </div>

            <p className="mt-2 text-sm text-slate-400">
              Created {dateTime(order.created_at)}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <Link
              href="/orders"
              className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl border border-[#34445D] bg-[#111C2E] px-4 py-2.5 text-sm font-medium text-slate-300 transition hover:border-[#465B78] hover:bg-[#17243A] hover:text-white sm:w-auto"
            >
              <span>←</span>
              All orders
            </Link>
          </div>
        </div>

        {/* Metrics */}
        <div className="mb-6 grid grid-cols-1 gap-3 min-[390px]:grid-cols-2 sm:mb-7 sm:gap-4 xl:grid-cols-4">
          <div className="min-w-0 rounded-2xl border border-[#26364D] bg-[#111C2E] p-4 transition hover:border-[#344964] sm:p-5">
            <div className="flex items-center justify-between gap-2">
              <p className="text-sm font-medium text-slate-400">
                Order total
              </p>
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-blue-500/10 text-lg text-blue-400">
                ₹
              </span>
            </div>
            <p className="mt-3 break-words text-xl font-semibold tracking-tight text-white sm:mt-4 sm:text-2xl">
              {money(total)}
            </p>
            <p className="mt-1 text-xs text-slate-500">
              Total order value
            </p>
          </div>

          <div className="min-w-0 rounded-2xl border border-[#26364D] bg-[#111C2E] p-4 transition hover:border-[#344964] sm:p-5">
            <div className="flex items-center justify-between gap-2">
              <p className="text-sm font-medium text-slate-400">
                Products
              </p>
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-violet-500/10 text-lg text-violet-400">
                ▤
              </span>
            </div>
            <p className="mt-3 text-xl font-semibold text-white sm:mt-4 sm:text-2xl">
              {items.length}
            </p>
            <p className="mt-1 text-xs text-slate-500">
              Distinct order items
            </p>
          </div>

          <div className="min-w-0 rounded-2xl border border-[#26364D] bg-[#111C2E] p-4 transition hover:border-[#344964] sm:p-5">
            <div className="flex items-center justify-between gap-2">
              <p className="text-sm font-medium text-slate-400">
                Total units
              </p>
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-emerald-500/10 text-lg text-emerald-400">
                ▦
              </span>
            </div>
            <p className="mt-3 text-xl font-semibold text-white sm:mt-4 sm:text-2xl">
              {totalUnits}
            </p>
            <p className="mt-1 text-xs text-slate-500">
              Combined product quantity
            </p>
          </div>

          <div className="min-w-0 rounded-2xl border border-[#26364D] bg-[#111C2E] p-4 transition hover:border-[#344964] sm:p-5">
            <div className="flex items-center justify-between gap-2">
              <p className="text-sm font-medium text-slate-400">
                Order date
              </p>
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-amber-500/10 text-lg text-amber-400">
                ◷
              </span>
            </div>
            <p className="mt-3 text-lg font-semibold text-white sm:mt-4">
              {new Date(order.order_date).toLocaleDateString("en-IN", {
                day: "numeric",
                month: "short",
                year: "numeric",
              })}
            </p>
            <p className="mt-1 text-xs text-slate-500">
              Date the order was placed
            </p>
          </div>
        </div>

        {/* Status history */}
        <section className="mb-5 min-w-0 rounded-2xl border border-[#26364D] bg-[#111C2E] p-4 sm:mb-6 sm:p-6">
          <div className="mb-6 flex flex-col justify-between gap-2 sm:mb-7 sm:flex-row sm:items-center">
            <div className="min-w-0">
              <h2 className="text-base font-semibold text-white">
                Order status history
              </h2>
              <p className="mt-1 text-xs text-slate-500">
                Track every recorded change to this order.
              </p>
            </div>

            <span className="w-fit shrink-0 rounded-lg border border-[#293950] bg-[#0B1424] px-3 py-1.5 text-xs text-slate-400">
              {history.length} {history.length === 1 ? "event" : "events"}
            </span>
          </div>

          {history.length > 0 ? (
            <div className="relative ml-1">
              {history.map((entry, index) => {
                const isLatest = index === history.length - 1;

                return (
                  <div
                    key={entry.id}
                    className="relative flex gap-3 pb-7 last:pb-0 sm:gap-4"
                  >
                    {index !== history.length - 1 && (
                      <div className="absolute bottom-0 left-[7px] top-4 w-px bg-[#34445D]" />
                    )}

                    <div
                      className={`relative z-10 mt-1 h-4 w-4 shrink-0 rounded-full border-2 ${
                        isLatest
                          ? "border-blue-400 bg-blue-500 shadow-[0_0_12px_rgba(59,130,246,0.35)]"
                          : "border-slate-600 bg-[#111C2E]"
                      }`}
                    />

                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span
                          className={`inline-flex max-w-full rounded-full border px-3 py-1 text-xs font-medium ${getStatusStyle(
                            entry.new_status
                          )}`}
                        >
                          {entry.new_status}
                        </span>

                        {isLatest && (
                          <span className="text-xs font-medium text-blue-400">
                            Current status
                          </span>
                        )}
                      </div>

                      <p className="mt-2 break-words text-sm leading-6 text-slate-300">
                        {entry.old_status
                          ? `Changed from ${entry.old_status} to ${entry.new_status}`
                          : `Order created with status: ${entry.new_status}`}
                      </p>

                      <p className="mt-1.5 text-xs text-slate-500">
                        {dateTime(entry.changed_at)}
                      </p>
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="rounded-xl border border-[#293950] bg-[#0B1424] p-4 sm:p-5">
              <p className="text-sm font-medium text-slate-300">
                No status changes recorded yet.
              </p>
              <p className="mt-1 text-xs leading-5 text-slate-500">
                The current status is {order.status}. New status changes will
                appear here automatically.
              </p>
            </div>
          )}
        </section>

        {/* Customer and order information */}
        <div className="mb-5 grid min-w-0 gap-4 sm:mb-6 sm:gap-5 lg:grid-cols-3">
          <section className="min-w-0 rounded-2xl border border-[#26364D] bg-[#111C2E] p-4 sm:p-6">
            <div className="mb-5 flex items-center gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-blue-500/10 text-sm font-semibold text-blue-400">
                {customer?.name
                  ? customer.name
                      .split(" ")
                      .map((part) => part[0])
                      .join("")
                      .slice(0, 2)
                      .toUpperCase()
                  : "—"}
              </div>
              <div className="min-w-0">
                <h2 className="text-base font-semibold text-white">
                  Customer information
                </h2>
                <p className="text-xs text-slate-500">
                  Associated customer
                </p>
              </div>
            </div>

            {customer ? (
              <div className="space-y-4">
                <div>
                  <p className="text-xs text-slate-500">Customer name</p>
                  <p className="mt-1 break-words text-sm font-medium text-slate-200">
                    {customer.name}
                  </p>
                </div>

                <div>
                  <p className="text-xs text-slate-500">Email address</p>
                  <p className="mt-1 break-all text-sm text-slate-300">
                    {customer.email || "Not provided"}
                  </p>
                </div>

                <div>
                  <p className="text-xs text-slate-500">Country</p>
                  <p className="mt-1 break-words text-sm text-slate-300">
                    {customer.country || "Not provided"}
                  </p>
                </div>

                <div className="border-t border-[#26364D] pt-4">
                  <Link
                    href={`/customers/${customer.id}`}
                    className="inline-flex min-h-9 items-center gap-2 text-sm font-medium text-blue-400 transition hover:text-blue-300"
                  >
                    View customer profile
                    <span>→</span>
                  </Link>
                </div>
              </div>
            ) : (
              <p className="text-sm text-slate-500">
                Customer information unavailable.
              </p>
            )}
          </section>

          <section className="min-w-0 rounded-2xl border border-[#26364D] bg-[#111C2E] p-4 sm:p-6 lg:col-span-2">
            <div className="mb-5">
              <h2 className="text-base font-semibold text-white">
                Order information
              </h2>
              <p className="mt-1 text-xs text-slate-500">
                Order identifiers and additional details.
              </p>
            </div>

            <div className="grid min-w-0 gap-x-8 gap-y-5 sm:grid-cols-2 sm:gap-y-6">
              <div className="min-w-0">
                <p className="text-xs text-slate-500">Order number</p>
                <p className="mt-1.5 text-sm font-semibold text-slate-200">
                  #{order.order_number}
                </p>
              </div>

              <div className="min-w-0">
                <p className="text-xs text-slate-500">Order status</p>
                <span
                  className={`mt-1.5 inline-flex max-w-full rounded-full border px-3 py-1 text-xs font-medium ${getStatusStyle(
                    order.status
                  )}`}
                >
                  {order.status}
                </span>
              </div>

              <div className="min-w-0">
                <p className="text-xs text-slate-500">Order date</p>
                <p className="mt-1.5 break-words text-sm text-slate-300">
                  {dateTime(order.order_date)}
                </p>
              </div>

              <div className="min-w-0">
                <p className="text-xs text-slate-500">Currency</p>
                <p className="mt-1.5 text-sm text-slate-300">
                  {order.currency_code || "INR"}
                </p>
              </div>
            </div>

            {order.notes && (
              <div className="mt-6 border-t border-[#26364D] pt-5">
                <p className="mb-2 text-xs font-medium text-slate-500">
                  Order notes
                </p>
                <p className="whitespace-pre-wrap break-words rounded-xl border border-[#293950] bg-[#0B1424] p-4 text-sm leading-relaxed text-slate-300">
                  {order.notes}
                </p>
              </div>
            )}
          </section>
        </div>

        {/* Products table */}
        <section className="min-w-0 overflow-hidden rounded-2xl border border-[#26364D] bg-[#111C2E]">
          <div className="border-b border-[#26364D] p-4 sm:p-6">
            <h2 className="text-base font-semibold text-white">
              Products in this order
            </h2>
            <p className="mt-1 text-xs text-slate-500">
              Itemized breakdown of the order.
            </p>
          </div>

          <div className="w-full min-w-0 overflow-x-auto">
            <table className="w-full min-w-[650px] text-left text-sm">
              <thead className="border-b border-[#26364D] bg-[#17243A]/60 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                <tr>
                  <th className="px-5 py-4 sm:px-6">Product</th>
                  <th className="px-5 py-4 sm:px-6">Category</th>
                  <th className="px-5 py-4 text-right sm:px-6">Unit price</th>
                  <th className="px-5 py-4 text-right sm:px-6">Quantity</th>
                  <th className="px-5 py-4 text-right sm:px-6">Subtotal</th>
                </tr>
              </thead>

              <tbody className="divide-y divide-[#26364D]/70">
                {items.map((item) => (
                  <tr
                    key={item.id}
                    className="transition hover:bg-[#17243A]/50"
                  >
                    <td className="px-5 py-5 sm:px-6">
                      <p className="font-medium text-slate-200">
                        {item.product_name}
                      </p>
                    </td>

                    <td className="px-5 py-5 text-slate-400 sm:px-6">
                      {item.product_category || "Uncategorized"}
                    </td>

                    <td className="px-5 py-5 text-right tabular-nums text-slate-300 sm:px-6">
                      {money(Number(item.unit_price))}
                    </td>

                    <td className="px-5 py-5 text-right tabular-nums text-slate-300 sm:px-6">
                      {item.quantity}
                    </td>

                    <td className="px-5 py-5 text-right font-semibold tabular-nums text-slate-100 sm:px-6">
                      {money(Number(item.line_total))}
                    </td>
                  </tr>
                ))}

                {items.length === 0 && (
                  <tr>
                    <td
                      colSpan={5}
                      className="px-6 py-12 text-center text-sm text-slate-500"
                    >
                      No products found for this order.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>

          {/* Total summary */}
          <div className="flex justify-end border-t border-[#26364D] bg-[#0F1929]/50 p-4 sm:p-6">
            <div className="w-full max-w-xs">
              <div className="flex justify-between text-sm text-slate-400">
                <span>Total units</span>
                <span className="font-medium text-slate-200">
                  {totalUnits}
                </span>
              </div>

              <div className="mt-4 flex items-center justify-between gap-3 border-t border-[#34445D] pt-4">
                <span className="font-semibold text-slate-200">
                  Grand total
                </span>
                <span className="break-words text-lg font-semibold tracking-tight text-blue-400 sm:text-xl">
                  {money(total)}
                </span>
              </div>
            </div>
          </div>
        </section>

        <div className="mt-5 flex justify-start sm:mt-6">
          <Link
            href="/orders"
            className="inline-flex min-h-10 items-center text-sm text-slate-500 transition hover:text-blue-400"
          >
            ← Return to all orders
          </Link>
        </div>
      </div>
    </div>
  );
}
