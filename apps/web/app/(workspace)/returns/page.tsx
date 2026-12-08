
"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { createClient } from "../../../lib/supabase";

const supabase = createClient();

type Order = {
  id: string;
  order_number: string | number | null;
  customer_id: string | null;
  order_date: string;
  status: string;
  currency_code: string | null;
};

type OrderItem = {
  id: string;
  order_id: string;
  product_id: string | null;
  product_name: string;
  quantity: number;
  unit_price: number;
};

type Customer = {
  id: string;
  name: string;
};

type ReturnRecord = {
  id: string;
  order_id: string;
  return_date: string;
  reason: string;
  notes: string | null;
  refund_amount: number;
  status: string;
  order?: Order;
  items?: ReturnItem[];
};

type ReturnItem = {
  id: string;
  return_id: string;
  order_item_id: string;
  product_id: string;
  product_name: string;
  quantity: number;
  refund_per_unit: number;
  line_refund: number;
  restock: boolean;
};

type SelectedItem = {
  orderItemId: string;
  productName: string;
  originalQuantity: number;
  previouslyReturned: number;
  unitPrice: number;
  quantity: number;
  restock: boolean;
};

const formatCurrency = (amount: number, currency = "INR") => {
  try {
    return new Intl.NumberFormat("en-IN", {
      style: "currency",
      currency,
      maximumFractionDigits: 2,
    }).format(amount);
  } catch {
    return `₹${amount.toLocaleString("en-IN")}`;
  }
};

const formatDate = (date: string) =>
  new Date(date).toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });

const panel = "rounded-2xl border border-[#26364D] bg-[#111C2E]";

const field =
  "w-full min-w-0 rounded-xl border border-[#26364D] bg-[#0B1220] px-3 py-3 text-sm text-[#E8EEF7] outline-none transition placeholder:text-[#64748B] focus:border-blue-500 focus:ring-2 focus:ring-blue-500/10 sm:px-4";

const secondaryButton =
  "w-full rounded-xl border border-[#33445E] px-4 py-3 text-sm font-medium text-[#CBD5E1] transition hover:border-blue-500/50 hover:bg-blue-500/10 hover:text-blue-300 disabled:cursor-not-allowed disabled:opacity-50 sm:w-auto sm:py-2.5";

function MetricCard({
  label,
  value,
  detail,
  accent,
}: {
  label: string;
  value: string;
  detail: string;
  accent: "blue" | "purple" | "green";
}) {
  const colors = {
    blue: {
      bar: "bg-blue-500",
      text: "text-blue-400",
    },
    purple: {
      bar: "bg-purple-500",
      text: "text-purple-400",
    },
    green: {
      bar: "bg-emerald-500",
      text: "text-emerald-400",
    },
  };

  return (
    <div className={`${panel} relative min-w-0 overflow-hidden p-4 sm:p-5`}>
      <div
        className={`absolute left-0 top-5 h-9 w-1 rounded-r-full ${colors[accent].bar}`}
      />
      <p className="text-xs text-[#94A3B8] sm:text-sm">{label}</p>
      <p
        className={`mt-3 break-words text-xl font-semibold tracking-tight sm:text-2xl ${colors[accent].text}`}
      >
        {value}
      </p>
      <p className="mt-2 break-words text-[11px] text-[#718198] sm:text-xs">
        {detail}
      </p>
    </div>
  );
}

function StatusBadge({ status }: { status: string }) {
  const normalized = String(status ?? "").toLowerCase();

  const style =
    normalized === "refunded" || normalized === "processed"
      ? "border-emerald-500/20 bg-emerald-500/10 text-emerald-300"
      : "border-amber-500/20 bg-amber-500/10 text-amber-300";

  return (
    <span
      className={`inline-flex max-w-full rounded-full border px-3 py-1 text-xs font-medium ${style}`}
    >
      {status}
    </span>
  );
}

