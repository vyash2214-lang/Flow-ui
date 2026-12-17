
"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { createClient } from "../../../../lib/supabase";

interface Customer {
  id: string;
  name: string;
  email: string | null;
  country: string | null;
  created_at: string;
}

interface Order {
  id: string;
  customer_id: string;
  order_number: number | string | null;
  order_date: string;
  status: string;
}

interface OrderItem {
  id: string;
  order_id: string;
  product_id: string | null;
  product_name: string;
  quantity: number;
  unit_price: number | string;
}

interface CustomerInsight extends Customer {
  orderCount: number;
  lifetimeValue: number;
  lastPurchase: string | null;
  averageOrderValue: number;
}

type Segment =
  | "all"
  | "repeat"
  | "one-time"
  | "never"
  | "inactive"
  | "high-value";

const panel = "rounded-2xl border border-[#26364D] bg-[#111C2E]";

const inputStyle =
  "w-full min-w-0 rounded-xl border border-[#26364D] bg-[#0B1220] px-4 py-2.5 text-sm text-[#E8EEF7] outline-none placeholder:text-[#64748B] transition focus:border-[#D4AF37] focus:ring-2 focus:ring-[#D4AF37]/10";

function formatINR(amount: number) {
  const safeAmount = Number.isFinite(amount) ? amount : 0;

  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0,
  }).format(safeAmount);
}

function formatDate(date: string | null) {
  if (!date) return "Never";

  const parsed = new Date(date);

  if (Number.isNaN(parsed.getTime())) return "—";

  return parsed.toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

function isInactive(customer: CustomerInsight) {
  if (!customer.lastPurchase) return false;

  const purchaseDate = new Date(customer.lastPurchase).getTime();

  if (!Number.isFinite(purchaseDate)) return false;

  const daysSincePurchase =
    (Date.now() - purchaseDate) / (1000 * 60 * 60 * 24);

  return daysSincePurchase >= 90;
}

function escapeCSV(value: string | number) {
  let text = String(value);

  // Prevent spreadsheet formula injection in exported customer data.
  if (/^[\s]*[=+\-@]/.test(text)) {
    text = `'${text}`;
  }

  return `"${text.replace(/"/g, '""')}"`;
}

export default function CustomerInsightsPage() {
  const supabase = useMemo(() => createClient(), []);

  const [customers, setCustomers] = useState<CustomerInsight[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");

  const [segment, setSegment] = useState<Segment>("all");
  const [search, setSearch] = useState("");

  const loadInsights = useCallback(async (isRefresh = false) => {
    if (isRefresh) {
      setRefreshing(true);
    } else {
      setLoading(true);
    }

    setError("");

    try {
      const {
        data: { user },
        error: authError,
      } = await supabase.auth.getUser();

      if (authError || !user) {
        setCustomers([]);
        setError("Please sign in to view customer insights.");
        return;
      }

      const [customerResult, orderResult, itemResult] =
        await Promise.all([
          supabase
            .from("customers")
            .select("id, name, email, country, created_at")
            .eq("user_id", user.id)
            .order("created_at", { ascending: false }),

          supabase
            .from("orders")
            .select("id, customer_id, order_number, order_date, status")
            .eq("user_id", user.id)
            .order("order_date", { ascending: false }),

          supabase
            .from("order_items")
            .select(
              "id, order_id, product_id, product_name, quantity, unit_price"
            )
            .eq("user_id", user.id),
        ]);

      if (customerResult.error) throw customerResult.error;
      if (orderResult.error) throw orderResult.error;
      if (itemResult.error) throw itemResult.error;

      const allCustomers = (customerResult.data || []) as Customer[];
      const allOrders = (orderResult.data || []) as Order[];
      const allItems = (itemResult.data || []) as OrderItem[];

      // Cancelled orders should not contribute to customer revenue.
      const validOrders = allOrders.filter((order) => {
        const status = (order.status || "").toLowerCase().trim();

        return status !== "cancelled" && status !== "canceled";
      });

      const orderIds = new Set(validOrders.map((order) => order.id));
      const orderTotals = new Map<string, number>();

      // Calculate each order's value from its order items.
      allItems.forEach((item) => {
        if (!orderIds.has(item.order_id)) return;

        const quantity = Number(item.quantity) || 0;
        const unitPrice = Number(item.unit_price) || 0;
        const lineTotal = quantity * unitPrice;

        if (!Number.isFinite(lineTotal)) return;

        orderTotals.set(
          item.order_id,
          (orderTotals.get(item.order_id) || 0) + lineTotal
        );
      });

      // Group orders by customer to avoid repeatedly filtering all orders.
      const ordersByCustomer = new Map<string, Order[]>();

      validOrders.forEach((order) => {
        const existing = ordersByCustomer.get(order.customer_id) || [];

        existing.push(order);
        ordersByCustomer.set(order.customer_id, existing);
      });

      const insights: CustomerInsight[] = allCustomers.map((customer) => {
        const customerOrders = ordersByCustomer.get(customer.id) || [];

        const lifetimeValue = customerOrders.reduce(
          (total, order) => total + (orderTotals.get(order.id) || 0),
          0
        );

        return {
          ...customer,
          orderCount: customerOrders.length,
          lifetimeValue,
          lastPurchase: customerOrders[0]?.order_date || null,
          averageOrderValue:
            customerOrders.length > 0
              ? lifetimeValue / customerOrders.length
              : 0,
        };
      });

      setCustomers(insights);
    } catch (err) {
      console.error("Customer insights error:", err);

      setError(
        err instanceof Error
          ? err.message
          : "Unable to load customer insights."
      );
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [supabase]);

  useEffect(() => {
    loadInsights();
  }, [loadInsights]);

  const highValueIds = useMemo(() => {
    const buyers = customers
      .filter((customer) => customer.orderCount > 0)
      .sort((a, b) => b.lifetimeValue - a.lifetimeValue);

    if (buyers.length === 0) return new Set<string>();

    const count = Math.max(1, Math.ceil(buyers.length * 0.2));

    return new Set(
      buyers.slice(0, count).map((customer) => customer.id)
    );
  }, [customers]);

  const filteredCustomers = useMemo(() => {
    const query = search.trim().toLowerCase();

    return customers.filter((customer) => {
      const matchesSearch =
        customer.name.toLowerCase().includes(query) ||
        (customer.email || "").toLowerCase().includes(query) ||
        (customer.country || "").toLowerCase().includes(query);

      if (!matchesSearch) return false;

      switch (segment) {
        case "repeat":
          return customer.orderCount >= 2;

        case "one-time":
          return customer.orderCount === 1;

        case "never":
          return customer.orderCount === 0;

        case "inactive":
          return isInactive(customer);

        case "high-value":
          return highValueIds.has(customer.id);

        default:
          return true;
      }
    });
  }, [customers, search, segment, highValueIds]);

  const stats = useMemo(() => {
    const buyers = customers.filter(
      (customer) => customer.orderCount > 0
    );

    return {
      total: customers.length,

      repeat: customers.filter(
        (customer) => customer.orderCount >= 2
      ).length,

      oneTime: customers.filter(
        (customer) => customer.orderCount === 1
      ).length,

      never: customers.filter(
        (customer) => customer.orderCount === 0
      ).length,

      inactive: customers.filter(isInactive).length,

      revenue: customers.reduce(
        (sum, customer) => sum + customer.lifetimeValue,
        0
      ),

      averageSpend:
        buyers.length > 0
          ? buyers.reduce(
              (sum, customer) => sum + customer.lifetimeValue,
              0
            ) / buyers.length
          : 0,
    };
  }, [customers]);

  const segments: {
    id: Segment;
    label: string;
    count: number;
    description: string;
    accent: string;
    selected: string;
  }[] = [
    {
      id: "all",
      label: "All customers",
      count: stats.total,
      description: "Entire customer base",
      accent: "text-blue-400",
      selected: "border-blue-500/50 bg-blue-500/[0.08]",
    },
    {
      id: "repeat",
      label: "Repeat buyers",
      count: stats.repeat,
      description: "2 or more orders",
      accent: "text-emerald-400",
      selected: "border-emerald-500/40 bg-emerald-500/[0.07]",
    },
    {
      id: "one-time",
      label: "One-time buyers",
      count: stats.oneTime,
      description: "Exactly one order",
      accent: "text-blue-400",
      selected: "border-blue-500/50 bg-blue-500/[0.08]",
    },
    {
      id: "never",
      label: "Never purchased",
      count: stats.never,
      description: "No orders yet",
      accent: "text-slate-300",
      selected: "border-slate-500/50 bg-slate-500/[0.08]",
    },
    {
      id: "inactive",
      label: "Inactive 90+ days",
      count: stats.inactive,
      description: "No recent purchases",
      accent: "text-amber-400",
      selected: "border-amber-500/40 bg-amber-500/[0.07]",
    },
    {
      id: "high-value",
      label: "Top 20% by spend",
      count: highValueIds.size,
      description: "Highest lifetime spend",
      accent: "text-purple-400",
      selected: "border-purple-500/40 bg-purple-500/[0.07]",
    },
  ];

  function getCustomerSegment(customer: CustomerInsight) {
    if (highValueIds.has(customer.id)) {
      return {
        label: "High value",
        color: "text-purple-300",
        background: "bg-purple-500/10 border-purple-500/20",
        dot: "bg-purple-400",
      };
    }

    if (isInactive(customer)) {
      return {
        label: "Inactive",
        color: "text-amber-300",
        background: "bg-amber-500/10 border-amber-500/20",
        dot: "bg-amber-400",
      };
    }

    if (customer.orderCount >= 2) {
      return {
        label: "Repeat buyer",
        color: "text-emerald-300",
        background: "bg-emerald-500/10 border-emerald-500/20",
        dot: "bg-emerald-400",
      };
    }

    if (customer.orderCount === 1) {
      return {
        label: "One-time buyer",
        color: "text-blue-300",
        background: "bg-blue-500/10 border-blue-500/20",
        dot: "bg-blue-400",
      };
    }

    return {
      label: "No purchases",
      color: "text-slate-300",
      background: "bg-slate-500/10 border-slate-500/20",
      dot: "bg-slate-400",
    };
  }

  function exportCustomers() {
    if (filteredCustomers.length === 0) return;

    const headers = [
      "Customer Name",
      "Email",
      "Country",
      "Total Orders",
      "Lifetime Value",
      "Average Order Value",
      "Last Purchase",
      "Segment",
    ];

    const rows = filteredCustomers.map((customer) => {
      const customerSegment = getCustomerSegment(customer);

      return [
        customer.name,
        customer.email || "",
        customer.country || "",
        customer.orderCount,
        customer.lifetimeValue.toFixed(2),
        customer.averageOrderValue.toFixed(2),
        customer.lastPurchase || "",
        customerSegment.label,
      ];
    });

    const csv = [headers, ...rows]
      .map((row) => row.map(escapeCSV).join(","))
      .join("\n");

    const blob = new Blob(["\uFEFF" + csv], {
      type: "text/csv;charset=utf-8;",
    });

    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");

    link.href = url;
    link.download = "flow-customer-insights.csv";

    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);

    // Allow the browser to begin the download before releasing the URL.
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  if (loading) {
    return (
      <div className="min-h-screen w-full min-w-0 bg-[#0B1220] px-4 py-6 text-[#E8EEF7] sm:p-8">
        <div className="mx-auto max-w-7xl space-y-6">
          <div className="h-7 w-48 animate-pulse rounded-lg bg-[#17243A]" />
          <div className="h-12 w-72 max-w-full animate-pulse rounded-lg bg-[#17243A]" />

          <div className="grid grid-cols-1 gap-4 min-[390px]:grid-cols-2 xl:grid-cols-4">
            {[1, 2, 3, 4].map((item) => (
              <div
                key={item}
                className="h-32 animate-pulse rounded-2xl border border-[#26364D] bg-[#111C2E]"
              />
            ))}
          </div>

          <p className="text-sm text-[#94A3B8]">
            Loading customer insights...
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen w-full min-w-0 overflow-x-hidden bg-[#0B1220] px-4 py-5 text-[#E8EEF7] sm:px-6 sm:py-7 lg:px-8">
      <div className="mx-auto w-full min-w-0 max-w-7xl space-y-6 sm:space-y-7">
        {/* Header */}
        <div className="flex min-w-0 flex-col items-start justify-between gap-4 sm:flex-row sm:items-start sm:gap-5">
          <div className="min-w-0">
            <div className="mb-3 flex items-center gap-2">
              <span className="h-2 w-2 shrink-0 rounded-full bg-[#D4AF37]" />
              <span className="text-[11px] font-semibold uppercase tracking-[0.16em] text-[#D4AF37]">
                Customer management
              </span>
            </div>

            <h1 className="text-2xl font-semibold tracking-tight text-[#E8EEF7] sm:text-3xl">
              Customer insights
            </h1>

            <p className="mt-2 max-w-xl text-sm leading-6 text-[#94A3B8]">
              Understand purchasing patterns, identify valuable customers,
              and discover opportunities to improve retention.
            </p>
          </div>

          <button
            type="button"
            onClick={() => loadInsights(true)}
            disabled={refreshing}
            className="inline-flex w-full shrink-0 items-center justify-center gap-2 rounded-xl border border-[#26364D] bg-[#111C2E] px-4 py-2.5 text-sm font-medium text-[#C5D0DF] transition hover:border-[#D4AF37]/50 hover:bg-[#17243A] hover:text-white disabled:cursor-not-allowed disabled:opacity-60 sm:w-auto"
          >
            <svg
              viewBox="0 0 24 24"
              fill="none"
              className={`h-4 w-4 ${refreshing ? "animate-spin" : ""}`}
              stroke="currentColor"
              strokeWidth="1.8"
            >
              <path
                d="M20 7v5h-5M4 17v-5h5"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
              <path
                d="M5.6 9a7 7 0 0 1 11.8-2L20 12M4 12l2.6 5a7 7 0 0 0 11.8-2"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
            {refreshing ? "Refreshing..." : "Refresh data"}
          </button>
        </div>

        {error && (
          <div className="flex min-w-0 items-start gap-3 rounded-xl border border-red-500/30 bg-red-500/[0.07] p-4 text-sm text-red-300">
            <span className="mt-0.5 shrink-0">!</span>
            <div className="min-w-0 flex-1">
              <p className="break-words">{error}</p>
              <button
                type="button"
                onClick={() => loadInsights()}
                className="mt-2 text-xs font-semibold text-red-200 underline underline-offset-4 hover:text-white"
              >
                Try again
              </button>
            </div>
          </div>
        )}

        {/* KPI cards */}
        <div className="grid min-w-0 grid-cols-1 gap-3 min-[390px]:grid-cols-2 sm:gap-4 xl:grid-cols-4">
          <MetricCard
            label="Total customers"
            value={stats.total.toLocaleString("en-IN")}
            detail="Registered customer accounts"
            accent="blue"
            icon="users"
          />

          <MetricCard
            label="Lifetime revenue"
            value={formatINR(stats.revenue)}
            detail="Excludes cancelled orders"
            accent="purple"
            icon="revenue"
          />

          <MetricCard
            label="Repeat customers"
            value={stats.repeat.toLocaleString("en-IN")}
            detail="Customers with 2+ orders"
            accent="green"
            icon="repeat"
          />

          <MetricCard
            label="Average customer spend"
            value={formatINR(stats.averageSpend)}
            detail="Among customers with purchases"
            accent="amber"
            icon="spend"
          />
        </div>

        {/* Customer segments */}
        <section className={`${panel} min-w-0 p-4 sm:p-6`}>
          <div className="mb-5 flex min-w-0 flex-col items-start justify-between gap-3 min-[480px]:flex-row min-[480px]:items-center">
            <div className="min-w-0">
              <h2 className="text-base font-semibold text-[#E8EEF7]">
                Customer segments
              </h2>
              <p className="mt-1 text-sm text-[#94A3B8]">
                Explore your customer base by purchasing behaviour.
              </p>
            </div>

            <span className="shrink-0 rounded-lg border border-[#26364D] bg-[#0B1220] px-3 py-1.5 text-xs text-[#94A3B8]">
              {customers.length.toLocaleString("en-IN")} customers
            </span>
          </div>

          <div className="grid grid-cols-1 gap-3 min-[390px]:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
            {segments.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setSegment(item.id)}
                aria-pressed={segment === item.id}
                className={`min-w-0 rounded-xl border p-4 text-left transition duration-200 ${
                  segment === item.id
                    ? item.selected
                    : "border-[#26364D] bg-[#0B1220] hover:border-[#D4AF37]/40 hover:bg-[#17243A]"
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span
                    className={`text-2xl font-semibold tracking-tight ${
                      segment === item.id ? item.accent : "text-[#E8EEF7]"
                    }`}
                  >
                    {item.count.toLocaleString("en-IN")}
                  </span>

                  {segment === item.id && (
                    <span className="h-2 w-2 shrink-0 rounded-full bg-[#D4AF37]" />
                  )}
                </div>

                <p className="mt-3 text-xs font-medium text-[#DCE5F1]">
                  {item.label}
                </p>

                <p className="mt-1 text-[11px] text-[#94A3B8]">
                  {item.description}
                </p>
              </button>
            ))}
          </div>
        </section>

        {/* Customer table */}
        <section className={`${panel} min-w-0 overflow-hidden`}>
          <div className="flex min-w-0 flex-col gap-4 border-b border-[#26364D] p-4 sm:p-6 lg:flex-row lg:items-center lg:justify-between">
            <div className="min-w-0">
              <h2 className="text-base font-semibold text-[#E8EEF7]">
                Customer breakdown
              </h2>

              <p className="mt-1 text-sm text-[#94A3B8]">
                Showing{" "}
                <span className="font-medium text-[#E8EEF7]">
                  {filteredCustomers.length.toLocaleString("en-IN")}
                </span>{" "}
                of{" "}
                <span className="font-medium text-[#E8EEF7]">
                  {customers.length.toLocaleString("en-IN")}
                </span>{" "}
                customers
              </p>
            </div>

            <div className="flex w-full min-w-0 flex-col gap-3 sm:flex-row lg:w-auto">
              <div className="relative min-w-0 flex-1 sm:w-64 sm:flex-none">
                <svg
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.8"
                  className="absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#64748B]"
                >
                  <circle cx="11" cy="11" r="7" />
                  <path d="m16 16 4 4" strokeLinecap="round" />
                </svg>

                <input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search customers..."
                  aria-label="Search customers by name, email or country"
                  className={`${inputStyle} py-2.5 pl-10`}
                />
              </div>

              <button
                type="button"
                onClick={exportCustomers}
                disabled={filteredCustomers.length === 0}
                className="inline-flex w-full shrink-0 items-center justify-center gap-2 rounded-xl bg-[#D4AF37] px-4 py-2.5 text-sm font-semibold text-[#0B1220] transition hover:bg-[#E6C45A] disabled:cursor-not-allowed disabled:opacity-40 sm:w-auto"
              >
                <svg
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.8"
                  className="h-4 w-4"
                >
                  <path
                    d="M12 3v12m0 0 4-4m-4 4-4-4M5 17v3h14v-3"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </svg>
                Export CSV
              </button>
            </div>
          </div>

          <div className="w-full min-w-0 overflow-x-auto overscroll-x-contain">
            <table className="w-full min-w-[850px] text-left text-sm">
              <thead>
                <tr className="border-b border-[#26364D] bg-[#0D1829]">
                  {[
                    "Customer",
                    "Orders",
                    "Lifetime value",
                    "Average order",
                    "Last purchase",
                    "Segment",
                  ].map((heading) => (
                    <th
                      key={heading}
                      className="whitespace-nowrap px-5 py-4 text-[11px] font-semibold uppercase tracking-wider text-[#94A3B8]"
                    >
                      {heading}
                    </th>
                  ))}
                </tr>
              </thead>

              <tbody className="divide-y divide-[#26364D]">
                {filteredCustomers.map((customer) => {
                  const customerSegment = getCustomerSegment(customer);

                  return (
                    <tr
                      key={customer.id}
                      className="transition-colors hover:bg-[#17243A]/60"
                    >
                      <td className="px-5 py-4">
                        <div className="flex items-center gap-3">
                          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-[#D4AF37]/20 bg-[#D4AF37]/10 text-sm font-semibold text-[#E6C45A]">
                            {(customer.name || "C")
                              .trim()
                              .charAt(0)
                              .toUpperCase()}
                          </div>

                          <div className="min-w-0">
                            <Link
                              href={`/customers/${customer.id}`}
                              className="whitespace-nowrap font-medium text-[#E8EEF7] transition hover:text-[#E6C45A]"
                            >
                              {customer.name}
                            </Link>

                            <p className="mt-1 max-w-[220px] truncate text-xs text-[#94A3B8]">
                              {customer.email || "No email"}
                            </p>
                          </div>
                        </div>
                      </td>

                      <td className="whitespace-nowrap px-5 py-4">
                        <span className="inline-flex min-w-8 items-center justify-center rounded-lg border border-[#26364D] bg-[#0B1220] px-2 py-1 text-xs font-medium text-[#DCE5F1]">
                          {customer.orderCount}
                        </span>
                      </td>

                      <td className="whitespace-nowrap px-5 py-4 font-semibold tabular-nums text-[#E8EEF7]">
                        {formatINR(customer.lifetimeValue)}
                      </td>

                      <td className="whitespace-nowrap px-5 py-4 tabular-nums text-[#A8B4C7]">
                        {formatINR(customer.averageOrderValue)}
                      </td>

                      <td className="whitespace-nowrap px-5 py-4 text-[#A8B4C7]">
                        {formatDate(customer.lastPurchase)}
                      </td>

                      <td className="whitespace-nowrap px-5 py-4">
                        <span
                          className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-medium ${customerSegment.background} ${customerSegment.color}`}
                        >
                          <span
                            className={`h-1.5 w-1.5 rounded-full ${customerSegment.dot}`}
                          />
                          {customerSegment.label}
                        </span>
                      </td>
                    </tr>
                  );
                })}

                {filteredCustomers.length === 0 && (
                  <tr>
                    <td colSpan={6} className="px-5 py-16 text-center">
                      <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl border border-[#26364D] bg-[#0B1220] text-[#94A3B8]">
                        <svg
                          viewBox="0 0 24 24"
                          fill="none"
                          stroke="currentColor"
                          strokeWidth="1.6"
                          className="h-5 w-5"
                        >
                          <circle cx="11" cy="11" r="7" />
                          <path d="m16 16 4 4" strokeLinecap="round" />
                        </svg>
                      </div>

                      <p className="mt-3 text-sm font-medium text-[#DCE5F1]">
                        No customers found
                      </p>

                      <p className="mt-1 text-xs text-[#94A3B8]">
                        Try another search term or select a different segment.
                      </p>

                      {(search || segment !== "all") && (
                        <button
                          type="button"
                          onClick={() => {
                            setSearch("");
                            setSegment("all");
                          }}
                          className="mt-4 text-xs font-semibold text-[#E6C45A] transition hover:text-white"
                        >
                          Clear filters
                        </button>
                      )}
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>

          <div className="flex flex-col items-start justify-between gap-2 border-t border-[#26364D] bg-[#0D1829]/70 px-4 py-3.5 sm:flex-row sm:items-center sm:px-5">
            <p className="text-xs text-[#94A3B8]">
              Customer purchase analytics
            </p>

            <p className="text-xs text-[#94A3B8]">
              {filteredCustomers.length.toLocaleString("en-IN")} records
            </p>
          </div>
        </section>

        {/* Bottom navigation */}
        <div className="flex flex-col gap-3 min-[420px]:flex-row min-[420px]:flex-wrap min-[420px]:items-center">
          <Link
            href="/customers"
            className="inline-flex w-full items-center justify-center gap-2 rounded-xl border border-[#26364D] bg-[#111C2E] px-4 py-2.5 text-sm font-medium text-[#C5D0DF] transition hover:border-[#D4AF37]/40 hover:bg-[#17243A] min-[420px]:w-auto"
          >
            <svg
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.8"
              className="h-4 w-4"
            >
              <path
                d="m15 18-6-6 6-6"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
            Back to customers
          </Link>

          <Link
            href="/reports"
            className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#D4AF37] px-4 py-2.5 text-sm font-semibold text-[#0B1220] transition hover:bg-[#E6C45A] min-[420px]:w-auto"
          >
            View reports
            <svg
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.8"
              className="h-4 w-4"
            >
              <path
                d="M5 12h14m-6-6 6 6-6 6"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          </Link>
        </div>
      </div>
    </div>
  );
}

function MetricCard({
  label,
  value,
  detail,
  accent,
  icon,
}: {
  label: string;
  value: string;
  detail: string;
  accent: "blue" | "purple" | "green" | "amber";
  icon: "users" | "revenue" | "repeat" | "spend";
}) {
  const accents = {
    blue: {
      icon: "border-blue-500/20 bg-blue-500/10 text-blue-400",
      value: "text-blue-300",
      line: "bg-blue-500",
    },
    purple: {
      icon: "border-purple-500/20 bg-purple-500/10 text-purple-400",
      value: "text-purple-300",
      line: "bg-purple-500",
    },
    green: {
      icon: "border-emerald-500/20 bg-emerald-500/10 text-emerald-400",
      value: "text-emerald-300",
      line: "bg-emerald-500",
    },
    amber: {
      icon: "border-amber-500/20 bg-amber-500/10 text-amber-400",
      value: "text-amber-300",
      line: "bg-amber-500",
    },
  };

  const paths = {
    users: (
      <>
        <path
          d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"
          strokeLinecap="round"
        />
        <circle cx="9" cy="7" r="4" />
        <path
          d="M20 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75"
          strokeLinecap="round"
        />
      </>
    ),
    revenue: (
      <path
        d="M12 2v20M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    ),
    repeat: (
      <>
        <path
          d="M20 7v5h-5M4 17v-5h5"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <path
          d="M5.6 9a7 7 0 0 1 11.8-2L20 12M4 12l2.6 5a7 7 0 0 0 11.8-2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </>
    ),
    spend: (
      <>
        <path
          d="M3 7h18v13H3zM3 7l2-4h14l2 4"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <path d="M16 13h2" strokeLinecap="round" />
      </>
    ),
  };

  return (
    <div className="group relative min-w-0 overflow-hidden rounded-2xl border border-[#26364D] bg-[#111C2E] p-4 transition duration-200 hover:border-[#D4AF37]/25 hover:bg-[#142137] sm:p-5">
      <div
        className={`absolute inset-x-0 top-0 h-[2px] ${accents[accent].line} opacity-70`}
      />

      <div className="flex items-start justify-between gap-3">
        <p className="min-w-0 text-sm font-medium text-[#A8B4C7]">
          {label}
        </p>

        <div
          className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border ${accents[accent].icon}`}
        >
          <svg
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.7"
            className="h-[19px] w-[19px]"
          >
            {paths[icon]}
          </svg>
        </div>
      </div>

      <p
        className={`mt-5 break-words text-xl font-semibold tracking-tight sm:text-2xl ${accents[accent].value}`}
      >
        {value}
      </p>

      <p className="mt-2 text-xs leading-5 text-[#94A3B8]">
        {detail}
      </p>
    </div>
  );
}