export default function ReturnsPage() {
  const [userId, setUserId] = useState("");
  const [orders, setOrders] = useState<Order[]>([]);
  const [orderItems, setOrderItems] = useState<OrderItem[]>([]);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [returns, setReturns] = useState<ReturnRecord[]>([]);
  const [returnItems, setReturnItems] = useState<ReturnItem[]>([]);

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState("all");

  const [showModal, setShowModal] = useState(false);
  const [showDetails, setShowDetails] = useState<ReturnRecord | null>(null);

  const [selectedOrderId, setSelectedOrderId] = useState("");
  const [selectedItems, setSelectedItems] = useState<SelectedItem[]>([]);
  const [returnDate, setReturnDate] = useState(
    new Date().toISOString().slice(0, 10)
  );
  const [reason, setReason] = useState("Damaged product");
  const [notes, setNotes] = useState("");

  const [orderItemsLoading, setOrderItemsLoading] = useState(false);

  const loadData = useCallback(async (currentUserId: string) => {
    setLoading(true);
    setError("");

    try {
      const [
        ordersResult,
        itemsResult,
        customersResult,
        returnsResult,
        returnItemsResult,
      ] = await Promise.all([
        supabase
          .from("orders")
          .select(
            "id,order_number,customer_id,order_date,status,currency_code"
          )
          .eq("user_id", currentUserId)
          .order("order_date", { ascending: false }),

        supabase
          .from("order_items")
          .select(
            "id,order_id,product_id,product_name,quantity,unit_price"
          )
          .eq("user_id", currentUserId),

        supabase
          .from("customers")
          .select("id,name")
          .eq("user_id", currentUserId),

        supabase
          .from("returns")
          .select("*")
          .eq("user_id", currentUserId)
          .order("created_at", { ascending: false }),

        supabase
          .from("return_items")
          .select("*")
          .eq("user_id", currentUserId),
      ]);

      if (ordersResult.error) throw ordersResult.error;
      if (itemsResult.error) throw itemsResult.error;
      if (customersResult.error) throw customersResult.error;
      if (returnsResult.error) throw returnsResult.error;
      if (returnItemsResult.error) throw returnItemsResult.error;

      setOrders(ordersResult.data || []);
      setOrderItems(itemsResult.data || []);
      setCustomers(customersResult.data || []);
      setReturns(returnsResult.data || []);
      setReturnItems(returnItemsResult.data || []);
    } catch (err) {
      console.error("Returns load error:", err);
      setError(
        err instanceof Error
          ? `Unable to load returns data: ${err.message}`
          : "Unable to load returns data. Please try again."
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;

    const initialize = async () => {
      const { data, error: authError } = await supabase.auth.getUser();

      if (authError || !data.user) {
        if (active) {
          setError("Please sign in to view returns.");
          setLoading(false);
        }
        return;
      }

      if (active) {
        setUserId(data.user.id);
        await loadData(data.user.id);
      }
    };

    initialize();

    return () => {
      active = false;
    };
  }, [loadData]);

  const getCustomerName = (customerId: string | null) => {
    if (!customerId) return "Walk-in customer";

    return (
      customers.find((customer) => customer.id === customerId)?.name ||
      "Customer"
    );
  };

  const getOrderLabel = (order: Order): string =>
    String(order.order_number ?? order.id.slice(0, 8).toUpperCase());

  const getOrderTotal = (orderId: string) =>
    orderItems
      .filter((item) => item.order_id === orderId)
      .reduce(
        (total, item) =>
          total + Number(item.quantity) * Number(item.unit_price),
        0
      );

  const returnedQuantity = (orderItemId: string) =>
    returnItems
      .filter((item) => item.order_item_id === orderItemId)
      .reduce((sum, item) => sum + Number(item.quantity), 0);

  const selectedOrder = orders.find(
    (order) => order.id === selectedOrderId
  );

  const eligibleOrders = useMemo(() => {
    return orders.filter(
      (order) => order.status.toLowerCase() !== "cancelled"
    );
  }, [orders]);

  const refundTotal = useMemo(
    () =>
      selectedItems.reduce(
        (sum, item) => sum + item.quantity * item.unitPrice,
        0
      ),
    [selectedItems]
  );

  const totalReturned = returns.reduce(
    (sum, item) => sum + Number(item.refund_amount || 0),
    0
  );

  const filteredReturns = useMemo(() => {
    return returns.filter((record) => {
      const order = orders.find((item) => item.id === record.order_id);
      const orderLabel = order
        ? getOrderLabel(order)
        : String(record.order_id ?? "");

      const matchesSearch =
        orderLabel.toLowerCase().includes(search.toLowerCase()) ||
        String(record.reason ?? "").toLowerCase().includes(search.toLowerCase());

      const matchesFilter =
        filter === "all" ||
        String(record.status ?? "").toLowerCase() === filter.toLowerCase();

      return matchesSearch && matchesFilter;
    });
  }, [returns, orders, search, filter]);

  const openNewReturn = () => {
    setSelectedOrderId("");
    setSelectedItems([]);
    setReturnDate(new Date().toISOString().slice(0, 10));
    setReason("Damaged product");
    setNotes("");
    setError("");
    setSuccess("");
    setShowModal(true);
  };

  const handleOrderChange = async (orderId: string) => {
    setSelectedOrderId(orderId);
    setSelectedItems([]);
    setError("");

    if (!orderId) return;

    setOrderItemsLoading(true);

    try {
      const { data, error: queryError } = await supabase
        .from("order_items")
        .select("id,order_id,product_id,product_name,quantity,unit_price")
        .eq("user_id", userId)
        .eq("order_id", orderId);

      if (queryError) throw queryError;

      const items = data || [];

      const { data: previousReturns, error: returnError } = await supabase
        .from("return_items")
        .select("order_item_id,quantity")
        .eq("user_id", userId);

      if (returnError) throw returnError;

      const returnedByItem = new Map<string, number>();

      (previousReturns || []).forEach((item) => {
        returnedByItem.set(
          item.order_item_id,
          (returnedByItem.get(item.order_item_id) || 0) +
            Number(item.quantity)
        );
      });

      setSelectedItems(
        items.map((item) => ({
          orderItemId: item.id,
          productName: item.product_name,
          originalQuantity: Number(item.quantity),
          previouslyReturned: returnedByItem.get(item.id) || 0,
          unitPrice: Number(item.unit_price),
          quantity: 0,
          restock: true,
        }))
      );
    } catch (err) {
      console.error("Selected order items error:", err);
      setError(
        err instanceof Error
          ? err.message
          : "Unable to load the selected order items."
      );
    } finally {
      setOrderItemsLoading(false);
    }
  };

  const updateSelectedItem = (
    orderItemId: string,
    updates: Partial<SelectedItem>
  ) => {
    setSelectedItems((current) =>
      current.map((item) =>
        item.orderItemId === orderItemId
          ? { ...item, ...updates }
          : item
      )
    );
  };

  const handleSubmit = async () => {
    if (!selectedOrderId) {
      setError("Select an order first.");
      return;
    }

    const itemsToReturn = selectedItems.filter(
      (item) => item.quantity > 0
    );

    if (itemsToReturn.length === 0) {
      setError("Select at least one product quantity to return.");
      return;
    }

    if (!returnDate) {
      setError("Select a return date.");
      return;
    }

    for (const item of itemsToReturn) {
      const remaining =
        item.originalQuantity - item.previouslyReturned;

      if (
        !Number.isInteger(item.quantity) ||
        item.quantity < 1 ||
        item.quantity > remaining
      ) {
        setError(
          `Invalid return quantity for ${item.productName}. Remaining: ${remaining}.`
        );
        return;
      }
    }

    setSaving(true);
    setError("");
    setSuccess("");

    try {
      const payload = itemsToReturn.map((item) => ({
        order_item_id: item.orderItemId,
        quantity: item.quantity,
        restock: item.restock,
      }));

      const { error: rpcError } = await supabase.rpc(
        "process_order_return",
        {
          p_order_id: selectedOrderId,
          p_return_date: returnDate,
          p_reason: reason,
          p_notes: notes.trim() || null,
          p_items: payload,
        }
      );

      if (rpcError) throw rpcError;

      setSuccess("Return processed successfully.");
      setShowModal(false);

      await loadData(userId);
    } catch (err) {
      console.error("Process return error:", err);
      setError(
        err instanceof Error
          ? err.message
          : "Unable to process this return."
      );
    } finally {
      setSaving(false);
    }
  };

  const getReturnItems = (returnId: string) =>
    returnItems.filter((item) => item.return_id === returnId);

  const getCurrency = (orderId: string) =>
    orders.find((order) => order.id === orderId)?.currency_code || "INR";

  if (loading) {
    return (
      <div className="flex min-h-[70vh] w-full min-w-0 items-center justify-center overflow-x-hidden bg-[#0B1220] px-4 text-sm text-[#94A3B8]">
        <div className="flex items-center gap-3">
          <span className="h-5 w-5 shrink-0 animate-spin rounded-full border-2 border-blue-500/30 border-t-blue-400" />
          Loading returns...
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen w-full min-w-0 overflow-x-hidden bg-[#0B1220] px-4 py-5 text-[#E8EEF7] sm:px-6 sm:py-7 lg:px-8 lg:py-9">
      <div className="mx-auto w-full min-w-0 max-w-7xl space-y-6 sm:space-y-7">
        {/* Header */}
        <header className="flex min-w-0 flex-col justify-between gap-4 sm:flex-row sm:items-center sm:gap-5">
          <div className="min-w-0">
            <div className="flex items-center gap-2 text-[10px] font-semibold uppercase tracking-[0.15em] text-blue-400 sm:text-xs">
              <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-blue-400" />
              Order management
            </div>

            <h1 className="mt-2 break-words text-2xl font-semibold tracking-tight sm:text-3xl">
              Returns & Refunds
            </h1>

            <p className="mt-2 max-w-xl text-sm leading-6 text-[#94A3B8]">
              Manage returned products, refunds and inventory restocking.
            </p>
          </div>

          <button
            onClick={openNewReturn}
            className="inline-flex w-full shrink-0 items-center justify-center gap-2 rounded-xl bg-blue-600 px-5 py-3 text-sm font-semibold text-white shadow-lg shadow-blue-950/20 transition hover:bg-blue-500 sm:w-auto"
          >
            <span className="text-lg leading-none">+</span>
            Process Return
          </button>
        </header>

        {error && !showModal && (
          <div className="break-words rounded-xl border border-red-500/25 bg-red-500/10 p-4 text-sm text-red-300">
            {error}
          </div>
        )}

        {success && (
          <div className="flex min-w-0 items-start gap-3 rounded-xl border border-emerald-500/20 bg-emerald-500/10 p-4 text-sm text-emerald-300">
            <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-emerald-500/15">
              ✓
            </span>
            <span className="min-w-0 break-words">{success}</span>
          </div>
        )}

        {/* Metrics */}
        <section className="min-w-0">
          <div className="mb-4">
            <h2 className="text-base font-semibold">Returns overview</h2>
            <p className="mt-1 text-xs text-[#718198]">
              Summary of recorded return activity
            </p>
          </div>

          <div className="grid min-w-0 grid-cols-1 gap-3 min-[390px]:grid-cols-2 lg:grid-cols-3 sm:gap-4">
            <MetricCard
              label="Total Returns"
              value={returns.length.toString()}
              detail="Recorded return transactions"
              accent="blue"
            />

            <MetricCard
              label="Total Refund Value"
              value={formatCurrency(totalReturned)}
              detail="Across all recorded returns"
              accent="purple"
            />

            <MetricCard
              label="Returned Units"
              value={returnItems
                .reduce(
                  (sum, item) => sum + Number(item.quantity),
                  0
                )
                .toString()}
              detail="Total product quantity returned"
              accent="green"
            />
          </div>
        </section>

        {/* Return history */}
        <section className={`${panel} min-w-0 overflow-hidden`}>
          <div className="flex min-w-0 flex-col gap-4 border-b border-[#26364D] p-4 sm:p-5 lg:flex-row lg:items-center lg:justify-between">
            <div className="min-w-0">
              <h2 className="font-semibold">Return history</h2>
              <p className="mt-1 text-sm text-[#94A3B8]">
                Review previously processed returns.
              </p>
            </div>

            <div className="grid min-w-0 grid-cols-1 gap-3 sm:grid-cols-[minmax(0,1fr)_160px] lg:w-auto lg:flex">
              <input
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Search order or reason..."
                className={`${field} lg:w-64`}
              />

              <select
                value={filter}
                onChange={(event) => setFilter(event.target.value)}
                className={`${field} lg:w-40`}
              >
                <option value="all">All returns</option>
                <option value="processed">Processed</option>
                <option value="refunded">Refunded</option>
              </select>
            </div>
          </div>

          <div className="flex min-w-0 items-center justify-between gap-2 border-b border-[#26364D]/70 px-4 py-3 sm:px-5">
            <p className="text-xs text-[#718198]">
              Showing{" "}
              <span className="font-medium text-[#CBD5E1]">
                {filteredReturns.length}
              </span>{" "}
              return records
            </p>
          </div>

          {filteredReturns.length === 0 ? (
            <div className="px-4 py-14 text-center sm:px-5 sm:py-16">
              <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl border border-[#26364D] bg-[#17243A] text-xl text-[#94A3B8]">
                ↩
              </div>
              <p className="mt-4 font-medium text-[#CBD5E1]">
                No returns found
              </p>
              <p className="mt-2 text-sm text-[#718198]">
                Process your first return to see it here.
              </p>
              <button
                onClick={openNewReturn}
                className="mt-5 w-full rounded-lg bg-blue-600 px-4 py-2.5 text-sm font-medium text-white transition hover:bg-blue-500 sm:w-auto"
              >
                Process a return
              </button>
            </div>
          ) : (
            <div className="w-full min-w-0 overflow-x-auto overscroll-x-contain">
              <table className="w-full min-w-[800px] text-left text-sm">
                <thead className="bg-[#0D1829] text-[11px] font-semibold uppercase tracking-wider text-[#718198]">
                  <tr>
                    <th className="px-5 py-4">Order</th>
                    <th className="px-5 py-4">Return date</th>
                    <th className="px-5 py-4">Reason</th>
                    <th className="px-5 py-4">Items</th>
                    <th className="px-5 py-4">Refund</th>
                    <th className="px-5 py-4">Status</th>
                    <th className="px-5 py-4 text-right">Details</th>
                  </tr>
                </thead>

                <tbody className="divide-y divide-[#26364D]/70">
                  {filteredReturns.map((record) => {
                    const order = orders.find(
                      (item) => item.id === record.order_id
                    );
                    const items = getReturnItems(record.id);

                    return (
                      <tr
                        key={record.id}
                        className="transition hover:bg-[#17243A]/50"
                      >
                        <td className="px-5 py-4">
                          <p className="font-medium text-[#E8EEF7]">
                            {order
                              ? getOrderLabel(order)
                              : "Unknown order"}
                          </p>
                          <p className="mt-1 text-xs text-[#718198]">
                            {order
                              ? getCustomerName(order.customer_id)
                              : ""}
                          </p>
                        </td>

                        <td className="whitespace-nowrap px-5 py-4 text-[#A8B4C7]">
                          {formatDate(record.return_date)}
                        </td>

                        <td className="px-5 py-4 text-[#CBD5E1]">
                          {record.reason}
                        </td>

                        <td className="px-5 py-4 text-[#A8B4C7]">
                          {items.reduce(
                            (sum, item) => sum + Number(item.quantity),
                            0
                          )}
                        </td>

                        <td className="whitespace-nowrap px-5 py-4 font-medium text-[#E8EEF7]">
                          {formatCurrency(
                            Number(record.refund_amount),
                            getCurrency(record.order_id)
                          )}
                        </td>

                        <td className="px-5 py-4">
                          <StatusBadge status={record.status} />
                        </td>

                        <td className="px-5 py-4 text-right">
                          <button
                            onClick={() => setShowDetails(record)}
                            className="whitespace-nowrap rounded-lg px-3 py-1.5 text-xs font-medium text-blue-400 transition hover:bg-blue-500/10 hover:text-blue-300"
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
      </div>

      {/* Create return modal */}
      {showModal && (
        <div
          className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto overscroll-contain bg-black/75 p-2 backdrop-blur-sm sm:items-center sm:p-5"
          onClick={(event) => {
            if (event.target === event.currentTarget && !saving) {
              setShowModal(false);
            }
          }}
        >
          <div className="my-auto flex max-h-[calc(100dvh-1rem)] w-full max-w-3xl min-w-0 flex-col overflow-hidden rounded-2xl border border-[#33445E] bg-[#111C2E] shadow-2xl shadow-black/40 sm:max-h-[calc(100dvh-2.5rem)]">
            <div className="flex shrink-0 items-start justify-between gap-3 border-b border-[#26364D] p-4 sm:items-center sm:p-6">
              <div className="min-w-0">
                <h2 className="text-lg font-semibold sm:text-xl">
                  Process a return
                </h2>
                <p className="mt-1 text-xs leading-5 text-[#94A3B8] sm:text-sm">
                  Select an order and specify the returned quantities.
                </p>
              </div>

              <button
                onClick={() => setShowModal(false)}
                disabled={saving}
                aria-label="Close modal"
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-[#26364D] text-xl text-[#94A3B8] transition hover:bg-[#1B2A40] hover:text-white disabled:opacity-50"
              >
                ×
              </button>
            </div>

            <div className="min-h-0 space-y-5 overflow-y-auto overscroll-contain p-4 sm:space-y-6 sm:p-6">
              {error && (
                <div className="break-words rounded-xl border border-red-500/25 bg-red-500/10 p-3 text-sm text-red-300">
                  {error}
                </div>
              )}

              {/* Order selection */}
              <div className="min-w-0">
                <h3 className="mb-3 text-sm font-semibold text-[#E8EEF7]">
                  Order information
                </h3>

                <div className="grid min-w-0 grid-cols-1 gap-4 sm:grid-cols-2">
                  <div className="min-w-0">
                    <label className="mb-2 block text-xs font-medium text-[#94A3B8]">
                      Select order
                    </label>

                    <select
                      value={selectedOrderId}
                      onChange={(event) =>
                        handleOrderChange(event.target.value)
                      }
                      className={field}
                    >
                      <option value="">Choose an order</option>
                      {eligibleOrders.map((order) => (
                        <option key={order.id} value={order.id}>
                          {getOrderLabel(order)} —{" "}
                          {getCustomerName(order.customer_id)}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="min-w-0">
                    <label className="mb-2 block text-xs font-medium text-[#94A3B8]">
                      Return date
                    </label>
                    <input
                      type="date"
                      value={returnDate}
                      onChange={(event) =>
                        setReturnDate(event.target.value)
                      }
                      className={field}
                    />
                  </div>
                </div>
              </div>

              {selectedOrder && (
                <div className="min-w-0 rounded-xl border border-blue-500/20 bg-blue-500/[0.06] p-4">
                  <div className="flex min-w-0 flex-col justify-between gap-3 sm:flex-row sm:items-center">
                    <div className="min-w-0">
                      <p className="break-words text-sm font-semibold text-[#E8EEF7]">
                        Order {getOrderLabel(selectedOrder)}
                      </p>
                      <p className="mt-1 break-words text-xs text-[#94A3B8]">
                        {getCustomerName(selectedOrder.customer_id)} ·{" "}
                        {formatDate(selectedOrder.order_date)}
                      </p>
                    </div>
                    <div className="min-w-0 sm:text-right">
                      <p className="text-xs text-[#94A3B8]">
                        Original order value
                      </p>
                      <p className="mt-1 break-words font-semibold text-blue-300">
                        {formatCurrency(
                          getOrderTotal(selectedOrder.id),
                          selectedOrder.currency_code || "INR"
                        )}
                      </p>
                    </div>
                  </div>
                </div>
              )}

              {/* Return products */}
              <div className="min-w-0">
                <div className="mb-3 flex items-center justify-between gap-2">
                  <h3 className="text-sm font-semibold text-[#E8EEF7]">
                    Products to return
                  </h3>
                  {selectedItems.length > 0 && (
                    <span className="shrink-0 text-xs text-[#718198]">
                      {selectedItems.length} products
                    </span>
                  )}
                </div>

                {orderItemsLoading ? (
                  <div className="flex items-center justify-center gap-3 rounded-xl border border-[#26364D] p-8 text-sm text-[#94A3B8]">
                    <span className="h-4 w-4 shrink-0 animate-spin rounded-full border-2 border-blue-500/30 border-t-blue-400" />
                    Loading order items...
                  </div>
                ) : !selectedOrderId ? (
                  <div className="rounded-xl border border-dashed border-[#33445E] bg-[#0D1829] p-6 text-center sm:p-8">
                    <p className="text-sm text-[#94A3B8]">
                      Select an order to view its products.
                    </p>
                  </div>
                ) : selectedItems.length === 0 ? (
                  <div className="rounded-xl border border-dashed border-[#33445E] bg-[#0D1829] p-6 text-center sm:p-8">
                    <p className="text-sm text-[#94A3B8]">
                      This order has no items.
                    </p>
                  </div>
                ) : (
                  <div className="space-y-3">
                    {selectedItems.map((item) => {
                      const remaining =
                        item.originalQuantity - item.previouslyReturned;

                      return (
                        <div
                          key={item.orderItemId}
                          className="min-w-0 rounded-xl border border-[#26364D] bg-[#0D1829] p-3 sm:p-4"
                        >
                          <div className="flex min-w-0 flex-col justify-between gap-4 sm:flex-row sm:items-center">
                            <div className="min-w-0">
                              <p className="break-words font-medium text-[#E8EEF7]">
                                {item.productName}
                              </p>

                              <div className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-xs text-[#718198]">
                                <span>
                                  Purchased: {item.originalQuantity}
                                </span>
                                <span>
                                  Previously returned:{" "}
                                  {item.previouslyReturned}
                                </span>
                                <span className="text-emerald-400">
                                  Remaining: {remaining}
                                </span>
                              </div>

                              <p className="mt-2 text-sm text-[#A8B4C7]">
                                {formatCurrency(
                                  item.unitPrice,
                                  selectedOrder?.currency_code || "INR"
                                )}{" "}
                                per unit
                              </p>
                            </div>

                            <div className="w-full min-w-0 sm:w-32 sm:shrink-0">
                              <label className="mb-1.5 block text-xs font-medium text-[#94A3B8]">
                                Return quantity
                              </label>
                              <input
                                type="number"
                                min="0"
                                max={remaining}
                                step="1"
                                value={item.quantity}
                                onChange={(event) =>
                                  updateSelectedItem(item.orderItemId, {
                                    quantity:
                                      event.target.value === ""
                                        ? 0
                                        : Number(event.target.value),
                                  })
                                }
                                className={field}
                              />
                            </div>
                          </div>

                          <div className="mt-4 border-t border-[#26364D] pt-3">
                            <label className="flex cursor-pointer items-start gap-2.5 text-xs leading-5 text-[#A8B4C7] sm:text-sm">
                              <input
                                type="checkbox"
                                checked={item.restock}
                                onChange={(event) =>
                                  updateSelectedItem(item.orderItemId, {
                                    restock: event.target.checked,
                                  })
                                }
                                className="mt-0.5 h-4 w-4 shrink-0 rounded border-[#33445E] accent-blue-500"
                              />
                              <span>
                                Add returned quantity back to inventory
                              </span>
                            </label>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Reason and notes */}
              <div className="min-w-0">
                <h3 className="mb-3 text-sm font-semibold text-[#E8EEF7]">
                  Return details
                </h3>

                <div className="grid min-w-0 grid-cols-1 gap-4 sm:grid-cols-2">
                  <div className="min-w-0">
                    <label className="mb-2 block text-xs font-medium text-[#94A3B8]">
                      Return reason
                    </label>
                    <select
                      value={reason}
                      onChange={(event) => setReason(event.target.value)}
                      className={field}
                    >
                      <option>Damaged product</option>
                      <option>Defective product</option>
                      <option>Wrong item delivered</option>
                      <option>Customer changed mind</option>
                      <option>Product not as described</option>
                      <option>Other</option>
                    </select>
                  </div>

                  <div className="min-w-0">
                    <label className="mb-2 block text-xs font-medium text-[#94A3B8]">
                      Notes (optional)
                    </label>
                    <input
                      value={notes}
                      onChange={(event) => setNotes(event.target.value)}
                      placeholder="Additional details..."
                      className={field}
                    />
                  </div>
                </div>
              </div>

              {/* Refund summary */}
              <div className="min-w-0 rounded-xl border border-blue-500/20 bg-blue-500/[0.06] p-4">
                <div className="flex min-w-0 flex-col justify-between gap-2 sm:flex-row sm:items-center">
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-[#CBD5E1]">
                      Calculated refund
                    </p>
                    <p className="mt-1 text-xs leading-5 text-[#718198]">
                      Based on the original selling price of selected items.
                    </p>
                  </div>

                  <p className="break-words text-xl font-semibold tracking-tight text-blue-300 sm:text-2xl">
                    {formatCurrency(
                      refundTotal,
                      selectedOrder?.currency_code || "INR"
                    )}
                  </p>
                </div>
              </div>
            </div>

            <div className="flex shrink-0 flex-col-reverse justify-end gap-2 border-t border-[#26364D] bg-[#0D1829] p-4 sm:flex-row sm:gap-3 sm:p-6">
              <button
                onClick={() => setShowModal(false)}
                disabled={saving}
                className={secondaryButton}
              >
                Cancel
              </button>

              <button
                onClick={handleSubmit}
                disabled={saving || orderItemsLoading}
                className="w-full rounded-xl bg-blue-600 px-5 py-3 text-sm font-semibold text-white transition hover:bg-blue-500 disabled:cursor-not-allowed disabled:opacity-50 sm:w-auto"
              >
                {saving ? "Processing..." : "Confirm Return"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Return details modal */}
      {showDetails && (
        <div
          className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto overscroll-contain bg-black/75 p-2 backdrop-blur-sm sm:items-center sm:p-4"
          onClick={(event) => {
            if (event.target === event.currentTarget) {
              setShowDetails(null);
            }
          }}
        >
          <div className="my-auto flex max-h-[calc(100dvh-1rem)] w-full min-w-0 max-w-xl flex-col overflow-hidden rounded-2xl border border-[#33445E] bg-[#111C2E] shadow-2xl sm:max-h-[calc(100dvh-2rem)]">
            <div className="flex shrink-0 items-start justify-between gap-3 border-b border-[#26364D] p-4 sm:items-center sm:p-5">
              <div className="min-w-0">
                <h2 className="text-lg font-semibold">
                  Return details
                </h2>
                <p className="mt-1 text-xs text-[#718198]">
                  Return transaction information
                </p>
              </div>

              <button
                onClick={() => setShowDetails(null)}
                aria-label="Close details"
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-[#26364D] text-xl text-[#94A3B8] transition hover:bg-[#1B2A40] hover:text-white"
              >
                ×
              </button>
            </div>

            <div className="min-h-0 space-y-5 overflow-y-auto overscroll-contain p-4 sm:p-5">
              <div className="space-y-4">
                <div className="flex min-w-0 justify-between gap-4 text-sm">
                  <span className="shrink-0 text-[#94A3B8]">Order</span>
                  <span className="min-w-0 break-words text-right font-medium">
                    {(() => {
                      const order = orders.find(
                        (order) => order.id === showDetails.order_id
                      );
                      return order ? getOrderLabel(order) : "Unknown";
                    })()}
                  </span>
                </div>

                <div className="flex min-w-0 justify-between gap-4 text-sm">
                  <span className="shrink-0 text-[#94A3B8]">Return date</span>
                  <span className="text-right">
                    {formatDate(showDetails.return_date)}
                  </span>
                </div>

                <div className="flex min-w-0 justify-between gap-4 text-sm">
                  <span className="shrink-0 text-[#94A3B8]">Reason</span>
                  <span className="min-w-0 break-words text-right">
                    {showDetails.reason}
                  </span>
                </div>

                <div className="flex min-w-0 justify-between gap-4 text-sm">
                  <span className="shrink-0 text-[#94A3B8]">Status</span>
                  <StatusBadge status={showDetails.status} />
                </div>
              </div>

              <div className="border-t border-[#26364D] pt-5">
                <p className="mb-3 text-sm font-semibold text-[#E8EEF7]">
                  Returned products
                </p>

                {getReturnItems(showDetails.id).map((item) => (
                  <div
                    key={item.id}
                    className="flex min-w-0 justify-between gap-3 border-b border-[#26364D]/70 py-3 last:border-0 sm:gap-4"
                  >
                    <div className="min-w-0">
                      <p className="break-words text-sm font-medium text-[#E8EEF7]">
                        {item.product_name}
                      </p>
                      <p className="mt-1 text-xs leading-5 text-[#718198]">
                        Quantity: {item.quantity} ·{" "}
                        {item.restock ? "Restocked" : "Not restocked"}
                      </p>
                    </div>

                    <p className="shrink-0 text-right text-xs font-medium text-[#CBD5E1] sm:text-sm">
                      {formatCurrency(
                        Number(item.line_refund),
                        getCurrency(showDetails.order_id)
                      )}
                    </p>
                  </div>
                ))}
              </div>

              {showDetails.notes && (
                <div className="min-w-0 rounded-xl border border-[#26364D] bg-[#0D1829] p-4">
                  <p className="text-xs font-medium text-[#94A3B8]">
                    Notes
                  </p>
                  <p className="mt-2 break-words text-sm leading-6 text-[#CBD5E1]">
                    {showDetails.notes}
                  </p>
                </div>
              )}

              <div className="flex min-w-0 flex-col justify-between gap-2 rounded-xl border border-blue-500/20 bg-blue-500/[0.06] p-4 min-[390px]:flex-row min-[390px]:items-center">
                <span className="text-sm font-medium text-[#CBD5E1]">
                  Total refund
                </span>
                <span className="break-words text-xl font-semibold text-blue-300">
                  {formatCurrency(
                    Number(showDetails.refund_amount),
                    getCurrency(showDetails.order_id)
                  )}
                </span>
              </div>
            </div>

            <div className="shrink-0 border-t border-[#26364D] p-4 sm:p-5">
              <button
                onClick={() => setShowDetails(null)}
                className="w-full rounded-xl border border-[#33445E] py-3 text-sm font-medium text-[#CBD5E1] transition hover:bg-[#1B2A40]"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
